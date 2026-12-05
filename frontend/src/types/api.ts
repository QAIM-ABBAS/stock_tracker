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

/** A user-created broker with custom fee and tax rates. */
export interface BrokerDTO {
  id: number;
  name: string;
  buyFeePct: string;
  sellFeePct: string;
  sellTaxPct: string;
  isDefault: boolean;
}


/** Full `GET /api/portfolio` payload consumed by the dashboard. */
export interface PortfolioApiResponse {
  user: {
    id: number;
    email: string;
    username: string;
    fullName: string;
  };
  marketStatus: {
    isOpen: boolean;
    tehranTimeStr: string;
    statusLabelKey: "marketOpen" | "marketClosedLastSession";
  };
  settings: {
    buyFeePct: string;
    sellFeePct: string;
    sellTaxPct: string;
    showWithFees: boolean;
    language: "fa" | "en";
    theme: "dark" | "light";
    marketDays: string;
    marketOpenTime: string;
    marketCloseTime: string;
    snapshotTime: string;
  };
  /** User's uninvested cash budget; buys deduct from it, sells add to it. */
  cashAccount: {
    balanceToman: string;
  };
  summary: {
    withoutFees: PortfolioSummaryMetricsDTO;
    withFees: PortfolioSummaryMetricsDTO;
    bestPerformer: {
      symbolId: number;
      ticker: string;
      nameFa?: string;
      nameEn?: string;
      unrealizedPlPct: string;
      unrealizedPlToman: string;
    } | null;
    worstPerformer: {
      symbolId: number;
      ticker: string;
      nameFa?: string;
      nameEn?: string;
      unrealizedPlPct: string;
      unrealizedPlToman: string;
    } | null;
  };
  positions: EnrichedPositionDTO[];
  transactions: Array<{
    id: number;
    symbolId: number;
    ticker: string;
    nameFa: string;
    nameEn: string;
    type: "buy" | "sell";
    priceToman: string;
    shares: string;
    totalAmountToman: string;
    investedAmountInputToman?: string | null;
    leftoverCashToman: string;
    brokerId: number | null;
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
      symbolId: number;
      ticker: string;
      nameFa: string;
      nameEn: string;
      unrealizedPlToman: number;
      unrealizedPlPct: number;
      realizedPlToman: number;
      totalPlToman: number;
    }>;
    allocation: Array<{
      symbolId: number;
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
