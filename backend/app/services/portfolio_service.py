"""User-scoped portfolio service and idempotent daily snapshot job.

Port of ``frontend/src/lib/portfolio-service.ts``. Response payloads keep the exact
shape the existing React UI consumes (camelCase keys, money rendered as strings).
"""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any, Optional

from sqlalchemy import and_, select
from sqlalchemy.orm import Session

from ..models import Broker, ManualPrice, Snapshot, StockNote, Symbol, Target, Transaction
from ..providers.price_provider import MarketScheduleConfig, default_price_provider, get_tehran_market_status
from ..security import get_or_create_cash_account, get_or_create_user_settings
from ..utils.format import dec_str, to_fixed
from ..utils.jalali import format_jalali_date
from .calculator import (
    FeeSettings,
    PortfolioResult,
    PositionResult,
    TransactionRecord,
    calculate_portfolio,
    calculate_position,
)

UTC = timezone.utc
ZERO = Decimal("0")


# ----------------------------------------------------------------- small helpers
def _aware(value: datetime) -> datetime:
    """SQLite returns naive datetimes; treat them as UTC like PostgreSQL would."""
    return value if value.tzinfo is not None else value.replace(tzinfo=UTC)


def _iso(value: datetime) -> str:
    return _aware(value).astimezone(UTC).isoformat().replace("+00:00", "Z")


def _iso_date(value: datetime) -> str:
    return _aware(value).astimezone(UTC).date().isoformat()


def _today_iso() -> str:
    return datetime.now(UTC).date().isoformat()


def _metrics_payload(metrics) -> dict[str, str]:
    return {
        "avgCostToman": to_fixed(metrics.avg_cost_toman, 2),
        "totalCostToman": to_fixed(metrics.total_cost_toman, 0),
        "currentValueToman": to_fixed(metrics.current_value_toman, 0),
        "unrealizedPlToman": to_fixed(metrics.unrealized_pl_toman, 0),
        "unrealizedPlPct": to_fixed(metrics.unrealized_pl_pct, 2),
        "realizedPlToman": to_fixed(metrics.realized_pl_toman, 0),
        "realizedPlPct": to_fixed(metrics.realized_pl_pct, 2),
        "totalPlToman": to_fixed(metrics.total_pl_toman, 0),
        "totalPlPct": to_fixed(metrics.total_pl_pct, 2),
    }


def _summary_metrics_payload(metrics) -> dict[str, str]:
    return {
        "totalInvestedToman": to_fixed(metrics.total_cost_toman, 0),
        "currentValueToman": to_fixed(metrics.current_value_toman, 0),
        "totalUnrealizedPlToman": to_fixed(metrics.unrealized_pl_toman, 0),
        "totalUnrealizedPlPct": to_fixed(metrics.unrealized_pl_pct, 2),
        "totalRealizedPlToman": to_fixed(metrics.realized_pl_toman, 0),
        "totalPlToman": to_fixed(metrics.total_pl_toman, 0),
        "totalPlPct": to_fixed(metrics.total_pl_pct, 2),
    }


def _performer_payload(performer) -> Optional[dict[str, Any]]:
    if performer is None:
        return None
    return {
        "symbolId": performer.symbol_id,
        "ticker": performer.ticker,
        "nameFa": performer.name_fa,
        "nameEn": performer.name_en,
        "unrealizedPlPct": to_fixed(performer.unrealized_pl_pct, 2),
        "unrealizedPlToman": to_fixed(performer.unrealized_pl_toman, 0),
    }


def _to_record(tx: Transaction) -> TransactionRecord:
    return TransactionRecord(
        id=tx.id,
        type=tx.type,  # type: ignore[arg-type]
        price_toman=tx.price_toman,
        shares=tx.shares,
        date=_aware(tx.date),
        invested_amount_input_toman=tx.invested_amount_input_toman,
        leftover_cash_toman=tx.leftover_cash_toman or ZERO,
        note=tx.note,
        buy_fee_pct=tx.broker.buy_fee_pct if tx.broker else None,
        sell_fee_pct=tx.broker.sell_fee_pct if tx.broker else None,
        sell_tax_pct=tx.broker.sell_tax_pct if tx.broker else None,
    )


