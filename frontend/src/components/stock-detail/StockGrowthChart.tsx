import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { AlertCircle, ArrowDownRight, ArrowUpRight, Loader2 } from "lucide-react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { DashboardCard, DashboardTheme } from "@/components/dashboard/cards/DashboardCard";
import { translations, Language } from "@/i18n/translations";
import { apiErrorMessage, getJson } from "@/lib/api";
import { formatNumber, formatPercent, formatToman } from "@/lib/format";
import { formatJalaliDate } from "@/lib/jalali";
import type {
  HistoryRange,
  SymbolHistoryPointDTO,
  SymbolHistoryResponse,
} from "@/types/api";

interface StockGrowthChartProps {
  symbolId: string;
  ticker: string;
  lang: Language;
  theme: DashboardTheme;
}

/** One of the four window summary tiles; the label keeps a fixed two-line box. */
function WindowMetric({
  theme,
  label,
  children,
}: {
  theme: DashboardTheme;
  label: string;
  children: ReactNode;
}) {
  return (
    <div
      className={`rounded-lg border px-3 py-2 text-[11px] ${
        theme === "dark"
          ? "border-slate-800 bg-slate-900/60"
          : "border-slate-200 bg-slate-50"
      }`}
    >
      <div className="opacity-60 text-[10px] leading-tight min-h-[1.9rem]">
        {label}
      </div>
      <div className="mt-0.5 font-mono font-bold tabular-nums">{children}</div>
    </div>
  );
}

/** 2,354,887,926 -> "۲.۴ میلیارد" / "2.4B" so the tooltip stays readable. */
function compactVolume(value: number, lang: Language): string {
  const units =
    lang === "fa"
      ? [
          { limit: 1e9, suffix: "میلیارد" },
          { limit: 1e6, suffix: "میلیون" },
          { limit: 1e3, suffix: "هزار" },
        ]
      : [
          { limit: 1e9, suffix: "B" },
          { limit: 1e6, suffix: "M" },
          { limit: 1e3, suffix: "K" },
        ];

  for (const unit of units) {
    if (Math.abs(value) >= unit.limit) {
      return `${formatNumber(value / unit.limit, lang, 1)} ${unit.suffix}`;
    }
  }
  return formatNumber(value, lang);
}

/**
 * The stock detail growth chart: daily close over a selectable window
 * (1M / 3M / 6M / 1Y) with the user's own buy/sell lots overlaid.
 *
 * The series comes from `GET /api/symbols/{id}/history`, which caches TSETMC
 * daily closes in the database per trading day, so switching ranges is cheap
 * and reopening a stock is instant.
 */
