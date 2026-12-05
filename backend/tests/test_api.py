"""End-to-end API tests for the FastAPI backend (Phase 1 parity with the Next.js API)."""

from __future__ import annotations

from typing import Any

import pytest


def _position(state: dict[str, Any], ticker: str) -> dict[str, Any]:
    for pos in state["positions"]:
        if pos["ticker"] == ticker:
            return pos
    raise AssertionError(f"position {ticker} not found in {[p['ticker'] for p in state['positions']]}")


def _is_close(value: Any, expected: float, tolerance: float = 1.0) -> bool:
    return abs(float(value) - expected) <= tolerance


# --------------------------------------------------------------------- smoke/health
def test_root_and_health(client):
    assert client.get("/").json()["service"] == "portfolio-tracker-api"
    health = client.get("/api/health")
    assert health.status_code == 200
    assert health.json() == {"ok": True}


# --------------------------------------------------------------------------- auth
def test_auth_state_defaults_to_demo_user(client):
    payload = client.get("/api/auth").json()
    assert payload["authenticated"] is True
    assert payload["user"]["email"] == "demo@bazar.ir"
    assert payload["settings"]["language"] == "fa"
    assert float(payload["settings"]["buyFeePct"]) == pytest.approx(0.003712)


def test_login_logout_and_bad_credentials(client):
    bad = client.post("/api/auth", json={"action": "login", "identifier": "demo", "password": "nope"})
    assert bad.status_code == 401
    assert "error" in bad.json()

    ok = client.post(
        "/api/auth", json={"action": "login", "identifier": "demo", "password": "Demo1234!"}
    )
    assert ok.status_code == 200
    body = ok.json()
    assert body["ok"] is True
    assert body["user"]["username"] == "demo"
    assert client.get("/api/auth").json()["authenticated"] is True

    logout = client.post("/api/auth", json={"action": "logout"})
    assert logout.status_code == 200
    after = client.get("/api/auth").json()
    assert after["authenticated"] is False
    assert after["user"] is None


def test_cookie_secure_flag_follows_configuration(client, monkeypatch):
    """`COOKIE_SECURE=1` marks every auth cookie Secure (HTTPS behind the host nginx)."""
    from dataclasses import replace

    from backend.app import security
    from backend.app.routers import auth as auth_router

    # Both modules import the same frozen Settings instance; patch each binding so the
    # login/refresh code paths see the flag.
    for module in (security, auth_router):
        monkeypatch.setattr(module, "settings", replace(module.settings, cookie_secure=True))

    login = client.post(
        "/api/auth", json={"action": "login", "identifier": "demo", "password": "Demo1234!"}
    )
    assert login.status_code == 200
    login_cookies = login.headers.get_list("set-cookie")
    assert {c.split("=", 1)[0] for c in login_cookies} >= {"pt_access_token", "pt_refresh_token"}
    assert all("; Secure" in c for c in login_cookies)

    refresh_token = next(
        c for c in login_cookies if c.startswith("pt_refresh_token=")
    ).split(";", 1)[0].split("=", 1)[1]
    refreshed = client.post(
        "/api/auth", json={"action": "refresh", "refreshToken": refresh_token}
    )
    assert refreshed.status_code == 200
    access_cookie = [c for c in refreshed.headers.get_list("set-cookie") if c.startswith("pt_access_token=")]
    assert access_cookie and "; Secure" in access_cookie[0]

    logout = client.post("/api/auth", json={"action": "logout"})
    assert logout.status_code == 200
    assert all("; Secure" in c for c in logout.headers.get_list("set-cookie"))


def test_register_creates_isolated_user(client):
    registered = client.post(
        "/api/auth",
        json={
            "action": "register",
            "email": "trader@example.com",
            "username": "trader",
            "fullName": "Trader One",
            "password": "secret123",
        },
    )
    assert registered.status_code == 200
    assert registered.json()["user"]["username"] == "trader"

    duplicate = client.post(
        "/api/auth",
        json={
            "action": "register",
            "email": "trader@example.com",
            "username": "trader",
            "password": "secret123",
        },
    )
    assert duplicate.status_code == 409

    # A brand-new user has symbols but no positions.
    state = client.get("/api/portfolio").json()
    assert state["positions"] == []
    assert len(state["symbolsCatalog"]) == 15


