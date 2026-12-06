"""User settings: /api/settings (PUT)."""

from __future__ import annotations

from datetime import datetime, timezone
from decimal import Decimal
from typing import Any, Optional

from fastapi import APIRouter, Body, Depends, Request
from sqlalchemy.orm import Session

from ..db import get_db
from ..deps import error, require_user
from ..models import User
from ..security import get_or_create_user_settings
from ..services.portfolio_service import get_user_portfolio_state
from ..utils.format import normalize_numeric_input

router = APIRouter(prefix="/api/settings", tags=["settings"])


def _user_payload(user: User) -> dict[str, Any]:
    return {
        "id": user.id,
        "email": user.email,
        "username": user.username,
        "fullName": user.full_name,
    }


def _numeric_percent(raw: Any) -> Optional[str]:
    value = normalize_numeric_input(str(raw))
    if value == "":
        return None
    try:
        parsed = Decimal(value)
    except Exception:  # noqa: BLE001
        return None
    if parsed < 0 or parsed > Decimal("0.2"):
        return None
    return f"{parsed:.6f}"


@router.put("")
def update_settings(
    request: Request,
    body: Optional[dict[str, Any]] = Body(default=None),
    db: Session = Depends(get_db),
    user: User = Depends(require_user),
):
    body = body or {}
    current = get_or_create_user_settings(db, user.id)

    if "buyFeePct" in body:
        value = _numeric_percent(body["buyFeePct"])
        if value is not None:
            current.buy_fee_pct = Decimal(value)
    if "sellFeePct" in body:
        value = _numeric_percent(body["sellFeePct"])
        if value is not None:
            current.sell_fee_pct = Decimal(value)
    if "sellTaxPct" in body:
        value = _numeric_percent(body["sellTaxPct"])
        if value is not None:
            current.sell_tax_pct = Decimal(value)
    if "showWithFees" in body:
        current.show_with_fees = bool(body["showWithFees"])
    if body.get("language") in ("fa", "en"):
        current.language = body["language"]
    if body.get("theme") in ("dark", "light"):
        current.theme = body["theme"]
    if body.get("marketDays") is not None:
        current.market_days = str(body["marketDays"])
    if body.get("marketOpenTime") is not None:
        current.market_open_time = str(body["marketOpenTime"])
    if body.get("marketCloseTime") is not None:
        current.market_close_time = str(body["marketCloseTime"])
    if body.get("snapshotTime") is not None:
        current.snapshot_time = str(body["snapshotTime"])

    current.updated_at = datetime.now(timezone.utc)
    db.commit()

    try:
        state = get_user_portfolio_state(db, user.id)
    except Exception as exc:  # noqa: BLE001
        return error(500, f"Failed to update settings: {exc}")

    return {"ok": True, "user": _user_payload(user), **state}
