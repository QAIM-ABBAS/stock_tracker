import {
  PortfolioTimelineChart,
  StockPlBarChart,
  PortfolioAllocationDonut,
  StockPriceHistoryChart,
} from "@/components/PortfolioCharts";
import { translations, Language } from "@/i18n/translations";
import type { EnrichedPositionDTO, PortfolioApiResponse } from "@/types/api";
import { DashboardCard, DashboardTheme } from "./DashboardCard";

interface DashboardChartsProps {
  lang: Language;
  theme: DashboardTheme;
  charts: PortfolioApiResponse["charts"];
  positions: EnrichedPositionDTO[];
  /** Drives the per-stock price history card (chart 4). */
  selectedPosition: EnrichedPositionDTO | null;
  onSelectSymbol: (symbolId: number) => void;
}

/** The 2x2 chart grid: timeline, P/L per stock, allocation donut, price history. */
export function DashboardCharts({
  lang,
  theme,
  charts,
  positions,
  selectedPosition,
  onSelectSymbol,
}: DashboardChartsProps) {
  const t = translations[lang];
  const isDark = theme === "dark";

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Chart 1: Portfolio Value Over Time vs Invested Capital */}
      <DashboardCard theme={theme} className="p-5">
        <h3 className="text-sm font-bold mb-4">{t.chartTimelineTitle}</h3>
        <PortfolioTimelineChart
          data={charts.portfolioTimeline}
          lang={lang}
          theme={theme}
        />
      </DashboardCard>

      {/* Chart 2: P/L Per Stock Bar Chart */}
      <DashboardCard theme={theme} className="p-5">
        <h3 className="text-sm font-bold mb-4">{t.chartPlBarTitle}</h3>
        <StockPlBarChart data={charts.plByStock} lang={lang} theme={theme} />
      </DashboardCard>

      {/* Chart 3: Portfolio Allocation Donut */}
      <DashboardCard theme={theme} className="p-5">
        <h3 className="text-sm font-bold mb-4">{t.chartAllocationTitle}</h3>
        <PortfolioAllocationDonut
          data={charts.allocation}
          lang={lang}
          theme={theme}
        />
      </DashboardCard>

      {/* Chart 4: Price History per Stock with User's Buy/Sell Points Marked */}
      <DashboardCard theme={theme} className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h3 className="text-sm font-bold">{t.chartStockHistoryTitle}</h3>
          <div className="flex items-center gap-1.5">
            {positions.map((p) => (
              <button
                key={p.symbolId}
                type="button"
                onClick={() => onSelectSymbol(p.symbolId)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                  selectedPosition?.symbolId === p.symbolId
                    ? "bg-emerald-600 text-white"
                    : isDark
                    ? "bg-slate-800 text-slate-300"
                    : "bg-slate-100 text-slate-700"
                }`}
              >
                {p.ticker}
              </button>
            ))}
          </div>
        </div>
        {selectedPosition && (
          <StockPriceHistoryChart
            data={selectedPosition.priceHistorySeries}
            ticker={selectedPosition.ticker}
            lang={lang}
            theme={theme}
          />
        )}
      </DashboardCard>
    </div>
  );
}
