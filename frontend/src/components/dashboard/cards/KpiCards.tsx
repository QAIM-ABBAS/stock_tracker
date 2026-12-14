import { Language } from "@/i18n/translations";
import type { PortfolioApiResponse } from "@/types/api";
import { DashboardTheme } from "./DashboardCard";
import { TotalInvestedCard } from "./TotalInvestedCard";
import { PortfolioValueCard } from "./PortfolioValueCard";
import { UnrealizedPlCard } from "./UnrealizedPlCard";
import { NetPlCard } from "./NetPlCard";

interface KpiCardsProps {
  portfolio: PortfolioApiResponse;
  lang: Language;
  theme: DashboardTheme;
  onOpenCashModal: () => void;
}

/** The four headline KPI cards pinned to the top of the dashboard. */
export function KpiCards({
  portfolio,
  lang,
  theme,
  onOpenCashModal,
}: KpiCardsProps) {
  // All money figures are fee/tax inclusive; `withFees` is the net view the
  // dashboard has always shown.
  const summary = portfolio.summary.withFees;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <TotalInvestedCard
        lang={lang}
        theme={theme}
        summary={summary}
        cashBalanceToman={portfolio.cashAccount.balanceToman}
        onOpenCashModal={onOpenCashModal}
      />
      <PortfolioValueCard
        lang={lang}
        theme={theme}
        summary={summary}
        lastUpdatedAt={portfolio.lastUpdatedAt}
      />
      <UnrealizedPlCard lang={lang} theme={theme} summary={summary} />
      <NetPlCard
        lang={lang}
        theme={theme}
        summary={summary}
        bestPerformer={portfolio.summary.bestPerformer}
        worstPerformer={portfolio.summary.worstPerformer}
      />
    </div>
  );
}
