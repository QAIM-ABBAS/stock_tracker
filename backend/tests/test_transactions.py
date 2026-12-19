"""API-level tests for transaction cash accounting.

- Buys and sells work without any broker setup.
- All cash moves are fee-inclusive using the fixed default rates:
  buy debits cost + buy fee; sell credits gross minus sell fee and tax.
- A sell cannot exceed the shares held.
"""

from __future__ import annotations

from decimal import Decimal

from sqlalchemy import select

from backend.app.models import Symbol


def _add_symbol(session_factory, ticker: str = "فولاد", price: str = "1500") -> str:
    session = session_factory()
    try:
        sym = (
            session.execute(select(Symbol).where(Symbol.ticker == ticker))
            .scalars()
            .first()
        )
        if sym is None:
            sym = Symbol(
                ticker=ticker,
                name_fa="فولاد",
                name_en="Foulad",
                tsetmc_ins_code="123456",
                sector_fa="فلزات",
                sector_en="Metals",
                last_trade_price_toman=Decimal(price),
                close_price_toman=Decimal(price),
                prev_close_toman=Decimal(price),
            )
            session.add(sym)
            session.commit()
            session.refresh(sym)
        return sym.id
    finally:
        session.close()


def _register(client) -> None:
    client.post(
        "/api/auth/register",
        json={
            "email": "trader@example.com",
            "username": "trader",
            "fullName": "Trader User",
            "password": "password123",
        },
    )


def _fund(client, amount: str = "1000000") -> None:
    client.post(
        "/api/portfolio/cash-adjust",
        json={"direction": "add", "amountToman": amount},
    )


def _cash_balance(client) -> Decimal:
    data = client.get("/api/portfolio").json()
    return Decimal(data["user"]["balance"])


def test_buy_and_sell_use_default_fees_without_broker(client) -> None:
    _register(client)
    symbol_id = _add_symbol(client.session_factory)
    _fund(client)

    # Buy 100 shares at 1,500: cash debited = 150,000 + 0.3712% buy fee.
    res = client.post(
        "/api/transactions/create",
        json={
            "symbolId": symbol_id,
            "type": "buy",
            "priceToman": "1500",
            "shares": "100",
        },
    )
    assert res.status_code == 200, res.json()
    expected_after_buy = (
        Decimal("1000000") - Decimal("150000") - Decimal("150000") * Decimal("0.003712")
    )
    assert _cash_balance(client) == expected_after_buy

    # Sell 50 shares at 1,600: cash credited = 80,000 * (1 - 0.003812 - 0.005).
    res = client.post(
        "/api/transactions/create",
        json={
            "symbolId": symbol_id,
            "type": "sell",
            "priceToman": "1600",
            "shares": "50",
        },
    )
    assert res.status_code == 200, res.json()
    expected_after_sell = expected_after_buy + Decimal("80000") * (
        Decimal("1") - Decimal("0.003812") - Decimal("0.005")
    )
    assert _cash_balance(client) == expected_after_sell


def test_sell_more_than_held_is_rejected(client) -> None:
    _register(client)
    symbol_id = _add_symbol(client.session_factory)
    _fund(client)
    client.post(
        "/api/transactions/create",
        json={
            "symbolId": symbol_id,
            "type": "buy",
            "priceToman": "1500",
            "shares": "100",
        },
    )

    res = client.post(
        "/api/transactions/create",
        json={
            "symbolId": symbol_id,
            "type": "sell",
            "priceToman": "1600",
            "shares": "150",
        },
    )
    assert res.status_code == 400, res.json()


def test_transaction_log_is_served_by_its_own_endpoint(client) -> None:
    _register(client)
    symbol_id = _add_symbol(client.session_factory)
    _fund(client)
    for tx_type in ("buy", "sell"):
        res = client.post(
            "/api/transactions/create",
            json={
                "symbolId": symbol_id,
                "type": tx_type,
                "priceToman": "1500",
                "shares": "100",
            },
        )
        assert res.status_code == 200, res.json()

    res = client.get("/api/transactions", params={"limit": 1, "offset": 0})
    assert res.status_code == 200, res.json()
    data = res.json()
    assert data["transactionsTotal"] == 2
    assert len(data["transactions"]) == 1
    assert data["transactions"][0]["type"] == "sell"

    res = client.get("/api/transactions", params={"limit": 1, "offset": 1})
    assert res.status_code == 200, res.json()
    assert res.json()["transactions"][0]["type"] == "buy"

    portfolio = client.get("/api/portfolio").json()
    assert "transactions" not in portfolio
    assert "transactionsTotal" not in portfolio
