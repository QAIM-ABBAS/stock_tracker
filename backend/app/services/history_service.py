"""Per-symbol price history for the stock detail chart.

Historical closes are cached in ``symbol_daily_prices`` (one row per trading day)
so a chart opens instantly on repeat visits and keeps working while TSETMC is
unreachable. The cache is filled on demand — only symbols the user actually
opens cost a round-trip, never the whole 5,000-instrument catalog.

If no daily close is known yet (cold cache + provider down), the series falls
back to the user's own snapshots and transaction log so the chart is never
blank while the app is still collecting history.
"""

from __future__ import annotations

import logging
import threading
import time
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from typing import Any, Optional

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..models import Snapshot, Symbol, SymbolDailyPrice, Transaction
from ..providers.price_provider import default_price_provider
from ..utils.jalali import TEHRAN, format_jalali_date

UTC = timezone.utc
ZERO = Decimal("0")

logger = logging.getLogger(__name__)

# range key -> (calendar days shown, trading days requested from TSETMC)
RANGE_SPECS: dict[str, tuple[int, int]] = {
    "1m": (30, 40),
    "3m": (90, 80),
    "6m": (180, 150),
    "1y": (365, 300),
}
DEFAULT_RANGE = "3m"

# Re-ask TSETMC at most this often per symbol, so flipping between ranges does
# not hammer the CDN. Failed attempts back off for a shorter window.
FETCH_TTL_SECONDS = 30 * 60
FAILED_TTL_SECONDS = 5 * 60

_lock = threading.Lock()
_last_attempt: dict[str, tuple[float, bool]] = {}


def _today_tehran() -> date:
    return datetime.now(UTC).astimezone(TEHRAN).date()


def _iso(value: datetime) -> str:
    aware = value if value.tzinfo is not None else value.replace(tzinfo=UTC)
    return aware.astimezone(UTC).isoformat().replace("+00:00", "Z")


def _tehran_date(value: datetime) -> str:
    """Market days are Tehran days, so markers are bucketed the same way."""
    aware = value if value.tzinfo is not None else value.replace(tzinfo=UTC)
    return aware.astimezone(TEHRAN).date().isoformat()


def _num(value: Any) -> float:
    """Decimal/str -> float with the noise of binary floats kept out of JSON."""
    try:
        return float(Decimal(str(value)).quantize(Decimal("0.01")))
    except Exception:  # noqa: BLE001 - never let a bad row break the chart
        return 0.0


def _point(
    price_date: str,
    price_toman: Any,
    source: str,
    volume: Any = None,
) -> dict[str, Any]:
    return {
        "date": price_date,
        "jalaliDateFa": format_jalali_date(price_date, "fa"),
        "jalaliDateEn": format_jalali_date(price_date, "en"),
        "priceToman": _num(price_toman),
        "volume": None if volume is None else int(Decimal(str(volume))),
        "source": source,
        "buyMarkerPrice": None,
        "buyShares": None,
        "sellMarkerPrice": None,
        "sellShares": None,
    }


def _load_cached(db: Session, symbol_id: str) -> list[SymbolDailyPrice]:
    stmt = (
        select(SymbolDailyPrice)
        .where(SymbolDailyPrice.symbol_id == symbol_id)
        .order_by(SymbolDailyPrice.price_date.asc())
    )
    return list(db.execute(stmt).scalars().all())


def _should_refresh(
    symbol_id: str, cached: list[SymbolDailyPrice], start_date: date
) -> bool:
    now = time.monotonic()
    with _lock:
        last = _last_attempt.get(symbol_id)
    if last is not None:
        ttl = FETCH_TTL_SECONDS if last[1] else FAILED_TTL_SECONDS
        if now - last[0] < ttl:
            return False

    if not cached:
        return True
    # Today's close is missing -> prices moved since the cache was written.
    if cached[-1].price_date < _today_tehran().isoformat():
        return True
    # The cache does not reach back far enough for the requested range.
    return cached[0].price_date > start_date.isoformat()


def _refresh_cache(db: Session, symbol: Symbol, trading_days: int) -> bool:
    try:
        fetched = default_price_provider.fetch_daily_history(
            symbol.tsetmc_ins_code, trading_days
        )
    except Exception:  # noqa: BLE001 - cache stays as it was
        logger.exception("Daily history refresh failed for %s", symbol.ticker)
        fetched = []

    with _lock:
        _last_attempt[symbol.id] = (time.monotonic(), bool(fetched))
    if not fetched:
        return False

    existing = {
        row.price_date: row for row in _load_cached(db, symbol.id)
    }
    for point in fetched:
        iso = point.price_date.isoformat()
        row = existing.get(iso)
        if row is None:
            db.add(
                SymbolDailyPrice(
                    symbol_id=symbol.id,
                    price_date=iso,
                    close_price_toman=point.close_price_toman,
                    volume=point.volume,
                    source="tsetmc_daily",
                )
            )
        else:
            row.close_price_toman = point.close_price_toman
            row.volume = point.volume
    try:
        db.commit()
    except IntegrityError:
        # Another request cached the same symbol between our read and write.
        # Keep its rows; the caller re-reads right after this returns.
        db.rollback()
        logger.debug("Concurrent history cache write for %s; keeping winner", symbol.ticker)
    return True


