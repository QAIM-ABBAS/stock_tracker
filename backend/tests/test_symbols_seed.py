"""Tests for first-run symbol seeding from the TSETMC market watch."""

from __future__ import annotations

from contextlib import contextmanager
from datetime import datetime, timezone
from decimal import Decimal

from backend.app.models import Symbol
from backend.app.providers.price_provider import SymbolListResult, TsetmcPriceProvider
from backend.app.services import symbols_service

MARKET_WATCH_PAYLOAD = {
    "marketwatch": [
        {
            "lva": "فولاد",
            "lvc": "فولاد مباركه اصفهان",
            "insCode": "46348559193224090",
            "flow": 1,
            "pdv": 75650.0,
            "pcl": 76260.0,
            "py": 76302.0,
            "pmx": 78511.0,
            "pmn": 74555.0,
            "qtj": 483.0,
            "qtc": 36833711000.0,
        },
        {
            # Untraded instrument: live fields are 0, fall back to close/prev.
            "lva": "خودرو",
            "lvc": "ايران خودرو",
            "insCode": "65883838195688438",
            "flow": 1,
            "pdv": 0.0,
            "pcl": 2500.0,
            "py": 2400.0,
            "pmx": 0.0,
            "pmn": 0.0,
            "qtj": 0.0,
            "qtc": 0.0,
        },
        {
            "lva": "فولاد",  # duplicate ticker: skipped
            "lvc": "تكراري",
            "insCode": "999",
            "flow": 2,
            "pdv": 100.0,
        },
        {
            "lva": "",  # empty ticker: skipped
            "lvc": "بدون نماد",
            "insCode": "888",
            "flow": 1,
        },
        {
            "lva": "ضهرم9024",
            "lvc": "اختيارخ اهرم-46000",
            "insCode": "70160331666811226",
            "flow": 3,
            "pdv": 75650.0,
            "pcl": 76260.0,
            "py": 76302.0,
            "pmx": 78511.0,
            "pmn": 74555.0,
            "qtj": 483.0,
            "qtc": 36833711000.0,
        },
    ]
}


def _fake_provider(rows=None):
    calls = {"count": 0}

    class FakeProvider:
        def fetch_all_symbols(self):
            calls["count"] += 1
            return list(rows if rows is not None else [])

        def fetch_quote(self, *args, **kwargs):  # pragma: no cover - never called here
            return None

        def search_symbols(self, query):  # pragma: no cover - never called here
            return []

    return FakeProvider(), calls


class _NoopProvider:
    def fetch_all_symbols(self):  # pragma: no cover - should never be called
        raise AssertionError("provider must not be called when symbols already exist")


def test_provider_fetch_all_symbols_parses_market_watch(monkeypatch) -> None:
    provider = TsetmcPriceProvider()
    monkeypatch.setattr(provider, "_fetch_json", lambda url, timeout_s=None: MARKET_WATCH_PAYLOAD)

    result = provider.fetch_all_symbols()

    assert [r.ticker for r in result] == ["فولاد", "خودرو", "ضهرم9024"]

    foulad = result[0]
    assert foulad.name_fa == "فولاد مباركه اصفهان"
    assert foulad.name_en == "فولاد"
    assert foulad.tsetmc_ins_code == "46348559193224090"
    assert foulad.sector_fa == "بورس تهران"
    # Rial -> Toman conversion (divide by 10).
    assert foulad.last_trade_price_toman == Decimal("7565")
    assert foulad.close_price_toman == Decimal("7626")
    assert foulad.prev_close_toman == Decimal("7630.2")
    assert foulad.high_toman == Decimal("7851.1")
    assert foulad.low_toman == Decimal("7455.5")
    assert foulad.volume == Decimal("483")
    assert foulad.trade_value_toman == Decimal("3683371100")
    assert foulad.daily_change_pct < 0

    khodro = result[1]
    assert khodro.last_trade_price_toman == Decimal("250")  # close fallback
    assert khodro.close_price_toman == Decimal("250")
    assert khodro.prev_close_toman == Decimal("240")
    assert khodro.daily_change_pct > 0

    option = result[2]
    assert option.sector_fa == "بازار مشتقه"
    assert option.sector_en == "Derivatives Market"


