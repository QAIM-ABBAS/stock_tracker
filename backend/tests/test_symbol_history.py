"""Tests for ``GET /api/symbols/{id}/history`` — the stock detail chart series.

The provider is always stubbed: these tests assert the caching, range slicing,
fallback and marker behaviour without any network access.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy import select

from backend.app.models import Broker, Snapshot, Symbol, SymbolDailyPrice, Transaction, User
from backend.app.providers.price_provider import (
    DailyPricePoint,
    TsetmcPriceProvider,
    default_price_provider,
)
from backend.app.utils.jalali import TEHRAN

UTC = timezone.utc


def _today():
    return datetime.now(UTC).astimezone(TEHRAN).date()


def _register(client) -> str:
    client.post(
        "/api/auth",
        json={
            "action": "register",
            "email": "history@example.com",
            "username": "historyuser",
            "fullName": "History User",
            "password": "password123",
        },
    )
    session = client.session_factory()
    try:
        return session.execute(
            select(User.id).where(User.email == "history@example.com")
        ).scalar_one()
    finally:
        session.close()


def _add_symbol(session_factory, ticker: str = "فولاد", price: str = "1500") -> str:
    session = session_factory()
    try:
        symbol = Symbol(
            ticker=ticker,
            name_fa="فولاد",
            name_en="Foulad",
            tsetmc_ins_code="46348559193224090",
            sector_fa="فلزات",
            sector_en="Metals",
            last_trade_price_toman=Decimal(price),
            close_price_toman=Decimal(price),
            prev_close_toman=Decimal(price),
        )
        session.add(symbol)
        session.commit()
        session.refresh(symbol)
        return symbol.id
    finally:
        session.close()


def _seed_daily(
    session_factory, symbol_id: str, days: int = 45, first: float = 1000.0, step: float = 10.0
) -> None:
    """One row per calendar day ending today (enough for a 1m window)."""
    session = session_factory()
    try:
        today = _today()
        for offset in range(days - 1, -1, -1):
            price = first + step * (days - 1 - offset)
            session.add(
                SymbolDailyPrice(
                    symbol_id=symbol_id,
                    price_date=(today - timedelta(days=offset)).isoformat(),
                    close_price_toman=Decimal(str(price)),
                    volume=Decimal("1000"),
                )
            )
        session.commit()
    finally:
        session.close()


def _stub_provider(monkeypatch, points=None):
    calls: list[tuple[str, int]] = []

    def fake_fetch(ins_code: str, days: int = 300):
        calls.append((ins_code, days))
        return list(points or [])

    monkeypatch.setattr(default_price_provider, "fetch_daily_history", fake_fetch)
    return calls


def test_history_serves_cached_days_without_calling_provider(client, monkeypatch) -> None:
    _register(client)
    symbol_id = _add_symbol(client.session_factory)
    _seed_daily(client.session_factory, symbol_id, days=45)
    calls = _stub_provider(monkeypatch)

    res = client.get(f"/api/symbols/{symbol_id}/history", params={"range": "1m"})
    assert res.status_code == 200, res.json()

    body = res.json()
    assert body["range"] == "1m"
    assert body["source"] == "tsetmc_daily"
    assert calls == []  # served entirely from symbol_daily_prices

    window_start = (_today() - timedelta(days=30)).isoformat()
    assert body["points"]
    assert all(point["date"] >= window_start for point in body["points"])
    assert all(point["jalaliDateFa"] for point in body["points"])

    summary = body["summary"]
    assert summary["startDate"] >= window_start
    assert summary["lastPriceToman"] > summary["firstPriceToman"]
    assert summary["changePct"] > 0
    assert summary["tradingDays"] == len(body["points"])


def test_history_fetches_and_caches_on_cold_start(client, monkeypatch) -> None:
    _register(client)
    symbol_id = _add_symbol(client.session_factory)

    today = _today()
    fetched = [
        DailyPricePoint(
            price_date=today - timedelta(days=offset),
            close_price_toman=Decimal(str(2000 - offset * 5)),
            volume=Decimal("700"),
        )
        for offset in range(20)
    ]
    calls = _stub_provider(monkeypatch, fetched)

    res = client.get(f"/api/symbols/{symbol_id}/history", params={"range": "3m"})
    assert res.status_code == 200, res.json()
    body = res.json()

    assert calls and calls[0][1] == 80  # 3m asks TSETMC for 80 trading days
    assert body["source"] == "tsetmc_daily"
    assert len(body["points"]) == 20
    assert body["points"][0]["date"] == (today - timedelta(days=19)).isoformat()
    assert body["points"][-1]["priceToman"] == 2000.0

    session = client.session_factory()
    try:
        cached = session.execute(select(SymbolDailyPrice)).scalars().all()
        assert len(cached) == 20
    finally:
        session.close()


def test_history_falls_back_to_snapshots(client, monkeypatch) -> None:
    user_id = _register(client)
    symbol_id = _add_symbol(client.session_factory)
    _stub_provider(monkeypatch)  # provider down / no rows

    session = client.session_factory()
    try:
        for days_ago, price in ((5, "1100"), (0, "1250")):
            session.add(
                Snapshot(
                    user_id=user_id,
                    symbol_id=symbol_id,
                    snapshot_date=(_today() - timedelta(days=days_ago)).isoformat(),
                    shares=Decimal("100"),
                    avg_cost_toman=Decimal("1000"),
                    total_cost_toman=Decimal("100000"),
                    price_toman=Decimal(price),
                    current_value_toman=Decimal(price) * Decimal("100"),
                    unrealized_pl_toman=Decimal("0"),
                    unrealized_pl_pct=Decimal("0"),
                )
            )
        session.commit()
    finally:
        session.close()

    res = client.get(f"/api/symbols/{symbol_id}/history", params={"range": "1m"})
    assert res.status_code == 200, res.json()

    body = res.json()
    assert body["source"] == "snapshot_fallback"
    assert [point["priceToman"] for point in body["points"]] == [1100.0, 1250.0]
    assert body["summary"]["changeToman"] == 150.0
    assert round(body["summary"]["changePct"], 2) == 13.64


def test_history_marks_the_users_buys_and_sells(client, monkeypatch) -> None:
    user_id = _register(client)
    symbol_id = _add_symbol(client.session_factory)
    _seed_daily(client.session_factory, symbol_id, days=10)
    _stub_provider(monkeypatch)

    session = client.session_factory()
    try:
        broker = Broker(
            user_id=user_id,
            name="کارگزاری تست",
            buy_fee_pct=Decimal("0"),
            sell_fee_pct=Decimal("0"),
            sell_tax_pct=Decimal("0"),
        )
        session.add(broker)
        session.commit()
        session.refresh(broker)

        session.add(
            Transaction(
                user_id=user_id,
                symbol_id=symbol_id,
                broker_id=broker.id,
                type="buy",
                price_toman=Decimal("1234"),
                shares=Decimal("100"),
                date=datetime.now(UTC),
            )
        )
        session.add(
            Transaction(
                user_id=user_id,
                symbol_id=symbol_id,
                broker_id=broker.id,
                type="sell",
                price_toman=Decimal("1400"),
                shares=Decimal("40"),
                date=datetime.now(UTC),
            )
        )
        session.commit()
    finally:
        session.close()

    res = client.get(f"/api/symbols/{symbol_id}/history", params={"range": "1m"})
    assert res.status_code == 200, res.json()

    today_point = res.json()["points"][-1]
    assert today_point["date"] == _today().isoformat()
    assert today_point["buyMarkerPrice"] == 1234.0
    assert today_point["buyShares"] == 100.0
    assert today_point["sellMarkerPrice"] == 1400.0
    assert today_point["sellShares"] == 40.0


def test_history_rejects_unknown_range(client, monkeypatch) -> None:
    _register(client)
    symbol_id = _add_symbol(client.session_factory)
    _stub_provider(monkeypatch)

    res = client.get(f"/api/symbols/{symbol_id}/history", params={"range": "5y"})
    assert res.status_code == 400
    assert "Invalid range" in res.json()["error"]


def test_history_unknown_symbol_is_404(client, monkeypatch) -> None:
    _register(client)
    _stub_provider(monkeypatch)

    res = client.get(
        "/api/symbols/00000000-0000-0000-0000-000000000000/history",
        params={"range": "1m"},
    )
    assert res.status_code == 404


class _StubProvider(TsetmcPriceProvider):
    """TsetmcPriceProvider with the HTTP layer replaced by a fixed payload."""

    def __init__(self, payload: dict) -> None:
        super().__init__()
        self._payload = payload
        self.requested_url = ""

    def _fetch_json(self, url: str, timeout_s=None) -> dict:  # type: ignore[override]
        self.requested_url = url
        return self._payload


def test_daily_history_parses_dates_and_converts_rial_to_toman() -> None:
    provider = _StubProvider(
        {
            "closingPriceDaily": [
                {"dEven": 20261214, "pClosing": 5820.0, "qTotTran5J": 100},
                # Untraded day: fall back to the last trade price.
                {"dEven": 20261213, "pClosing": 0, "pDrCotVal": 5980.0, "qTotTran5J": 50},
                {"dEven": "bad-date", "pClosing": 100},
                {"dEven": 20261212, "pClosing": 0, "pDrCotVal": 0},
            ]
        }
    )

    points = provider.fetch_daily_history("46348559193224090", 3)

    assert provider.requested_url.endswith("/ClosingPrice/GetClosingPriceDailyList/46348559193224090/3")
    assert [point.price_date.isoformat() for point in points] == [
        "2026-12-13",
        "2026-12-14",
    ]
    assert points[0].close_price_toman == Decimal("598")
    assert points[1].close_price_toman == Decimal("582")
    assert points[1].volume == Decimal("100")
