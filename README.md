# پرتفوی‌بان بورس — Bourse Portfolio Tracker (TSETMC)

Track Iranian stock (TSETMC) transactions, weighted-average positions, and
realized and unrealized P/L in Toman.

**Stack:** FastAPI + PostgreSQL (psycopg 3, SQLAlchemy 2, Alembic) · React 19 +
TypeScript + Tailwind CSS v4 built with Vite.

```
backend/    FastAPI service — the only owner of the database, auth, Decimal math
            and TSETMC quotes.
frontend/   Vite SPA — presentation only; every number arrives pre-formatted from the API.
```

## Quick start

```powershell
# 1. Backend (repository root)
copy .env.example .env                       # set DATABASE_URL; use COOKIE_SECURE=0 for local HTTP
python -m alembic -c backend/alembic.ini upgrade head
python -m uvicorn backend.app.main:app --reload --port 8000

# 2. Frontend (second terminal)
cd frontend
npm install
npm run dev                                  # http://localhost:5173
```

The dev server proxies `/api/**` to `127.0.0.1:8000`, so the browser sees one origin
and the httpOnly JWT cookies behave exactly as they will behind nginx in production.



## Tests

```powershell
python -m pytest backend/tests -q      # calculator, Jalali/formatting, full API on SQLite
cd frontend; npm run typecheck; npm run lint; npm run build
```

## Production (Docker Compose)

`.env` is shared with local development; for production set `POSTGRES_USER`,
`POSTGRES_PASSWORD`, `POSTGRES_DB`, `FRONTEND_PORT`, `JWT_SECRET`, and
`COOKIE_SECURE=1` (see `.env.example`).

```bash
cp .env.example .env        # then edit the production values above
docker compose up -d --build
```

Three containers (PostgreSQL, FastAPI, static nginx frontend) with the frontend
published on `127.0.0.1:${FRONTEND_PORT}` (8082 in `.env.example`); a host-level
nginx terminates TLS and proxies to that port. Migrations run automatically on
backend start. Compose healthchecks probe the API at `/api/health` and the frontend
nginx at `/healthz`.

## API surface

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/auth` | session state |
| POST | `/api/auth/{register,login,logout,refresh,change-password}` | account and session actions |
| GET | `/api/portfolio` | portfolio state; `?refresh=true` re-fetches TSETMC quotes |
| POST | `/api/portfolio/{cash-adjust,add-cash}` | cash wallet adjustment |
| GET | `/api/transactions` | `?limit=&offset=` newest-first transaction log |
| POST/PUT/DELETE | `/api/transactions/{create,update,delete}` | transaction mutations with share-count validation |
| GET | `/api/symbols` | `?q=` symbol search over ticker and names (min 2 chars, 20 results; database only, table seeded on first run) |
| GET | `/api/symbols/{id}/history` | `?range=1m\|3m\|6m\|1y` daily closes for the stock detail growth chart (cached per trading day) |
| PUT | `/api/settings` | language, theme, market hours |
| GET | `/api/health` | liveness probe |

See `backend/README.md` and `frontend/README.md` for per-side details, and
`frontend/README.md` §2 for the P/L formulas and the mandatory فباهنر acceptance figures.
