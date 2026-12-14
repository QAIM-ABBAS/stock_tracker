import { useEffect, useMemo, useState } from "react";
import Decimal from "decimal.js";
import { Sliders } from "lucide-react";
import {
  formatToman,
  formatPercent,
  normalizeNumericInput,
  toPersianDigits,
} from "@/lib/format";
import { translations, Language } from "@/i18n/translations";
import type {
  BrokerDTO,
  EnrichedPositionDTO,
  PortfolioApiResponse,
  PortfolioSummaryMetricsDTO,
} from "@/types/api";
import {
  DashboardCard,
  DashboardTheme,
} from "@/components/dashboard/cards/DashboardCard";

interface WhatIfSimulatorCardProps {
  position: EnrichedPositionDTO;
  /** Fee-inclusive portfolio totals used for the portfolio-wide projection. */
  summary: PortfolioSummaryMetricsDTO;
  transactions: PortfolioApiResponse["transactions"];
  brokers: BrokerDTO[];
  lang: Language;
  theme: DashboardTheme;
}

/**
 * "What if the price were X" simulator for the selected symbol, running entirely
 * client-side with Decimal arithmetic.
 */
export function WhatIfSimulatorCard({
  position,
  summary,
  transactions,
  brokers,
  lang,
  theme,
}: WhatIfSimulatorCardProps) {
  const t = translations[lang];
  const isDark = theme === "dark";

  const [whatIfPriceInput, setWhatIfPriceInput] = useState("");

  // Re-seed the input whenever the selected symbol (or its price) changes.
  useEffect(() => {
    setWhatIfPriceInput(position.currentPriceToman);
  }, [position]);

  const whatIfSimulation = useMemo(() => {
    const rawHypo = normalizeNumericInput(whatIfPriceInput);
    if (!rawHypo || Number(rawHypo) <= 0) return null;

    try {
      const hypoPrice = new Decimal(rawHypo);
      const shares = new Decimal(position.sharesHeld);
      const mCurrent = position.withFees;
      const totalCost = new Decimal(mCurrent.totalCostToman);

      // Exit fee/tax of the broker used for the latest buy of this symbol.
      const buyTxsForSymbol = transactions.filter(
        (tx) =>
          tx.type === "buy" &&
          tx.symbolId === position.symbolId &&
          tx.brokerId != null
      );
      buyTxsForSymbol.sort((a, b) => a.date.localeCompare(b.date));
      const latestBuyBrokerId =
        buyTxsForSymbol.length > 0
          ? buyTxsForSymbol[buyTxsForSymbol.length - 1].brokerId
          : null;
      const latestBroker =
        latestBuyBrokerId != null
          ? brokers.find((b) => b.id === latestBuyBrokerId)
          : null;
      const exitFeeRate = latestBroker
        ? new Decimal(latestBroker.sellFeePct).add(
            new Decimal(latestBroker.sellTaxPct)
          )
        : new Decimal(0);

      const grossVal = shares.mul(hypoPrice);
      const netVal = grossVal.mul(new Decimal(1).sub(exitFeeRate));
      const simPosPl = netVal.sub(totalCost);
      const simPosPlPct = totalCost.gt(0)
        ? simPosPl.div(totalCost).mul(100)
        : new Decimal(0);

      const currentPosVal = new Decimal(mCurrent.currentValueToman);
      const valDelta = netVal.sub(currentPosVal);

      const simPortfolioVal = new Decimal(summary.currentValueToman).add(
        valDelta
      );
      const simPortfolioUnrealized = new Decimal(
        summary.totalUnrealizedPlToman
      ).add(valDelta);
      const simPortfolioTotalPl = simPortfolioUnrealized.add(
        summary.totalRealizedPlToman
      );
      const totalInv = new Decimal(summary.totalInvestedToman);
      const simPortfolioPlPct = totalInv.gt(0)
        ? simPortfolioTotalPl.div(totalInv).mul(100)
        : new Decimal(0);

      return {
        hypoPrice: hypoPrice.toString(),
        simPositionValue: netVal.toFixed(0),
        simPositionPl: simPosPl.toFixed(0),
        simPositionPlPct: simPosPlPct.toFixed(2),
        simPortfolioValue: simPortfolioVal.toFixed(0),
        simPortfolioPl: simPortfolioTotalPl.toFixed(0),
        simPortfolioPlPct: simPortfolioPlPct.toFixed(2),
      };
    } catch {
      return null;
    }
  }, [position, summary, transactions, brokers, whatIfPriceInput]);

  return (
    <DashboardCard theme={theme} className="p-5 space-y-4">
      <div>
        <h3 className="text-sm font-bold text-emerald-400 flex items-center gap-2">
          <Sliders className="w-4 h-4" />
          <span>{t.whatIfTitle}</span>
        </h3>
        <p className="text-xs opacity-70 mt-1">{t.whatIfDesc}</p>
      </div>

      <div className="space-y-3">
        <div>
          <label className="block text-xs font-medium mb-1">
            {t.hypotheticalPrice}
          </label>
          <div className="flex items-center gap-3">
            <input
              type="text"
              dir="ltr"
              value={
                lang === "fa"
                  ? toPersianDigits(whatIfPriceInput)
                  : whatIfPriceInput
              }
              onChange={(e) =>
                setWhatIfPriceInput(normalizeNumericInput(e.target.value))
              }
              className={`w-44 rounded-lg border px-3 py-2 text-sm font-mono font-bold tabular-nums ${
                isDark
                  ? "bg-slate-950 border-slate-700 text-slate-100"
                  : "bg-slate-50 border-slate-300 text-slate-900"
              }`}
            />
            <input
              type="range"
              min={Math.max(
                10,
                Math.round(Number(position.currentPriceToman) * 0.5)
              )}
              max={Math.round(Number(position.currentPriceToman) * 1.8)}
              value={
                Number(normalizeNumericInput(whatIfPriceInput)) ||
                Number(position.currentPriceToman)
              }
              onChange={(e) => setWhatIfPriceInput(e.target.value)}
              className="w-full accent-emerald-500"
            />
          </div>
        </div>

        {whatIfSimulation && (
          <div className="grid grid-cols-2 gap-3 pt-2 text-xs">
            <div
              className={`rounded-xl border p-3 ${
                isDark
                  ? "bg-slate-900 border-slate-800"
                  : "bg-slate-50 border-slate-200"
              }`}
            >
              <div className="opacity-70">{t.projectedPositionValue}</div>
              <div className="font-mono font-bold text-sm mt-1 tabular-nums">
                {formatToman(whatIfSimulation.simPositionValue, lang)} {t.toman}
              </div>
              <div
                className={`font-mono font-bold text-xs mt-1 tabular-nums ${
                  Number(whatIfSimulation.simPositionPl) >= 0
                    ? "text-emerald-400"
                    : "text-rose-400"
                }`}
              >
                {formatToman(whatIfSimulation.simPositionPl, lang)} {t.toman} (
                {formatPercent(whatIfSimulation.simPositionPlPct, lang)})
              </div>
            </div>

            <div
              className={`rounded-xl border p-3 ${
                isDark
                  ? "bg-slate-900 border-slate-800"
                  : "bg-slate-50 border-slate-200"
              }`}
            >
              <div className="opacity-70">{t.projectedPortfolioValue}</div>
              <div className="font-mono font-bold text-sm mt-1 tabular-nums text-sky-400">
                {formatToman(whatIfSimulation.simPortfolioValue, lang)} {t.toman}
              </div>
              <div
                className={`font-mono font-bold text-xs mt-1 tabular-nums ${
                  Number(whatIfSimulation.simPortfolioPl) >= 0
                    ? "text-emerald-400"
                    : "text-rose-400"
                }`}
              >
                {formatToman(whatIfSimulation.simPortfolioPl, lang)} {t.toman} (
                {formatPercent(whatIfSimulation.simPortfolioPlPct, lang)})
              </div>
            </div>
          </div>
        )}
      </div>

    </DashboardCard>
  );
}
