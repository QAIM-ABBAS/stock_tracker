"""API-level tests for the broker rules:

- A user must add at least one broker before they can buy or sell.
- A sell may only use a broker the user bought that symbol from.
- Deleting a broker referenced by a transaction is blocked.
- All cash moves are fee-inclusive (buy debits cost + buy fee; sell credits
  gross minus sell fee and tax).

The in-memory SQLite database is built straight from the SQLAlchemy models, so
the NOT NULL broker_id and RESTRICT FK constraints from the model apply here.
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
            from sqlalchemy import select as sa_select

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
        "/api/auth",
        json={
            "action": "register",
            "email": "brokeruser@example.com",
            "username": "brokeruser",
            "fullName": "Broker User",
            "password": "password123",
        },
    )


def _create_broker(client, name: str, buy_fee: str = "0.003712") -> str:
    res = client.post(
        "/api/brokers",
        json={
            "name": name,
            "buyFeePct": buy_fee,
            "sellFeePct": "0.003800",
            "sellTaxPct": "0.005000",
            "isDefault": False,
        },
    )
    assert res.status_code == 200, res.json()
    return res.json()["broker"]["id"]


def _cash_balance(client) -> Decimal:
    data = client.get("/api/portfolio").json()
    return Decimal(data["user"]["balance"])


def test_broker_required_to_buy(client) -> None:
    _register(client)
    symbol_id = _add_symbol(client.session_factory)

    # No brokers yet: buy must be rejected.
    res = client.post(
        "/api/transactions",
        json={
            "symbolId": symbol_id,
            "type": "buy",
            "priceToman": "1500",
            "shares": "100",
        },
    )
    assert res.status_code == 400
    assert "کارگزاری" in res.json()["error"] or "broker" in res.json()["error"].lower()

    # Add a broker and fund the wallet, then the buy succeeds.
    broker_id = _create_broker(client, "کارگزاری الف")
    client.post(
        "/api/portfolio",
        json={"action": "cash_adjust", "direction": "add", "amountToman": "1000000"},
    )

    res = client.post(
        "/api/transactions",
        json={
            "symbolId": symbol_id,
            "brokerId": broker_id,
            "type": "buy",
            "priceToman": "1500",
            "shares": "100",
        },
    )
    assert res.status_code == 200, res.json()
    # Cash debited = 100 * 1500 + buy fee (0.3712%) = 150556.80
    balance = _cash_balance(client)
    expected = Decimal("1000000") - Decimal("150000") - Decimal("150000") * Decimal("0.003712")
    assert balance == expected, balance


def test_sell_restricted_to_buy_broker(client) -> None:
    _register(client)
    symbol_id = _add_symbol(client.session_factory)
    broker_a = _create_broker(client, "کارگزاری الف")
    broker_b = _create_broker(client, "کارگزاری ب")
    client.post(
        "/api/portfolio",
        json={"action": "cash_adjust", "direction": "add", "amountToman": "1000000"},
    )

    # Buy 100 shares only through broker A.
    client.post(
        "/api/transactions",
        json={
            "symbolId": symbol_id,
            "brokerId": broker_a,
            "type": "buy",
            "priceToman": "1500",
            "shares": "100",
        },
    )

    # Selling through broker B (never bought from it) must be rejected.
    res = client.post(
        "/api/transactions",
        json={
            "symbolId": symbol_id,
            "brokerId": broker_b,
            "type": "sell",
            "priceToman": "1600",
            "shares": "50",
        },
    )
    assert res.status_code == 400, res.json()

    # Selling through broker A (the buy broker) succeeds and credits net proceeds.
    res = client.post(
        "/api/transactions",
        json={
            "symbolId": symbol_id,
            "brokerId": broker_a,
            "type": "sell",
            "priceToman": "1600",
            "shares": "50",
        },
    )
    assert res.status_code == 200, res.json()
    # Cash = 1,000,000 - 150,556.80 (buy) + 50*1600*(1 - 0.0038 - 0.005) (sell net)
    expected = (
        Decimal("1000000")
        - Decimal("150000")
        - Decimal("150000") * Decimal("0.003712")
        + Decimal("80000") * (Decimal("1") - Decimal("0.0038") - Decimal("0.005"))
    )
    assert _cash_balance(client) == expected, _cash_balance(client)


def test_delete_broker_used_by_transaction_is_blocked(client) -> None:
    _register(client)
    symbol_id = _add_symbol(client.session_factory)
    broker_id = _create_broker(client, "کارگزاری الف")
    client.post(
        "/api/portfolio",
        json={"action": "cash_adjust", "direction": "add", "amountToman": "1000000"},
    )
    client.post(
        "/api/transactions",
        json={
            "symbolId": symbol_id,
            "brokerId": broker_id,
            "type": "buy",
            "priceToman": "1500",
            "shares": "100",
        },
    )

    res = client.delete(f"/api/brokers/{broker_id}")
    assert res.status_code == 400, res.json()
