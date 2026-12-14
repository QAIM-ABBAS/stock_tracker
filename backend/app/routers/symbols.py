"""Symbol search: /api/symbols."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy import case, or_, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..deps import error, require_user
from ..models import Symbol, User
from ..providers.price_provider import default_price_provider
from ..services.history_service import DEFAULT_RANGE, RANGE_SPECS, build_symbol_history
from ..utils.format import dec_str

router = APIRouter(prefix="/api/symbols", tags=["symbols"])

# Search only runs once the user has typed enough to be meaningful, and never
# returns more rows than a dropdown can usefully show.
MIN_QUERY_LENGTH = 2
MAX_QUERY_LENGTH = 80
SEARCH_LIMIT = 20

_LIKE_ESCAPE = "\\"


def _symbol_payload(symbol: Symbol) -> dict[str, Any]:
    """Only the columns the symbol picker actually renders."""
    return {
        "id": symbol.id,
        "ticker": symbol.ticker,
        "nameFa": symbol.name_fa,
        "nameEn": symbol.name_en,
        "sectorFa": symbol.sector_fa,
        "lastTradePriceToman": dec_str(symbol.last_trade_price_toman),
    }


def _escape_like(value: str) -> str:
    """Neutralise LIKE wildcards so user input matches literally."""
    return (
        value.replace(_LIKE_ESCAPE, _LIKE_ESCAPE * 2)
        .replace("%", _LIKE_ESCAPE + "%")
        .replace("_", _LIKE_ESCAPE + "_")
    )


def _search_local(db: Session, query: str) -> list[Symbol]:
    """Parameterised, column-scoped, limited search over the local index."""
    escaped = _escape_like(query)
    contains = f"%{escaped}%"
    starts_with = f"{escaped}%"

    # Ticker matches are the most specific, then names; prefix matches rank
    # above matches found in the middle of a value.
    rank = case(
        (Symbol.ticker.ilike(starts_with, escape=_LIKE_ESCAPE), 0),
        (Symbol.name_fa.ilike(starts_with, escape=_LIKE_ESCAPE), 1),
        (Symbol.name_en.ilike(starts_with, escape=_LIKE_ESCAPE), 2),
        else_=3,
    )

    stmt = (
        select(Symbol)
        .where(
            or_(
                Symbol.ticker.ilike(contains, escape=_LIKE_ESCAPE),
                Symbol.name_fa.ilike(contains, escape=_LIKE_ESCAPE),
                Symbol.name_en.ilike(contains, escape=_LIKE_ESCAPE),
            )
        )
        .order_by(rank, Symbol.ticker)
        .limit(SEARCH_LIMIT)
    )
    return list(db.execute(stmt).scalars().all())


def _cache_remote_matches(db: Session, query: str) -> None:
    """Pull matches from TSETMC and cache the new tickers locally."""
    remote_results = default_price_provider.search_symbols(query)
    if not remote_results:
        return

    existing_tickers = {
        s.lower() for s in db.execute(select(Symbol.ticker)).scalars().all()
    }
    seen_tickers: set[str] = set()
    new_symbols = []
    for remote in remote_results[:SEARCH_LIMIT]:
        if not remote.ticker or not remote.tsetmc_ins_code:
            continue
        key = remote.ticker.lower()
        if key in seen_tickers or key in existing_tickers:
            continue
        seen_tickers.add(key)
        quote = default_price_provider.fetch_quote(remote.tsetmc_ins_code, remote.ticker)
        price = quote.last_trade_price_toman if quote else "1000"
        new_symbols.append(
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

    if new_symbols:
        db.add_all(new_symbols)
        db.commit()


@router.get("")
def search_symbols(
    request: Request,
    q: str = "",
    force: bool = False,
    db: Session = Depends(get_db),
    user: User = Depends(require_user),
):
    query = (q or "").strip()
    if len(query) < MIN_QUERY_LENGTH:
        return {"symbols": []}
    query = query[:MAX_QUERY_LENGTH]

    if not force:
        matches = _search_local(db, query)
        if matches:
            return {"symbols": [_symbol_payload(sym) for sym in matches]}

    # Local miss (or an explicit refresh): ask TSETMC, cache what is new, then
    # run the same limited query so the response shape stays consistent.
    _cache_remote_matches(db, query)
    return {"symbols": [_symbol_payload(sym) for sym in _search_local(db, query)]}


@router.get("/{symbol_id}/history")
def symbol_price_history(
    symbol_id: str,
    range_key: str = Query(DEFAULT_RANGE, alias="range"),
    db: Session = Depends(get_db),
    user: User = Depends(require_user),
):
    """Daily closes for one symbol over 1m / 3m / 6m / 1y, cached per trading day.

    Fetched on demand (never for the whole catalog) and reused across ranges.
    """
    normalized = (range_key or DEFAULT_RANGE).strip().lower()
    if normalized not in RANGE_SPECS:
        return error(
            400,
            "بازه زمانی نامعتبر است. / Invalid range. Use one of: 1m, 3m, 6m, 1y.",
        )

    symbol = db.get(Symbol, symbol_id)
    if symbol is None:
        return error(404, "نماد یافت نشد. / Symbol not found.")

    return build_symbol_history(db, user.id, symbol, normalized)
