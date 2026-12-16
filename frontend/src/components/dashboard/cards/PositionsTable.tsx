import { useMemo } from "react";
import { ArrowUpDown } from "lucide-react";
import { formatToman, formatPercent, formatNumber } from "@/lib/format";
import { formatJalaliDate } from "@/lib/jalali";
import { translations, Language } from "@/i18n/translations";
import type { EnrichedPositionDTO } from "@/types/api";
import { DashboardCard, DashboardTheme } from "./DashboardCard";

export type SortField =
  | "ticker"
  | "currentValue"
  | "unrealizedPl"
  | "unrealizedPlPct";

interface PositionsTableProps {
  lang: Language;
  theme: DashboardTheme;
  positions: EnrichedPositionDTO[];
  /** Total number of open positions (may exceed the loaded page). */
  totalCount: number;
  /** Whether more positions can be loaded from the server. */
  hasMore: boolean;
  /** Load the next page of positions. */
  onLoadMore: () => void;
  /** Reset the list back to the first page. */
  onCollapse: () => void;
  /** Current sort column and direction, owned by the parent so it survives tab switches. */
  sortField: SortField;
  sortAsc: boolean;
  onSortChange: (field: SortField) => void;
  /** Open the stock detail view for a row. */
  onOpenStockDetail: (symbolId: string) => void;
}

const PAGE_SIZE = 5;

/**
 * Sortable holdings list, one row per open position. On phones the table is
 * swapped for stacked cards so nothing needs horizontal scrolling.
 */