def _snapshot_points(
    db: Session, user_id: str, symbol_id: str, start_iso: str
) -> list[dict[str, Any]]:
    """Fallback series built from the app's own daily snapshots."""
    stmt = (
        select(Snapshot)
        .where(Snapshot.user_id == user_id, Snapshot.symbol_id == symbol_id)
        .order_by(Snapshot.snapshot_date.asc())
    )
    return [
        _point(snap.snapshot_date, snap.price_toman, "snapshot")
        for snap in db.execute(stmt).scalars().all()
        if snap.snapshot_date >= start_iso
    ]


def _attach_markers(
    db: Session, user_id: str, symbol_id: str, start_iso: str, points: dict[str, dict]
) -> None:
    """Overlays this user's buys/sells on the series, one marker per day."""
    stmt = (
        select(Transaction)
        .where(Transaction.user_id == user_id, Transaction.symbol_id == symbol_id)
        .order_by(Transaction.date.asc())
    )
    for tx in db.execute(stmt).scalars().all():
        tx_date = _tehran_date(tx.date)
        if tx_date < start_iso:
            continue
        point = points.get(tx_date) or _point(
            tx_date, tx.price_toman, "transaction_log"
        )
        if tx.type == "buy":
            point["buyMarkerPrice"] = _num(tx.price_toman)
            point["buyShares"] = (point["buyShares"] or 0) + _num(tx.shares)
        else:
            point["sellMarkerPrice"] = _num(tx.price_toman)
            point["sellShares"] = (point["sellShares"] or 0) + _num(tx.shares)
        points[tx_date] = point


def _summary(points: list[dict[str, Any]]) -> Optional[dict[str, Any]]:
    if not points:
        return None

    first = points[0]
    last = points[-1]
    first_price = Decimal(str(first["priceToman"]))
    last_price = Decimal(str(last["priceToman"]))
    change = last_price - first_price
    change_pct = (change / first_price * 100) if first_price > ZERO else ZERO

    high = max(points, key=lambda p: p["priceToman"])
    low = min(points, key=lambda p: p["priceToman"])

    return {
        "startDate": first["date"],
        "endDate": last["date"],
        "firstPriceToman": first["priceToman"],
        "lastPriceToman": last["priceToman"],
        "changeToman": _num(change),
        "changePct": _num(change_pct),
        "highToman": high["priceToman"],
        "highDate": high["date"],
        "lowToman": low["priceToman"],
        "lowDate": low["date"],
        "tradingDays": len(points),
    }


def build_symbol_history(
    db: Session,
    user_id: str,
    symbol: Symbol,
    range_key: str = DEFAULT_RANGE,
) -> dict[str, Any]:
    """Price series + period summary for one symbol, for one of ``RANGE_SPECS``.

    The response is chart data, so prices are JSON numbers; the UI formats them
    with the same helpers it uses for every other chart.
    """
    calendar_days, trading_days = RANGE_SPECS[range_key]
    today = _today_tehran()
    start_date = today - timedelta(days=calendar_days)
    start_iso = start_date.isoformat()

    cached = _load_cached(db, symbol.id)
    if _should_refresh(symbol.id, cached, start_date):
        _refresh_cache(db, symbol, trading_days)
        cached = _load_cached(db, symbol.id)

    source = "tsetmc_daily"
    points = {
        row.price_date: _point(
            row.price_date, row.close_price_toman, row.source, volume=row.volume
        )
        for row in cached
        if row.price_date >= start_iso
    }

    if not points:
        source = "snapshot_fallback"
        points = {
            point["date"]: point
            for point in _snapshot_points(db, user_id, symbol.id, start_iso)
        }

    # End the line at the price the header shows, unless today's close already
    # came from TSETMC. Done before the markers so a buy/sell today lands on it.
    today_iso = today.isoformat()
    last_date = max(points) if points else None
    if (
        last_date is not None
        and last_date < today_iso
        and Decimal(str(symbol.last_trade_price_toman)) > ZERO
    ):
        points[today_iso] = _point(
            today_iso, symbol.last_trade_price_toman, "tsetmc_session"
        )

    _attach_markers(db, user_id, symbol.id, start_iso, points)

    series = [points[key] for key in sorted(points)]
    if not series:
        source = "unavailable"

    return {
        "symbolId": symbol.id,
        "ticker": symbol.ticker,
        "range": range_key,
        "source": source,
        "points": series,
        "summary": _summary(series),
        "generatedAt": _iso(datetime.now(UTC)),
    }