# ------------------------------------------------------------------ price refresh
def _refresh_quotes(
    db: Session,
    symbols_to_refresh: list[Symbol],
    schedule: MarketScheduleConfig,
) -> None:
    """Fetches quotes concurrently, then persists them and updates the in-memory rows."""
    with ThreadPoolExecutor(max_workers=min(8, max(1, len(symbols_to_refresh)))) as pool:
        futures = [
            pool.submit(
                default_price_provider.fetch_quote,
                sym.tsetmc_ins_code,
                sym.ticker,
                schedule,
            )
            for sym in symbols_to_refresh
        ]
        quotes = [future.result() for future in futures]

    changed = False
    for sym, quote in zip(symbols_to_refresh, quotes):
        if quote is None:
            continue
        sym.last_trade_price_toman = quote.last_trade_price_toman
        sym.close_price_toman = quote.close_price_toman
        sym.prev_close_toman = quote.prev_close_toman
        sym.daily_change_pct = quote.daily_change_pct.quantize(Decimal("0.01"))
        sym.volume = quote.volume.to_integral_value()
        sym.trade_value_toman = quote.trade_value_toman.to_integral_value()
        sym.high_toman = quote.high_toman
        sym.low_toman = quote.low_toman
        sym.price_source = quote.source
        sym.price_updated_at = quote.fetched_at
        changed = True

    if changed:
        db.commit()


