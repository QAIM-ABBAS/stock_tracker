# پرتفوی‌بان بورس | Portfolio Tracker (TSETMC / Iranian Stock Exchange)

A Persian-first (`fa` RTL default + `en` LTR toggle) web application for tracking Iranian stock (TSETMC / Bourse) transactions, weighted-average positions, realized & unrealized profit/loss in **Toman**, daily portfolio snapshots, interactive Recharts visualizations, and AI-powered position reports.

The UI is a **Vite + React 19 + TypeScript + Tailwind CSS v4** single-page app. All business logic — database, authentication, Decimal math, TSETMC quotes, snapshots and reports — lives in the **FastAPI backend** (`backend/`).

---

## 1. Architecture & Project Structure

```text
frontend/
├── index.html                       # RTL shell: lang="fa" dir="rtl", title, favicon
├── vite.config.ts                   # React + Tailwind plugins, `@` alias, /api dev proxy
├── src/
│   ├── main.tsx                     # createRoot(<PortfolioApp />) entry point
│   ├── styles.css                   # Tailwind v4 import, bundled fonts, base typography
│   ├── components/
│   │   ├── PortfolioApp.tsx         # Main application shell & 5 views
│   │   ├── PortfolioCharts.tsx      # 4 RTL-aware Recharts components
│   │   ├── TransactionModal.tsx     # Buy/Sell modal (share count only) with cash guard
│   │   ├── CashModal.tsx            # Deposit/withdraw the uninvested cash wallet
│   │   └── JalaliDatePicker.tsx     # Interactive Shamsi calendar datepicker
│   ├── lib/
│   │   ├── format.ts                # Toman formatting & Persian/English digit conversion
│   │   ├── jalali.ts                # Jalali (Shamsi) <-> Gregorian conversion (jalaali-js)
│   │   └── buy-amount.ts            # Client-side buy cost preview for the transaction modal
│   ├── i18n/
│   │   └── translations.ts          # Full Persian (fa) and English (en) dictionary
│   └── types/
│       └── api.ts                   # Wire types for the FastAPI JSON payloads
├── nginx/nginx.conf                 # Static hosting + /api reverse proxy (container)
└── Dockerfile                       # node build -> nginx:alpine static image

backend/                             # FastAPI service (see backend/README.md)
├── app/{routers,services,providers,models,utils,security,db,scheduler,main}.py
├── alembic/versions/0001_initial_schema.py
└── tests/                           # pytest: calculator, utils, full API on SQLite
```

There is no Next.js runtime any more: no server components, no route handlers, no Drizzle/`pg` in the browser bundle. The SPA calls relative `/api/...` URLs, which Vite proxies in development and nginx proxies in production, so cookies stay first-party.

---

## 2. How the P/L Calculation Method Works (Weighted-Average & Average-Cost)

All monetary calculations happen server-side in Python with exact `decimal.Decimal` arithmetic (`backend/app/services/calculator.py`) — **never floating-point numbers**. Rounding occurs only at display time (the API returns pre-formatted strings).

### 2.1 Rial to Toman Conversion (Single Place)
TSETMC endpoints return prices and trade values in **Rial**. Conversion to **Toman** (`rial / 10`) happens in **one single function** (`rial_to_toman()` in `backend/app/services/calculator.py`) and is applied inside the price provider only.

### 2.2 Buying by Invested Amount vs. Share Count
- **When Invested Amount ($A$) in Toman is given at Buy Price ($P$):**
  $$\text{Shares} = \lfloor A / P \rfloor$$
  $$\text{Cost (without fees)} = \text{Shares} \times P$$
  $$\text{Leftover Cash} = A - \text{Cost (without fees)}$$
- **When Share Count ($S$) is given:**
  $$\text{Cost (without fees)} = S \times P, \quad \text{Leftover Cash} = 0$$

### 2.3 Weighted-Average Buy Cost & Average-Cost Method for Sells
Transactions for each symbol are replayed chronologically (`ORDER BY date ASC, id ASC`):
1. **On a Buy of $S_{\text{buy}}$ shares at price $P_{\text{buy}}$:**
   - Raw lot cost: $C_{\text{lot}} = S_{\text{buy}} \times P_{\text{buy}}$
   - Fee-adjusted lot cost: $C_{\text{lot, fee}} = C_{\text{lot}} \times (1 + r_{\text{buy}})$
   - New total shares: $S_{\text{total}} \leftarrow S_{\text{total}} + S_{\text{buy}}$
   - New total cost: $C_{\text{total}} \leftarrow C_{\text{total}} + C_{\text{lot}}$
   - Weighted average buy cost: $\bar{P} = \frac{C_{\text{total}}}{S_{\text{total}}}$

2. **On a Sell of $S_{\text{sell}}$ shares at price $P_{\text{sell}}$ (Average-Cost Method):**
   - Validation: $S_{\text{sell}} \le S_{\text{total}}$ (raises `InsufficientSharesError` if exceeded).
   - Average cost per share before sell remains $\bar{P} = \frac{C_{\text{total}}}{S_{\text{total}}}$.
   - Cost basis of sold shares: $C_{\text{sold}} = S_{\text{sell}} \times \bar{P}$.
   - Gross proceeds: $V_{\text{sell}} = S_{\text{sell}} \times P_{\text{sell}}$.
   - Net proceeds (with fees): $V_{\text{sell, net}} = V_{\text{sell}} \times (1 - r_{\text{sell}} - r_{\text{tax}})$.
   - Realized P/L from this sell:
     $$\text{Realized P/L (no fee)} = V_{\text{sell}} - C_{\text{sold}}$$
     $$\text{Realized P/L (with fee)} = V_{\text{sell, net}} - C_{\text{sold, fee}}$$
   - Remaining shares: $S_{\text{total}} \leftarrow S_{\text{total}} - S_{\text{sell}}$.
   - Remaining cost basis: $C_{\text{total}} \leftarrow C_{\text{total}} - C_{\text{sold}}$ (thus $\bar{P}$ is unchanged by a partial sell).

