"""Broker management endpoints: /api/brokers (GET list, POST create, PUT update, DELETE delete)."""

from __future__ import annotations

from decimal import Decimal
from typing import Any, Optional

from fastapi import APIRouter, Body, Depends, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..deps import error, require_user
from ..models import Broker, Transaction, User
from ..security import get_or_create_user_settings
from ..services.portfolio_service import get_user_portfolio_state
from ..utils.format import dec_str, normalize_numeric_input

router = APIRouter(prefix="/api/brokers", tags=["brokers"])


def _user_payload(user: User) -> dict[str, Any]:
    return {
        "id": user.id,
        "email": user.email,
        "username": user.username,
        "fullName": user.full_name,
        "balance": dec_str(user.balance),
    }


def _broker_list_payload(db: Session, user_id: int) -> list[dict[str, Any]]:
    brokers = (
        db.execute(
            select(Broker)
            .where(Broker.user_id == user_id)
            .order_by(Broker.is_default.desc(), Broker.name.asc())
        )
        .scalars()
        .all()
    )
    return [_broker_payload(b) for b in brokers]


def _broker_payload(b: Broker) -> dict[str, Any]:
    return {
        "id": b.id,
        "name": b.name,
        "buyFeePct": dec_str(b.buy_fee_pct),
        "sellFeePct": dec_str(b.sell_fee_pct),
        "sellTaxPct": dec_str(b.sell_tax_pct),
        "isDefault": b.is_default,
    }


@router.get("")
def list_brokers(
    db: Session = Depends(get_db),
    user = Depends(require_user),
):
    brokers = (
        db.execute(
            select(Broker)
            .where(Broker.user_id == user.id)
            .order_by(Broker.is_default.desc(), Broker.name.asc())
        )
        .scalars()
        .all()
    )
    return {"brokers": [_broker_payload(b) for b in brokers]}


@router.post("")
def create_broker(
    body: Optional[dict[str, Any]] = Body(default=None),
    db: Session = Depends(get_db),
    user = Depends(require_user),
):
    body = body or {}
    name = str(body.get("name") or "").strip()
    if not name:
        return error(400, "Broker name is required.")

    buy_fee_raw = normalize_numeric_input(str(body.get("buyFeePct") or "0.003712"))
    sell_fee_raw = normalize_numeric_input(str(body.get("sellFeePct") or "0.003800"))
    sell_tax_raw = normalize_numeric_input(str(body.get("sellTaxPct") or "0.005000"))

    try:
        buy_fee = Decimal(buy_fee_raw)
        sell_fee = Decimal(sell_fee_raw)
        sell_tax = Decimal(sell_tax_raw)
    except Exception:
        return error(400, "Invalid fee or tax rate.")

    if buy_fee < 0 or sell_fee < 0 or sell_tax < 0:
        return error(400, "Fee and tax rates cannot be negative.")

    is_default = bool(body.get("isDefault"))

    # If setting as default, unset any existing default broker for this user.
    if is_default:
        existing_default = (
            db.execute(
                select(Broker).where(
                    Broker.user_id == user.id, Broker.is_default == True  # noqa: E712
                )
            )
            .scalars()
            .first()
        )
        if existing_default:
            existing_default.is_default = False
            db.add(existing_default)

    broker = Broker(
        user_id=user.id,
        name=name,
        buy_fee_pct=buy_fee,
        sell_fee_pct=sell_fee,
        sell_tax_pct=sell_tax,
        is_default=is_default,
    )
    db.add(broker)
    db.commit()
    db.refresh(broker)
    return {
        "ok": True,
        "user": _user_payload(user),
        "broker": _broker_payload(broker),
        "brokers": _broker_list_payload(db, user.id),
        **get_user_portfolio_state(db, user.id),
    }


@router.put("/{broker_id}")
def update_broker(
    broker_id: int,
    body: Optional[dict[str, Any]] = Body(default=None),
    db: Session = Depends(get_db),
    user = Depends(require_user),
):
    body = body or {}
    broker = (
        db.execute(
            select(Broker).where(Broker.id == broker_id, Broker.user_id == user.id)
        )
        .scalars()
        .first()
    )
    if broker is None:
        return error(404, "Broker not found")

    if "name" in body:
        name = str(body.get("name") or "").strip()
        if not name:
            return error(400, "Broker name is required.")
        broker.name = name

    if "buyFeePct" in body:
        try:
            broker.buy_fee_pct = Decimal(normalize_numeric_input(str(body.get("buyFeePct"))))
        except Exception:
            return error(400, "Invalid buy fee rate.")

    if "sellFeePct" in body:
        try:
            broker.sell_fee_pct = Decimal(normalize_numeric_input(str(body.get("sellFeePct"))))
        except Exception:
            return error(400, "Invalid sell fee rate.")

    if "sellTaxPct" in body:
        try:
            broker.sell_tax_pct = Decimal(normalize_numeric_input(str(body.get("sellTaxPct"))))
        except Exception:
            return error(400, "Invalid sell tax rate.")

    if "isDefault" in body:
        is_default = bool(body.get("isDefault"))
        if is_default and not broker.is_default:
            existing_default = (
                db.execute(
                    select(Broker).where(
                        Broker.user_id == user.id,
                        Broker.id != broker_id,
                        Broker.is_default == True,  # noqa: E712
                    )
                )
                .scalars()
                .first()
            )
            if existing_default:
                existing_default.is_default = False
                db.add(existing_default)
        broker.is_default = is_default

    db.add(broker)
    db.commit()
    db.refresh(broker)
    return {
        "ok": True,
        "user": _user_payload(user),
        "broker": _broker_payload(broker),
        "brokers": _broker_list_payload(db, user.id),
        **get_user_portfolio_state(db, user.id),
    }


@router.delete("/{broker_id}")
def delete_broker(
    broker_id: int,
    db: Session = Depends(get_db),
    user = Depends(require_user),
):
    broker = (
        db.execute(
            select(Broker).where(Broker.id == broker_id, Broker.user_id == user.id)
        )
        .scalars()
        .first()
    )
    if broker is None:
        return error(404, "Broker not found")

    if broker.is_default:
        return error(400, "Cannot delete the default broker. Set another broker as default first.")

    # A broker referenced by any transaction cannot be deleted (FK ON DELETE
    # RESTRICT at the database level, enforced here too for a clear error).
    used = (
        db.execute(select(Transaction).where(Transaction.broker_id == broker.id).limit(1))
        .scalars()
        .first()
    )
    if used is not None:
        return error(
            400,
            "نمی‌توان این کارگزاری را حذف کرد زیرا تراکنشی با آن ثبت شده است. / "
            "Cannot delete this broker; transactions reference it.",
        )

    db.delete(broker)
    db.commit()
    return {
        "ok": True,
        "user": _user_payload(user),
        "brokers": _broker_list_payload(db, user.id),
        **get_user_portfolio_state(db, user.id),
    }