# ------------------------------------------------------------------ main service
def get_user_portfolio_state(
    db: Session,
    user_id: int,
    options: Optional[dict[str, Any]] = None,
) -> dict[str, Any]:
    options = options or {}
    refresh_prices = bool(options.get("refreshPrices"))

    settings_row = get_or_create_user_settings(db, user_id)
    cash_account = get_or_create_cash_account(db, user_id)

    all_symbols = db.execute(select(Symbol)).scalars().all()
    user_txs = (
        db.execute(
            select(Transaction)
            .where(Transaction.user_id == user_id)
            .order_by(Transaction.date.asc(), Transaction.id.asc())
        )
        .scalars()
        .all()
    )
    user_manuals = (
        db.execute(select(ManualPrice).where(ManualPrice.user_id == user_id)).scalars().all()
    )
    user_targets = (
        db.execute(select(Target).where(Target.user_id == user_id)).scalars().all()
    )
    user_notes = (
        db.execute(select(StockNote).where(StockNote.user_id == user_id)).scalars().all()
    )
    user_brokers = (
        db.execute(
            select(Broker)
            .where(Broker.user_id == user_id)
            .order_by(Broker.is_default.desc(), Broker.name.asc())
        )
        .scalars()
        .all()
    )
    user_snapshots = (
        db.execute(
            select(Snapshot)
            .where(Snapshot.user_id == user_id)
            .order_by(Snapshot.snapshot_date.asc())
        )
        .scalars()
        .all()
    )

    schedule = MarketScheduleConfig(
        market_days=settings_row.market_days,
        market_open_time=settings_row.market_open_time,
        market_close_time=settings_row.market_close_time,
    )
    market_status = get_tehran_market_status(schedule)

    symbol_ids_with_txs = {tx.symbol_id for tx in user_txs}
    if refresh_prices and symbol_ids_with_txs:
        held = [s for s in all_symbols if s.id in symbol_ids_with_txs]
        _refresh_quotes(db, held, schedule)

    sym_by_id = {s.id: s for s in all_symbols}
    manual_by_sym = {m.symbol_id: m for m in user_manuals if m.is_active}
    target_by_sym = {t.symbol_id: t for t in user_targets}
    note_by_sym = {n.symbol_id: n for n in user_notes}

    txs_by_symbol: dict[int, list[Transaction]] = {}
    for tx in user_txs:
        txs_by_symbol.setdefault(tx.symbol_id, []).append(tx)

    raw_positions: list[PositionResult] = []
    enriched_positions: list[dict[str, Any]] = []

    for symbol_id, symbol_txs in txs_by_symbol.items():
        sym = sym_by_id.get(symbol_id)
        if sym is None:
            continue

        manual = manual_by_sym.get(symbol_id)
        effective_price = (
            manual.manual_price_toman if manual is not None else sym.last_trade_price_toman
        )

        if manual is not None:
            price_badge = "manual"
        elif market_status.is_open and sym.price_source == "tsetmc_live":
            price_badge = "live"
        else:
            price_badge = "last_session"

        price_updated_at = _iso(manual.updated_at if manual is not None else sym.price_updated_at)

        # Effective exit fees for this position: the broker of the latest buy lot.
        symbol_buy_txs = [tx for tx in symbol_txs if tx.type == "buy" and tx.broker_id is not None]
        effective_broker_tx = symbol_buy_txs[-1] if symbol_buy_txs else None
        effective_broker = effective_broker_tx.broker if effective_broker_tx else None
        symbol_fees = FeeSettings(
            buy_fee_pct=effective_broker.buy_fee_pct if effective_broker else Decimal("0"),
            sell_fee_pct=effective_broker.sell_fee_pct if effective_broker else Decimal("0"),
            sell_tax_pct=effective_broker.sell_tax_pct if effective_broker else Decimal("0"),
        )

        calc = calculate_position(
            symbol_id=sym.id,
            ticker=sym.ticker,
            transactions=[_to_record(tx) for tx in symbol_txs],
            current_price_toman=effective_price,
            fees=symbol_fees,
            name_fa=sym.name_fa,
            name_en=sym.name_en,
        )
        raw_positions.append(calc)

        target = target_by_sym.get(symbol_id)
        alert_status = "normal"
        current_price_dec = Decimal(str(effective_price))
        if calc.shares_held > ZERO and target is not None:
            if target.target_price_toman is not None and current_price_dec >= target.target_price_toman:
                alert_status = "target_crossed"
            elif target.stop_price_toman is not None and current_price_dec <= target.stop_price_toman:
                alert_status = "stop_crossed"

        # ---- per-stock price history from snapshots + transaction markers
        history: dict[str, dict[str, Any]] = {}
        for snap in user_snapshots:
            if snap.symbol_id != symbol_id:
                continue
            history[snap.snapshot_date] = {
                "date": snap.snapshot_date,
                "jalaliDateFa": format_jalali_date(snap.snapshot_date, "fa"),
                "jalaliDateEn": format_jalali_date(snap.snapshot_date, "en"),
                "priceToman": float(snap.price_toman),
                "buyMarkerPrice": None,
                "buyShares": None,
                "sellMarkerPrice": None,
                "sellShares": None,
                "source": "snapshot",
            }

        for tx in symbol_txs:
            date_str = _iso_date(tx.date)
            point = history.get(date_str) or {
                "date": date_str,
                "jalaliDateFa": format_jalali_date(tx.date, "fa"),
                "jalaliDateEn": format_jalali_date(tx.date, "en"),
                "priceToman": float(tx.price_toman),
                "buyMarkerPrice": None,
                "buyShares": None,
                "sellMarkerPrice": None,
                "sellShares": None,
                "source": "transaction_log",
            }
            if tx.type == "buy":
                point["buyMarkerPrice"] = float(tx.price_toman)
                point["buyShares"] = (point["buyShares"] or 0) + float(tx.shares)
            else:
                point["sellMarkerPrice"] = float(tx.price_toman)
                point["sellShares"] = (point["sellShares"] or 0) + float(tx.shares)
            history[date_str] = point

        today = _today_iso()
        today_point = history.get(today)
        if today_point is None:
            history[today] = {
                "date": today,
                "jalaliDateFa": format_jalali_date(datetime.now(UTC), "fa"),
                "jalaliDateEn": format_jalali_date(datetime.now(UTC), "en"),
                "priceToman": float(effective_price),
                "buyMarkerPrice": None,
                "buyShares": None,
                "sellMarkerPrice": None,
                "sellShares": None,
                "source": "manual_override" if price_badge == "manual" else "tsetmc_session",
            }
        else:
            today_point["priceToman"] = float(effective_price)

        price_history_series = [history[key] for key in sorted(history.keys())]

        enriched_positions.append(
            {
                "symbolId": sym.id,
                "ticker": sym.ticker,
                "nameFa": sym.name_fa,
                "nameEn": sym.name_en,
                "sectorFa": sym.sector_fa,
                "sectorEn": sym.sector_en,
                "tsetmcInsCode": sym.tsetmc_ins_code,
                "sharesHeld": dec_str(calc.shares_held),
                "currentPriceToman": dec_str(calc.current_price_toman),
                "closePriceToman": dec_str(sym.close_price_toman),
                "prevCloseToman": dec_str(sym.prev_close_toman),
                "dailyChangePct": dec_str(sym.daily_change_pct),
                "volume": dec_str(sym.volume),
                "highToman": dec_str(sym.high_toman),
                "lowToman": dec_str(sym.low_toman),
                "priceBadge": price_badge,
                "priceSourceLabel": (
                    "Manual Override"
                    if price_badge == "manual"
                    else "TSETMC Live"
                    if price_badge == "live"
                    else "TSETMC Last Session"
                ),
                "priceUpdatedAt": price_updated_at,
                "manualOverridePriceToman": (
                    dec_str(manual.manual_price_toman) if manual is not None else None
                ),
                "totalLeftoverCashToman": dec_str(calc.total_leftover_cash_toman),
                "note": note_by_sym[symbol_id].note if symbol_id in note_by_sym else "",
                "target": {
                    "targetPriceToman": (
                        dec_str(target.target_price_toman)
                        if target is not None and target.target_price_toman is not None
                        else None
                    ),
                    "stopPriceToman": (
                        dec_str(target.stop_price_toman)
                        if target is not None and target.stop_price_toman is not None
                        else None
                    ),
                    "horizonMonths": (
                        target.horizon_months if target is not None else 3
                    ) or 3,
                    "horizonEnd": (
                        _iso(target.horizon_end)
                        if target is not None and target.horizon_end is not None
                        else None
                    ),
                    "rationale": target.rationale if target is not None else None,
                    "alertStatus": alert_status,
                },
                "withFees": _metrics_payload(calc.with_fees),
                "lotHistory": [
                    {
                        "transactionId": lot.transaction_id,
                        "type": lot.type,
                        "date": lot.date,
                        "jalaliDateFa": format_jalali_date(lot.date, "fa"),
                        "jalaliDateEn": format_jalali_date(lot.date, "en"),
                        "priceToman": lot.price_toman,
                        "shares": lot.shares,
                        "lotValueToman": lot.lot_value_toman,
                        "feeToman": lot.fee_toman,
                        "sharesAfter": lot.shares_after,
                        "avgCostAfter": lot.avg_cost_after,
                        "realizedPl": lot.realized_pl,
                        "leftoverCashToman": lot.leftover_cash_toman,
                        "note": lot.note,
                    }
                    for lot in calc.lot_history
                ],
                "priceHistorySeries": price_history_series,
            }
        )

    portfolio_calc: PortfolioResult = calculate_portfolio(raw_positions)
    active_totals = portfolio_calc.with_fees

    # ---- chart 1: portfolio value over time vs invested capital
    by_date: dict[str, dict[str, Decimal]] = {}
    for snap in user_snapshots:
        bucket = by_date.setdefault(
            snap.snapshot_date, {"invested": ZERO, "value": ZERO}
        )
        bucket["invested"] += snap.total_cost_toman
        bucket["value"] += snap.current_value_toman

    today_str = _today_iso()
    if raw_positions:
        by_date[today_str] = {
            "invested": active_totals.total_cost_toman,
            "value": active_totals.current_value_toman,
        }

    portfolio_timeline = [
        {
            "date": date_str,
            "jalaliDateFa": format_jalali_date(date_str, "fa"),
            "jalaliDateEn": format_jalali_date(date_str, "en"),
            "investedToman": float(to_fixed(values["invested"], 0)),
            "portfolioValueToman": float(to_fixed(values["value"], 0)),
            "netPlToman": float(to_fixed(values["value"] - values["invested"], 0)),
        }
        for date_str, values in sorted(by_date.items())
    ]

    # ---- chart 2: P/L per stock
    pl_by_stock = []
    for pos in enriched_positions:
        metrics = pos["withFees"]
        pl_by_stock.append(
            {
                "symbolId": pos["symbolId"],
                "ticker": pos["ticker"],
                "nameFa": pos["nameFa"],
                "nameEn": pos["nameEn"],
                "unrealizedPlToman": float(metrics["unrealizedPlToman"]),
                "unrealizedPlPct": float(metrics["unrealizedPlPct"]),
                "realizedPlToman": float(metrics["realizedPlToman"]),
                "totalPlToman": float(metrics["totalPlToman"]),
            }
        )

    # ---- chart 3: allocation donut
    total_for_allocation = (
        active_totals.current_value_toman
        if active_totals.current_value_toman > ZERO
        else Decimal("1")
    )
    allocation = []
    for pos in enriched_positions:
        if float(pos["sharesHeld"]) <= 0:
            continue
        metrics = pos["withFees"]
        value = Decimal(metrics["currentValueToman"])
        allocation.append(
            {
                "symbolId": pos["symbolId"],
                "ticker": pos["ticker"],
                "nameFa": pos["nameFa"],
                "nameEn": pos["nameEn"],
                "sectorFa": pos["sectorFa"],
                "sectorEn": pos["sectorEn"],
                "valueToman": float(to_fixed(value, 0)),
                "weightPct": float(to_fixed((value / total_for_allocation) * 100, 2)),
            }
        )

    # ---- transaction list with symbol metadata and Jalali dates
    enriched_transactions = []
    for tx in reversed(user_txs):
        sym = sym_by_id.get(tx.symbol_id)
        # Actual money moved: buy includes buy fee, sell is net of sell fee + tax.
        price_dec = Decimal(str(tx.price_toman))
        shares_dec = Decimal(str(tx.shares))
        broker = tx.broker
        if tx.type == "buy":
            if tx.invested_amount_input_toman is not None:
                total_with_fees = Decimal(str(tx.invested_amount_input_toman))
            elif broker is not None:
                total_with_fees = shares_dec * price_dec * (
                    Decimal("1") + broker.buy_fee_pct
                )
            else:
                total_with_fees = shares_dec * price_dec
        else:
            if broker is not None:
                total_with_fees = shares_dec * price_dec * (
                    Decimal("1") - broker.sell_fee_pct - broker.sell_tax_pct
                )
            else:
                total_with_fees = shares_dec * price_dec
        enriched_transactions.append(
            {
                "id": tx.id,
                "symbolId": tx.symbol_id,
                "ticker": sym.ticker if sym else "",
                "nameFa": sym.name_fa if sym else "",
                "nameEn": sym.name_en if sym else "",
                "type": tx.type,
                "priceToman": dec_str(tx.price_toman),
                "shares": dec_str(tx.shares),
                "totalAmountToman": to_fixed(total_with_fees, 0),
                "investedAmountInputToman": (
                    dec_str(tx.invested_amount_input_toman)
                    if tx.invested_amount_input_toman is not None
                    else None
                ),
                "leftoverCashToman": dec_str(tx.leftover_cash_toman),
                "brokerId": tx.broker_id,
                "brokerName": tx.broker.name if tx.broker else None,
                "date": _iso(tx.date),
                "jalaliDateFa": format_jalali_date(tx.date, "fa"),
                "jalaliDateEn": format_jalali_date(tx.date, "en"),
                "note": tx.note or "",
            }
        )

    return {
        "marketStatus": {
            "isOpen": market_status.is_open,
            "tehranTimeStr": market_status.tehran_time_str,
            "tehranDayOfWeek": market_status.tehran_day_of_week,
            "statusLabelKey": market_status.status_label_key,
        },
        "settings": {
            "language": settings_row.language,
            "theme": settings_row.theme,
            "marketDays": settings_row.market_days,
            "marketOpenTime": settings_row.market_open_time,
            "marketCloseTime": settings_row.market_close_time,
            "snapshotTime": settings_row.snapshot_time,
        },
        "cashAccount": {
            "balanceToman": dec_str(cash_account.balance_toman),
        },
        "summary": {
            "withFees": _summary_metrics_payload(portfolio_calc.with_fees),
            "bestPerformer": _performer_payload(portfolio_calc.best_performer),
            "worstPerformer": _performer_payload(portfolio_calc.worst_performer),
        },
        "positions": enriched_positions,
        "transactions": enriched_transactions,
        "brokers": [
            {
                "id": b.id,
                "name": b.name,
                "buyFeePct": dec_str(b.buy_fee_pct),
                "sellFeePct": dec_str(b.sell_fee_pct),
                "sellTaxPct": dec_str(b.sell_tax_pct),
                "isDefault": b.is_default,
            }
            for b in user_brokers
        ],
        "charts": {
            "portfolioTimeline": portfolio_timeline,
            "plByStock": pl_by_stock,
            "allocation": allocation,
        },
        "symbolsCatalog": [
            {
                "id": sym.id,
                "ticker": sym.ticker,
                "nameFa": sym.name_fa,
                "nameEn": sym.name_en,
                "sectorFa": sym.sector_fa,
                "sectorEn": sym.sector_en,
                "tsetmcInsCode": sym.tsetmc_ins_code,
                "lastTradePriceToman": dec_str(sym.last_trade_price_toman),
                "closePriceToman": dec_str(sym.close_price_toman),
                "dailyChangePct": dec_str(sym.daily_change_pct),
                "priceUpdatedAt": _iso(sym.price_updated_at),
            }
            for sym in all_symbols
        ],
        "lastUpdatedAt": _iso(datetime.now(UTC)),
    }


