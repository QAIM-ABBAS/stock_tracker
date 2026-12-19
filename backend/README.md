# FastAPI backend (Phase 1)

Python replacement for the Next.js API layer. The React/TypeScript UI is unchanged —
every endpoint keeps the same path, query/body field names, cookie names and camelCase
JSON shape as `frontend/src/app/api/**`, so the future Vite frontend needs no `fetch`
rewrites.

## Run

```powershell
# from the repository root
python -m uvicorn backend.app.main:app --reload --port 8000
```

Interactive docs: <http://127.0.0.1:8000/docs> · health: `/api/health`.

Create the schema first (once per database):

```powershell
python -m alembic -c backend/alembic.ini upgrade head
```

## Configuration

Copy `.env.example` to `.env`. For local development set `DATABASE_URL` (psycopg v3 URL)
and set `COOKIE_SECURE=0` when serving plain HTTP; the Compose-only keys (`POSTGRES_*`,
`FRONTEND_PORT`) are ignored by uvicorn. Everything else has a working default.
`COOKIE_SECURE=1` marks the auth cookies `Secure`; set it whenever the API is reached
over HTTPS (the production Compose setup does this by default).

## Container

`backend/Dockerfile` builds a `python:3.13-slim` image whose entrypoint
(`backend/entrypoint.sh`) runs `alembic upgrade head`, then uvicorn with
`--proxy-headers`. The image exposes `8000`. The root `docker-compose.yml` wires it up
with PostgreSQL and the frontend, and runs a healthcheck against `/api/health`.

## Endpoints

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/auth` | session state |
| POST | `/api/auth/{register,login,logout,refresh,change-password}` | register, login, logout, refresh token, change password |
| GET | `/api/portfolio` | `?refresh=true` re-fetches TSETMC quotes |
| POST | `/api/portfolio/{cash-adjust,add-cash}` | cash wallet adjustment (`direction: add\|deduct`), legacy deposit-only `add-cash` |
| GET | `/api/transactions` | `?limit=&offset=` newest-first transaction log; loaded only by the transaction page |
| POST | `/api/transactions/create` | create a transaction; buys spend the cash wallet, sells credit it |
| PUT | `/api/transactions/update` | edit a transaction and re-apply its cash effect |
| DELETE | `/api/transactions/delete` | delete a transaction (`?id=`) and refund/claw back cash |
| GET | `/api/symbols` | `?q=` search over ticker/name columns (min 2 chars, `LIMIT 20`, database only) |
| GET | `/api/symbols/{id}/history` | `?range=1m\|3m\|6m\|1y` daily closes for the stock chart; cached in `symbol_daily_prices` per trading day |
| PUT | `/api/settings` | language, theme, market hours |
| GET | `/api/health` | `{"ok": true}` |

Auth is JWT in httpOnly cookies (`pt_access_token`, `pt_refresh_token`,
`pt_logged_out`); `Authorization: Bearer <token>` is also accepted so a same-origin
nginx proxy can keep the existing behaviour.

## Layout

```
backend/app
├── config.py        environment settings
├── db.py            engine / session wiring
├── deps.py          request dependencies + error helper
├── security.py      bcrypt, JWT, cookies, rate limiting
├── models/          SQLAlchemy schema (authoritative)
├── providers/       TSETMC price provider + market-hours logic
├── routers/         one module per API surface
├── services/        calculator, portfolio state
└── utils/           number formatting, Jalali calendar
```

## Money rules

All arithmetic uses `Decimal` with 34 significant digits. Money in API responses is a
**string**: `toFixed(2)` for average costs and percentages, `toFixed(0)` for totals —
identical to the TypeScript helpers. `Decimal` values are never cast with `float()` in
financial code.

## Cash wallet

`users.balance` is the user's uninvested budget. It is the only source of funds for buys:

- `POST /api/portfolio/cash-adjust {"direction": "add"|"deduct", "amountToman": "..."}` tops up or
  withdraws; a withdrawal above the balance is rejected with 400.
- A buy (share-count or legacy amount mode) is rejected with 400 when its cost exceeds the
  balance, and otherwise deducts exactly that cost.
- A sell credits `shares * price` back to the wallet.
- Editing a transaction first releases the old row's cash (refund for a buy, clawback for a
  sell) and then applies the new one, so a note-only edit never double-charges. Deleting a
  buy refunds it; deleting a sell reverses its credit.

The balance is exposed as `user.balance` in every portfolio payload.

## Tests

```powershell
python -m pytest backend/tests -q
```

The suite runs the whole API against SQLite, so no database server is required. It
covers the mandatory فباهنر acceptance scenario (10,000,000 Toman → 6,653 shares at
1,503 Toman, 9,999,459 Toman cost, 9,766,604 Toman value, −232,855 Toman unrealized
P/L), the multi-step add/sell
scenario, transaction validation, settings, symbols and the Jalali
helpers.
