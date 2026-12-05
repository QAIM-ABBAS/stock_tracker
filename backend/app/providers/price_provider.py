"""PriceProvider interface and TSETMC public API implementation.

Port of ``frontend/src/lib/providers/price-provider.ts``. Divides Rial by 10 to Toman
in exactly one place via :func:`rial_to_toman`.
"""

from __future__ import annotations

import json
import logging
import threading
import time
import urllib.parse
import urllib.request
from abc import ABC, abstractmethod
from dataclasses import dataclass
from datetime import datetime, timezone
from decimal import Decimal
from typing import Dict, List, Optional

from ..services.calculator import rial_to_toman
from ..utils.jalali import TEHRAN

ZERO = Decimal("0")

logger = logging.getLogger(__name__)

# JavaScript getDay(): Sunday=0 ... Saturday=6
_WEEKDAY_MAP = {
    "Sun": 0,
    "Mon": 1,
    "Tue": 2,
    "Wed": 3,
    "Thu": 4,
    "Fri": 5,
    "Sat": 6,
}


@dataclass(frozen=True)
class MarketScheduleConfig:
    market_days: str = "6,0,1,2,3"
    market_open_time: str = "09:00"
    market_close_time: str = "12:30"


@dataclass(frozen=True)
class MarketStatusInfo:
    is_open: bool
    tehran_time_str: str
    tehran_day_of_week: int
    status_label_key: str


@dataclass(frozen=True)
class MarketQuoteResult:
    tsetmc_ins_code: str
    ticker: str
    last_trade_price_toman: Decimal
    close_price_toman: Decimal
    prev_close_toman: Decimal
    daily_change_pct: Decimal
    volume: Decimal
    trade_value_toman: Decimal
    high_toman: Decimal
    low_toman: Decimal
    source: str  # "tsetmc_live" | "tsetmc_session"
    fetched_at: datetime


@dataclass(frozen=True)
class SymbolSearchResult:
    ticker: str
    name_fa: str
    tsetmc_ins_code: str
    sector_fa: str = "بورس تهران"


def get_tehran_market_status(
    schedule: Optional[MarketScheduleConfig] = None,
    now: Optional[datetime] = None,
) -> MarketStatusInfo:
    """Checks whether TSETMC is inside the configured trading window (Asia/Tehran)."""
    schedule = schedule or MarketScheduleConfig()
    now = now or datetime.now(timezone.utc)
    local = now.astimezone(TEHRAN)

    tehran_day_of_week = (local.weekday() + 1) % 7  # Python Mon=0 -> JS Mon=1
    tehran_time_str = local.strftime("%H:%M")

    active_days = []
    for piece in schedule.market_days.split(","):
        try:
            active_days.append(int(piece.strip()))
        except ValueError:
            continue

    is_trading_day = tehran_day_of_week in active_days
    is_within_hours = (
        schedule.market_open_time <= tehran_time_str <= schedule.market_close_time
    )
    is_open = is_trading_day and is_within_hours

    return MarketStatusInfo(
        is_open=is_open,
        tehran_time_str=tehran_time_str,
        tehran_day_of_week=tehran_day_of_week,
        status_label_key="marketOpen" if is_open else "marketClosedLastSession",
    )


class PriceProvider(ABC):
    """Abstract base interface for market price providers."""

    provider_name: str = "abstract"

    @abstractmethod
    def fetch_quote(
        self,
        ins_code: str,
        ticker: str,
        schedule: Optional[MarketScheduleConfig] = None,
    ) -> Optional[MarketQuoteResult]:
        raise NotImplementedError

    @abstractmethod
    def search_symbols(self, query: str) -> List[SymbolSearchResult]:
        raise NotImplementedError