# ----------------------------------------------------------------------- portfolio
def test_portfolio_state_shape_and_acceptance_step_one(client):
    state = client.get("/api/portfolio").json()

    assert {"marketStatus", "settings", "summary", "positions", "transactions", "charts"} <= set(state)
    assert set(state["charts"]) == {"portfolioTimeline", "plByStock", "allocation"}
    assert len(state["symbolsCatalog"]) == 15
    assert len(state["transactions"]) == 5

    fab = _position(state, "فباهنر")
    assert fab["sharesHeld"] == "6653"
    assert fab["withoutFees"]["totalCostToman"] == "9999459"
    assert fab["withoutFees"]["currentValueToman"] == "9766604"
    assert fab["withoutFees"]["unrealizedPlToman"] == "-232855"
    assert fab["withoutFees"]["unrealizedPlPct"] == "-2.33"
    assert fab["totalLeftoverCashToman"] == "541"
    assert fab["priceBadge"] == "last_session"
    assert fab["target"]["alertStatus"] == "normal"

    foolad = _position(state, "فولاد")
    assert foolad["sharesHeld"] == "20000"
    assert foolad["target"]["alertStatus"] == "target_crossed"
    assert _is_close(foolad["withoutFees"]["realizedPlToman"], 235000)

    femeli = _position(state, "فملی")
    assert femeli["target"]["alertStatus"] == "stop_crossed"

    assert len(fab["lotHistory"]) == 1
    assert fab["lotHistory"][0]["jalaliDateFa"]
    assert len(fab["priceHistorySeries"]) >= 1


def test_acceptance_scenario_all_steps(client):
    step1 = client.post("/api/portfolio", json={"action": "acceptance_scenario", "step": 1})
    assert step1.status_code == 200
    fab = _position(step1.json(), "فباهنر")
    assert fab["sharesHeld"] == "6653"
    assert fab["withoutFees"]["unrealizedPlToman"] == "-232855"

    step2 = client.post("/api/portfolio", json={"action": "acceptance_scenario", "step": 2})
    fab = _position(step2.json(), "فباهنر")
    assert fab["sharesHeld"] == "7653"
    assert fab["withoutFees"]["totalCostToman"] == "11399459"
    assert fab["withoutFees"]["avgCostToman"] == "1489.54"

    step3 = client.post("/api/portfolio", json={"action": "acceptance_scenario", "step": 3})
    fab = _position(step3.json(), "فباهنر")
    assert fab["sharesHeld"] == "5653"
    assert _is_close(fab["withoutFees"]["realizedPlToman"], 220917.55)


# -------------------------------------------------------------------- transactions
def test_create_buy_from_amount_and_sell_validation(client):
    state = client.get("/api/portfolio").json()
    fab_id = _position(state, "فباهنر")["symbolId"]

    buy = client.post(
        "/api/transactions",
        json={
            "symbolId": fab_id,
            "type": "buy",
            "priceToman": "1510",
            "investedAmountToman": "1000000",
            "inputMode": "amount",
            "jalaliDate": "1404/09/10",
            "note": "تست خرید مبلغی",
        },
    )
    assert buy.status_code == 200, buy.text
    body = buy.json()
    assert body["ok"] is True
    assert body["computedShares"] == "662"
    assert body["leftoverCashToman"] == "380"  # 1,000,000 - (662 * 1510)

    fab = _position(body, "فباهنر")
    assert fab["sharesHeld"] == "7315"

    oversell = client.post(
        "/api/transactions",
        json={"symbolId": fab_id, "type": "sell", "priceToman": "1500", "shares": "99999"},
    )
    assert oversell.status_code == 400
    assert "error" in oversell.json()

    bad_date = client.post(
        "/api/transactions",
        json={"symbolId": fab_id, "type": "buy", "priceToman": "1500", "shares": "10", "jalaliDate": "1404/13/99"},
    )
    assert bad_date.status_code == 400


def test_update_and_delete_transaction(client):
    state = client.get("/api/portfolio").json()
    fab = _position(state, "فباهنر")
    tx_id = fab["lotHistory"][0]["transactionId"]

    updated = client.put(
        "/api/transactions",
        json={
            "id": tx_id,
            "type": "buy",
            "priceToman": "1500",
            "shares": "6653",
            "note": "ویرایش شده",
        },
    )
    assert updated.status_code == 200, updated.text
    fab_after = _position(updated.json(), "فباهنر")
    assert fab_after["withoutFees"]["totalCostToman"] == "9979500"

    deleted = client.delete(f"/api/transactions?id={tx_id}")
    assert deleted.status_code == 200
    # Positions are derived from the transaction log, so a symbol with no lots disappears.
    assert "فباهنر" not in [p["ticker"] for p in deleted.json()["positions"]]
    assert all(t["id"] != tx_id for t in deleted.json()["transactions"])

    missing = client.delete("/api/transactions?id=999999")
    assert missing.status_code == 404


