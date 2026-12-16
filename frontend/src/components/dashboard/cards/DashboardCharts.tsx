import {
  StockPlBarChart,
  PortfolioAllocationDonut,
} from "@/components/PortfolioCharts";
import { translations, Language } from "@/i18n/translations";
import type { PortfolioApiResponse } from "@/types/api";
import { DashboardCard, DashboardTheme } from "./DashboardCard";

interface DashboardChartsProps {
  lang: Language;
  theme: DashboardTheme;
  charts: PortfolioApiResponse["charts"];
}

/** The 2x2 chart grid: P/L per stock and allocation donut. */
export function DashboardCharts({
  lang,
  theme,
  charts,
}: DashboardChartsProps) {
  const t = translations[lang];

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-6">
      {/* Chart 1: P/L Per Stock Bar Chart */}
      <DashboardCard theme={theme} className="p-4 sm:p-5">
        <h3 className="text-sm font-bold mb-4">{t.chartPlBarTitle}</h3>
        <StockPlBarChart data={charts.plByStock} lang={lang} theme={theme} />
      </DashboardCard>

      {/* Chart 2: Portfolio Allocation Donut */}
      <DashboardCard theme={theme} className="p-4 sm:p-5">
        <h3 className="text-sm font-bold mb-4">{t.chartAllocationTitle}</h3>
        <PortfolioAllocationDonut
          data={charts.allocation}
          lang={lang}
          theme={theme}
        />
      </DashboardCard>
    </div>
  );
}
