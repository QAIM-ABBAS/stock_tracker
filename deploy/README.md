# Deployment: Docker Compose + host nginx + Let's Encrypt

The production topology is three containers behind one host-level nginx:

```
              :80 / :443                   127.0.0.1:8080        backend:8000
  Browser ───────────────▶ host nginx ───────────────▶ frontend ───────────────▶ FastAPI
                          (TLS + redirect)            (SPA + /api proxy)         │
                                                                                 ▼
                                                                          postgres:5432
                                                                          (no host port)
```

- **frontend** publishes only on loopback (`FRONTEND_PORT`, default `8080`); it serves
  the Vite build and proxies `/api/` to `backend`.
- **backend** has no host port. Compose applies Alembic migrations on start
  (`backend/entrypoint.sh`), then serves uvicorn on `:8000`.
- **postgres** has no host port and keeps its data in the `pgdata` volume.
- The host nginx owns ports 80/443 and the certificate, so certbot and Compose never
  fight over them.

Because the browser only ever talks to one origin, auth cookies
(`pt_access_token`, `pt_refresh_token`, `pt_logged_out`) stay first-party and CORS is
not involved.

## 1. Prerequisites

- A Linux host (Debian/Ubuntu commands below) with Docker Engine ≥ 24 and the Compose
  v2 plugin (`docker compose version`).
- The repository cloned on the host.
- A domain name you can point at the host (for TLS).
- Ports 22, 80 and 443 open; 8080 does not need to be exposed publicly.

```bash
sudo apt update && sudo apt install -y nginx certbot python3-certbot-nginx
```

## 2. Configure `.env`

```bash
cp .env.example .env
```

Then edit `.env` and set, at minimum:

| Variable | Production value |
| --- | --- |
| `POSTGRES_PASSWORD` | long, **URL-safe** (`A-Za-z0-9-_`) — it is embedded in the connection string |
| `JWT_SECRET` | 48+ random characters (see below) |
| `COOKIE_SECURE` | `1` once the site is served over HTTPS |
| `FRONTEND_PORT` | host loopback port for the frontend container (default `8080`) |

Generate a secret:

```bash
python3 -c "import secrets; print(secrets.token_urlsafe(48))"
# Windows, from the repository root:
# python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Notes:

- Compose builds `DATABASE_URL` itself (`...@postgres:5432/...`) and overrides the
  local-development value in `.env`. Leave the template value alone — it is what
  `pytest` and a bare-metal uvicorn run use.
- `SEED_ON_STARTUP=1` creates the 15 symbols and the demo account
  (`demo@bazar.ir` / `Demo1234!`) on first boot. The seed is idempotent. If you do not
  want a publicly known login, set it to `0` *before* the first start (on an existing
  database it changes nothing), or lock the site down with a proxy-level allowlist.
- `CORS_ORIGINS` only matters for the Vite dev/preview servers; a same-origin
  deployment sends no cross-origin requests. Leave it as is.

## 3. Build and start

```bash
docker compose up -d --build
docker compose ps          # wait for backend (healthy) and frontend (healthy)
```

First start does, in order: Postgres init → `alembic upgrade head` → seed → uvicorn.
Watch it with:

```bash
docker compose logs -f backend
```

The backend healthcheck has a 60 s start period, so the first `healthy` state can take
~30 s on a small VPS.

## 4. Verify before touching DNS

```bash
curl -fsS http://127.0.0.1:8080/api/health      # {"ok":true}
curl -fsSI http://127.0.0.1:8080/ | head -n 1   # HTTP/1.1 200 OK
```

Check that the SPA and the API share one origin, and that Postgres is reachable only
from inside the network:

```bash
docker compose exec postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "\dt"'
ss -ltnp | grep -E ':(80|443|8080|8000|5432)\b'   # 8000/5432 must not appear
```

## 5. Edge nginx + HTTPS

1. Point an `A` (and `AAAA` if you have IPv6) record for the domain at the host and
   confirm it resolves: `dig +short portfolio.example.com`.
2. Install the site config and set `server_name` (plus the upstream port if you changed
   `FRONTEND_PORT`):

   ```bash
   sudo cp deploy/nginx/portfolio.conf /etc/nginx/sites-available/portfolio.conf
   sudo ln -s /etc/nginx/sites-available/portfolio.conf /etc/nginx/sites-enabled/
   sudo nano /etc/nginx/sites-available/portfolio.conf
   sudo nginx -t && sudo systemctl reload nginx
   ```

   Remove the distro default site if it still answers on port 80:
   `sudo rm -f /etc/nginx/sites-enabled/default`.

3. Plain HTTP must already proxy correctly:

   ```bash
   curl -fsSI http://portfolio.example.com | head -n 1
   ```

4. Issue the certificate. Certbot adds the `:443` listener, the certificate paths and
   the HTTP→HTTPS redirect to this same file:

   ```bash
   sudo certbot --nginx -d portfolio.example.com -d www.portfolio.example.com
   ```

5. Turn on the Secure cookie flag and recreate the backend so it picks up the change:

   ```bash
   # .env: COOKIE_SECURE=1
   docker compose up -d backend
   ```

6. Verify TLS end to end:

   ```bash
   curl -fsS  https://portfolio.example.com/api/health
   curl -fsSI https://portfolio.example.com/ | head -n 1
   ```

   Then load the site in a browser: log in, reload, and confirm the session survives
   (that exercises the `Secure` cookies through the proxy chain).

Renewal is automatic via `certbot.timer`; check it once after setup:

```bash
systemctl list-timers 'certbot.timer'
sudo certbot renew --dry-run
```

Optional hardening, only after HTTPS works: add
`add_header Strict-Transport-Security "max-age=31536000" always;` to the `:443` block.
Start without HSTS so a certificate problem cannot lock browsers out.

## 6. Updating

```bash
git pull
docker compose up -d --build     # rebuilds images, re-runs migrations, recreates changed services
docker compose ps
```

Migrations are applied by the backend entrypoint on every start, so the order is safe.
`docker compose up -d` recreates only changed containers; the frontend nginx
re-resolves `backend` every 10 s, so API traffic recovers without restarting it.

To roll back, check out the previous revision and run the same command. Note that
Alembic downgrades are **not** run automatically — restore the backup from §7 if a
migration has to be undone.

## 7. Backups

```bash
mkdir -p backups
docker compose exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB"' \
  | gzip > "backups/portfolio-$(date +%F-%H%M).sql.gz"
