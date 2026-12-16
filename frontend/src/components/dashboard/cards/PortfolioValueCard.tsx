import { Clock } from "lucide-react";
import { formatToman } from "@/lib/format";
import { formatJalaliDate } from "@/lib/jalali";
import { translations, Language } from "@/i18n/translations";
import type { PortfolioSummaryMetricsDTO } from "@/types/api";
import { DashboardCard, DashboardTheme } from "./DashboardCard";

interface PortfolioValueCardProps {
  lang: Language;
  theme: DashboardTheme;
  summary: PortfolioSummaryMetricsDTO;
  /** Timestamp of the quote data backing the valuation. */
  lastUpdatedAt: string;
}

/** KPI card 2: mark-to-market value of the holdings as of the last quote sync. */
export function PortfolioValueCard({
  lang,
  theme,
  summary,
  lastUpdatedAt,
}: PortfolioValueCardProps) {
  const t = translations[lang];

  return (
    <DashboardCard theme={theme} className="p-4 sm:p-5">
      <div className="text-xs font-medium opacity-70">
        {t.currentPortfolioValue}
      </div>
      <div className="mt-2 flex items-baseline gap-1.5">
        <span className="text-xl font-extrabold font-mono tabular-nums text-sky-400 sm:text-2xl">
          {formatToman(summary.currentValueToman, lang)}
        </span>
        <span className="text-xs opacity-70">{t.toman}</span>
      </div>
      <div className="mt-2 text-[11px] opacity-65 flex items-center gap-1.5">
        <Clock className="w-3 h-3" />
        <span>{formatJalaliDate(lastUpdatedAt, lang, true)}</span>
      </div>
    </DashboardCard>
  );
}
