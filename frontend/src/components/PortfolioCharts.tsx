import React from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  Cell,
  PieChart,
  Pie,
  ComposedChart,
  Line,
  Scatter,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import { formatToman, formatPercent, formatNumber } from "@/lib/format";
import { translations, Language } from "@/i18n/translations";

const ALLOCATION_COLORS = [
  "#10B981",
  "#38BDF8",
  "#A855F7",
  "#F59E0B",
  "#EC4899",
  "#14B8A6",
  "#6366F1",
];

interface TimelineChartProps {
  data: Array<{
    date: string;
    jalaliDateFa: string;
    jalaliDateEn: string;
    investedToman: number;
    portfolioValueToman: number;
    netPlToman: number;
  }>;
  lang: Language;
  theme: "dark" | "light";
}

export function PortfolioTimelineChart({ data, lang, theme }: TimelineChartProps) {
  const t = translations[lang];
  const isDark = theme === "dark";
  const gridColor = isDark ? "#1E293B" : "#E2E8F0";
  const textColor = isDark ? "#94A3B8" : "#475569";

  return (
    <div className="h-72 w-full" dir="ltr">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 20, left: 10, bottom: 5 }}>
          <defs>
            <linearGradient id="valGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#10B981" stopOpacity={0.35} />
              <stop offset="95%" stopColor="#10B981" stopOpacity={0.02} />
            </linearGradient>
            <linearGradient id="invGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#38BDF8" stopOpacity={0.25} />
              <stop offset="95%" stopColor="#38BDF8" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
          <XAxis
            dataKey={lang === "fa" ? "jalaliDateFa" : "jalaliDateEn"}
            tick={{ fill: textColor, fontSize: 11 }}
          />
          <YAxis
            tick={{ fill: textColor, fontSize: 11 }}
            tickFormatter={(v) => formatToman(v, lang, 0)}
            width={85}
          />
          <Tooltip
            content={({ active, payload, label }) => {
              if (!active || !payload || !payload.length) return null;
              const row = payload[0].payload;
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
                    {label}
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-emerald-400">{t.portfolioValueLine}:</span>
                    <span className="font-mono font-bold tabular-nums">
                      {formatToman(row.portfolioValueToman, lang)} {t.toman}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-sky-400">{t.investedCapitalLine}:</span>
                    <span className="font-mono font-bold tabular-nums">
                      {formatToman(row.investedToman, lang)} {t.toman}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-4 pt-1 border-t border-slate-700/30">
                    <span className="opacity-80">{t.unrealizedPl}:</span>
                    <span
                      className={`font-mono font-bold tabular-nums ${
                        row.netPlToman >= 0 ? "text-emerald-400" : "text-rose-400"
                      }`}
                    >
                      {formatToman(row.netPlToman, lang)} {t.toman}
                    </span>
                  </div>
                </div>
              );
            }}
          />
          <Legend
            formatter={(value) =>
              value === "portfolioValueToman"
                ? t.portfolioValueLine
                : t.investedCapitalLine
            }
          />
          <Area
            type="monotone"
            dataKey="investedToman"
            stroke="#38BDF8"
            strokeWidth={2}
            strokeDasharray="5 5"
            fill="url(#invGradient)"
          />
          <Area
            type="monotone"
            dataKey="portfolioValueToman"
            stroke="#10B981"
            strokeWidth={2.5}
            fill="url(#valGradient)"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

interface PlBarChartProps {
  data: Array<{
    symbolId: number;
    ticker: string;
    nameFa: string;
    nameEn: string;
    unrealizedPlToman: number;
    unrealizedPlPct: number;
    realizedPlToman: number;
    totalPlToman: number;
  }>;
  lang: Language;
  theme: "dark" | "light";
}