def record_daily_snapshot_for_user(
    db: Session,
    user_id: int,
    snapshot_date_str: Optional[str] = None,
) -> dict[str, Any]:
    """Idempotent daily snapshot job: one row per (userId, symbolId, snapshotDate)."""
    date_str = snapshot_date_str or _today_iso()
    state = get_user_portfolio_state(db, user_id, {"refreshPrices": False})

    recorded = 0
    for pos in state["positions"]:
        if float(pos["sharesHeld"]) <= 0:
            continue

        existing = (
            db.execute(
                select(Snapshot)
                .where(
                    and_(
                        Snapshot.user_id == user_id,
                        Snapshot.symbol_id == pos["symbolId"],
                        Snapshot.snapshot_date == date_str,
                    )
                )
                .limit(1)
            )
            .scalars()
            .first()
        )

        values = {
            "shares": Decimal(pos["sharesHeld"]),
            "avg_cost_toman": Decimal(pos["withFees"]["avgCostToman"]),
            "total_cost_toman": Decimal(pos["withFees"]["totalCostToman"]),
            "price_toman": Decimal(pos["currentPriceToman"]),
            "current_value_toman": Decimal(pos["withFees"]["currentValueToman"]),
            "unrealized_pl_toman": Decimal(pos["withFees"]["unrealizedPlToman"]),
            "unrealized_pl_pct": Decimal(pos["withFees"]["unrealizedPlPct"]),
            "realized_pl_toman": Decimal(pos["withFees"]["realizedPlToman"]),
        }

        if existing is not None:
            for key, value in values.items():
                setattr(existing, key, value)
        else:
            db.add(
                Snapshot(
                    user_id=user_id,
                    symbol_id=pos["symbolId"],
                    snapshot_date=date_str,
                    **values,
                )
            )
        recorded += 1

    db.commit()

    return {
        "snapshotDate": date_str,
        "jalaliDateFa": format_jalali_date(date_str, "fa"),
        "jalaliDateEn": format_jalali_date(date_str, "en"),
        "positionsSnapshotted": recorded,
    }
