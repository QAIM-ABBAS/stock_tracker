import unittest
from datetime import datetime, timezone
from decimal import Decimal, ROUND_HALF_UP
from backend.app.services.calculator import (
    FeeSettings,
    InsufficientSharesError,
    TransactionRecord,
    calculate_buy_from_amount,
    calculate_position,
    rial_to_toman,
)


class TestPortfolioCalculator(unittest.TestCase):
    def test_rial_to_toman_single_place(self) -> None:
        self.assertEqual(rial_to_toman(15030), Decimal("1503"))
        self.assertEqual(rial_to_toman("14680"), Decimal("1468"))

    def test_acceptance_scenario_full(self) -> None:
        # Step 1: 10,000,000 Toman invested at 1,503 Toman
        buy1 = calculate_buy_from_amount(Decimal("10000000"), Decimal("1503"))
        self.assertEqual(buy1.shares, Decimal("6653"))
        self.assertEqual(buy1.cost_without_fees_toman, Decimal("9999459"))
        self.assertEqual(buy1.leftover_cash_toman, Decimal("541"))

        tx1 = TransactionRecord(
            id=1,
            type="buy",
            price_toman=Decimal("1503"),
            shares=buy1.shares,
            leftover_cash_toman=buy1.leftover_cash_toman,
            date=datetime(2025, 4, 1, 9, 0, tzinfo=timezone.utc),
        )

        pos1 = calculate_position(
            symbol_id=1,
            ticker="فباهنر",
            transactions=[tx1],
            current_price_toman=Decimal("1468"),
        )
        self.assertEqual(pos1.without_fees.current_value_toman, Decimal("9766604"))
        self.assertEqual(pos1.without_fees.unrealized_pl_toman, Decimal("-232855"))
        pct_rounded = pos1.without_fees.unrealized_pl_pct.quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )
        self.assertEqual(pct_rounded, Decimal("-2.33"))

        # Step 2: Second buy of 1,000 shares at 1,400 Toman
        tx2 = TransactionRecord(
            id=2,
            type="buy",
            price_toman=Decimal("1400"),
            shares=Decimal("1000"),
            date=datetime(2025, 4, 5, 9, 0, tzinfo=timezone.utc),
        )
        pos2 = calculate_position(
            symbol_id=1,
            ticker="فباهنر",
            transactions=[tx1, tx2],
            current_price_toman=Decimal("1468"),
        )
        self.assertEqual(pos2.shares_held, Decimal("7653"))
        self.assertEqual(pos2.without_fees.total_cost_toman, Decimal("11399459"))
        avg_rounded = pos2.without_fees.avg_cost_toman.quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )
        self.assertEqual(avg_rounded, Decimal("1489.54"))

        # Step 3: Sell 2,000 shares at 1,600 Toman
        tx3 = TransactionRecord(
            id=3,
            type="sell",
            price_toman=Decimal("1600"),
            shares=Decimal("2000"),
            date=datetime(2025, 4, 10, 9, 0, tzinfo=timezone.utc),
        )
        pos3 = calculate_position(
            symbol_id=1,
            ticker="فباهنر",
            transactions=[tx1, tx2, tx3],
            current_price_toman=Decimal("1600"),
            fees=FeeSettings(),
        )
        self.assertEqual(pos3.shares_held, Decimal("5653"))
        realized_rounded = pos3.without_fees.realized_pl_toman.quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )
        self.assertEqual(realized_rounded, Decimal("220917.55"))

        # Verify fees reduce realized P/L and increase average buy cost
        self.assertTrue(
            pos3.with_fees.realized_pl_toman < pos3.without_fees.realized_pl_toman
        )
        self.assertTrue(
            pos3.with_fees.avg_cost_toman > pos3.without_fees.avg_cost_toman
        )

    def test_insufficient_shares_raises(self) -> None:
        tx_buy = TransactionRecord(
            id=1,
            type="buy",
            price_toman=Decimal("500"),
            shares=Decimal("100"),
            date=datetime(2025, 4, 1, 9, 0, tzinfo=timezone.utc),
        )
        tx_sell = TransactionRecord(
            id=2,
            type="sell",
            price_toman=Decimal("550"),
            shares=Decimal("150"),
            date=datetime(2025, 4, 2, 9, 0, tzinfo=timezone.utc),
        )
        with self.assertRaises(InsufficientSharesError):
            calculate_position(
                symbol_id=1,
                ticker="فولاد",
                transactions=[tx_buy, tx_sell],
                current_price_toman=Decimal("550"),
            )


if __name__ == "__main__":
    unittest.main()
