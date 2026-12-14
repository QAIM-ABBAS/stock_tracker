import { StockPriceHistoryChart } from "@/components/PortfolioCharts";
import { translations, Language } from "@/i18n/translations";
import type { EnrichedPositionDTO, PortfolioApiResponse } from "@/types/api";
import type { TargetInput } from "@/hooks/usePortfolio";
import type { Theme } from "@/types/ui";
import { DashboardCard } from "@/components/dashboard/cards/DashboardCard";
import { PositionSummaryCard } from "./PositionSummaryCard";
import { WhatIfSimulatorCard } from "./WhatIfSimulatorCard";
import { TargetsCard } from "./TargetsCard";
import { StockNotesCard } from "./StockNotesCard";
import { LotHistoryCard } from "./LotHistoryCard";

interface StockDetailViewProps {
  portfolio: PortfolioApiResponse;
  /** The symbol currently opened in this view. */
  position: EnrichedPositionDTO;
  lang: Language;
  theme: Theme;
  onSelectSymbol: (symbolId: number) => void;
  onSaveManualPrice: (
    symbolId: number,
    priceToman: string,
    clear: boolean
  ) => Promise<boolean>;
  onSaveTargets: (input: TargetInput) => Promise<boolean>;
  onSaveNote: (symbolId: number, note: string) => Promise<boolean>;
}

/** Per-symbol view: position metrics, what-if simulator, targets, notes, lot history. */
export function StockDetailView({
  portfolio,
  position,
  lang,
  theme,
  onSelectSymbol,
  onSaveManualPrice,
  onSaveTargets,
  onSaveNote,
}: StockDetailViewProps) {
  const t = translations[lang];

  return (
    <div className="space-y-6">
      {/* Stock Selector Pills */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2 flex-wrap">
          {portfolio.positions.map((pos) => (
            <button
              key={pos.symbolId}
              type="button"
              onClick={() => onSelectSymbol(pos.symbolId)}
              className={`px-4 py-2 rounded-xl text-xs font-bold border transition ${
                pos.symbolId === position.symbolId
                  ? "bg-emerald-600 border-emerald-500 text-white shadow-lg"
                  : theme === "dark"
                  ? "bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800"
                  : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
              }`}
            >
              {pos.ticker} â€” {lang === "fa" ? pos.nameFa : pos.nameEn}
            </button>
          ))}
        </div>
      </div>

      <PositionSummaryCard position={position} lang={lang} theme={theme} />

      {/* What-If Simulator + Stock Price History Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <WhatIfSimulatorCard
          position={position}
          summary={portfolio.summary.withFees}
          transactions={portfolio.transactions}
          brokers={portfolio.brokers}
          lang={lang}
          theme={theme}
          onSaveManualPrice={onSaveManualPrice}
        />

        {/* Price History Chart with Buy/Sell Markers */}
        <DashboardCard theme={theme} className="p-5">
          <h3 className="text-sm font-bold mb-3">{t.chartStockHistoryTitle}</h3>
          <StockPriceHistoryChart
            data={position.priceHistorySeries}
            ticker={position.ticker}
            lang={lang}
            theme={theme}
          />
        </DashboardCard>
      </div>

      {/* Targets & Analytical Stops + Stock Notes */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <TargetsCard
          position={position}
          lang={lang}
          theme={theme}
          onSaveTargets={onSaveTargets}
        />
        <StockNotesCard
          position={position}
          lang={lang}
          theme={theme}
          onSaveNote={onSaveNote}
        />
      </div>

      <LotHistoryCard position={position} lang={lang} theme={theme} />
    </div>
  );
}
