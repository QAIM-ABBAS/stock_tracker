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

Copy `.env.example` to `.env` and set `DATABASE_URL` (psycopg v3 URL). Everything else
has a working default, including the demo account seeding and the 13:00 Asia/Tehran
snapshot schedule. `COOKIE_SECURE=1` marks the auth cookies `Secure`; set it whenever the
API is reached over HTTPS.

## Container

`backend/Dockerfile` builds a `python:3.12-slim` image whose entrypoint
(`backend/entrypoint.sh`) runs `alembic upgrade head`, then uvicorn with
`--proxy-headers`. The image exposes `8000`, checks `/api/health`, and is wired up with
PostgreSQL and the frontend in the root `docker-compose.yml` — see `deploy/README.md`.

## Endpoints

| Method | Path | Notes |
| --- | --- | --- |
| GET/POST | `/api/auth` | `login`, `demo`, `register`, `logout`, `refresh`, `change_password` |
| GET | `/api/portfolio` | `?refresh=true` re-fetches TSETMC quotes |
| POST | `/api/portfolio` | `manual_price`, `save_target`, `save_note`, `cash_adjust`, `acceptance_scenario` |
| POST/PUT/DELETE | `/api/transactions` | create, edit, delete; buys spend the cash wallet, sells credit it |
| GET | `/api/symbols` | local search with TSETMC fallback |
| PUT | `/api/settings` | fees, tax, language, theme, market hours, snapshot time |
| POST | `/api/snapshots` | idempotent daily snapshot (same date = upsert) |
| GET/POST | `/api/reports` | list / generate structured Persian analysis |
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
├── scheduler.py     daily snapshot job (APScheduler)
├── models/          SQLAlchemy schema (authoritative)
├── providers/       TSETMC price provider + market-hours logic
├── routers/         one module per API surface
├── services/        calculator, portfolio state, seeding, reports
└── utils/           number formatting, Jalali calendar
```

## Money rules

All arithmetic uses `Decimal` with 34 significant digits. Money in API responses is a
**string**: `toFixed(2)` for average costs and percentages, `toFixed(0)` for totals —
identical to the TypeScript helpers. `Decimal` values are never cast with `float()` in
financial code.

## Cash wallet

`cash_accounts.balance_toman` is the user's uninvested budget (one row per user, created
on demand). It is the only source of funds for buys:

- `POST /api/portfolio {"action": "cash_adjust", "direction": "add"|"deduct"}` tops up or
  withdraws; a withdrawal above the balance is rejected with 400.
- A buy (share-count or legacy amount mode) is rejected with 400 when its cost exceeds the
  balance, and otherwise deducts exactly that cost.
- A sell credits `shares * price` back to the wallet.
- Editing a transaction first releases the old row's cash (refund for a buy, clawback for a
  sell) and then applies the new one, so a note-only edit never double-charges. Deleting a
  buy refunds it; deleting a sell reverses its credit.

The balance is exposed as `cashAccount.balanceToman` in every portfolio payload.

## Tests

```powershell
python -m pytest backend/tests -q
```

The suite runs the whole API against SQLite, so no database server is required. It
covers the mandatory فباهنر acceptance scenario (10,000,000 Toman → 6,653 shares at
1,503 Toman, 9,999,459 Toman cost, 9,766,604 Toman value, −232,855 Toman unrealized
P/L), the multi-step add/sell
scenario, transaction validation, settings, snapshots, reports, symbols and the Jalali
helpers.
