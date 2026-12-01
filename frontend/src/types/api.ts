/**
 * Wire types for the FastAPI backend (`backend/app/routers/*`).
 *
 * These mirror the JSON payloads one-for-one; money and percentage fields arrive as
 * strings already formatted by the server (Decimal -> toFixed), so they are typed as
 * `string` on purpose and never re-parsed for display.
 */

/** One row of `GET /api/portfolio` -> `positions`. */
export interface EnrichedPositionDTO {
  symbolId: number;
  ticker: string;
  nameFa: string;
  nameEn: string;
  sectorFa: string;
  sectorEn: string;
  tsetmcInsCode: string;
  sharesHeld: string;
  currentPriceToman: string;
  closePriceToman: string;
  prevCloseToman: string;
  dailyChangePct: string;
  volume: string;
  highToman: string;
  lowToman: string;
  priceBadge: "live" | "last_session" | "manual";
  priceSourceLabel: string;
  priceUpdatedAt: string;
  manualOverridePriceToman: string | null;
  totalLeftoverCashToman: string;
  note: string;
  target: {
    targetPriceToman: string | null;
    stopPriceToman: string | null;
    horizonMonths: number | null;
    horizonEnd: string | null;
    rationale: string | null;
    alertStatus: "target_crossed" | "stop_crossed" | "normal";
  };
  withoutFees: PositionMetricsDTO;
  withFees: PositionMetricsDTO;
  lotHistory: Array<{
    transactionId?: number | string;
    type: "buy" | "sell";
    date: string;
    jalaliDateFa: string;
    jalaliDateEn: string;
    priceToman: string;
    shares: string;
    lotValueToman: string;
    feeToman: string;
    sharesAfter: string;
    avgCostAfterNoFee: string;
    avgCostAfterWithFee: string;
    realizedPlNoFeeToman: string;
    realizedPlWithFeeToman: string;
    leftoverCashToman: string;
    note?: string | null;
  }>;
  priceHistorySeries: Array<{
    date: string;
    jalaliDateFa: string;
    jalaliDateEn: string;
    priceToman: number;
    buyMarkerPrice?: number | null;
    buyShares?: number | null;
    sellMarkerPrice?: number | null;
    sellShares?: number | null;
    source: string;
  }>;
}

export interface PositionMetricsDTO {
  avgCostToman: string;
  totalCostToman: string;
  currentValueToman: string;
  unrealizedPlToman: string;
  unrealizedPlPct: string;
  realizedPlToman: string;
  realizedPlPct: string;
  totalPlToman: string;
  totalPlPct: string;
}

/** `reportData` inside `GET|POST /api/reports`. */
export interface StructuredAiReport {
  ticker: string;
  nameFa: string;
  dataDate: string;
  jalaliDataDate?: string;
  priceSource: string;
  boardStatus: string;
  moneyFlow: string;
  codalAnnouncements: string;
  monthlyReportNews: string;
  scenarios: {
    bull: string;
    range: string;
    bear: string;
  };
  plSummary: string;
  riskPlan: string;
}

/** One row of `GET /api/symbols` -> `symbols` / `GET /api/portfolio` -> `symbolsCatalog`. */
export interface SymbolDTO {
  id: number;
  ticker: string;
  nameFa: string;
  nameEn: string;
  sectorFa: string;
  sectorEn: string;
  tsetmcInsCode: string;
  lastTradePriceToman: string;
  closePriceToman: string;
  dailyChangePct: string;
  priceUpdatedAt: string;
}

/** One row of `GET|POST /api/reports` -> `reports`. */
export interface SavedReportDTO {
  id: number;
  symbolId: number;
  provider: string;
  reportData: StructuredAiReport;
  reportMarkdown: string;
  dataTimestamp: string;
  jalaliCreatedAt: string;
  createdAt: string;
}