class TsetmcPriceProvider(PriceProvider):
    """TSETMC public CDN implementation with in-process TTL cache and one retry."""

    provider_name = "TSETMC"
    BASE_URL = "https://cdn.tsetmc.com/api"

    def __init__(self, timeout_s: float = 2.5, max_retries: int = 1) -> None:
        self.timeout_s = timeout_s
        self.max_retries = max_retries
        self._cache: Dict[str, tuple[MarketQuoteResult, float]] = {}
        self._lock = threading.Lock()

    # ------------------------------------------------------------------ helpers
    def _fetch_json(self, url: str) -> dict:
        last_error: Optional[Exception] = None
        for attempt in range(self.max_retries + 1):
            request = urllib.request.Request(
                url,
                headers={
                    "Accept": "application/json",
                    "User-Agent": "Mozilla/5.0 PortfolioTracker/1.0",
                },
            )
            try:
                with urllib.request.urlopen(request, timeout=self.timeout_s) as response:
                    if 200 <= response.status < 300:
                        return json.loads(response.read().decode("utf-8"))
                    last_error = RuntimeError(f"HTTP {response.status}")
            except Exception as exc:  # noqa: BLE001 - provider failures are non-fatal
                last_error = exc
            if attempt < self.max_retries:
                time.sleep(0.25 * (2 ** attempt))
        raise last_error or RuntimeError("Unknown provider error")

    # ------------------------------------------------------------------- public
    def fetch_quote(
        self,
        ins_code: str,
        ticker: str,
        schedule: Optional[MarketScheduleConfig] = None,
    ) -> Optional[MarketQuoteResult]:
        now_ms = time.time() * 1000
        with self._lock:
            cached = self._cache.get(ins_code)
        if cached and cached[1] > now_ms:
            return cached[0]

        market_status = get_tehran_market_status(schedule)
        ttl_ms = 45_000 if market_status.is_open else 300_000

        try:
            url = f"{self.BASE_URL}/ClosingPrice/GetClosingPriceInfo/{ins_code}"
            data = self._fetch_json(url)
            info = data.get("closingPriceInfo") or {}
            if not info or (not info.get("pDrCotVal") and not info.get("pClosing")):
                return None

            last_toman = rial_to_toman(info.get("pDrCotVal") or info.get("pClosing") or 0)
            close_toman = rial_to_toman(info.get("pClosing") or info.get("pDrCotVal") or 0)
            prev_toman = rial_to_toman(
                info.get("priceYesterday") or info.get("pClosing") or 0
            )
            high_toman = rial_to_toman(info.get("priceMax") or info.get("pDrCotVal") or 0)
            low_toman = rial_to_toman(info.get("priceMin") or info.get("pDrCotVal") or 0)
            trade_value_toman = rial_to_toman(info.get("qTotCap") or 0)
            volume = Decimal(str(info.get("qTotTran5J") or 0))

            change_pct = (
                ((last_toman - prev_toman) / prev_toman) * Decimal("100")
                if prev_toman > ZERO
                else ZERO
            )

            quote = MarketQuoteResult(
                tsetmc_ins_code=ins_code,
                ticker=ticker,
                last_trade_price_toman=last_toman,
                close_price_toman=close_toman,
                prev_close_toman=prev_toman,
                daily_change_pct=change_pct,
                volume=volume,
                trade_value_toman=trade_value_toman,
                high_toman=high_toman,
                low_toman=low_toman,
                source="tsetmc_live" if market_status.is_open else "tsetmc_session",
                fetched_at=datetime.now(timezone.utc),
            )
            with self._lock:
                self._cache[ins_code] = (quote, now_ms + ttl_ms)
            return quote
        except Exception as exc:  # noqa: BLE001 - provider failures are non-fatal
            # Graceful failure: the caller keeps the last DB session quote. Log it,
            # otherwise a wrong/unregistered insCode silently freezes the price.
            logger.warning(
                "TSETMC quote fetch failed for %s (insCode %s): %s", ticker, ins_code, exc
            )
            return None

    def search_symbols(self, query: str) -> List[SymbolSearchResult]:
        trimmed = (query or "").strip()
        if not trimmed:
            return []
        try:
            url = f"{self.BASE_URL}/Instrument/GetInstrumentSearch/{urllib.parse.quote(trimmed)}"
            data = self._fetch_json(url)
            listing = data.get("instrumentSearch") or []
            if not isinstance(listing, list):
                return []
            return [
                SymbolSearchResult(
                    ticker=str(item.get("lVal18AFC") or ""),
                    name_fa=str(item.get("lVal30") or ""),
                    tsetmc_ins_code=str(item.get("insCode") or ""),
                    sector_fa=str(item.get("lSecVal") or "بورس تهران"),
                )
                for item in listing[:15]
            ]
        except Exception:
            return []


default_price_provider: PriceProvider = TsetmcPriceProvider()
