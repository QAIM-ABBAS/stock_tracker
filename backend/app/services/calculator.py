"""Position and Portfolio P/L calculation engine (Decimal-only).

Full parity port of ``frontend/src/lib/calculator.ts``:

- Single-point Rial to Toman division (``rial_to_toman``)
- Amount-based buy conversion (``shares = floor(amount / price)``, ``leftover = amount - cost``)
- Weighted-average buy price across multiple buy lots
- Average-cost method for sell realization
- Configurable Iranian broker buy/sell fees and sell transfer tax
- Portfolio aggregation with best/worst performers
- What-if hypothetical price simulation
"""

from __future__ import annotations

import decimal
from dataclasses import dataclass, field
from datetime import datetime
from decimal import Decimal, ROUND_FLOOR
from typing import List, Literal, Optional

# decimal.js is configured with 34 significant digits; mirror it so division results match.
decimal.DefaultContext.prec = 34
decimal.DefaultContext.rounding = decimal.ROUND_HALF_UP
decimal.getcontext().prec = 34
decimal.getcontext().rounding = decimal.ROUND_HALF_UP

ZERO = Decimal("0")
ONE = Decimal("1")
HUNDRED = Decimal("100")


class InsufficientSharesError(ValueError):
    """Raised when a sell transaction exceeds currently held shares."""

    def __init__(self, requested: Decimal, available: Decimal, ticker: str = "") -> None:
        self.requested = requested
        self.available = available
        self.ticker = ticker
        super().__init__(
            f"Cannot sell {requested} shares of {ticker}: only {available} held."
        )


@dataclass(frozen=True)
class FeeSettings:
    """User-editable Iranian broker fee and tax rates."""

    buy_fee_pct: Decimal = Decimal("0.003712")   # 0.3712% default equity buy fee
    sell_fee_pct: Decimal = Decimal("0.003800")  # 0.38% default equity broker sell fee
    sell_tax_pct: Decimal = Decimal("0.005000")  # 0.50% statutory sell transfer tax

    @property
    def total_exit_rate(self) -> Decimal:
        return self.sell_fee_pct + self.sell_tax_pct


@dataclass(frozen=True)
class TransactionRecord:
    """Immutable transaction record from the user's transaction log."""

    type: Literal["buy", "sell"]
    price_toman: Decimal
    shares: Decimal
    date: datetime
    id: int = 0
    invested_amount_input_toman: Optional[Decimal] = None
    leftover_cash_toman: Decimal = Decimal("0")
    note: Optional[str] = None
    # Optional per-transaction broker fee overrides. When set, these take precedence
    # over the global FeeSettings passed to calculate_position.
    buy_fee_pct: Optional[Decimal] = None
    sell_fee_pct: Optional[Decimal] = None
    sell_tax_pct: Optional[Decimal] = None


@dataclass(frozen=True)
class BuyFromAmountResult:
    """Result of computing share count and leftover cash from an invested Toman budget."""

    invested_amount_toman: Decimal
    buy_price_toman: Decimal
    shares: Decimal
    cost_without_fees_toman: Decimal
    buy_fee_toman: Decimal
    cost_with_fees_toman: Decimal
    leftover_cash_toman: Decimal


@dataclass(frozen=True)
class MetricSet:
    """P/L metrics either excluding or including broker fees and tax."""

    avg_cost_toman: Decimal
    total_cost_toman: Decimal
    current_value_toman: Decimal
    unrealized_pl_toman: Decimal
    unrealized_pl_pct: Decimal
    realized_pl_toman: Decimal
    realized_pl_pct: Decimal
    total_pl_toman: Decimal
    total_pl_pct: Decimal


@dataclass(frozen=True)
class LotAuditEntry:
    """Per-transaction audit row (rendered in the UI lot history table)."""

    type: Literal["buy", "sell"]
    date: str
    price_toman: str
    shares: str
    lot_value_toman: str
    fee_toman: str
    shares_after: str
    avg_cost_after_no_fee: str
    avg_cost_after_with_fee: str
    realized_pl_no_fee_toman: str
    realized_pl_with_fee_toman: str
    leftover_cash_toman: str
    transaction_id: Optional[int] = None
    note: Optional[str] = None