export function StockGrowthChart({
  symbolId,
  ticker,
  lang,
  theme,
}: StockGrowthChartProps) {
  const t = translations[lang];
  const isDark = theme === "dark";
  const gridColor = isDark ? "#1E293B" : "#E2E8F0";
  const textColor = isDark ? "#94A3B8" : "#475569";

  const [range, setRange] = useState<HistoryRange>("3m");
  const [data, setData] = useState<SymbolHistoryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);

    getJson<SymbolHistoryResponse>(
      `/api/symbols/${encodeURIComponent(symbolId)}/history?range=${range}`
    ).then((result) => {
      if (!alive) return;
      if (result.ok && result.data) {
        setData(result.data);
      } else {
        setData(null);
        setError(apiErrorMessage(result.data, translations[lang].chartUnavailable));
      }
      setLoading(false);
    });

    return () => {
      alive = false;
    };
  }, [symbolId, range, lang, reloadToken]);

  const retry = useCallback(() => setReloadToken((token) => token + 1), []);

  const points = data?.points ?? [];
  const summary = data?.summary ?? null;
  const firstPrice = points[0]?.priceToman ?? 0;
  const isUp = (summary?.changePct ?? 0) >= 0;

  /** Every point as a % move from the window's opening price. */
  const pointChangePct = useCallback(
    (point: SymbolHistoryPointDTO) =>
      firstPrice > 0 ? ((point.priceToman - firstPrice) / firstPrice) * 100 : 0,
    [firstPrice]
  );

  const rangeButtons = [
    { key: "1m" as const, label: t.range1m },
    { key: "3m" as const, label: t.range3m },
    { key: "6m" as const, label: t.range6m },
    { key: "1y" as const, label: t.range1y },
  ];

  const hasMarkers = points.some(
    (point) => point.buyMarkerPrice != null || point.sellMarkerPrice != null
  );

  return (
    <DashboardCard theme={theme} className="p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold">
            {t.chartGrowthTitle} — <span className="text-emerald-400">{ticker}</span>
          </h3>
          <p className="text-[10px] opacity-60 mt-1">
            {points.length > 0 ? t.chartSourceTsetmc : ""}
          </p>
        </div>

        {/* Range filter: 1M / 3M / 6M / 1Y */}
        <div
          className={`inline-flex w-full max-w-full items-center gap-1 overflow-x-auto rounded-xl border p-1 sm:w-auto ${
            isDark ? "border-slate-800 bg-slate-900/60" : "border-slate-200 bg-slate-100"
          }`}
        >
          {rangeButtons.map((option) => (
            <button
              key={option.key}
              type="button"
              onClick={() => setRange(option.key)}
              aria-pressed={range === option.key}
              className={`flex-1 whitespace-nowrap rounded-lg px-3 py-1 text-[11px] font-bold transition sm:flex-none ${
                range === option.key
                  ? "bg-emerald-600 text-white shadow"
                  : isDark
                  ? "text-slate-300 hover:bg-slate-800"
                  : "text-slate-600 hover:bg-white"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {/* Window summary: change, high, low, trading days */}
      {summary && !loading && points.length > 0 && (
        <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2">
          <WindowMetric theme={theme} label={t.periodChange}>
            <div
              className={`flex items-center gap-1 ${
                isUp ? "text-emerald-400" : "text-rose-400"
              }`}
            >
              {isUp ? (
                <ArrowUpRight className="w-3.5 h-3.5" />
              ) : (
                <ArrowDownRight className="w-3.5 h-3.5" />
              )}
              {formatPercent(summary.changePct, lang)}
            </div>
            <div className="opacity-60 font-mono tabular-nums mt-0.5">
              {formatToman(summary.changeToman, lang)} {t.toman}
            </div>
          </WindowMetric>

          <WindowMetric theme={theme} label={t.periodHigh}>
            <div className="text-emerald-400">
              {formatToman(summary.highToman, lang)} {t.toman}
            </div>
            <div className="opacity-50 font-mono tabular-nums mt-0.5">
              {formatJalaliDate(summary.highDate, lang)}
            </div>
          </WindowMetric>

          <WindowMetric theme={theme} label={t.periodLow}>
            <div className="text-rose-400">
              {formatToman(summary.lowToman, lang)} {t.toman}
            </div>
            <div className="opacity-50 font-mono tabular-nums mt-0.5">
              {formatJalaliDate(summary.lowDate, lang)}
            </div>
          </WindowMetric>

          <WindowMetric theme={theme} label={t.periodTradingDays}>
            <div>{formatNumber(summary.tradingDays, lang)}</div>
          </WindowMetric>
        </div>
      )}

      {/* Chart body */}
      {loading ? (
        <div className="h-60 sm:h-72 mt-4 flex flex-col items-center justify-center gap-2 text-xs opacity-70">
          <Loader2 className="w-5 h-5 animate-spin" />
          {t.chartLoading}
        </div>
      ) : error ? (
        <div className="h-60 sm:h-72 mt-4 flex flex-col items-center justify-center gap-2 text-xs text-rose-400">
          <AlertCircle className="w-5 h-5" />
          <span>{error}</span>
          <button
            type="button"
            onClick={retry}
            className="mt-1 px-3 py-1 rounded-lg border border-current font-bold"
          >
            {t.chartRetry}
          </button>
        </div>
      ) : points.length === 0 ? (
        <div className="h-60 sm:h-72 mt-4 flex items-center justify-center text-xs opacity-60">
          {t.chartNoHistory}
        </div>
      ) : (
        <div className="h-60 sm:h-72 w-full mt-4" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={points} margin={{ top: 8, right: 16, left: 8, bottom: 4 }}>
              <defs>
                <linearGradient id="growthGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10B981" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#10B981" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
              <XAxis
                dataKey={lang === "fa" ? "jalaliDateFa" : "jalaliDateEn"}
                tick={{ fill: textColor, fontSize: 10 }}
                minTickGap={36}
                tickMargin={6}
              />
              <YAxis
                domain={["auto", "auto"]}
                tick={{ fill: textColor, fontSize: 10 }}
                tickFormatter={(value) => formatToman(value, lang, 0)}
                width={72}
              />
              <Tooltip
                content={({ active, payload, label }) => {
                  if (!active || !payload || !payload.length) return null;
                  const row = payload[0].payload as SymbolHistoryPointDTO;
                  return (
                    <div
                      dir={lang === "fa" ? "rtl" : "ltr"}
                      className={`rounded-xl border p-3 shadow-xl text-xs space-y-1.5 ${
                        isDark
                          ? "bg-slate-900/95 border-slate-700 text-slate-100"
                          : "bg-white border-slate-200 text-slate-900"
                      }`}
                    >
                      <div className="font-bold border-b border-slate-700/40 pb-1">
                        {ticker} — {label}
                      </div>
                      <div className="flex justify-between gap-4">
                        <span className="text-sky-400">{t.currentPrice}:</span>
                        <span className="font-mono font-bold tabular-nums">
                          {formatToman(row.priceToman, lang)} {t.toman}
                        </span>
                      </div>
                      <div className="flex justify-between gap-4">
                        <span className="opacity-70">{t.changeFromPeriodStart}:</span>
                        <span
                          className={`font-mono font-bold tabular-nums ${
                            pointChangePct(row) >= 0 ? "text-emerald-400" : "text-rose-400"
                          }`}
                        >
                          {formatPercent(pointChangePct(row), lang)}
                        </span>
                      </div>
                      {row.volume != null && (
                        <div className="flex justify-between gap-4">
                          <span className="opacity-70">{t.volume}:</span>
                          <span className="font-mono tabular-nums">
                            {compactVolume(row.volume, lang)}
                          </span>
                        </div>
                      )}
                      {row.buyMarkerPrice != null && (
                        <div className="flex justify-between gap-4 text-emerald-400 font-semibold border-t border-slate-700/30 pt-1">
                          <span>● {t.buyMarker}:</span>
                          <span className="font-mono tabular-nums">
                            {formatNumber(row.buyShares ?? 0, lang)} {t.shares} @{" "}
                            {formatToman(row.buyMarkerPrice, lang)} {t.toman}
                          </span>
                        </div>
                      )}
                      {row.sellMarkerPrice != null && (
                        <div className="flex justify-between gap-4 text-amber-400 font-semibold">
                          <span>● {t.sellMarker}:</span>
                          <span className="font-mono tabular-nums">
                            {formatNumber(row.sellShares ?? 0, lang)} {t.shares} @{" "}
                            {formatToman(row.sellMarkerPrice, lang)} {t.toman}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                }}
              />
              <Area
                type="monotone"
                dataKey="priceToman"
                stroke="#10B981"
                strokeWidth={2.5}
                fill="url(#growthGradient)"
                dot={false}
                activeDot={{ r: 4, fill: "#10B981" }}
                isAnimationActive={false}
              />
              <Scatter dataKey="buyMarkerPrice" fill="#38BDF8" shape="circle" />
              <Scatter dataKey="sellMarkerPrice" fill="#F59E0B" shape="diamond" />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}

      {!loading && !error && hasMarkers && (
        <div className="mt-2 flex items-center gap-4 text-[10px] opacity-70">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-sky-400" />
            {t.buyMarker}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rotate-45 bg-amber-500" />
            {t.sellMarker}
          </span>
        </div>
      )}
    </DashboardCard>
  );
}
