# JobGo public deployment on Windows

The project can run on a Windows PC with Docker Desktop and expose the frontend through a domain using Caddy.

## One-time network setup

1. Create an `A` record for the domain pointing to the home/office public IPv4 address.
2. Reserve a static LAN address for this PC in the router.
3. Forward TCP ports `80` and `443` from the router to this PC.
4. Allow TCP ports `80` and `443` in Windows Firewall.

The public IP must be reachable from the Internet. CGNAT or an ISP firewall can prevent port forwarding. In that case use a tunnel provider instead of direct port forwarding.

## Start with one click

Double-click:

```text
scripts/start-jobgo-public.cmd
```

On the first run, enter the domain. The value is stored in `deploy/public.env`, which is intentionally ignored by Git. Subsequent runs use the saved domain.

The launcher:

- builds the backend and frontend for production;
- starts MongoDB, Redis, Elasticsearch, embedding API, Gorse and Kibana;
- starts the backend on `127.0.0.1:4000`;
- starts Caddy on ports `80` and `443`;
- obtains and renews the HTTPS certificate automatically;
- checks the local Caddy response;
- does not install a Windows startup task and does not start automatically after boot.

To run with an explicit domain:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\start-jobgo-public.ps1 -Domain jobs.example.com
```

## Stop the public endpoint

```powershell
docker compose stop caddy
Get-NetTCPConnection -State Listen -LocalPort 4000 | ForEach-Object {
  Stop-Process -Id $_.OwningProcess -Force
}
```

Do not expose MongoDB, Redis, Elasticsearch, Kibana or Gorse ports through the router. Only ports `80` and `443` should be public.