def test_seed_symbols_inserts_rows_and_skips_existing(client) -> None:
    session = client.session_factory()
    try:
        existing = Symbol(
            ticker="فولاد",
            name_fa="فولاد",
            name_en="فولاد",
            tsetmc_ins_code="46348559193224090",
            sector_fa="بورس تهران",
            sector_en="Tehran Stock Exchange",
            last_trade_price_toman=Decimal("1000"),
            close_price_toman=Decimal("1000"),
            prev_close_toman=Decimal("1000"),
        )
        session.add(existing)
        session.commit()

        provider = TsetmcPriceProvider()
        provider._fetch_json = lambda url, timeout_s=None: MARKET_WATCH_PAYLOAD  # type: ignore[method-assign]

        result = symbols_service.seed_symbols(session, provider=provider)

        assert result == {"fetched": 3, "inserted": 2}
        tickers = sorted(row[0] for row in session.query(Symbol.ticker).all())
        assert tickers == ["خودرو", "ضهرم9024", "فولاد"]

        khodro = session.query(Symbol).filter(Symbol.ticker == "خودرو").one()
        assert khodro.last_trade_price_toman == Decimal("250")
        assert khodro.name_fa == "ايران خودرو"
        assert khodro.name_en == "خودرو"
    finally:
        session.close()


def test_ensure_symbols_seeded_noop_when_table_not_empty(client, monkeypatch) -> None:
    session = client.session_factory()
    try:
        session.add(
            Symbol(
                ticker="فولاد",
                name_fa="فولاد",
                name_en="فولاد",
                tsetmc_ins_code="123",
                sector_fa="بورس تهران",
                sector_en="Tehran Stock Exchange",
                last_trade_price_toman=Decimal("1000"),
                close_price_toman=Decimal("1000"),
                prev_close_toman=Decimal("1000"),
            )
        )
        session.commit()

        @contextmanager
        def fake_scope():
            s = client.session_factory()
            try:
                yield s
                s.commit()
            finally:
                s.close()

        monkeypatch.setattr(symbols_service, "session_scope", fake_scope)

        result = symbols_service.ensure_symbols_seeded(provider=_NoopProvider())

        assert result == {"fetched": 0, "inserted": 0}
    finally:
        session.close()


def test_ensure_symbols_seeded_seeds_empty_table(client, monkeypatch) -> None:
    rows = [
        SymbolListResult(
            ticker="فولاد",
            name_fa="فولاد مباركه اصفهان",
            name_en="فولاد",
            tsetmc_ins_code="46348559193224090",
            sector_fa="بورس تهران",
            sector_en="Tehran Stock Exchange",
            last_trade_price_toman=Decimal("7565"),
            close_price_toman=Decimal("7626"),
            prev_close_toman=Decimal("7630.2"),
            daily_change_pct=Decimal("-0.8546"),
            volume=Decimal("483"),
            trade_value_toman=Decimal("3683371100"),
            high_toman=Decimal("7851.1"),
            low_toman=Decimal("7455.5"),
            source="tsetmc_session",
            fetched_at=datetime.now(timezone.utc),
        )
    ]

    @contextmanager
    def fake_scope():
        s = client.session_factory()
        try:
            yield s
            s.commit()
        finally:
            s.close()

    monkeypatch.setattr(symbols_service, "session_scope", fake_scope)
    provider, calls = _fake_provider(rows)

    result = symbols_service.ensure_symbols_seeded(provider=provider)

    assert result == {"fetched": 1, "inserted": 1}
    assert calls["count"] == 1

    session = client.session_factory()
    try:
        sym = session.query(Symbol).one()
        assert sym.ticker == "فولاد"
        assert sym.daily_change_pct == Decimal("-0.85")
        assert sym.price_source == "tsetmc_session"
    finally:
        session.close()


def test_symbols_endpoint_uses_seeded_rows_without_live_search(client, monkeypatch) -> None:
    from backend.app.providers import price_provider

    def fail_search(self, query):  # pragma: no cover - must not be hit
        raise AssertionError("live search must not be called when the DB has matches")

    monkeypatch.setattr(TsetmcPriceProvider, "search_symbols", fail_search)
    assert price_provider.default_price_provider is not None

    session = client.session_factory()
    try:
        provider = TsetmcPriceProvider()
        provider._fetch_json = lambda url, timeout_s=None: MARKET_WATCH_PAYLOAD  # type: ignore[method-assign]
        symbols_service.seed_symbols(session, provider=provider)
    finally:
        session.close()

    client.post(
        "/api/auth",
        json={
            "action": "register",
            "email": "symuser@example.com",
            "username": "symuser",
            "fullName": "Symbol User",
            "password": "password123",
        },
    )

    res = client.get("/api/symbols", params={"q": "فولاد"})
    assert res.status_code == 200
    symbols = res.json()["symbols"]
    assert [s["ticker"] for s in symbols] == ["فولاد"]
    assert symbols[0]["lastTradePriceToman"] == "7565"


