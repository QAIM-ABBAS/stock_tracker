/**
 * Wire types for the FastAPI backend (`backend/app/routers/*`).
 *
 * These mirror the JSON payloads one-for-one; money and percentage fields arrive as
 * strings already formatted by the server (Decimal -> toFixed), so they are typed as
 * `string` on purpose and never re-parsed for display.
 */

/** One row of `GET /api/portfolio` -> `positions`. */
export interface EnrichedPositionDTO {
  symbolId: string;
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
  priceBadge: "live" | "last_session";
  priceSourceLabel: string;
  priceUpdatedAt: string;
  totalLeftoverCashToman: string;
  withFees: PositionMetricsDTO;
  lotHistory: Array<{
    transactionId?: string;
    type: "buy" | "sell";
    date: string;
    jalaliDateFa: string;
    jalaliDateEn: string;
    priceToman: string;
    shares: string;
    lotValueToman: string;
    feeToman: string;
    sharesAfter: string;
    avgCostAfter: string;
    realizedPl: string;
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

/** One row of `GET /api/symbols` -> `symbols` / `GET /api/portfolio` -> `symbolsCatalog`. */
export interface SymbolDTO {
  id: string;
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

/** A user-created broker with custom fee and tax rates. */
export interface BrokerDTO {
  id: string;
  name: string;
  buyFeePct: string;
  sellFeePct: string;
  sellTaxPct: string;
  isDefault: boolean;
}

/** Windows offered by the stock detail growth chart. */
export type HistoryRange = "1m" | "3m" | "6m" | "1y";

/**
 * One point of `GET /api/symbols/{id}/history` -> `points`.
 * Unlike the money DTOs above these stay numeric because recharts consumes them;
 * the UI formats them with the same helpers as every other chart.
 */
export interface SymbolHistoryPointDTO {
  date: string;
  jalaliDateFa: string;
  jalaliDateEn: string;
  priceToman: number;
  volume: number | null;
  source: "tsetmc_daily" | "snapshot" | "transaction_log" | "tsetmc_session";
  buyMarkerPrice: number | null;
  buyShares: number | null;
  sellMarkerPrice: number | null;
  sellShares: number | null;
}

/** First/last/high/low over the selected window, computed server-side. */
export interface SymbolHistorySummaryDTO {
  startDate: string;
  endDate: string;
  firstPriceToman: number;
  lastPriceToman: number;
  changeToman: number;
  changePct: number;
  highToman: number;
  highDate: string;
  lowToman: number;
  lowDate: string;
  tradingDays: number;
}

/** Full `GET /api/symbols/{id}/history?range=1m|3m|6m|1y` payload. */
export interface SymbolHistoryResponse {
  symbolId: string;
  ticker: string;
  range: HistoryRange;
  /** `snapshot_fallback` = TSETMC unavailable, series built from saved snapshots. */
  source: "tsetmc_daily" | "snapshot_fallback" | "unavailable";
  points: SymbolHistoryPointDTO[];
  summary: SymbolHistorySummaryDTO | null;
  generatedAt: string;
}


/** Full `GET /api/portfolio` payload consumed by the dashboard. */
export interface PortfolioApiResponse {
  user: {
    id: string;
    email: string;
    username: string;
    fullName: string;
    /** Uninvested cash budget; buys deduct from it, sells add to it. */
    balance: string;
  };
  marketStatus: {
    isOpen: boolean;
    tehranTimeStr: string;
    statusLabelKey: "marketOpen" | "marketClosedLastSession";
  };
  settings: {
    language: "fa" | "en";
    theme: "dark" | "light";
    marketDays: string;
    marketOpenTime: string;
    marketCloseTime: string;
    snapshotTime: string;
  };
  summary: {
    withFees: PortfolioSummaryMetricsDTO;
    bestPerformer: {
      symbolId: string;
      ticker: string;
      nameFa?: string;
      nameEn?: string;
      unrealizedPlPct: string;
      unrealizedPlToman: string;
    } | null;
    worstPerformer: {
      symbolId: string;
      ticker: string;
      nameFa?: string;
      nameEn?: string;
      unrealizedPlPct: string;
      unrealizedPlToman: string;
    } | null;
  };
  positions: EnrichedPositionDTO[];
  transactions: Array<{
    id: string;
    symbolId: string;
    ticker: string;
    nameFa: string;
    nameEn: string;
    type: "buy" | "sell";
    priceToman: string;
    shares: string;
    totalAmountToman: string;
    investedAmountInputToman?: string | null;
    leftoverCashToman: string;
    brokerId: string | null;
    brokerName: string | null;
    date: string;
    jalaliDateFa: string;
    jalaliDateEn: string;
    note: string;
  }>;
  charts: {
    portfolioTimeline: Array<{
      date: string;
      jalaliDateFa: string;
      jalaliDateEn: string;
      investedToman: number;
      portfolioValueToman: number;
      netPlToman: number;
    }>;
    plByStock: Array<{
      symbolId: string;
      ticker: string;
      nameFa: string;
      nameEn: string;
      unrealizedPlToman: number;
      unrealizedPlPct: number;
      realizedPlToman: number;
      totalPlToman: number;
    }>;
    allocation: Array<{
      symbolId: string;
      ticker: string;
      nameFa: string;
      nameEn: string;
      valueToman: number;
      weightPct: number;
    }>;
  };
  symbolsCatalog: SymbolDTO[];
  brokers: BrokerDTO[];
  lastUpdatedAt: string;
}

export interface PortfolioSummaryMetricsDTO {
  totalInvestedToman: string;
  currentValueToman: string;
  totalUnrealizedPlToman: string;
  totalUnrealizedPlPct: string;
  totalRealizedPlToman: string;
  totalPlToman: string;
  totalPlPct: string;
}