```

Restore into the running stack:

```bash
gunzip -c backups/portfolio-YYYY-MM-DD-HHMM.sql.gz \
  | docker compose exec -T postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
```

`docker compose down` keeps the `pgdata` volume; `docker compose down -v` **deletes the
database**, so only use it to start over.

## 8. Operations

| Task | Command |
| --- | --- |
| Logs | `docker compose logs -f backend` / `... frontend` |
| Restart the API | `docker compose restart backend` |
| Shell in the API container | `docker compose exec backend bash` |
| Database shell | `docker compose exec postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'` |
| Stop (keep data) | `docker compose down` |
| Status / health | `docker compose ps` |

Keep **one** backend replica: the daily snapshot job (APScheduler, `SNAPSHOT_HOUR` /
`SNAPSHOT_MINUTE`, Asia/Tehran) runs in-process and is not coordinated across replicas.
The snapshot write itself is idempotent per day, but scheduling is not distributed.

Resource use on a small VPS is modest; if you add Compose `deploy.resources` limits,
give the backend at least 512 MB (bcrypt + report generation).

## 9. Troubleshooting

| Symptom | Cause / fix |
| --- | --- |
| `502 Bad Gateway` from the host nginx | Frontend container is down or not on `127.0.0.1:8080`: `docker compose ps`, then `curl -I http://127.0.0.1:8080/`. |
| `502` only for `/api/` | Backend is unhealthy: `docker compose logs backend`; usually a bad `DATABASE_URL` password or a failed migration. |
| Browser logs in, then appears logged out on reload | `COOKIE_SECURE=1` while browsing over `http://` — either use HTTPS or set it back to `0`. |
| Cookies “disappear” behind a proxy | The proxy is not forwarding `Host`/`X-Forwarded-Proto`; use the provided `deploy/nginx/portfolio.conf` unchanged. |
| `password authentication failed for user` | `POSTGRES_PASSWORD` changed after the volume was created — Postgres only reads it on first init. Restore the old password, or `docker compose down -v` and accept a fresh database. |
| Compose refuses to start with “set POSTGRES_PASSWORD in .env” | `.env` is missing or the variable is empty; compose interpolation reads `.env`, not the container environment. |
| `certbot: challenge failed` | Port 80 is blocked, DNS does not point at the host yet, or another server block answers for the domain (`nginx -T \| grep server_name`). |
| Port 8080 already in use | Set `FRONTEND_PORT=8090` in `.env` and update the upstream in the host nginx config, then `docker compose up -d`. |
| Stale SPA after a deploy | The shell is served with `no-store` and assets are content-hashed; a hard reload clears a browser that cached the old shell before this change. |

## 10. Security checklist

- `JWT_SECRET` is random and not the template value; `POSTGRES_PASSWORD` is long and
  URL-safe.
- `COOKIE_SECURE=1` with HTTPS; the API is never exposed on a public port.
- Only 80/443 are reachable from the internet (`sudo ufw allow 'Nginx Full'` if you use
  ufw; do not open 8080).
- The demo credential is publicly known by design. For a private deployment, either
  keep `SEED_ON_STARTUP=0` on a fresh database, change the demo password after the
  first login, or put the site behind an allowlist / basic auth.
- Backups from §7 are copied off the host.
