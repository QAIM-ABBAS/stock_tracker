import React from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
  PieChart,
  Pie,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { formatToman, formatPercent } from "@/lib/format";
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

interface PlBarChartProps {
  data: Array<{
    symbolId: string;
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
    <div className="h-64 w-full sm:h-72" dir="ltr">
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
    symbolId: string;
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
      <div className="h-48 w-full sm:h-56 sm:w-3/5 flex items-center justify-center min-w-0 shrink-0">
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
        className="w-full sm:w-2/5 h-52 sm:h-[250px] flex flex-col min-w-0 min-h-0"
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
