# پرتفوی‌بان بورس — Bourse Portfolio Tracker (TSETMC)

Track Iranian stock (TSETMC) transactions, weighted-average positions, realized and
unrealized P/L in Toman, daily snapshots and structured Persian reports.

**Stack:** FastAPI + PostgreSQL (psycopg 3, SQLAlchemy 2, Alembic) · React 19 +
TypeScript + Tailwind CSS v4 built with Vite.

```
backend/    FastAPI service — the only owner of the database, auth, Decimal math,
            TSETMC quotes, snapshots, scheduler and reports.
frontend/   Vite SPA — presentation only; every number arrives pre-formatted from the API.
deploy/     Production runbook + host nginx edge config (TLS, backups, troubleshooting).
```

## Quick start

```powershell
# 1. Backend (repository root)
copy .env.example .env                       # then set DATABASE_URL + JWT_SECRET
python -m alembic -c backend/alembic.ini upgrade head
python -m uvicorn backend.app.main:app --reload --port 8000

# 2. Frontend (second terminal)
cd frontend
npm install
npm run dev                                  # http://localhost:5173
```

The dev server proxies `/api/**` to `127.0.0.1:8000`, so the browser sees one origin
and the httpOnly JWT cookies behave exactly as they will behind nginx in production.

Demo account: `demo@bazar.ir` / `Demo1234!` (seeded automatically on first request;
the UI also falls back to it when no one is signed in).

## Tests

```powershell
python -m pytest backend/tests -q      # calculator, Jalali/formatting, full API on SQLite
cd frontend; npm run typecheck; npm run lint; npm run build
```

## Production (Docker Compose)

```bash
cp .env.example .env        # set POSTGRES_PASSWORD, JWT_SECRET, COOKIE_SECURE=1
docker compose up -d --build
```

Three containers (PostgreSQL, FastAPI, static nginx frontend) with the frontend
published on `127.0.0.1:8080`; a host-level nginx terminates TLS and proxies to it.
Migrations run automatically on backend start. The full runbook — DNS, certbot,
renewals, backups, updates, troubleshooting — is in [`deploy/README.md`](deploy/README.md),
and the edge config is [`deploy/nginx/portfolio.conf`](deploy/nginx/portfolio.conf).

## API surface

| Method | Path | Purpose |
| --- | --- | --- |
| GET/POST | `/api/auth` | session state, login, demo, register, logout, refresh, change password |
| GET/POST | `/api/portfolio` | portfolio state; manual price, target, note, acceptance scenario |
| POST/PUT/DELETE | `/api/transactions` | transaction log with share-count validation |
| GET | `/api/symbols` | symbol search (local + TSETMC fallback) |
| PUT | `/api/settings` | fees, tax, language, theme, market hours, snapshot time |
| POST | `/api/snapshots` | idempotent daily snapshot |
| GET/POST | `/api/reports` | structured Persian analysis reports |
| GET | `/api/health` | liveness probe |

See `backend/README.md` and `frontend/README.md` for per-side details, and
`frontend/README.md` §2 for the P/L formulas and the mandatory فباهنر acceptance figures.