# ------------------------------------------------------------------------ settings
def test_settings_update_affects_summary(client):
    updated = client.put(
        "/api/settings",
        json={"buyFeePct": 0.005, "showWithFees": True, "language": "en", "theme": "light"},
    )
    assert updated.status_code == 200
    state = updated.json()
    assert state["settings"]["showWithFees"] is True
    assert state["settings"]["language"] == "en"
    assert float(state["settings"]["buyFeePct"]) == pytest.approx(0.005)

    fab = _position(state, "فباهنر")
    # With fees enabled the option-adjusted value is net of the sell exit rate.
    assert float(fab["withFees"]["currentValueToman"]) < float(fab["withoutFees"]["currentValueToman"])


def test_manual_price_override_and_clear(client):
    state = client.get("/api/portfolio").json()
    fab_id = _position(state, "فباهنر")["symbolId"]

    set_price = client.post(
        "/api/portfolio",
        json={"action": "manual_price", "symbolId": fab_id, "priceToman": "1600"},
    )
    assert set_price.status_code == 200
    fab = _position(set_price.json(), "فباهنر")
    assert fab["priceBadge"] == "manual"
    assert fab["currentPriceToman"] == "1600"
    assert fab["manualOverridePriceToman"] == "1600"

    cleared = client.post(
        "/api/portfolio",
        json={"action": "manual_price", "symbolId": fab_id, "clear": True},
    )
    fab = _position(cleared.json(), "فباهنر")
    assert fab["priceBadge"] != "manual"
    assert fab["manualOverridePriceToman"] is None


def test_save_target_and_note(client):
    state = client.get("/api/portfolio").json()
    fab_id = _position(state, "فباهنر")["symbolId"]

    saved = client.post(
        "/api/portfolio",
        json={
            "action": "save_target",
            "symbolId": fab_id,
            "targetPriceToman": "2000",
            "stopPriceToman": "1500",
            "horizonMonths": 2,
            "rationale": "test target",
        },
    )
    assert saved.status_code == 200
    fab = _position(saved.json(), "فباهنر")
    assert fab["target"]["targetPriceToman"] == "2000"
    # Current price 1,468 <= stop 1,500 -> stop crossed (target 2,000 not reached).
    assert fab["target"]["alertStatus"] == "stop_crossed"

    noted = client.post(
        "/api/portfolio", json={"action": "save_note", "symbolId": fab_id, "note": "یادداشت تست"}
    )
    assert _position(noted.json(), "فباهنر")["note"] == "یادداشت تست"


# ----------------------------------------------------------------------- snapshots
def test_snapshot_is_idempotent(client):
    first = client.post("/api/snapshots", json={})
    assert first.status_code == 200
    result = first.json()["snapshotResult"]
    assert result["positionsSnapshotted"] == 3
    assert result["jalaliDateFa"]

    second = client.post("/api/snapshots", json={"snapshotDate": result["snapshotDate"]})
    assert second.status_code == 200
    assert second.json()["snapshotResult"]["positionsSnapshotted"] == 3

    with client.session_factory() as db:  # type: ignore[attr-defined]
        from sqlalchemy import func, select

        from backend.app.models.models import Snapshot

        count = db.execute(
            select(func.count(Snapshot.id)).where(Snapshot.snapshot_date == result["snapshotDate"])
        ).scalar_one()
        total = db.execute(select(func.count(Snapshot.id))).scalar_one()

        # One row per symbol per day even after re-running the job.
        assert count == 3
        # 14 seeded days (today included) x 3 held symbols.
        assert total == 3 * 14


# ------------------------------------------------------------------------- reports
def test_report_generation_and_listing(client):
    state = client.get("/api/portfolio").json()
    fab_id = _position(state, "فباهنر")["symbolId"]

    generated = client.post("/api/reports", json={"symbolId": fab_id})
    assert generated.status_code == 200, generated.text
    report = generated.json()["report"]
    assert report["symbolId"] == fab_id
    assert report["reportData"]["ticker"] == "فباهنر"
    assert "boardStatus" in report["reportData"]
    assert report["reportMarkdown"].startswith("### گزارش تحلیلی هوشمند")

    listing = client.get(f"/api/reports?symbolId={fab_id}")
    assert listing.status_code == 200
    assert len(listing.json()["reports"]) == 2  # seeded report + generated one

    all_reports = client.get("/api/reports")
    assert len(all_reports.json()["reports"]) == 2

    unknown = client.post("/api/reports", json={"symbolId": 9999})
    assert unknown.status_code == 404


