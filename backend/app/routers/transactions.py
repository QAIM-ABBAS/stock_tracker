"""Transaction log endpoints: /api/transactions (POST / PUT / DELETE)."""

from __future__ import annotations

from datetime import datetime, timezone
from decimal import Decimal, ROUND_FLOOR
from typing import Any, Optional

from fastapi import APIRouter, Body, Depends, Request
from sqlalchemy import and_, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..deps import error, require_user
from ..models import Broker, CashAccount, Symbol, Transaction, User
from ..security import get_or_create_cash_account
from ..services.calculator import (
    FeeSettings,
    InsufficientSharesError,
    TransactionRecord,
    calculate_buy_from_amount,
    calculate_position,
)
from ..services.portfolio_service import get_user_portfolio_state
from ..utils.format import dec_str, normalize_numeric_input
from ..utils.jalali import jalali_to_gregorian_utc

router = APIRouter(prefix="/api/transactions", tags=["transactions"])


def _aware(value: datetime) -> datetime:
    return value if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)


def _parse_transaction_date(jalali_str: Optional[str], iso_str: Optional[str]) -> datetime:
    if jalali_str and jalali_str.strip():
        return jalali_to_gregorian_utc(jalali_str.strip())
    if iso_str:
        try:
            parsed = datetime.fromisoformat(str(iso_str).replace("Z", "+00:00"))
            return _aware(parsed)
        except ValueError:
            pass
    return datetime.now(timezone.utc)


def _record(tx: Transaction) -> TransactionRecord:
    return TransactionRecord(
        id=tx.id,
        type=tx.type,  # type: ignore[arg-type]
        price_toman=tx.price_toman,
        shares=tx.shares,
        date=_aware(tx.date),
    )


def _user_payload(user: User) -> dict[str, Any]:
    return {
        "id": user.id,
        "email": user.email,
        "username": user.username,
        "fullName": user.full_name,
    }