export function PositionsTable({
  lang,
  theme,
  positions,
  totalCount,
  hasMore,
  onLoadMore,
  onCollapse,
  sortField,
  sortAsc,
  onSortChange,
  onOpenStockDetail,
}: PositionsTableProps) {
  const t = translations[lang];
  const isDark = theme === "dark";

  const sortedPositions = useMemo(() => {
    return [...positions].sort((a, b) => {
      const mA = a.withFees;
      const mB = b.withFees;
      let cmp = 0;
      if (sortField === "ticker") {
        cmp = a.ticker.localeCompare(b.ticker);
      } else if (sortField === "currentValue") {
        cmp = Number(mA.currentValueToman) - Number(mB.currentValueToman);
      } else if (sortField === "unrealizedPl") {
        cmp = Number(mA.unrealizedPlToman) - Number(mB.unrealizedPlToman);
      } else if (sortField === "unrealizedPlPct") {
        cmp = Number(mA.unrealizedPlPct) - Number(mB.unrealizedPlPct);
      }
      return sortAsc ? cmp : -cmp;
    });
  }, [positions, sortField, sortAsc]);

  const sortColumns: Array<{ key: SortField; label: string }> = [
    { key: "currentValue", label: t.currentValue },
    { key: "unrealizedPl", label: t.unrealizedPl },
    { key: "unrealizedPlPct", label: "%" },
    { key: "ticker", label: t.symbol },
  ];

  return (
    <DashboardCard theme={theme} className="overflow-hidden">
      <div className="flex flex-col gap-2 border-b border-slate-800/60 p-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:p-4">
        <h2 className="flex items-center gap-2 text-sm font-bold sm:text-base">
          <span>{t.positionsTitle}</span>
          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-xs text-emerald-400">
            {formatNumber(totalCount, lang)}
          </span>
        </h2>
        <div className="flex items-center gap-1 overflow-x-auto pb-0.5 text-xs sm:gap-2 sm:pb-0">
          <span className="shrink-0 whitespace-nowrap opacity-65">
            {lang === "fa" ? "مرتب‌سازی:" : "Sort by:"}
          </span>
          {sortColumns.map((col) => (
            <button
              key={col.key}
              type="button"
              onClick={() => onSortChange(col.key)}
              className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border px-2.5 py-1.5 transition sm:py-1 ${
                sortField === col.key
                  ? "border-emerald-500/50 bg-emerald-500/10 font-bold text-emerald-400"
                  : "border-transparent opacity-70 hover:opacity-100"
              }`}
            >
              <span>{col.label}</span>
              <ArrowUpDown className="w-3 h-3" />
            </button>
          ))}
        </div>
      </div>

      {/* Desktop / tablet: full table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-xs">
          <thead>
            <tr
              className={`border-b text-[11px] uppercase opacity-75 ${
                isDark
                  ? "bg-slate-900/60 border-slate-800"
                  : "bg-slate-50 border-slate-200"
              }`}
            >
              <th className="py-3 px-4 text-start">{t.symbol}</th>
              <th className="py-3 px-3 text-start">{t.sharesHeld}</th>
              <th className="py-3 px-3 text-start">{t.avgBuyCost}</th>
              <th className="py-3 px-3 text-start">{t.totalCost}</th>
              <th className="py-3 px-3 text-start">{t.currentPrice}</th>
              <th className="py-3 px-3 text-start">{t.currentValue}</th>
              <th className="py-3 px-3 text-start">{t.unrealizedPl}</th>
              <th className="py-3 px-3 text-start">{t.realizedPl}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/40">
            {sortedPositions.map((pos) => {
              const m = pos.withFees;
              const uPl = Number(m.unrealizedPlToman);
              const rPl = Number(m.realizedPlToman);
              return (
                <tr
                  key={pos.symbolId}
                  onClick={() => onOpenStockDetail(pos.symbolId)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onOpenStockDetail(pos.symbolId);
                    }
                  }}
                  tabIndex={0}
                  className={`group cursor-pointer transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 ${
                    isDark ? "hover:bg-slate-800/35" : "hover:bg-slate-50"
                  }`}
                >
                  <td className="py-3.5 px-4">
                    <div className="text-sm font-extrabold text-emerald-400 group-hover:underline">
                      {pos.ticker}
                    </div>
                    <div className="text-[11px] opacity-65">
                      {lang === "fa" ? pos.nameFa : pos.nameEn}
                    </div>
                  </td>

                  <td className="py-3.5 px-3 font-mono font-bold tabular-nums">
                    {formatNumber(pos.sharesHeld, lang)}
                  </td>

                  <td className="py-3.5 px-3 font-mono tabular-nums">
                    {formatToman(m.avgCostToman, lang, 2)} {t.toman}
                  </td>

                  <td className="py-3.5 px-3 font-mono tabular-nums">
                    <div>
                      {formatToman(m.totalCostToman, lang)} {t.toman}
                    </div>
                    {Number(pos.totalLeftoverCashToman) > 0 && (
                      <div className="text-[10px] text-amber-400">
                        {t.leftoverCashLabel}:{" "}
                        {formatToman(pos.totalLeftoverCashToman, lang)}
                      </div>
                    )}
                  </td>

                  <td className="py-3.5 px-3">
                    <div className="flex items-center gap-1.5 font-mono font-bold tabular-nums">
                      <span>
                        {formatToman(pos.currentPriceToman, lang)} {t.toman}
                      </span>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded font-sans font-semibold ${
                          pos.priceBadge === "live"
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-slate-700/60 text-slate-300"
                        }`}
                      >
                        {pos.priceBadge === "live"
                          ? t.badgeLive
                          : t.badgeSession}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[10px] opacity-60 font-mono">
                      {formatJalaliDate(pos.priceUpdatedAt, lang, true)}
                    </div>
                  </td>

                  <td className="py-3.5 px-3 font-mono font-bold tabular-nums">
                    {formatToman(m.currentValueToman, lang)} {t.toman}
                  </td>

                  <td className="py-3.5 px-3 font-mono tabular-nums">
                    <div
                      className={`font-bold ${
                        uPl >= 0 ? "text-emerald-400" : "text-rose-400"
                      }`}
                    >
                      {formatToman(m.unrealizedPlToman, lang)} {t.toman}
                    </div>
                    <div
                      className={`text-[11px] font-bold ${
                        uPl >= 0 ? "text-emerald-400" : "text-rose-400"
                      }`}
                    >
                      ({formatPercent(m.unrealizedPlPct, lang)})
                    </div>
                  </td>

                  <td className="py-3.5 px-3 font-mono tabular-nums">
                    <span
                      className={
                        rPl > 0
                          ? "text-emerald-400 font-bold"
                          : rPl < 0
                          ? "text-rose-400 font-bold"
                          : "opacity-60"
                      }
                    >
                      {formatToman(m.realizedPlToman, lang)} {t.toman}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile: stacked position cards */}
      <div
        className={`divide-y md:hidden ${
          isDark ? "divide-slate-800/60" : "divide-slate-200"
        }`}
      >
        {sortedPositions.map((pos) => {
          const m = pos.withFees;
          const uPl = Number(m.unrealizedPlToman);
          const rPl = Number(m.realizedPlToman);
          return (
            <div
              key={pos.symbolId}
              role="button"
              tabIndex={0}
              onClick={() => onOpenStockDetail(pos.symbolId)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onOpenStockDetail(pos.symbolId);
                }
              }}
              className={`cursor-pointer p-3.5 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 ${
                isDark ? "active:bg-slate-800/40" : "active:bg-slate-50"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate text-sm font-extrabold text-emerald-400">
                    {pos.ticker}
                  </div>
                  <div className="truncate text-[11px] opacity-65">
                    {lang === "fa" ? pos.nameFa : pos.nameEn}
                  </div>
                </div>
                <div className="shrink-0 text-end">
                  <div className="font-mono text-sm font-bold tabular-nums">
                    {formatToman(m.currentValueToman, lang)}
                    <span className="ms-1 text-[10px] font-normal opacity-70">
                      {t.toman}
                    </span>
                  </div>
                  <div
                    className={`font-mono text-[11px] font-bold tabular-nums ${
                      uPl >= 0 ? "text-emerald-400" : "text-rose-400"
                    }`}
                  >
                    {formatPercent(m.unrealizedPlPct, lang)}
                  </div>
                </div>
              </div>

              <div className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="opacity-60">{t.sharesHeld}</span>
                  <span className="font-mono font-bold tabular-nums">
                    {formatNumber(pos.sharesHeld, lang)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="opacity-60">{t.avgBuyCost}</span>
                  <span className="truncate font-mono tabular-nums">
                    {formatToman(m.avgCostToman, lang)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="opacity-60">{t.currentPrice}</span>
                  <span className="truncate font-mono tabular-nums">
                    {formatToman(pos.currentPriceToman, lang)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="opacity-60">{t.realizedPl}</span>
                  <span
                    className={`truncate font-mono tabular-nums ${
                      rPl > 0
                        ? "text-emerald-400"
                        : rPl < 0
                        ? "text-rose-400"
                        : "opacity-70"
                    }`}
                  >
                    {formatToman(m.realizedPlToman, lang)}
                  </span>
                </div>
              </div>

              {Number(pos.totalLeftoverCashToman) > 0 && (
                <div className="mt-1.5 text-[10px] text-amber-400">
                  {t.leftoverCashLabel}:{" "}
                  {formatToman(pos.totalLeftoverCashToman, lang)} {t.toman}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {(hasMore || sortedPositions.length > PAGE_SIZE) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/60 p-3">
          {hasMore && (
            <button
              type="button"
              onClick={onLoadMore}
              className="rounded-lg border border-slate-600/60 px-3 py-1.5 text-xs text-slate-300 transition hover:bg-slate-800/50"
            >
              {t.showMore} (+{PAGE_SIZE})
            </button>
          )}
          {sortedPositions.length > PAGE_SIZE && (
            <button
              type="button"
              onClick={onCollapse}
              className="rounded-lg border border-slate-600/60 px-3 py-1.5 text-xs text-slate-300 transition hover:bg-slate-800/50"
            >
              {t.collapseAll}
            </button>
          )}
        </div>
      )}
    </DashboardCard>
  );
}