@dataclass(frozen=True)
class PositionResult:
    """Calculated position state for a single stock symbol."""

    symbol_id: int
    ticker: str
    shares_held: Decimal
    current_price_toman: Decimal
    total_leftover_cash_toman: Decimal
    without_fees: MetricSet
    with_fees: MetricSet
    name_fa: Optional[str] = None
    name_en: Optional[str] = None
    gross_current_value_toman: Decimal = ZERO
    lot_history: List[LotAuditEntry] = field(default_factory=list)


@dataclass(frozen=True)
class PerformerSummary:
    symbol_id: int
    ticker: str
    name_fa: Optional[str]
    name_en: Optional[str]
    unrealized_pl_pct: Decimal
    unrealized_pl_toman: Decimal


@dataclass(frozen=True)
class PortfolioResult:
    """Aggregated portfolio summary across all user positions."""

    without_fees: MetricSet
    with_fees: MetricSet
    best_performer: Optional[PerformerSummary]
    worst_performer: Optional[PerformerSummary]
    positions: List[PositionResult] = field(default_factory=list)


@dataclass(frozen=True)
class WhatIfResult:
    hypothetical_price_toman: Decimal
    price_change_pct: Decimal
    position: PositionResult
    portfolio: PortfolioResult


def rial_to_toman(rial_value: Decimal | int | str) -> Decimal:
    """
    Single place in the data layer where TSETMC Rial values are divided by 10 to Toman.
    """
    return Decimal(str(rial_value)) / Decimal("10")


def _dec(value: Decimal | int | str | None, default: Decimal = ZERO) -> Decimal:
    if value is None or value == "":
        return default
    return Decimal(str(value))


def _empty_metrics() -> MetricSet:
    return MetricSet(
        avg_cost_toman=ZERO,
        total_cost_toman=ZERO,
        current_value_toman=ZERO,
        unrealized_pl_toman=ZERO,
        unrealized_pl_pct=ZERO,
        realized_pl_toman=ZERO,
        realized_pl_pct=ZERO,
        total_pl_toman=ZERO,
        total_pl_pct=ZERO,
    )


def calculate_buy_from_amount(
    invested_amount_toman: Decimal | int | str,
    buy_price_toman: Decimal | int | str,
    fees: FeeSettings = FeeSettings(ZERO, ZERO, ZERO),
) -> BuyFromAmountResult:
    """
    Calculates integer shares = floor(amount / price), exact cost, and leftover cash.
    """
    amount = _dec(invested_amount_toman)
    price = _dec(buy_price_toman)
    if price <= ZERO:
        raise ValueError("Buy price must be positive.")
    if amount < ZERO:
        raise ValueError("Invested amount cannot be negative.")

    shares = (amount / price).to_integral_value(rounding=ROUND_FLOOR)
    cost_no_fee = shares * price
    leftover = amount - cost_no_fee
    buy_fee = cost_no_fee * fees.buy_fee_pct
    cost_with_fee = cost_no_fee + buy_fee

    return BuyFromAmountResult(
        invested_amount_toman=amount,
        buy_price_toman=price,
        shares=shares,
        cost_without_fees_toman=cost_no_fee,
        buy_fee_toman=buy_fee,
        cost_with_fees_toman=cost_with_fee,
        leftover_cash_toman=leftover,
    )


