"""First-run population of the ``symbols`` table from TSETMC.

The ``symbols`` table is the local search index behind ``GET /api/symbols`` and
the portfolio's ``symbolsCatalog``. On a fresh database it is empty, so the app
pulls the full TSETMC market watch once on startup and bulk-inserts every
instrument. Later starts see existing rows and skip the network call.
"""

from __future__ import annotations

import logging
from decimal import Decimal
from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import settings
from ..db import session_scope
from ..models import Symbol
from ..providers.price_provider import PriceProvider, SymbolListResult, default_price_provider

logger = logging.getLogger(__name__)


def _symbol_row(row: SymbolListResult) -> Symbol:
    return Symbol(
        ticker=row.ticker,
        name_fa=row.name_fa,
        name_en=row.name_en,
        tsetmc_ins_code=row.tsetmc_ins_code,
        sector_fa=row.sector_fa,
        sector_en=row.sector_en,
        last_trade_price_toman=row.last_trade_price_toman,
        close_price_toman=row.close_price_toman,
        prev_close_toman=row.prev_close_toman,
        daily_change_pct=row.daily_change_pct.quantize(Decimal("0.01")),
        volume=row.volume.to_integral_value(),
        trade_value_toman=row.trade_value_toman.to_integral_value(),
        high_toman=row.high_toman,
        low_toman=row.low_toman,
        price_source=row.source,
        price_updated_at=row.fetched_at,
    )


def symbols_table_is_empty(db: Session) -> bool:
    return db.execute(select(Symbol.id).limit(1)).scalars().first() is None


def seed_symbols(db: Session, provider: Optional[PriceProvider] = None) -> dict[str, int]:
    """Fetches the full TSETMC instrument list and inserts the missing tickers."""
    provider = provider or default_price_provider
    rows = provider.fetch_all_symbols()

    existing = {t.lower() for t in db.execute(select(Symbol.ticker)).scalars().all()}
    new_symbols: list[Symbol] = []
    for row in rows:
        key = row.ticker.lower()
        if not key or key in existing:
            continue
        existing.add(key)
        new_symbols.append(_symbol_row(row))

    if new_symbols:
        db.add_all(new_symbols)
        db.commit()

    return {"fetched": len(rows), "inserted": len(new_symbols)}


def ensure_symbols_seeded(provider: Optional[PriceProvider] = None) -> dict[str, int]:
    """Seeds the symbols table only when it is empty (first run)."""
    with session_scope() as db:
        if not symbols_table_is_empty(db):
            return {"fetched": 0, "inserted": 0}
        result = seed_symbols(db, provider)
    if result["fetched"] == 0:
        logger.warning("First-run symbol import returned no instruments; will retry next start")
    else:
        logger.info(
            "First-run symbol import: fetched %s instruments, inserted %s",
            result["fetched"],
            result["inserted"],
        )
    return result


def seed_symbols_on_startup() -> None:
    """Startup hook: best-effort seeding so a TSETMC outage never blocks boot."""
    if not settings.seed_symbols:
        return
    try:
        ensure_symbols_seeded()
    except Exception as exc:  # noqa: BLE001 - never block application startup
        logger.warning("Skipping first-run symbol import: %s", exc)