@router.post("")
def create_transaction(
    request: Request,
    body: Optional[dict[str, Any]] = Body(default=None),
    db: Session = Depends(get_db),
    user: User = Depends(require_user),
):
    body = body or {}
    symbol_id = int(body.get("symbolId") or 0)
    tx_type = "sell" if body.get("type") == "sell" else "buy"
    price_raw = normalize_numeric_input(str(body.get("priceToman") or ""))
    shares_raw = normalize_numeric_input(str(body.get("shares") or ""))
    amount_raw = normalize_numeric_input(str(body.get("investedAmountToman") or ""))
    note = str(body.get("note") or "").strip()
    broker_id_raw = body.get("brokerId")
    if broker_id_raw in (None, ""):
        return error(
            400,
            "انتخاب کارگزاری الزامی است. ابتدا یک کارگزاری اضافه کنید. / "
            "A broker is required to trade. Add a broker first.",
        )
    broker_id = int(broker_id_raw)

    if not symbol_id or not price_raw or Decimal(price_raw) <= 0:
        return error(
            400,
            "نماد و قیمت معتبر الزامی است. / Valid symbol and price are required.",
        )

    symbol = db.execute(select(Symbol).where(Symbol.id == symbol_id)).scalars().first()
    if symbol is None:
        return error(404, "Symbol not found")

    broker = (
        db.execute(select(Broker).where(Broker.id == broker_id, Broker.user_id == user.id))
        .scalars()
        .first()
    )
    if broker is None:
        return error(404, "Broker not found or does not belong to you.")

    try:
        tx_date = _parse_transaction_date(body.get("jalaliDate"), body.get("date"))
    except ValueError as exc:
        return error(400, str(exc) or "تاریخ شمسی نامعتبر است. / Invalid Jalali date.")

    final_shares: Decimal
    invested_input: Optional[Decimal] = None
    leftover_cash = Decimal("0")
    cash_account = get_or_create_cash_account(db, user.id)

    if tx_type == "buy":
        buy_fees = FeeSettings(
            buy_fee_pct=broker.buy_fee_pct,
            sell_fee_pct=broker.sell_fee_pct,
            sell_tax_pct=broker.sell_tax_pct,
        )
        if amount_raw and Decimal(amount_raw) > 0 and (
            not shares_raw or body.get("inputMode") == "amount"
        ):
            conversion = calculate_buy_from_amount(amount_raw, price_raw, fees=buy_fees)
            if conversion.shares <= 0:
                return error(
                    400,
                    "مبلغ سرمایه‌گذاری کمتر از قیمت یک سهم است (با احتساب کارمزد). / "
                    "Invested amount is less than 1 share price including fees.",
                )
            final_shares = conversion.shares
            invested_input = conversion.cost_with_fees_toman
            leftover_cash = conversion.leftover_cash_toman
        elif shares_raw and Decimal(shares_raw) > 0:
            final_shares = Decimal(shares_raw).to_integral_value(rounding=ROUND_FLOOR)
            raw_cost = final_shares * Decimal(price_raw)
            invested_input = raw_cost + (raw_cost * broker.buy_fee_pct)
            leftover_cash = Decimal("0")
        else:
            return error(
                400,
                "تعداد سهام یا مبلغ سرمایه‌گذاری را وارد کنید. / "
                "Enter either share count or invested amount.",
            )

        # Every buy spends from the uninvested cash wallet (cost including buy fee).
        if invested_input is not None and cash_account.balance_toman < invested_input:
            return error(
                400,
                f"موجودی نقد کافی نیست. موجودی: {dec_str(cash_account.balance_toman)} تومان، "
                f"هزینه خرید: {dec_str(invested_input)} تومان. / Insufficient cash balance. "
                f"Available: {dec_str(cash_account.balance_toman)} Toman, "
                f"cost: {dec_str(invested_input)} Toman.",
            )
    else:
        if not shares_raw or Decimal(shares_raw) <= 0:
            return error(
                400,
                "تعداد سهام فروش باید بزرگتر از صفر باشد. / Sell share count must be positive.",
            )
        final_shares = Decimal(shares_raw).to_integral_value(rounding=ROUND_FLOOR)

    existing_txs = (
        db.execute(
            select(Transaction)
            .where(
                and_(
                    Transaction.user_id == user.id,
                    Transaction.symbol_id == symbol_id,
                )
            )
            .order_by(Transaction.date.asc(), Transaction.id.asc())
        )
        .scalars()
        .all()
    )

    # A sell may only use a broker the user bought this symbol from.
    if tx_type == "sell":
        eligible_broker_ids = {
            tx.broker_id
            for tx in existing_txs
            if tx.type == "buy" and tx.broker_id is not None
        }
        if broker_id not in eligible_broker_ids:
            return error(
                400,
                "فقط می‌توانید از کارگزاری‌ای که از آن این نماد را خریداری کرده‌اید، بفروشید. / "
                "You can only sell this symbol through a broker you bought it from.",
            )

    try:
        calculate_position(
            symbol_id=symbol.id,
            ticker=symbol.ticker,
            transactions=[_record(tx) for tx in existing_txs]
            + [
                TransactionRecord(
                    id=999_999_999,
                    type=tx_type,  # type: ignore[arg-type]
                    price_toman=Decimal(price_raw),
                    shares=final_shares,
                    date=tx_date,
                    # The pending transaction carries its broker's fee rates so the
                    # position preview prices the sell fee-inclusive.
                    buy_fee_pct=broker.buy_fee_pct,
                    sell_fee_pct=broker.sell_fee_pct,
                    sell_tax_pct=broker.sell_tax_pct,
                )
            ],
            current_price_toman=symbol.last_trade_price_toman,
            fees=FeeSettings(
                buy_fee_pct=broker.buy_fee_pct,
                sell_fee_pct=broker.sell_fee_pct,
                sell_tax_pct=broker.sell_tax_pct,
            ),
        )
    except InsufficientSharesError as exc:
        return error(
            400,
            f"تعداد فروش ({exc.requested} سهم) بیشتر از موجودی قابل فروش ({exc.available} سهم) "
            f"در نماد {symbol.ticker} است. / Cannot sell {exc.requested} shares; only "
            f"{exc.available} held.",
        )
    except ValueError as exc:
        return error(400, str(exc))

    db.add(
        Transaction(
            user_id=user.id,
            symbol_id=symbol_id,
            broker_id=broker.id if broker else None,
            type=tx_type,
            price_toman=Decimal(price_raw),
            shares=final_shares,
            invested_amount_input_toman=invested_input,
            leftover_cash_toman=leftover_cash,
            date=tx_date,
            note=note or None,
        )
    )
    if tx_type == "buy" and invested_input is not None:
        cash_account.balance_toman = cash_account.balance_toman - invested_input
        cash_account.updated_at = datetime.now(timezone.utc)
    elif tx_type == "sell":
        gross_proceeds = final_shares * Decimal(price_raw)
        exit_rate = broker.sell_fee_pct + broker.sell_tax_pct
        proceeds = gross_proceeds * (Decimal("1") - exit_rate)
        cash_account.balance_toman = cash_account.balance_toman + proceeds
        cash_account.updated_at = datetime.now(timezone.utc)
    db.commit()

    state = get_user_portfolio_state(db, user.id)
    return {
        "ok": True,
        "user": _user_payload(user),
        "leftoverCashToman": _fixed0(leftover_cash),
        "computedShares": _fixed0(final_shares),
        **state,
    }


