# JobGo public deployment on Windows

The project can run on a Windows PC with Docker Desktop and expose the frontend through a domain using a manually started Cloudflare Tunnel.

## One-time Cloudflare setup

1. Add the domain to Cloudflare and change the registrar nameservers to the two nameservers Cloudflare assigns.
2. Create a Cloudflare Tunnel and a published application route:
   - hostname: `nhutrunghai.id.vn` (or the chosen domain);
   - service URL: `http://caddy:80`.
3. Keep the tunnel token local. Put it in the ignored `deploy/public.env` file:

```text
JOBGO_DOMAIN=nhutrunghai.id.vn
CLOUDFLARE_TUNNEL_TOKEN=<paste-the-token-here>
```

No router port forwarding or inbound Windows Firewall rule is required. Cloudflare Tunnel makes an outbound connection from this PC.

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
- starts Caddy on the internal Docker network;
- starts Cloudflare Tunnel only for this manual launch;
- checks the Caddy and tunnel containers;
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

Do not expose MongoDB, Redis, Elasticsearch, Kibana or Gorse ports through the router. The only public endpoint is the Cloudflare hostname.
