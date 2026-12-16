import { TrendingUp, TrendingDown } from "lucide-react";
import { formatToman, formatPercent } from "@/lib/format";
import { translations, Language } from "@/i18n/translations";
import type {
  PortfolioApiResponse,
  PortfolioSummaryMetricsDTO,
} from "@/types/api";
import { DashboardCard, DashboardTheme } from "./DashboardCard";

type PerformerDTO = NonNullable<PortfolioApiResponse["summary"]["bestPerformer"]>;

interface NetPlCardProps {
  lang: Language;
  theme: DashboardTheme;
  summary: PortfolioSummaryMetricsDTO;
  bestPerformer: PerformerDTO | null;
  worstPerformer: PerformerDTO | null;
}

/** KPI card 4: total (realized + unrealized) profit/loss plus the extremes. */
export function NetPlCard({
  lang,
  theme,
  summary,
  bestPerformer,
  worstPerformer,
}: NetPlCardProps) {
  const t = translations[lang];
  const totalPlNum = Number(summary.totalPlToman);
  const isGain = totalPlNum >= 0;

  return (
    <DashboardCard theme={theme} className="p-4 sm:p-5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium opacity-70">{t.totalPl}</span>
        <span
          className={`px-2 py-0.5 rounded-full text-xs font-bold font-mono tabular-nums ${
            isGain
              ? "bg-emerald-500/15 text-emerald-400"
              : "bg-rose-500/15 text-rose-400"
          }`}
        >
          {formatPercent(summary.totalPlPct, lang)}
        </span>
      </div>
      <div className="mt-2 flex items-baseline gap-1.5">
        <span
          className={`text-xl font-extrabold font-mono tabular-nums sm:text-2xl ${
            isGain ? "text-emerald-400" : "text-rose-400"
          }`}
        >
          {formatToman(summary.totalPlToman, lang)}
        </span>
        <span className="text-xs opacity-70">{t.toman}</span>
      </div>
      <div className="mt-2 text-[11px] flex flex-wrap items-center justify-between gap-2">
        {bestPerformer && (
          <span className="text-emerald-400 flex items-center gap-1">
            <TrendingUp className="w-3 h-3" />
            {bestPerformer.ticker} (
            {formatPercent(bestPerformer.unrealizedPlPct, lang)})
          </span>
        )}
        {worstPerformer && (
          <span className="text-rose-400 flex items-center gap-1">
            <TrendingDown className="w-3 h-3" />
            {worstPerformer.ticker} (
            {formatPercent(worstPerformer.unrealizedPlPct, lang)})
          </span>
        )}
      </div>
    </DashboardCard>
  );
}