def _fixed0(value: Decimal) -> str:
    return str(value.to_integral_value(rounding=ROUND_FLOOR))


@router.put("")
def update_transaction(
    request: Request,
    body: Optional[dict[str, Any]] = Body(default=None),
    db: Session = Depends(get_db),
    user: User = Depends(require_user),
):
    body = body or {}
    tx_id = int(body.get("id") or 0)
    tx_type = "sell" if body.get("type") == "sell" else "buy"
    price_raw = normalize_numeric_input(str(body.get("priceToman") or ""))
    shares_raw = normalize_numeric_input(str(body.get("shares") or ""))
    amount_raw = normalize_numeric_input(str(body.get("investedAmountToman") or ""))
    note = str(body.get("note") or "").strip()
    broker_id_raw = body.get("brokerId")
    if broker_id_raw in (None, ""):
        return error(
            400,
            "انتخاب کارگزاری الزامی است. ابتدا یک کارگزاری اضافه کنید. / "
            "A broker is required to trade. Add a broker first.",
        )
    broker_id = int(broker_id_raw)

    existing_tx = (
        db.execute(
            select(Transaction)
            .where(and_(Transaction.id == tx_id, Transaction.user_id == user.id))
            .limit(1)
        )
        .scalars()
        .first()
    )
    if existing_tx is None:
        return error(404, "Transaction not found")

    symbol = (
        db.execute(select(Symbol).where(Symbol.id == existing_tx.symbol_id))
        .scalars()
        .first()
    )

    broker = (
        db.execute(select(Broker).where(Broker.id == broker_id, Broker.user_id == user.id))
        .scalars()
        .first()
    )
    if broker is None:
        return error(404, "Broker not found or does not belong to you.")

    try:
        tx_date = _parse_transaction_date(
            body.get("jalaliDate"),
            body.get("date") or _aware(existing_tx.date).isoformat(),
        )
    except ValueError as exc:
        return error(400, str(exc) or "Invalid Jalali date")

    final_shares: Decimal
    invested_input: Optional[Decimal] = None
    leftover_cash = Decimal("0")
    cash_account = get_or_create_cash_account(db, user.id)

    # Undoing the edited row first returns its cash to the wallet: a buy releases the
    # amount it consumed (cost including buy fee), a sell takes back the net proceeds
    # it added (gross minus sell fee and tax).
    old_type = existing_tx.type
    old_broker = existing_tx.broker
    old_invested = Decimal(str(existing_tx.invested_amount_input_toman or 0))
    if old_type == "sell" and old_broker is not None:
        old_gross = Decimal(str(existing_tx.shares)) * Decimal(str(existing_tx.price_toman))
        old_exit_rate = old_broker.sell_fee_pct + old_broker.sell_tax_pct
        old_proceeds = old_gross * (Decimal("1") - old_exit_rate)
    else:
        old_proceeds = Decimal("0")
    released_cash = old_invested if old_type == "buy" else -old_proceeds
    available_cash = cash_account.balance_toman + released_cash

    buy_fees = FeeSettings(
        buy_fee_pct=broker.buy_fee_pct,
        sell_fee_pct=broker.sell_fee_pct,
        sell_tax_pct=broker.sell_tax_pct,
    )
    if tx_type == "buy" and body.get("inputMode") == "amount" and amount_raw and Decimal(amount_raw) > 0:
        conversion = calculate_buy_from_amount(amount_raw, price_raw, fees=buy_fees)
        final_shares = conversion.shares
        invested_input = conversion.cost_with_fees_toman
        leftover_cash = conversion.leftover_cash_toman
    else:
        raw_shares = shares_raw or str(existing_tx.shares)
        final_shares = Decimal(raw_shares).to_integral_value(rounding=ROUND_FLOOR)
        if tx_type == "buy":
            # Legacy amount-based buys keep their recorded invested amount and leftover
            # cash when the user only edits other fields.
            unchanged = (
                old_type == "buy"
                and final_shares == existing_tx.shares
                and Decimal(price_raw) == existing_tx.price_toman
            )
            if unchanged:
                invested_input = existing_tx.invested_amount_input_toman
                leftover_cash = existing_tx.leftover_cash_toman or Decimal("0")
            else:
                raw_cost = final_shares * Decimal(price_raw)
                invested_input = raw_cost + (raw_cost * broker.buy_fee_pct)
                leftover_cash = Decimal("0")
        else:
            invested_input = None

    if tx_type == "buy" and invested_input is not None and available_cash < invested_input:
        return error(
            400,
            f"موجودی نقد کافی نیست. موجودی: {dec_str(available_cash)} تومان، "
            f"هزینه خرید: {dec_str(invested_input)} تومان. / Insufficient cash balance. "
            f"Available: {dec_str(available_cash)} Toman, cost: {dec_str(invested_input)} Toman.",
        )

    all_symbol_txs = (
        db.execute(
            select(Transaction).where(
                and_(
                    Transaction.user_id == user.id,
                    Transaction.symbol_id == existing_tx.symbol_id,
                )
            )
        )
        .scalars()
        .all()
    )

    # A sell may only use a broker the user bought this symbol from.
    if tx_type == "sell":
        eligible_broker_ids = {
            tx.broker_id
            for tx in all_symbol_txs
            if tx.type == "buy" and tx.broker_id is not None
        }
        if broker_id not in eligible_broker_ids:
            return error(
                400,
                "فقط می‌توانید از کارگزاری‌ای که از آن این نماد را خریداری کرده‌اید، بفروشید. / "
                "You can only sell this symbol through a broker you bought it from.",
            )

    records = []
    for tx in all_symbol_txs:
        if tx.id == tx_id:
            records.append(
                TransactionRecord(
                    id=tx.id,
                    type=tx_type,  # type: ignore[arg-type]
                    price_toman=Decimal(price_raw),
                    shares=final_shares,
                    date=tx_date,
                    # The pending transaction carries its broker's fee rates.
                    buy_fee_pct=broker.buy_fee_pct,
                    sell_fee_pct=broker.sell_fee_pct,
                    sell_tax_pct=broker.sell_tax_pct,
                )
            )
        else:
            records.append(_record(tx))

    try:
        calculate_position(
            symbol_id=existing_tx.symbol_id,
            ticker=symbol.ticker if symbol else "",
            transactions=records,
            current_price_toman=(
                symbol.last_trade_price_toman if symbol else Decimal(price_raw)
            ),
            fees=buy_fees,
        )
    except InsufficientSharesError as exc:
        return error(
            400,
            f"ویرایش نامعتبر: موجودی سهام منفی می‌شود (موجودی: {exc.available} سهم). / "
            "Invalid edit: insufficient shares.",
        )
    except ValueError as exc:
        return error(400, str(exc))

    existing_tx.type = tx_type
    existing_tx.price_toman = Decimal(price_raw)
    existing_tx.shares = final_shares
    existing_tx.broker_id = broker.id
    existing_tx.invested_amount_input_toman = invested_input
    existing_tx.leftover_cash_toman = leftover_cash
    existing_tx.date = tx_date
    existing_tx.note = note or None
    existing_tx.updated_at = datetime.now(timezone.utc)

    # Re-apply the cash effect on top of the released amount computed above (fee-inclusive).
    if tx_type == "buy" and invested_input is not None:
        cash_account.balance_toman = available_cash - invested_input
    elif tx_type == "sell":
        gross_proceeds = final_shares * Decimal(price_raw)
        exit_rate = broker.sell_fee_pct + broker.sell_tax_pct
        cash_account.balance_toman = available_cash + gross_proceeds * (Decimal("1") - exit_rate)
    else:
        cash_account.balance_toman = available_cash
    cash_account.updated_at = datetime.now(timezone.utc)
    db.commit()

    return {
        "ok": True,
        "user": _user_payload(user),
        **get_user_portfolio_state(db, user.id),
    }


