import { formatSignedToman, formatPercent } from "@/lib/format";
import { translations, Language } from "@/i18n/translations";
import type { PortfolioSummaryMetricsDTO } from "@/types/api";
import { DashboardCard, DashboardTheme } from "./DashboardCard";

interface UnrealizedPlCardProps {
  lang: Language;
  theme: DashboardTheme;
  summary: PortfolioSummaryMetricsDTO;
}

/**
 * KPI card 3: open (unrealized) profit/loss on the current holdings, with the
 * already-booked (realized) result on the line below.
 */
export function UnrealizedPlCard({ lang, theme, summary }: UnrealizedPlCardProps) {
  const t = translations[lang];
  const unrealizedNum = Number(summary.totalUnrealizedPlToman);
  const isGain = unrealizedNum >= 0;
  const realizedNum = Number(summary.totalRealizedPlToman);
  const realizedIsGain = realizedNum >= 0;

  return (
    <DashboardCard theme={theme} className="p-4 sm:p-5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium opacity-70">{t.unrealizedPl}</span>
        <span
          className={`px-2 py-0.5 rounded-full text-xs font-bold font-mono tabular-nums ${
            isGain
              ? "bg-emerald-500/15 text-emerald-400"
              : "bg-rose-500/15 text-rose-400"
          }`}
        >
          {formatPercent(summary.totalUnrealizedPlPct, lang)}
        </span>
      </div>
      <div className="mt-2 flex items-baseline gap-1.5">
        <span
          className={`text-xl font-extrabold font-mono tabular-nums sm:text-2xl ${
            isGain ? "text-emerald-400" : "text-rose-400"
          }`}
        >
          {formatSignedToman(summary.totalUnrealizedPlToman, lang)}
        </span>
        <span className="text-xs opacity-70">{t.toman}</span>
      </div>
      <div className="mt-2 text-[11px] flex flex-wrap items-center justify-between gap-2 opacity-80">
        <span>{t.realizedPl}:</span>
        <span
          className={`font-mono font-bold tabular-nums ${
            realizedIsGain ? "text-emerald-400" : "text-rose-400"
          }`}
        >
          {formatSignedToman(summary.totalRealizedPlToman, lang)} {t.toman}
        </span>
      </div>
    </DashboardCard>
  );
}
