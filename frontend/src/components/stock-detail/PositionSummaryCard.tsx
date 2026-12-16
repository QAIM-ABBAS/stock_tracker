import { formatToman, formatPercent, formatNumber } from "@/lib/format";
import { formatJalaliDate } from "@/lib/jalali";
import { translations, Language } from "@/i18n/translations";
import type { EnrichedPositionDTO } from "@/types/api";
import { DashboardCard, DashboardTheme } from "@/components/dashboard/cards/DashboardCard";

interface PositionSummaryCardProps {
  position: EnrichedPositionDTO;
  lang: Language;
  theme: DashboardTheme;
}

/** Header card of the stock detail view: the position's fee-inclusive metrics. */
export function PositionSummaryCard({
  position,
  lang,
  theme,
}: PositionSummaryCardProps) {
  const t = translations[lang];
  const isDark = theme === "dark";
  const metrics = position.withFees;

  return (
    <DashboardCard theme={theme} className="p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/60 pb-4">
        <div>
          <h2 className="text-base font-extrabold text-emerald-400">
            {position.ticker} ({lang === "fa" ? position.nameFa : position.nameEn})
          </h2>
          <p className="text-xs opacity-70 mt-0.5">
            {t.sharesHeld}:{" "}
            <strong className="font-mono">
              {formatNumber(position.sharesHeld, lang)}
            </strong>{" "}
            {t.shares} | {t.currentPrice}:{" "}
            <strong className="font-mono">
              {formatToman(position.currentPriceToman, lang)} {t.toman}
            </strong>{" "}
            ({position.priceSourceLabel} —{" "}
            {formatJalaliDate(position.priceUpdatedAt, lang, true)})
          </p>
        </div>
      </div>

      {/* Position P&L (all prices include the transacting broker's fees & tax) */}
      <div
        className={`rounded-xl border p-4 space-y-2 text-xs ${
          isDark
            ? "bg-slate-900/70 border-slate-800"
            : "bg-slate-50 border-slate-200"
        }`}
      >
        <div className="font-bold text-amber-400 border-b border-slate-700/40 pb-2">
          {t.positionMetrics}
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <span className="opacity-75">{t.avgBuyCost}:</span>
          <span className="font-mono font-bold tabular-nums">
            {formatToman(metrics.avgCostToman, lang, 2)} {t.toman}
          </span>
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <span className="opacity-75">{t.totalCost}:</span>
          <span className="font-mono font-bold tabular-nums">
            {formatToman(metrics.totalCostToman, lang)} {t.toman}
          </span>
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <span className="opacity-75">{t.currentValue}:</span>
          <span className="font-mono font-bold tabular-nums">
            {formatToman(metrics.currentValueToman, lang)} {t.toman}
          </span>
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <span className="opacity-75">{t.unrealizedPl}:</span>
          <span
            className={`font-mono font-bold tabular-nums ${
              Number(metrics.unrealizedPlToman) >= 0
                ? "text-emerald-400"
                : "text-rose-400"
            }`}
          >
            {formatToman(metrics.unrealizedPlToman, lang)} {t.toman} (
            {formatPercent(metrics.unrealizedPlPct, lang)})
          </span>
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <span className="opacity-75">{t.realizedPl}:</span>
          <span className="font-mono font-bold tabular-nums text-emerald-400">
            {formatToman(metrics.realizedPlToman, lang)} {t.toman}
          </span>
        </div>
      </div>
    </DashboardCard>
  );
}
