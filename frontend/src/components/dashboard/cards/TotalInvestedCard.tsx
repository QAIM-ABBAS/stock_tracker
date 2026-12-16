import { formatToman } from "@/lib/format";
import { translations, Language } from "@/i18n/translations";
import type { PortfolioSummaryMetricsDTO } from "@/types/api";
import { DashboardCard, DashboardTheme } from "./DashboardCard";

interface TotalInvestedCardProps {
  lang: Language;
  theme: DashboardTheme;
  summary: PortfolioSummaryMetricsDTO;
  /** Uninvested cash budget shown under the total. */
  cashBalanceToman: string;
  onOpenCashModal: () => void;
}

/** KPI card 1: capital currently tied up in the portfolio plus the cash wallet. */
export function TotalInvestedCard({
  lang,
  theme,
  summary,
  cashBalanceToman,
  onOpenCashModal,
}: TotalInvestedCardProps) {
  const t = translations[lang];

  return (
    <DashboardCard theme={theme} className="p-4 sm:p-5">
      <div className="text-xs font-medium opacity-70">{t.totalInvested}</div>
      <div className="mt-2 flex items-baseline gap-1.5">
        <span className="text-xl font-extrabold font-mono tabular-nums sm:text-2xl">
          {formatToman(summary.totalInvestedToman, lang)}
        </span>
        <span className="text-xs opacity-70">{t.toman}</span>
      </div>
      <div className="mt-2 text-[11px] flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onOpenCashModal}
          className={`font-mono hover:underline ${
            theme === "dark" ? "text-amber-400" : "text-amber-600"
          }`}
          title={t.cashWallet}
        >
          {t.cashBalance}: {formatToman(cashBalanceToman, lang)} {t.toman}
        </button>
      </div>
    </DashboardCard>
  );
}