export function StockPlBarChart({ data, lang, theme }: PlBarChartProps) {
  const t = translations[lang];
  const isDark = theme === "dark";
  const gridColor = isDark ? "#1E293B" : "#E2E8F0";
  const textColor = isDark ? "#94A3B8" : "#475569";

  return (
    <div className="h-72 w-full" dir="ltr">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 20, left: 10, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
          <XAxis dataKey="ticker" tick={{ fill: textColor, fontSize: 12 }} />
          <YAxis
            tick={{ fill: textColor, fontSize: 11 }}
            tickFormatter={(v) => formatToman(v, lang, 0)}
            width={85}
          />
          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload || !payload.length) return null;
              const item = payload[0].payload;
              const isPos = item.unrealizedPlToman >= 0;
              return (
                <div
                  dir={lang === "fa" ? "rtl" : "ltr"}
                  className={`rounded-xl border p-3 shadow-xl text-xs space-y-1.5 ${
                    isDark
                      ? "bg-slate-900/95 border-slate-700 text-slate-100"
                      : "bg-white border-slate-200 text-slate-900"
                  }`}
                >
                  <div className="font-bold">
                    {item.ticker} ({lang === "fa" ? item.nameFa : item.nameEn})
                  </div>
                  <div className="flex justify-between gap-4">
                    <span className="opacity-80">{t.unrealizedPl}:</span>
                    <span
                      className={`font-mono font-bold tabular-nums ${
                        isPos ? "text-emerald-400" : "text-rose-400"
                      }`}
                    >
                      {formatToman(item.unrealizedPlToman, lang)} {t.toman} (
                      {formatPercent(item.unrealizedPlPct, lang)})
                    </span>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span className="opacity-80">{t.realizedPl}:</span>
                    <span className="font-mono font-bold tabular-nums text-sky-400">
                      {formatToman(item.realizedPlToman, lang)} {t.toman}
                    </span>
                  </div>
                </div>
              );
            }}
          />
          <Bar dataKey="unrealizedPlToman" radius={[6, 6, 0, 0]}>
            {data.map((entry, idx) => (
              <Cell
                key={`cell-${idx}`}
                fill={entry.unrealizedPlToman >= 0 ? "#10B981" : "#EF4444"}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

interface AllocationChartProps {
  data: Array<{
    symbolId: number;
    ticker: string;
    nameFa: string;
    nameEn: string;
    valueToman: number;
    weightPct: number;
  }>;
  lang: Language;
  theme: "dark" | "light";
}

export function PortfolioAllocationDonut({
  data,
  lang,
  theme,
}: AllocationChartProps) {
  const t = translations[lang];
  const isDark = theme === "dark";
  const totalValue = data.reduce((sum, item) => sum + item.valueToman, 0);

  return (
    <div
      className="w-full h-auto sm:h-72 flex flex-col sm:flex-row items-center gap-4 min-w-0"
      dir="ltr" // layout LTR: donut left, list right
    >
      {/* Donut — left */}
      <div className="h-56 w-full sm:w-3/5 flex items-center justify-center min-w-0 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="valueToman"
              nameKey="ticker"
              cx="50%"
              cy="50%"
              innerRadius={60}
              outerRadius={85}
              paddingAngle={3}
            >
              {data.map((_, index) => (
                <Cell
                  key={`alloc-${index}`}
                  fill={ALLOCATION_COLORS[index % ALLOCATION_COLORS.length]}
                />
              ))}
            </Pie>
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload || !payload.length) return null;
                const item = payload[0].payload;
                return (
                  <div
                    dir={lang === "fa" ? "rtl" : "ltr"}
                    className={`rounded-xl border p-3 shadow-xl text-xs space-y-1 ${
                      isDark
                        ? "bg-slate-900/95 border-slate-700 text-slate-100"
                        : "bg-white border-slate-200 text-slate-900"
                    }`}
                  >
                    <div className="font-bold">
                      {item.ticker} — {lang === "fa" ? item.nameFa : item.nameEn}
                    </div>
                    <div className="font-mono tabular-nums">
                      {formatToman(item.valueToman, lang)} {t.toman} (
                      {formatPercent(item.weightPct, lang, 1, false)})
                    </div>
                  </div>
                );
              }}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>

      {/* List — right of donut */}
      <div
        className="w-full sm:w-2/5 h-[250px] flex flex-col min-w-0 min-h-0"
        dir={"rtl"}
      >
        <div className="flex items-center justify-between mb-1 px-1 text-[10px] font-bold opacity-70 uppercase tracking-wider shrink-0">
          <span>{lang === "fa" ? "وزن" : "Weight"}</span>
          <span>{lang === "fa" ? "نماد" : "Symbol"}</span>
        </div>

        {/* Scrollable rows — scrollbar hidden, bottom clips last row */}
        <div
          className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden pr-1 space-y-1.5 text-xs min-w-0
            [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
          dir={"rtl"}
        >
          {data.map((item, idx) => (
            <div
              key={item.symbolId}
              className="flex items-center justify-between gap-2 px-1 py-1.5 rounded-lg hover:bg-slate-800/30 transition border border-transparent min-w-0"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-3 h-3 rounded-full shrink-0"
                  style={{
                    backgroundColor:
                      ALLOCATION_COLORS[idx % ALLOCATION_COLORS.length],
                  }}
                />
                <span className="font-semibold overflow-hidden whitespace-nowrap overflow-ellipsis min-w-0">
                  {lang === "fa" ? item.nameFa : item.nameEn}
                </span>
              </div>
              <span className="font-mono tabular-nums opacity-90 w-14 text-right shrink-0">
                {formatPercent(item.weightPct, lang, 1, false)}
              </span>
            </div>
          ))}
        </div>

        {data.length > 0 && (
          <div className="mt-2 pt-2 border-t border-slate-700/30 flex items-center justify-between px-1 text-[10px] font-bold opacity-80 shrink-0">
            <span>{lang === "fa" ? "کل ارزش" : "Total Value"}</span>
            <span className="font-mono tabular-nums text-right shrink-0">
              {formatToman(totalValue, lang, 0)} {t.toman}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}


interface StockPriceHistoryChartProps {
  data: Array<{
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
  ticker: string;
  lang: Language;
  theme: "dark" | "light";
}

export function StockPriceHistoryChart({
  data,
  ticker,
  lang,
  theme,
}: StockPriceHistoryChartProps) {
  const t = translations[lang];
  const isDark = theme === "dark";
  const gridColor = isDark ? "#1E293B" : "#E2E8F0";
  const textColor = isDark ? "#94A3B8" : "#475569";

  return (
    <div className="h-72 w-full" dir="ltr">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 10, right: 20, left: 10, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
          <XAxis
            dataKey={lang === "fa" ? "jalaliDateFa" : "jalaliDateEn"}
            tick={{ fill: textColor, fontSize: 11 }}
          />
          <YAxis
            domain={["auto", "auto"]}
            tick={{ fill: textColor, fontSize: 11 }}
            tickFormatter={(v) => formatToman(v, lang, 0)}
            width={75}
          />
          <Tooltip
            content={({ active, payload, label }) => {
              if (!active || !payload || !payload.length) return null;
              const row = payload[0].payload;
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
                  {row.buyMarkerPrice && (
                    <div className="flex justify-between gap-4 text-emerald-400 font-semibold">
                      <span>● {t.buyMarker}:</span>
                      <span className="font-mono tabular-nums">
                        {formatNumber(row.buyShares, lang)} {t.shares} @{" "}
                        {formatToman(row.buyMarkerPrice, lang)} {t.toman}
                      </span>
                    </div>
                  )}
                  {row.sellMarkerPrice && (
                    <div className="flex justify-between gap-4 text-amber-400 font-semibold">
                      <span>● {t.sellMarker}:</span>
                      <span className="font-mono tabular-nums">
                        {formatNumber(row.sellShares, lang)} {t.shares} @{" "}
                        {formatToman(row.sellMarkerPrice, lang)} {t.toman}
                      </span>
                    </div>
                  )}
                  <div className="text-[10px] opacity-60 pt-1">
                    {lang === "fa" ? "منبع داده قیمت: " : "Data source: "}
                    {row.source}
                  </div>
                </div>
              );
            }}
          />
          <Legend
            formatter={(val) => {
              if (val === "priceToman") return `${ticker} (${t.currentPrice})`;
              if (val === "buyMarkerPrice") return t.buyMarker;
              if (val === "sellMarkerPrice") return t.sellMarker;
              return val;
            }}
          />
          <Line
            type="monotone"
            dataKey="priceToman"
            stroke="#38BDF8"
            strokeWidth={2.5}
            dot={{ r: 3, fill: "#38BDF8" }}
          />
          <Scatter
            dataKey="buyMarkerPrice"
            fill="#10B981"
            shape="circle"
          />
          <Scatter
            dataKey="sellMarkerPrice"
            fill="#F59E0B"
            shape="diamond"
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