# ------------------------------------------------------------------------- symbols
def test_symbol_search(client):
    all_symbols = client.get("/api/symbols").json()["symbols"]
    assert len(all_symbols) == 15

    filtered = client.get("/api/symbols", params={"q": "فولاد"}).json()["symbols"]
    assert [s["ticker"] for s in filtered] == ["فولاد"]

    encoded = client.get("/api/symbols", params={"q": "Mobarakeh"}).json()["symbols"]
    assert encoded and encoded[0]["nameEn"] == "Mobarakeh Steel Co"


def test_unknown_action_rejected(client):
    response = client.post("/api/portfolio", json={"action": "nope"})
    assert response.status_code == 400
    assert response.json()["error"] == "Unknown action"


# --------------------------------------------------------------------- cash wallet
def _cash(state: dict[str, Any]) -> float:
    return float(state["cashAccount"]["balanceToman"])


def test_cash_deposit_and_withdrawal(client):
    start = _cash(client.get("/api/portfolio").json())

    deposited = client.post(
        "/api/portfolio", json={"action": "cash_adjust", "direction": "add", "amountToman": "1000000"}
    )
    assert deposited.status_code == 200, deposited.text
    assert _cash(deposited.json()) == pytest.approx(start + 1_000_000)

    withdrawn = client.post(
        "/api/portfolio",
        json={"action": "cash_adjust", "direction": "deduct", "amountToman": "400000"},
    )
    assert withdrawn.status_code == 200, withdrawn.text
    assert _cash(withdrawn.json()) == pytest.approx(start + 600_000)

    # Withdrawing more than the balance is rejected.
    too_much = client.post(
        "/api/portfolio",
        json={"action": "cash_adjust", "direction": "deduct", "amountToman": "999999999"},
    )
    assert too_much.status_code == 400
    assert "error" in too_much.json()


def test_buy_blocked_when_cash_insufficient(client):
    state = client.get("/api/portfolio").json()
    fab_id = _position(state, "فباهنر")["symbolId"]
    start = _cash(state)

    # A buy far above the wallet must be refused and must not move the balance.
    rejected = client.post(
        "/api/transactions",
        json={"symbolId": fab_id, "type": "buy", "priceToman": "1503", "shares": "1000000"},
    )
    assert rejected.status_code == 400
    assert _cash(client.get("/api/portfolio").json()) == pytest.approx(start)

    # A buy that fits deducts its exact cost from the wallet.
    accepted = client.post(
        "/api/transactions",
        json={"symbolId": fab_id, "type": "buy", "priceToman": "1000", "shares": "100"},
    )
    assert accepted.status_code == 200, accepted.text
    assert _cash(accepted.json()) == pytest.approx(start - 100_000)

    # Selling the same 100 shares returns the proceeds to the wallet.
    sold = client.post(
        "/api/transactions",
        json={"symbolId": fab_id, "type": "sell", "priceToman": "1200", "shares": "100"},
    )
    assert sold.status_code == 200, sold.text
    assert _cash(sold.json()) == pytest.approx(start - 100_000 + 120_000)


def test_editing_and_deleting_transaction_restores_cash(client):
    state = client.get("/api/portfolio").json()
    fab_id = _position(state, "فباهنر")["symbolId"]
    start = _cash(state)

    created = client.post(
        "/api/transactions",
        json={"symbolId": fab_id, "type": "buy", "priceToman": "1000", "shares": "100"},
    )
    tx_id = created.json()["transactions"][0]["id"]
    after_buy = _cash(created.json())
    assert after_buy == pytest.approx(start - 100_000)

    # Editing only the note must not double-charge the wallet.
    edited = client.put(
        "/api/transactions",
        json={"id": tx_id, "type": "buy", "priceToman": "1000", "shares": "100", "note": "sửa"},
    )
    assert edited.status_code == 200, edited.text
    assert _cash(edited.json()) == pytest.approx(after_buy)

    # Deleting the buy refunds the whole cost.
    deleted = client.delete(f"/api/transactions?id={tx_id}")
    assert deleted.status_code == 200
    assert _cash(deleted.json()) == pytest.approx(start)
