import Decimal from "decimal.js";

/**
 * Browser-side copy of the "invested amount" conversion, used only for the live
 * preview inside `TransactionModal`. The authoritative number is always recomputed by
 * the FastAPI backend on submit (`backend/app/services/calculator.py`), so this file
 * intentionally contains nothing else from the old calculator module.
 */

export interface FeeConfig {
  /** Broker buy commission as a decimal ratio (e.g. 0.003712 for 0.3712%). */
  buyFeePct: Decimal.Value;
  /** Broker sell commission as a decimal ratio. */
  sellFeePct: Decimal.Value;
  /** Statutory sell tax as a decimal ratio. */
  sellTaxPct: Decimal.Value;
}

export interface BuyConversionResult {
  investedAmountToman: Decimal;
  buyPriceToman: Decimal;
  shares: Decimal;
  costWithoutFeesToman: Decimal;
  buyFeeToman: Decimal;
  costWithFeesToman: Decimal;
  leftoverCashToman: Decimal;
}

/**
 * Computes share count, exact cost, and leftover cash when the user inputs a total
 * Toman budget: shares = floor(amount / price), cost = shares * price.
 */
export function calculateBuyFromAmount(
  investedAmountToman: Decimal.Value,
  buyPriceToman: Decimal.Value,
  fees: FeeConfig = { buyFeePct: 0, sellFeePct: 0, sellTaxPct: 0 },
): BuyConversionResult {
  const amount = new Decimal(investedAmountToman);
  const price = new Decimal(buyPriceToman);
  const buyFeeRate = new Decimal(fees.buyFeePct || 0);

  if (price.lte(0)) {
    throw new Error("Buy price must be greater than zero.");
  }
  if (amount.lt(0)) {
    throw new Error("Invested amount cannot be negative.");
  }

  const shares = amount.div(price).floor();
  const costWithoutFeesToman = shares.mul(price);
  const leftoverCashToman = amount.sub(costWithoutFeesToman);
  const buyFeeToman = costWithoutFeesToman.mul(buyFeeRate);
  const costWithFeesToman = costWithoutFeesToman.add(buyFeeToman);

  return {
    investedAmountToman: amount,
    buyPriceToman: price,
    shares,
    costWithoutFeesToman,
    buyFeeToman,
    costWithFeesToman,
    leftoverCashToman,
  };
}