def calculate_position(
    symbol_id: int,
    ticker: str,
    transactions: List[TransactionRecord],
    current_price_toman: Decimal | int | str,
    fees: FeeSettings = FeeSettings(),
    name_fa: Optional[str] = None,
    name_en: Optional[str] = None,
) -> PositionResult:
    """
    Recomputes a stock position from the transaction log using weighted-average buy cost
    and the average-cost method for sells.
    """
    sorted_txs = sorted(
        transactions,
        key=lambda tx: (tx.date, 0 if tx.type == "buy" else 1, tx.id),
    )

    shares_held = ZERO
    total_cost_no_fee = ZERO
    total_cost_with_fee = ZERO
    realized_no_fee = ZERO
    realized_with_fee = ZERO
    sold_cost_no_fee = ZERO
    sold_cost_with_fee = ZERO
    total_buy_capital_no_fee = ZERO
    total_buy_capital_with_fee = ZERO
    total_leftover = ZERO

    lot_history: List[LotAuditEntry] = []

    for tx in sorted_txs:
        tx_shares = _dec(tx.shares)
        tx_price = _dec(tx.price_toman)
        leftover = _dec(tx.leftover_cash_toman)

        # Per-transaction broker fees fall back to the global FeeSettings.
        tx_buy_fee_pct = _dec(tx.buy_fee_pct) if tx.buy_fee_pct is not None else fees.buy_fee_pct
        tx_sell_fee_pct = _dec(tx.sell_fee_pct) if tx.sell_fee_pct is not None else fees.sell_fee_pct
        tx_sell_tax_pct = _dec(tx.sell_tax_pct) if tx.sell_tax_pct is not None else fees.sell_tax_pct
        tx_total_exit_rate = tx_sell_fee_pct + tx_sell_tax_pct

        if tx_shares <= ZERO:
            raise ValueError("Transaction share count must be positive.")
        if tx_price <= ZERO:
            raise ValueError("Transaction price must be positive.")

        if tx.type == "buy":
            raw_cost = tx_shares * tx_price
            buy_fee = raw_cost * tx_buy_fee_pct
            cost_with_fee = raw_cost + buy_fee

            shares_held += tx_shares
            total_cost_no_fee += raw_cost
            total_cost_with_fee += cost_with_fee
            total_buy_capital_no_fee += raw_cost
            total_buy_capital_with_fee += cost_with_fee
            total_leftover += leftover

            avg_no_fee = total_cost_no_fee / shares_held if shares_held > ZERO else ZERO
            avg_with_fee = total_cost_with_fee / shares_held if shares_held > ZERO else ZERO

            lot_history.append(
                LotAuditEntry(
                    transaction_id=tx.id,
                    type="buy",
                    date=tx.date.isoformat(),
                    price_toman=str(tx_price),
                    shares=str(tx_shares),
                    lot_value_toman=str(raw_cost),
                    fee_toman=str(buy_fee),
                    shares_after=str(shares_held),
                    avg_cost_after_no_fee=str(avg_no_fee),
                    avg_cost_after_with_fee=str(avg_with_fee),
                    realized_pl_no_fee_toman="0",
                    realized_pl_with_fee_toman="0",
                    leftover_cash_toman=str(leftover),
                    note=tx.note,
                )
            )
        else:
            if tx_shares > shares_held:
                raise InsufficientSharesError(tx_shares, shares_held, ticker)

            avg_before_no_fee = total_cost_no_fee / shares_held
            avg_before_with_fee = total_cost_with_fee / shares_held

            cost_sold_no_fee = tx_shares * avg_before_no_fee
            cost_sold_with_fee = tx_shares * avg_before_with_fee

            gross_proceeds = tx_shares * tx_price
            exit_fee = gross_proceeds * tx_total_exit_rate
            net_proceeds = gross_proceeds - exit_fee

            lot_realized_no_fee = gross_proceeds - cost_sold_no_fee
            lot_realized_with_fee = net_proceeds - cost_sold_with_fee

            shares_held -= tx_shares
            if shares_held == ZERO:
                total_cost_no_fee = ZERO
                total_cost_with_fee = ZERO
            else:
                total_cost_no_fee -= cost_sold_no_fee
                total_cost_with_fee -= cost_sold_with_fee

            realized_no_fee += lot_realized_no_fee
            realized_with_fee += lot_realized_with_fee
            sold_cost_no_fee += cost_sold_no_fee
            sold_cost_with_fee += cost_sold_with_fee

            avg_no_fee_after = total_cost_no_fee / shares_held if shares_held > ZERO else ZERO
            avg_with_fee_after = (
                total_cost_with_fee / shares_held if shares_held > ZERO else ZERO
            )

            lot_history.append(
                LotAuditEntry(
                    transaction_id=tx.id,
                    type="sell",
                    date=tx.date.isoformat(),
                    price_toman=str(tx_price),
                    shares=str(tx_shares),
                    lot_value_toman=str(gross_proceeds),
                    fee_toman=str(exit_fee),
                    shares_after=str(shares_held),
                    avg_cost_after_no_fee=str(avg_no_fee_after),
                    avg_cost_after_with_fee=str(avg_with_fee_after),
                    realized_pl_no_fee_toman=str(lot_realized_no_fee),
                    realized_pl_with_fee_toman=str(lot_realized_with_fee),
                    leftover_cash_toman="0",
                    note=tx.note,
                )
            )

    cur_price = _dec(current_price_toman)
    gross_val = shares_held * cur_price
    net_val = gross_val * (ONE - fees.total_exit_rate)

    avg_cost_no_fee = total_cost_no_fee / shares_held if shares_held > ZERO else ZERO
    avg_cost_with_fee = total_cost_with_fee / shares_held if shares_held > ZERO else ZERO

    unrealized_no_fee = gross_val - total_cost_no_fee if shares_held > ZERO else ZERO
    unrealized_pct_no_fee = (
        (unrealized_no_fee / total_cost_no_fee) * HUNDRED if total_cost_no_fee > ZERO else ZERO
    )

    unrealized_with_fee = net_val - total_cost_with_fee if shares_held > ZERO else ZERO
    unrealized_pct_with_fee = (
        (unrealized_with_fee / total_cost_with_fee) * HUNDRED
        if total_cost_with_fee > ZERO
        else ZERO
    )

    realized_pct_no_fee = (
        (realized_no_fee / sold_cost_no_fee) * HUNDRED if sold_cost_no_fee > ZERO else ZERO
    )
    realized_pct_with_fee = (
        (realized_with_fee / sold_cost_with_fee) * HUNDRED
        if sold_cost_with_fee > ZERO
        else ZERO
    )

    total_pl_no_fee = unrealized_no_fee + realized_no_fee
    denom_no_fee = total_cost_no_fee if total_cost_no_fee > ZERO else total_buy_capital_no_fee
    total_pl_pct_no_fee = (total_pl_no_fee / denom_no_fee) * HUNDRED if denom_no_fee > ZERO else ZERO

    total_pl_with_fee = unrealized_with_fee + realized_with_fee
    denom_with_fee = (
        total_cost_with_fee if total_cost_with_fee > ZERO else total_buy_capital_with_fee
    )
    total_pl_pct_with_fee = (
        (total_pl_with_fee / denom_with_fee) * HUNDRED if denom_with_fee > ZERO else ZERO
    )

    return PositionResult(
        symbol_id=symbol_id,
        ticker=ticker,
        name_fa=name_fa,
        name_en=name_en,
        shares_held=shares_held,
        current_price_toman=cur_price,
        gross_current_value_toman=gross_val,
        total_leftover_cash_toman=total_leftover,
        without_fees=MetricSet(
            avg_cost_toman=avg_cost_no_fee,
            total_cost_toman=total_cost_no_fee,
            current_value_toman=gross_val,
            unrealized_pl_toman=unrealized_no_fee,
            unrealized_pl_pct=unrealized_pct_no_fee,
            realized_pl_toman=realized_no_fee,
            realized_pl_pct=realized_pct_no_fee,
            total_pl_toman=total_pl_no_fee,
            total_pl_pct=total_pl_pct_no_fee,
        ),
        with_fees=MetricSet(
            avg_cost_toman=avg_cost_with_fee,
            total_cost_toman=total_cost_with_fee,
            current_value_toman=net_val,
            unrealized_pl_toman=unrealized_with_fee,
            unrealized_pl_pct=unrealized_pct_with_fee,
            realized_pl_toman=realized_with_fee,
            realized_pl_pct=realized_pct_with_fee,
            total_pl_toman=total_pl_with_fee,
            total_pl_pct=total_pl_pct_with_fee,
        ),
        lot_history=lot_history,
    )


