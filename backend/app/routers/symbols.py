"""Symbol search: /api/symbols."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..deps import require_user
from ..models import Symbol, User
from ..providers.price_provider import default_price_provider
from ..services.seed import ensure_seeded
from ..utils.format import dec_str

router = APIRouter(prefix="/api/symbols", tags=["symbols"])


def _symbol_payload(symbol: Symbol) -> dict[str, Any]:
    return {
        "id": symbol.id,
        "ticker": symbol.ticker,
        "nameFa": symbol.name_fa,
        "nameEn": symbol.name_en,
        "sectorFa": symbol.sector_fa,
        "sectorEn": symbol.sector_en,
        "tsetmcInsCode": symbol.tsetmc_ins_code,
        "lastTradePriceToman": dec_str(symbol.last_trade_price_toman),
        "closePriceToman": dec_str(symbol.close_price_toman),
        "prevCloseToman": dec_str(symbol.prev_close_toman),
        "dailyChangePct": dec_str(symbol.daily_change_pct),
        "volume": dec_str(symbol.volume),
        "tradeValueToman": dec_str(symbol.trade_value_toman),
        "highToman": dec_str(symbol.high_toman),
        "lowToman": dec_str(symbol.low_toman),
        "priceSource": symbol.price_source,
    }


@router.get("")
def search_symbols(
    request: Request,
    q: str = "",
    db: Session = Depends(get_db),
    user: User = Depends(require_user),
):
    ensure_seeded()
    query = (q or "").strip().lower()

    all_symbols = db.execute(select(Symbol)).scalars().all()
    if not query:
        return {"symbols": [_symbol_payload(sym) for sym in all_symbols]}

    filtered = [
        sym
        for sym in all_symbols
        if query in sym.ticker.lower()
        or query in sym.name_fa.lower()
        or query in sym.name_en.lower()
    ]
    if filtered:
        return {"symbols": [_symbol_payload(sym) for sym in filtered]}

    # Fall back to the live TSETMC instrument search and cache new symbols locally.
    remote_results = default_price_provider.search_symbols(query)
    for remote in remote_results:
        if not remote.ticker or not remote.tsetmc_ins_code:
            continue
        quote = default_price_provider.fetch_quote(remote.tsetmc_ins_code, remote.ticker)
        price = quote.last_trade_price_toman if quote else "1000"
        db.add(
            Symbol(
                ticker=remote.ticker,
                name_fa=remote.name_fa or remote.ticker,
                name_en=remote.ticker,
                tsetmc_ins_code=remote.tsetmc_ins_code,
                sector_fa=remote.sector_fa or "بورس تهران",
                sector_en="Tehran Stock Exchange",
                last_trade_price_toman=price,
                close_price_toman=price,
                prev_close_toman=price,
            )
        )
    db.commit()

    updated = db.execute(select(Symbol)).scalars().all()
    return {
        "symbols": [
            _symbol_payload(sym)
            for sym in updated
            if query in sym.ticker.lower() or query in sym.name_fa.lower()
        ]
    }