### 2.4 Default Iranian Broker Fee Rates (Editable in Settings)
- **Buy Commission (`buyFeePct`)**: Default `0.3712%` (`0.003712`)
- **Sell Commission (`sellFeePct`)**: Default `0.38%` (`0.003800`)
- **Sell Transfer Tax (`sellTaxPct`)**: Default `0.50%` (`0.005000`) — Total sell exit rate = `0.88%`.

### 2.5 Mandatory Acceptance Test Verification (`فباهنر`)
1. **Step 1**: Invest `10,000,000` Toman at `1,503` Toman:
   - $\text{Shares} = \lfloor 10,000,000 / 1,503 \rfloor = 6,653$
   - $\text{Cost} = 6,653 \times 1,503 = 9,999,459\text{ Toman}$
   - $\text{Leftover Cash} = 10,000,000 - 9,999,459 = 541\text{ Toman}$
   - At current price `1,468` Toman: $\text{Value} = 6,653 \times 1,468 = 9,766,604\text{ Toman}$
   - $\text{Unrealized P/L} = 9,766,604 - 9,999,459 = -232,855\text{ Toman } (-2.33\%)$
2. **Step 2**: Second buy of `1,000` shares at `1,400` Toman:
   - $\text{Shares} = 7,653$, $\text{Total Cost} = 11,399,459\text{ Toman}$, $\text{Weighted Avg Cost} = 1,489.54\text{ Toman}$
3. **Step 3**: Sell `2,000` shares at `1,600` Toman:
   - $\text{Remaining Shares} = 5,653$, $\text{Realized P/L (without fees)} = +220,917.55\text{ Toman}$

These figures are asserted end-to-end in `backend/tests/test_api.py` (API) and
`backend/tests/test_calculator.py` (pure math).

---

## 3. Configuration

Configuration now lives with the backend (see `.env.example` in the repository root):
`DATABASE_URL`, `JWT_SECRET`, `ANTHROPIC_API_KEY`, `CORS_ORIGINS`, snapshot schedule and
seed flags.

The frontend only needs one optional variable when the API is not on
`http://127.0.0.1:8000` during `npm run dev` / `npm run preview`:

```env
# frontend/.env.local
VITE_PROXY_TARGET=http://127.0.0.1:8000
```

Production builds never embed an API host: every request is a relative `/api/...` URL.

---

## 4. Local Development & Running Tests

```bash
# 1) Backend (from the repository root)
python -m alembic -c backend/alembic.ini upgrade head     # once
python -m uvicorn backend.app.main:app --reload --port 8000

# 2) Frontend (this folder)
npm install
npm run dev          # http://localhost:5173, proxies /api -> 127.0.0.1:8000
```

Other scripts:

| Command | What it does |
| --- | --- |
| `npm run build` | Type-check (`tsc --noEmit`) then emit `dist/` |
| `npm run preview` | Serve the production build on `:4173` with the same `/api` proxy |
| `npm run typecheck` | TypeScript only |
| `npm run lint` | ESLint (flat config, typescript-eslint + react-hooks) |
| `python -m pytest backend/tests -q` | Full backend suite (SQLite, no server needed) |

Demo account credentials (auto-seeded by the backend):
- **Email**: `demo@bazar.ir` (or username `demo`)
- **Password**: `Demo1234!`

---

## 5. Production Deployment (Docker Compose, host nginx & Let's Encrypt)

`docker compose up -d --build` starts three containers: PostgreSQL, FastAPI
(`backend:8000`, migrations applied on start) and this frontend as a static nginx image.
The frontend is published on `127.0.0.1:8080` only; `nginx/nginx.conf` serves the SPA
and proxies `/api/` to `backend:8000` over the Compose network, so the browser sees a
single origin and the auth cookies stay first-party.

A host-level nginx then terminates TLS and forwards to `127.0.0.1:8080`, which keeps
ports 80/443 free for certbot:

```bash
cp .env.example .env                     # POSTGRES_PASSWORD, JWT_SECRET, COOKIE_SECURE=1
docker compose up -d --build

sudo cp deploy/nginx/portfolio.conf /etc/nginx/sites-available/portfolio.conf
sudo ln -s /etc/nginx/sites-available/portfolio.conf /etc/nginx/sites-enabled/
sudo nano /etc/nginx/sites-available/portfolio.conf   # server_name
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d portfolio.example.com         # adds :443 + HTTP->HTTPS redirect
```

The complete runbook — verification, renewals, updates/rollback, backups, security
checklist and troubleshooting — is [`deploy/README.md`](../deploy/README.md).

---

## 6. How to Add Another Price Provider

1. Open `backend/app/providers/price_provider.py`.
2. Implement the `PriceProvider` interface (`fetch_quote(ins_code, ticker, schedule)` and
   `search_symbols(query)`), returning `MarketQuoteResult` / `SymbolSearchResult` values.
3. If the upstream API returns prices in Rial, call `rial_to_toman(raw_rial)` inside your
   provider normalization so the rest of the application receives Toman consistently.
4. Export your provider as `default_price_provider`, or wire a fallback chain of providers.