@router.delete("")
def delete_transaction(
    request: Request,
    id: int = 0,  # noqa: A002 - matches the query parameter name used by the UI
    db: Session = Depends(get_db),
    user: User = Depends(require_user),
):
    if not id:
        return error(400, "Missing transaction id")

    existing_tx = (
        db.execute(
            select(Transaction)
            .where(and_(Transaction.id == id, Transaction.user_id == user.id))
            .limit(1)
        )
        .scalars()
        .first()
    )
    if existing_tx is None:
        return error(404, "Transaction not found")

    remaining = (
        db.execute(
            select(Transaction).where(
                and_(
                    Transaction.user_id == user.id,
                    Transaction.symbol_id == existing_tx.symbol_id,
                )
            )
        )
        .scalars()
        .all()
    )

    try:
        calculate_position(
            symbol_id=existing_tx.symbol_id,
            ticker="",
            transactions=[_record(tx) for tx in remaining if tx.id != id],
            current_price_toman="1000",
        )
    except InsufficientSharesError:
        return error(
            400,
            "حذف این خرید ممکن نیست زیرا در تاریخ‌های بعدی فروش روی این سهام ثبت شده است. "
            "ابتدا تراکنش فروش را حذف کنید. / Cannot delete buy lot because subsequent sell "
            "transactions depend on it.",
        )
    except ValueError as exc:
        return error(400, str(exc))

    db.delete(existing_tx)
    # Refund cash if deleting a buy or sell
    cash_account = get_or_create_cash_account(db, user.id)
    if existing_tx.type == "buy" and existing_tx.invested_amount_input_toman:
        cash_account.balance_toman = cash_account.balance_toman + Decimal(str(existing_tx.invested_amount_input_toman))
        cash_account.updated_at = datetime.now(timezone.utc)
    elif existing_tx.type == "sell" and existing_tx.broker is not None:
        gross_proceeds = Decimal(str(existing_tx.shares)) * Decimal(str(existing_tx.price_toman))
        exit_rate = existing_tx.broker.sell_fee_pct + existing_tx.broker.sell_tax_pct
        proceeds = gross_proceeds * (Decimal("1") - exit_rate)
        cash_account.balance_toman = cash_account.balance_toman - proceeds
        cash_account.updated_at = datetime.now(timezone.utc)
    db.commit()

    return {
        "ok": True,
        "user": _user_payload(user),
        **get_user_portfolio_state(db, user.id),
    }
