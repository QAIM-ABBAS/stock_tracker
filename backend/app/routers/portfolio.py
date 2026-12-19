"""Portfolio state + actions: /api/portfolio."""

from __future__ import annotations

from decimal import Decimal
from typing import Any, Optional

from fastapi import APIRouter, Body, Depends
from sqlalchemy.orm import Session

from ..db import get_db
from ..deps import error, require_user
from ..models import User
from ..services.portfolio_service import get_user_portfolio_state
from ..utils.format import dec_str, normalize_numeric_input

router = APIRouter(prefix="/api/portfolio", tags=["portfolio"])


def _user_payload(user: User) -> dict[str, Any]:
    return {
        "id": user.id,
        "email": user.email,
        "username": user.username,
        "fullName": user.full_name,
        "balance": dec_str(user.balance),
    }


@router.get("")
def portfolio_state(
    refresh: bool = False,
    position_limit: int = 5,
    position_offset: int = 0,
    transaction_limit: int = 10,
    transaction_offset: int = 0,
    db: Session = Depends(get_db),
    user: User = Depends(require_user),
):
    if position_limit < 1:
        position_limit = 5
    if position_limit > 100:
        position_limit = 100
    if position_offset < 0:
        position_offset = 0
    if transaction_limit < 1:
        transaction_limit = 10
    if transaction_limit > 100:
        transaction_limit = 100
    if transaction_offset < 0:
        transaction_offset = 0
    state = get_user_portfolio_state(
        db,
        user.id,
        {"refreshPrices": refresh},
        position_limit=position_limit,
        position_offset=position_offset,
        transaction_limit=transaction_limit,
        transaction_offset=transaction_offset,
    )
    return {"user": _user_payload(user), **state}


def _apply_cash_adjustment(
    db: Session,
    user: User,
    body: dict[str, Any],
    *,
    force_add: bool = False,
):
    raw_amount = normalize_numeric_input(str(body.get("amountToman") or ""))
    if not raw_amount:
        return error(400, "مبلغ نامعتبر است. / Invalid amount.")
    try:
        amount = Decimal(raw_amount)
    except Exception:  # noqa: BLE001
        return error(400, "مبلغ نامعتبر است. / Invalid amount.")
    if amount <= 0:
        return error(400, "مبلغ باید بزرگتر از صفر باشد. / Amount must be positive.")

    # `add_cash` legacy endpoint only ever deposits.
    direction = "add" if force_add else str(body.get("direction") or "add")

    if direction == "deduct":
        if amount > user.balance:
            return error(
                400,
                f"مبلغ برداشت بیشتر از موجودی نقد است. موجودی: {dec_str(user.balance)} "
                f"تومان. / Withdrawal exceeds the available cash balance of "
                f"{dec_str(user.balance)} Toman.",
            )
        user.balance = user.balance - amount
    else:
        user.balance = user.balance + amount
    db.commit()
    return {
        "ok": True,
        "user": _user_payload(user),
        **get_user_portfolio_state(db, user.id),
    }


@router.post("/cash-adjust")
def cash_adjust(
    body: Optional[dict[str, Any]] = Body(default=None),
    db: Session = Depends(get_db),
    user: User = Depends(require_user),
):
    return _apply_cash_adjustment(db, user, body or {})


@router.post("/add-cash")
def add_cash(
    body: Optional[dict[str, Any]] = Body(default=None),
    db: Session = Depends(get_db),
    user: User = Depends(require_user),
):
    return _apply_cash_adjustment(db, user, body or {}, force_add=True)