def calculate_portfolio(
    positions: List[PositionResult],
    use_fees_for_ranking: bool = False,
) -> PortfolioResult:
    """Aggregates positions into a portfolio summary with best/worst performers."""
    invested_no_fee = ZERO
    value_no_fee = ZERO
    unrealized_no_fee = ZERO
    realized_no_fee = ZERO

    invested_with_fee = ZERO
    value_with_fee = ZERO
    unrealized_with_fee = ZERO
    realized_with_fee = ZERO

    for pos in positions:
        invested_no_fee += pos.without_fees.total_cost_toman
        value_no_fee += pos.without_fees.current_value_toman
        unrealized_no_fee += pos.without_fees.unrealized_pl_toman
        realized_no_fee += pos.without_fees.realized_pl_toman

        invested_with_fee += pos.with_fees.total_cost_toman
        value_with_fee += pos.with_fees.current_value_toman
        unrealized_with_fee += pos.with_fees.unrealized_pl_toman
        realized_with_fee += pos.with_fees.realized_pl_toman

    unrealized_pct_no_fee = (
        (unrealized_no_fee / invested_no_fee) * HUNDRED if invested_no_fee > ZERO else ZERO
    )
    total_pl_no_fee = unrealized_no_fee + realized_no_fee
    total_pl_pct_no_fee = (
        (total_pl_no_fee / invested_no_fee) * HUNDRED if invested_no_fee > ZERO else ZERO
    )

    unrealized_pct_with_fee = (
        (unrealized_with_fee / invested_with_fee) * HUNDRED if invested_with_fee > ZERO else ZERO
    )
    total_pl_with_fee = unrealized_with_fee + realized_with_fee
    total_pl_pct_with_fee = (
        (total_pl_with_fee / invested_with_fee) * HUNDRED if invested_with_fee > ZERO else ZERO
    )

    active = [p for p in positions if p.shares_held > ZERO]
    best_performer: Optional[PerformerSummary] = None
    worst_performer: Optional[PerformerSummary] = None

    if active:
        def pct_of(pos: PositionResult) -> Decimal:
            return (
                pos.with_fees.unrealized_pl_pct
                if use_fees_for_ranking
                else pos.without_fees.unrealized_pl_pct
            )

        ordered = sorted(active, key=pct_of, reverse=True)
        best, worst = ordered[0], ordered[-1]

        def summary(pos: PositionResult) -> PerformerSummary:
            metrics = pos.with_fees if use_fees_for_ranking else pos.without_fees
            return PerformerSummary(
                symbol_id=pos.symbol_id,
                ticker=pos.ticker,
                name_fa=pos.name_fa,
                name_en=pos.name_en,
                unrealized_pl_pct=metrics.unrealized_pl_pct,
                unrealized_pl_toman=metrics.unrealized_pl_toman,
            )

        best_performer = summary(best)
        worst_performer = summary(worst)

    return PortfolioResult(
        without_fees=MetricSet(
            avg_cost_toman=ZERO,
            total_cost_toman=invested_no_fee,
            current_value_toman=value_no_fee,
            unrealized_pl_toman=unrealized_no_fee,
            unrealized_pl_pct=unrealized_pct_no_fee,
            realized_pl_toman=realized_no_fee,
            realized_pl_pct=ZERO,
            total_pl_toman=total_pl_no_fee,
            total_pl_pct=total_pl_pct_no_fee,
        ),
        with_fees=MetricSet(
            avg_cost_toman=ZERO,
            total_cost_toman=invested_with_fee,
            current_value_toman=value_with_fee,
            unrealized_pl_toman=unrealized_with_fee,
            unrealized_pl_pct=unrealized_pct_with_fee,
            realized_pl_toman=realized_with_fee,
            realized_pl_pct=ZERO,
            total_pl_toman=total_pl_with_fee,
            total_pl_pct=total_pl_pct_with_fee,
        ),
        best_performer=best_performer,
        worst_performer=worst_performer,
        positions=positions,
    )


