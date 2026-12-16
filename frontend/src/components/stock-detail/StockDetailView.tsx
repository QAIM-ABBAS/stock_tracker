import { Language } from "@/i18n/translations";
import type { EnrichedPositionDTO } from "@/types/api";
import type { Theme } from "@/types/ui";
import { PositionSummaryCard } from "./PositionSummaryCard";
import { StockGrowthChart } from "./StockGrowthChart";
import { LotHistoryCard } from "./LotHistoryCard";

interface StockDetailViewProps {
  /** The symbol currently opened in this view. */
  position: EnrichedPositionDTO;
  lang: Language;
  theme: Theme;
}

/** Per-symbol view: position metrics, price history chart, lot history. */
export function StockDetailView({
  position,
  lang,
  theme,
}: StockDetailViewProps) {
  return (
    <div className="space-y-4 sm:space-y-6">
      <PositionSummaryCard position={position} lang={lang} theme={theme} />

      {/* Price History Chart with Buy/Sell Markers */}
      <StockGrowthChart
        symbolId={position.symbolId}
        ticker={position.ticker}
        lang={lang}
        theme={theme}
      />

      <LotHistoryCard position={position} lang={lang} theme={theme} />
    </div>
  );
}