def _register(client, username: str = "searcher") -> None:
    res = client.post(
        "/api/auth",
        json={
            "action": "register",
            "email": f"{username}@example.com",
            "username": username,
            "fullName": "Search User",
            "password": "password123",
        },
    )
    assert res.status_code == 200, res.text


def _add_symbols(client, tickers: list[str]) -> None:
    session = client.session_factory()
    try:
        session.add_all(
            [
                Symbol(
                    ticker=ticker,
                    name_fa=ticker,
                    name_en=ticker,
                    tsetmc_ins_code=f"ins-{ticker}",
                    sector_fa="بورس تهران",
                    sector_en="Tehran Stock Exchange",
                    last_trade_price_toman=Decimal("1000"),
                    close_price_toman=Decimal("1000"),
                    prev_close_toman=Decimal("1000"),
                )
                for ticker in tickers
            ]
        )
        session.commit()
    finally:
        session.close()


def test_symbols_endpoint_ignores_short_or_empty_queries(client) -> None:
    _add_symbols(client, ["فولاد"])
    _register(client)

    for query in ("", "   ", "ف", " ف "):
        res = client.get("/api/symbols", params={"q": query})
        assert res.status_code == 200
        assert res.json() == {"symbols": []}


def test_symbols_endpoint_limits_results_and_returns_only_picker_fields(client) -> None:
    tickers = [f"TEST{i:02d}" for i in range(25)]
    _add_symbols(client, tickers)
    _register(client)

    res = client.get("/api/symbols", params={"q": "test"})
    assert res.status_code == 200
    symbols = res.json()["symbols"]
    assert len(symbols) == 20
    # Only the columns the picker renders come back.
    assert set(symbols[0]) == {
        "id",
        "ticker",
        "nameFa",
        "nameEn",
        "sectorFa",
        "lastTradePriceToman",
    }


def test_symbols_endpoint_treats_like_wildcards_as_literal_text(client) -> None:
    _add_symbols(client, ["A%B", "AXB"])
    _register(client, username="wildcard")

    res = client.get("/api/symbols", params={"q": "A%"})
    assert res.status_code == 200
    assert [s["ticker"] for s in res.json()["symbols"]] == ["A%B"]


def test_symbols_endpoint_matches_persian_keyboard_against_arabic_tickers(client) -> None:
    # TSETMC stores tickers with Arabic kaf/yeh; Persian keyboards type ک/ی.
    _add_symbols(client, ["\u0643\u067e\u0627\u0631\u0633", "\u0641\u0645\u0644\u064a", "فولاد"])
    _register(client, username="arabicletters")

    res = client.get("/api/symbols", params={"q": "\u06a9\u067e\u0627\u0631\u0633"})
    assert res.status_code == 200
    assert [s["ticker"] for s in res.json()["symbols"]] == ["\u0643\u067e\u0627\u0631\u0633"]

    res = client.get("/api/symbols", params={"q": "\u0641\u0645\u0644\u06cc"})
    assert res.status_code == 200
    assert [s["ticker"] for s in res.json()["symbols"]] == ["\u0641\u0645\u0644\u064a"]


def test_symbols_endpoint_normalizes_query_symmetrically(client) -> None:
    # A Persian-stored ticker is also found when the query uses Arabic letters.
    _add_symbols(client, ["\u06a9\u067e\u0627 \u0647 15"])
    _register(client, username="symmetric")

    res = client.get("/api/symbols", params={"q": "\u0643\u067e\u0627 \u0647 15"})
    assert res.status_code == 200
    assert [s["ticker"] for s in res.json()["symbols"]] == ["\u06a9\u067e\u0627 \u0647 15"]


def test_symbols_endpoint_matches_names_across_zwnj_and_arabic_letters(client) -> None:
    session = client.session_factory()
    try:
        session.add(
            Symbol(
                ticker="\u0643\u067e\u0627\u0631\u0633",
                name_fa="\u0643\u0627\u0634\u064a\u200c \u067e\u0627\u0631\u0633\u200c",
                name_en="\u0643\u067e\u0627\u0631\u0633",
                tsetmc_ins_code="ins-zwnj",
                sector_fa="بورس تهران",
                sector_en="Tehran Stock Exchange",
                last_trade_price_toman=Decimal("1000"),
                close_price_toman=Decimal("1000"),
                prev_close_toman=Decimal("1000"),
            )
        )
        session.commit()
    finally:
        session.close()
    _register(client, username="zwnjsearch")

    res = client.get("/api/symbols", params={"q": "کاشی پارس"})
    assert res.status_code == 200
    assert [s["ticker"] for s in res.json()["symbols"]] == ["\u0643\u067e\u0627\u0631\u0633"]
