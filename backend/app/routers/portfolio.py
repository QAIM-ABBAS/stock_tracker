"""Portfolio state + inline actions: /api/portfolio."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from decimal import Decimal
from typing import Any, Optional

from fastapi import APIRouter, Body, Depends, Request
from sqlalchemy import and_, delete, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..deps import error, require_user
from ..models import ManualPrice, StockNote, Symbol, Target, Transaction, User
from ..services.portfolio_service import get_user_portfolio_state
from ..utils.format import normalize_numeric_input
from ..utils.jalali import jalali_to_gregorian_utc

router = APIRouter(prefix="/api/portfolio", tags=["portfolio"])


def _user_payload(user: User) -> dict[str, Any]:
    return {
        "id": user.id,
        "email": user.email,
        "username": user.username,
        "fullName": user.full_name,
    }


@router.get("")
def portfolio_state(
    request: Request,
    refresh: bool = False,
    db: Session = Depends(get_db),
    user: User = Depends(require_user),
):
    state = get_user_portfolio_state(db, user.id, {"refreshPrices": refresh})
    return {"user": _user_payload(user), **state}


@router.post("")
def portfolio_action(
    request: Request,
    body: Optional[dict[str, Any]] = Body(default=None),
    db: Session = Depends(get_db),
    user: User = Depends(require_user),
):
    body = body or {}
    action = str(body.get("action") or "")

    if action == "manual_price":
        symbol_id = int(body.get("symbolId") or 0)
        clear = bool(body.get("clear"))
        raw_price = normalize_numeric_input(str(body.get("priceToman") or ""))

        if not symbol_id:
            return error(400, "Invalid symbolId")

        existing = (
            db.execute(
                select(ManualPrice)
                .where(
                    and_(
                        ManualPrice.user_id == user.id,
                        ManualPrice.symbol_id == symbol_id,
                    )
                )
                .limit(1)
            )
            .scalars()
            .first()
        )

        if clear or not raw_price or Decimal(raw_price) <= 0:
            if existing is not None:
                db.delete(existing)
        elif existing is not None:
            existing.manual_price_toman = Decimal(raw_price)
            existing.is_active = True
            existing.updated_at = datetime.now(timezone.utc)
        else:
            db.add(
                ManualPrice(
                    user_id=user.id,
                    symbol_id=symbol_id,
                    manual_price_toman=Decimal(raw_price),
                    is_active=True,
                )
            )

        db.commit()
        return {"ok": True, **get_user_portfolio_state(db, user.id)}

    if action == "save_target":
        symbol_id = int(body.get("symbolId") or 0)
        target_price = normalize_numeric_input(str(body.get("targetPriceToman") or ""))
        stop_price = normalize_numeric_input(str(body.get("stopPriceToman") or ""))
        horizon_months = int(body.get("horizonMonths") or 3)
        rationale = str(body.get("rationale") or "").strip()

        now = datetime.now(timezone.utc)
        horizon_end: datetime
        if body.get("horizonEndJalali"):
            try:
                horizon_end = jalali_to_gregorian_utc(str(body["horizonEndJalali"]))
            except ValueError:
                horizon_end = now + timedelta(days=horizon_months * 30)
        else:
            horizon_end = now + timedelta(days=horizon_months * 30)

        existing = (
            db.execute(
                select(Target)
                .where(and_(Target.user_id == user.id, Target.symbol_id == symbol_id))
                .limit(1)
            )
            .scalars()
            .first()
        )

        values = {
            "target_price_toman": (
                Decimal(target_price) if target_price and Decimal(target_price) > 0 else None
            ),
            "stop_price_toman": (
                Decimal(stop_price) if stop_price and Decimal(stop_price) > 0 else None
            ),
            "horizon_months": horizon_months,
            "horizon_end": horizon_end,
            "rationale": rationale or None,
            "updated_at": now,
        }

        if existing is not None:
            for key, value in values.items():
                setattr(existing, key, value)
        else:
            db.add(Target(user_id=user.id, symbol_id=symbol_id, **values))

        db.commit()
        return {"ok": True, **get_user_portfolio_state(db, user.id)}

    if action == "save_note":
        symbol_id = int(body.get("symbolId") or 0)
        note = str(body.get("note") or "")

        existing = (
            db.execute(
                select(StockNote)
                .where(
                    and_(StockNote.user_id == user.id, StockNote.symbol_id == symbol_id)
                )
                .limit(1)
            )
            .scalars()
            .first()
        )

        if existing is not None:
            existing.note = note
            existing.updated_at = datetime.now(timezone.utc)
        else:
            db.add(StockNote(user_id=user.id, symbol_id=symbol_id, note=note))

        db.commit()
        return {"ok": True, **get_user_portfolio_state(db, user.id)}

    if action == "acceptance_scenario":
        # Mandatory acceptance test on فباهنر (steps 1-3).
        step = int(body.get("step") or 1)

        fabahonar = (
            db.execute(select(Symbol).where(Symbol.ticker == "فباهنر").limit(1))
            .scalars()
            .first()
        )
        if fabahonar is None:
            return error(404, "Symbol فباهنر not found")

        db.execute(
            delete(Transaction).where(
                and_(
                    Transaction.user_id == user.id,
                    Transaction.symbol_id == fabahonar.id,
                )
            )
        )
        db.execute(
            delete(ManualPrice).where(
                and_(
                    ManualPrice.user_id == user.id,
                    ManualPrice.symbol_id == fabahonar.id,
                )
            )
        )

        now = datetime.now(timezone.utc)

        def days_ago(days: int) -> datetime:
            return now - timedelta(days=days)

        rows = [
            Transaction(
                user_id=user.id,
                symbol_id=fabahonar.id,
                type="buy",
                price_toman="1503",
                shares="6653",
                invested_amount_input_toman="10000000",
                leftover_cash_toman="541",
                date=days_ago(14),
                note=(
                    "گام ۱ تست پذیرش: سرمایه‌گذاری ۱۰,۰۰۰,۰۰۰ تومان در قیمت ۱,۵۰۳ تومان "
                    "(۶,۶۵۳ سهم، مانده نقد ۵۴۱ تومان)"
                ),
            )
        ]

        if step >= 2:
            rows.append(
                Transaction(
                    user_id=user.id,
                    symbol_id=fabahonar.id,
                    type="buy",
                    price_toman="1400",
                    shares="1000",
                    invested_amount_input_toman="1400000",
                    leftover_cash_toman="0",
                    date=days_ago(7),
                    note=(
                        "گام ۲ تست پذیرش: خرید دوم به تعداد ۱,۰۰۰ سهم در قیمت ۱,۴۰۰ تومان "
                        "(میانگین موزون: ۱,۴۸۹.۵۴ تومان)"
                    ),
                )
            )

        if step >= 3:
            rows.append(
                Transaction(
                    user_id=user.id,
                    symbol_id=fabahonar.id,
                    type="sell",
                    price_toman="1600",
                    shares="2000",
                    leftover_cash_toman="0",
                    date=days_ago(2),
                    note=(
                        "گام ۳ تست پذیرش: فروش ۲,۰۰۰ سهم در قیمت ۱,۶۰۰ تومان "
                        "(سود تحقق‌یافته بدون کارمزد: ۲۲۰,۹۱۷.۵۵ تومان)"
                    ),
                )
            )

        db.add_all(rows)
        fabahonar.last_trade_price_toman = Decimal("1468")
        fabahonar.close_price_toman = Decimal("1468")
        db.commit()

        return {"ok": True, "step": step, **get_user_portfolio_state(db, user.id)}

    return error(400, "Unknown action")
