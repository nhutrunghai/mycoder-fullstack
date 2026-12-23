param(
    [Parameter(Mandatory = $true)]
    [string]$Domain
)

$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$env:NODE_ENV = 'production'
$env:FRONTEND_URL = "https://$Domain"
$env:ALLOWED_ORIGINS = "https://$Domain,http://$Domain"

Set-Location (Join-Path $root 'backend')
& npm.cmd run start