def simulate_what_if(
    target_symbol_id: int,
    hypothetical_price_toman: Decimal | int | str,
    all_positions_input: List[dict],
    fees: Optional[FeeSettings] = None,
    use_fees_for_ranking: bool = False,
) -> WhatIfResult:
    """Simulates the portfolio if one symbol reached ``hypothetical_price_toman``."""
    hypo_price = _dec(hypothetical_price_toman)
    if hypo_price <= ZERO:
        raise ValueError("Hypothetical price must be greater than zero.")

    simulated_target: Optional[PositionResult] = None
    original_price = ZERO
    recalculated: List[PositionResult] = []

    for item in all_positions_input:
        is_target = item.get("symbol_id") == target_symbol_id
        if is_target:
            original_price = _dec(item.get("current_price_toman"))
        pos = calculate_position(
            symbol_id=item["symbol_id"],
            ticker=item["ticker"],
            transactions=item["transactions"],
            current_price_toman=hypo_price if is_target else item["current_price_toman"],
            fees=fees or FeeSettings(),
            name_fa=item.get("name_fa"),
            name_en=item.get("name_en"),
        )
        if is_target:
            simulated_target = pos
        recalculated.append(pos)

    if simulated_target is None:
        raise ValueError("Target symbol not found in portfolio positions.")

    change_pct = (
        ((hypo_price - original_price) / original_price) * HUNDRED
        if original_price > ZERO
        else ZERO
    )

    return WhatIfResult(
        hypothetical_price_toman=hypo_price,
        price_change_pct=change_pct,
        position=simulated_target,
        portfolio=calculate_portfolio(recalculated, use_fees_for_ranking),
    )
