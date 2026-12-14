import { useState } from "react";
import { Language } from "@/i18n/translations";
import type { EnrichedPositionDTO, PortfolioApiResponse } from "@/types/api";
import { DashboardTheme } from "./cards/DashboardCard";
import { KpiCards } from "./cards/KpiCards";
import { PositionsTable, SortField } from "./cards/PositionsTable";
import { DashboardCharts } from "./cards/DashboardCharts";

interface DashboardProps {
  portfolio: PortfolioApiResponse;
  lang: Language;
  theme: DashboardTheme;
  /** Position highlighted in the per-stock price history card. */
  selectedPosition: EnrichedPositionDTO | null;
  onSelectSymbol: (symbolId: number) => void;
  /** Jump to the stock detail / what-if view. */
  onOpenStockDetail: (symbolId: number) => void;
  onOpenCashModal: () => void;
}

/**
 * Dashboard tab: KPI header cards, the sortable holdings table and the chart grid.
 * Each of those pieces lives in its own file under `./cards`.
 */
export function Dashboard({
  portfolio,
  lang,
  theme,
  selectedPosition,
  onSelectSymbol,
  onOpenStockDetail,
  onOpenCashModal,
}: DashboardProps) {
  const [sortField, setSortField] = useState<SortField>("currentValue");
  const [sortAsc, setSortAsc] = useState(false);

  const handleSortChange = (field: SortField) => {
    if (field === sortField) {
      setSortAsc((asc) => !asc);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  return (
    <div className="space-y-6">
      <KpiCards
        portfolio={portfolio}
        lang={lang}
        theme={theme}
        onOpenCashModal={onOpenCashModal}
      />
      <PositionsTable
        lang={lang}
        theme={theme}
        positions={portfolio.positions}
        sortField={sortField}
        sortAsc={sortAsc}
        onSortChange={handleSortChange}
        onOpenStockDetail={onOpenStockDetail}
      />
      <DashboardCharts
        lang={lang}
        theme={theme}
        charts={portfolio.charts}
        positions={portfolio.positions}
        selectedPosition={selectedPosition}
        onSelectSymbol={onSelectSymbol}
      />
    </div>
  );
}
