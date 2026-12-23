param(
    [string]$Domain,
    [switch]$NoBrowser
)

$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$configPath = Join-Path $root 'deploy/public.env'
$logs = Join-Path $env:LOCALAPPDATA 'JobGo/logs'
$lock = New-Object Threading.Mutex($false, 'Local\Project-JobGo-Public-Start')

function Read-PublicConfig {
    if (-not (Test-Path $configPath)) {
        New-Item -ItemType Directory -Force -Path (Split-Path $configPath) | Out-Null
        $configuredDomain = Read-Host 'Nhap domain cua JobGo (vi du: jobs.example.com)'
        if ([string]::IsNullOrWhiteSpace($configuredDomain)) {
            throw 'Domain khong duoc de trong.'
        }
        Set-Content -Path $configPath -Value "JOBGO_DOMAIN=$configuredDomain" -Encoding utf8
    }

    $line = Get-Content $configPath | Where-Object { $_ -match '^\s*JOBGO_DOMAIN\s*=' } | Select-Object -First 1
    if (-not $line) {
        throw "Khong tim thay JOBGO_DOMAIN trong $configPath."
    }
    return ($line -replace '^\s*JOBGO_DOMAIN\s*=\s*', '').Trim().Trim('"', "'")
}

function Normalize-Domain([string]$value) {
    $normalized = $value.Trim().TrimEnd('/')
    $normalized = $normalized -replace '^https?://', ''
    $normalized = $normalized.Split('/')[0]
    if ($normalized -notmatch '^(?=.{1,253}$)([a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,63}$') {
        throw "Domain khong hop le: $value"
    }
    return $normalized.ToLowerInvariant()
}

function Invoke-Npm([string]$workingDirectory, [string[]]$arguments, [hashtable]$environment = @{}) {
    $previous = @{}
    foreach ($key in $environment.Keys) {
        $previous[$key] = [Environment]::GetEnvironmentVariable($key, 'Process')
        [Environment]::SetEnvironmentVariable($key, [string]$environment[$key], 'Process')
    }
    try {
        Push-Location $workingDirectory
        & npm.cmd @arguments
        if ($LASTEXITCODE -ne 0) {
            throw "Lenh npm that bai: npm $($arguments -join ' ')"
        }
    } finally {
        Pop-Location
        foreach ($key in $environment.Keys) {
            [Environment]::SetEnvironmentVariable($key, $previous[$key], 'Process')
        }
    }
}

function Test-Http([string]$url) {
    try {
        $response = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 8
        return $response.StatusCode -ge 200 -and $response.StatusCode -lt 500
    } catch {
        return $false
    }
}

function Test-PublicProxy {
    $status = & curl.exe --silent --output NUL --write-out '%{http_code}' --max-time 8 `
        --header "Host: $script:publicDomain" http://127.0.0.1/
    return $status -match '^[23][0-9][0-9]$'
}

function Start-Backend {
    if (Test-Http 'http://127.0.0.1:4000/api/v1/health') {
        Write-Host 'Backend dang chay tren cong 4000.'
        return
    }

    if (Get-NetTCPConnection -State Listen -LocalPort 4000 -ErrorAction SilentlyContinue) {
        throw 'Cong 4000 dang duoc su dung nhung backend khong phan hoi. Hay dung tien trinh cu truoc.'
    }

    $timestamp = Get-Date -Format 'yyyyMMdd-HHmmss'
    $stdout = Join-Path $logs "backend-public-$timestamp.log"
    $stderr = Join-Path $logs "backend-public-$timestamp.err"
    $runner = Join-Path $PSScriptRoot 'run-backend-public.ps1'
    $process = Start-Process powershell.exe -ArgumentList @(
        '-NoProfile',
        '-ExecutionPolicy', 'Bypass',
        '-File', $runner,
        '-Domain', $script:publicDomain
    ) -WorkingDirectory (Join-Path $root 'backend') `
      -WindowStyle Hidden -RedirectStandardOutput $stdout -RedirectStandardError $stderr -PassThru

    $until = (Get-Date).AddSeconds(90)
    do {
        if (Test-Http 'http://127.0.0.1:4000/api/v1/health') {
            Write-Host 'Backend production da san sang.'
            return
        }
        if ($process.HasExited) {
            throw "Backend da dung. Xem log: $stdout va $stderr"
        }
        Start-Sleep -Seconds 2
    } while ((Get-Date) -lt $until)

    throw "Backend chua san sang sau 90 giay. Xem log: $stdout va $stderr"
}

function Configure-Firewall {
    $isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole(
        [Security.Principal.WindowsBuiltInRole]::Administrator
    )
    if (-not $isAdmin) {
        Write-Host 'Khong co quyen Administrator, bo qua firewall rule. Can mo cong TCP 80/443 thu cong neu Windows Firewall chan.' -ForegroundColor Yellow
        return
    }

    foreach ($port in @(80, 443)) {
        $name = "JobGo Public TCP $port"
        if (-not (Get-NetFirewallRule -DisplayName $name -ErrorAction SilentlyContinue)) {
            New-NetFirewallRule -DisplayName $name -Direction Inbound -Action Allow -Protocol TCP -LocalPort $port | Out-Null
        }
    }
}

try {
    try { $owner = $lock.WaitOne(0) } catch [Threading.AbandonedMutexException] { $owner = $true }
    if (-not $owner) {
        Write-Host 'JobGo public dang duoc khoi dong.'
        exit 0
    }

    Set-Location $root
    New-Item -ItemType Directory -Force -Path $logs | Out-Null
    $script:publicDomain = Normalize-Domain $(if ($Domain) { $Domain } else { Read-PublicConfig })
    $env:JOBGO_DOMAIN = $script:publicDomain

    Write-Host "Domain: https://$script:publicDomain"
    Write-Host 'Dang build backend production...'
    Invoke-Npm (Join-Path $root 'backend') @('run', 'build')
    Write-Host 'Dang build frontend production...'
    Invoke-Npm (Join-Path $root 'frontend') @('run', 'build') @{ VITE_API_BASE_URL = '/api/v1' }

    Write-Host 'Dang khoi dong Docker infrastructure...'
    docker desktop start --timeout 120
    if ($LASTEXITCODE -ne 0) {
        throw 'Docker Desktop chua san sang.'
    }
    docker compose up -d --wait --wait-timeout 180 mongo gorse redis elasticsearch embedding-api kibana
    if ($LASTEXITCODE -ne 0) {
        throw 'Khong khoi dong duoc infrastructure Docker.'
    }

    Start-Backend
    Configure-Firewall
    docker compose up -d caddy
    if ($LASTEXITCODE -ne 0) {
        throw 'Khong khoi dong duoc Caddy reverse proxy.'
    }

    Start-Sleep -Seconds 3
    if (-not (Test-PublicProxy)) {
        throw 'Caddy chua phan hoi. Kiem tra docker compose logs caddy.'
    }

    Write-Host "JobGo dang public tai https://$script:publicDomain" -ForegroundColor Green
    Write-Host 'Chi chay khi ban bam script nay. DNS domain phai tro ve public IP va router phai forward TCP 80/443 vao may nay.'
    if (-not $NoBrowser) {
        Start-Process "https://$script:publicDomain"
    }
} catch {
    Write-Host $_.Exception.Message -ForegroundColor Red
    exit 1
} finally {
    if ($owner) { $lock.ReleaseMutex() }
    $lock.Dispose()
}
