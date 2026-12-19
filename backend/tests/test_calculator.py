import unittest
from datetime import datetime, timezone
from decimal import Decimal, ROUND_FLOOR, ROUND_HALF_UP
from backend.app.services.calculator import (
    FeeSettings,
    InsufficientSharesError,
    TransactionRecord,
    calculate_buy_from_amount,
    calculate_position,
    rial_to_toman,
)


def tx(
    tx_id: str,
    tx_type: str,
    price: str,
    shares: str,
    day: int,
    buy_fee: str = "0",
    sell_fee: str = "0",
    sell_tax: str = "0",
    leftover: str = "0",
) -> TransactionRecord:
    return TransactionRecord(
        id=tx_id,
        type=tx_type,  # type: ignore[arg-type]
        price_toman=Decimal(price),
        shares=Decimal(shares),
        date=datetime(2025, 4, day, 9, 0, tzinfo=timezone.utc),
        leftover_cash_toman=Decimal(leftover),
        buy_fee_pct=Decimal(buy_fee) if buy_fee != "0" else None,
        sell_fee_pct=Decimal(sell_fee) if sell_fee != "0" else None,
        sell_tax_pct=Decimal(sell_tax) if sell_tax != "0" else None,
    )


ZERO_FEES = FeeSettings(Decimal("0"), Decimal("0"), Decimal("0"))


class TestPortfolioCalculator(unittest.TestCase):
    def test_rial_to_toman_single_place(self) -> None:
        self.assertEqual(rial_to_toman(15030), Decimal("1503"))
        self.assertEqual(rial_to_toman("14680"), Decimal("1468"))

    def test_buy_from_amount_without_fee_unchanged(self) -> None:
        # Zero fees behave exactly as the legacy calculator.
        buy1 = calculate_buy_from_amount(Decimal("10000000"), Decimal("1503"))
        self.assertEqual(buy1.shares, Decimal("6653"))
        self.assertEqual(buy1.cost_without_fees_toman, Decimal("9999459"))
        self.assertEqual(buy1.buy_fee_toman, Decimal("0"))
        self.assertEqual(buy1.cost_with_fees_toman, Decimal("9999459"))
        self.assertEqual(buy1.leftover_cash_toman, Decimal("541"))

    def test_buy_from_amount_never_exceeds_budget_with_fee(self) -> None:
        fees = FeeSettings(
            buy_fee_pct=Decimal("0.003712"),
            sell_fee_pct=Decimal("0.003812"),
            sell_tax_pct=Decimal("0.005000"),
        )
        buy1 = calculate_buy_from_amount(Decimal("10000000"), Decimal("1503"), fees=fees)
        expected_shares = (
            Decimal("10000000") / (Decimal("1503") * (Decimal("1") + Decimal("0.003712")))
        ).to_integral_value(rounding=ROUND_FLOOR)
        self.assertEqual(buy1.shares, expected_shares)
        self.assertEqual(
            buy1.buy_fee_toman, buy1.cost_without_fees_toman * Decimal("0.003712")
        )
        self.assertEqual(
            buy1.cost_with_fees_toman, buy1.cost_without_fees_toman + buy1.buy_fee_toman
        )
        # Cost including fee must fit in the budget and leftover is the rest.
        self.assertLessEqual(buy1.cost_with_fees_toman, Decimal("10000000"))
        self.assertEqual(
            buy1.leftover_cash_toman, Decimal("10000000") - buy1.cost_with_fees_toman
        )
        self.assertGreaterEqual(buy1.leftover_cash_toman, Decimal("0"))

    def test_acceptance_scenario_full(self) -> None:
        # All fees are zero here, so fee-inclusive == legacy numbers.
        buy1 = calculate_buy_from_amount(Decimal("10000000"), Decimal("1503"))
        tx1 = tx("1", "buy", "1503", str(buy1.shares), 1, leftover=str(buy1.leftover_cash_toman))

        pos1 = calculate_position(
            symbol_id="1",
            ticker="فباهنر",
            transactions=[tx1],
            current_price_toman=Decimal("1468"),
            fees=ZERO_FEES,
        )
        self.assertEqual(pos1.with_fees.current_value_toman, Decimal("9766604"))
        self.assertEqual(pos1.with_fees.unrealized_pl_toman, Decimal("-232855"))
        pct_rounded = pos1.with_fees.unrealized_pl_pct.quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )
        self.assertEqual(pct_rounded, Decimal("-2.33"))

        tx2 = tx("2", "buy", "1400", "1000", 5)
        pos2 = calculate_position(
            symbol_id="1",
            ticker="فباهنر",
            transactions=[tx1, tx2],
            current_price_toman=Decimal("1468"),
            fees=ZERO_FEES,
        )
        self.assertEqual(pos2.shares_held, Decimal("7653"))
        self.assertEqual(pos2.with_fees.total_cost_toman, Decimal("11399459"))
        avg_rounded = pos2.with_fees.avg_cost_toman.quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )
        self.assertEqual(avg_rounded, Decimal("1489.54"))

        tx3 = tx("3", "sell", "1600", "2000", 10)
        pos3 = calculate_position(
            symbol_id="1",
            ticker="فباهنر",
            transactions=[tx1, tx2, tx3],
            current_price_toman=Decimal("1600"),
            fees=ZERO_FEES,
        )
        self.assertEqual(pos3.shares_held, Decimal("5653"))
        realized_rounded = pos3.with_fees.realized_pl_toman.quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )
        self.assertEqual(realized_rounded, Decimal("220917.55"))

    def test_fees_reduce_realized_pl_and_increase_avg_cost(self) -> None:
        tx1 = tx("1", "buy", "1500", "1000", 1)
        tx2 = tx("2", "sell", "1600", "400", 5)

        pos_no_fee = calculate_position(
            symbol_id="1",
            ticker="فولاد",
            transactions=[tx1, tx2],
            current_price_toman=Decimal("1600"),
            fees=ZERO_FEES,
        )

        fees = FeeSettings(
            buy_fee_pct=Decimal("0.003712"),
            sell_fee_pct=Decimal("0.003812"),
            sell_tax_pct=Decimal("0.005000"),
        )
        tx1_fee = tx("1", "buy", "1500", "1000", 1, buy_fee="0.003712")
        tx2_fee = tx("2", "sell", "1600", "400", 5, sell_fee="0.003812", sell_tax="0.005000")
        pos_fee = calculate_position(
            symbol_id="1",
            ticker="فولاد",
            transactions=[tx1_fee, tx2_fee],
            current_price_toman=Decimal("1600"),
            fees=fees,
        )

        self.assertTrue(pos_fee.with_fees.avg_cost_toman > pos_no_fee.with_fees.avg_cost_toman)
        self.assertTrue(pos_fee.with_fees.realized_pl_toman < pos_no_fee.with_fees.realized_pl_toman)
        self.assertTrue(pos_fee.with_fees.current_value_toman < pos_no_fee.with_fees.current_value_toman)

    def test_insufficient_shares_raises(self) -> None:
        tx_buy = tx("1", "buy", "500", "100", 1)
        tx_sell = tx("2", "sell", "550", "150", 2)
        with self.assertRaises(InsufficientSharesError):
            calculate_position(
                symbol_id="1",
                ticker="فولاد",
                transactions=[tx_buy, tx_sell],
                current_price_toman=Decimal("550"),
            )


if __name__ == "__main__":
    unittest.main()
