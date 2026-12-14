import { useMemo } from "react";
import { ArrowUpDown, Target, AlertTriangle } from "lucide-react";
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
  /** Current sort column and direction, owned by the parent so it survives tab switches. */
  sortField: SortField;
  sortAsc: boolean;
  onSortChange: (field: SortField) => void;
  /** Open the stock detail view for a row. */
  onOpenStockDetail: (symbolId: number) => void;
}

/** Sortable holdings table, one row per open position. */
export function PositionsTable({
  lang,
  theme,
  positions,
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
      <div className="p-4 border-b border-slate-800/60 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold flex items-center gap-2">
          <span>{t.positionsTitle}</span>
          <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 font-mono">
            {formatNumber(sortedPositions.length, lang)}
          </span>
        </h2>
        <div className="flex items-center gap-2 text-xs">
          <span className="opacity-65">
            {lang === "fa" ? "مرتب‌سازی:" : "Sort by:"}
          </span>
          {sortColumns.map((col) => (
            <button
              key={col.key}
              type="button"
              onClick={() => onSortChange(col.key)}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-lg border transition ${
                sortField === col.key
                  ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-400 font-bold"
                  : "border-transparent opacity-70 hover:opacity-100"
              }`}
            >
              <span>{col.label}</span>
              <ArrowUpDown className="w-3 h-3" />
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto">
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
              <th className="py-3 px-3 text-start">{t.targetStopBadge}</th>
              <th className="py-3 px-4 text-end">{t.actions}</th>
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
                  className={`transition ${
                    isDark ? "hover:bg-slate-800/35" : "hover:bg-slate-50"
                  }`}
                >
                  <td className="py-3.5 px-4">
                    <button
                      type="button"
                      onClick={() => onOpenStockDetail(pos.symbolId)}
                      className="text-start group"
                    >
                      <div className="font-extrabold text-sm text-emerald-400 group-hover:underline">
                        {pos.ticker}
                      </div>
                      <div className="text-[11px] opacity-65">
                        {lang === "fa" ? pos.nameFa : pos.nameEn}
                      </div>
                    </button>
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
                          pos.priceBadge === "manual"
                            ? "bg-purple-500/20 text-purple-300 border border-purple-500/40"
                            : pos.priceBadge === "live"
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-slate-700/60 text-slate-300"
                        }`}
                      >
                        {pos.priceBadge === "manual"
                          ? t.badgeManual
                          : pos.priceBadge === "live"
                          ? t.badgeLive
                          : t.badgeSession}
                      </span>
                    </div>
                    <div className="text-[10px] opacity-60 mt-0.5 font-mono">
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

                  <td className="py-3.5 px-3">
                    {pos.target.alertStatus === "target_crossed" ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                        <Target className="w-3 h-3" />
                        {t.targetCrossedAlert} (
                        {formatToman(pos.target.targetPriceToman, lang)})
                      </span>
                    ) : pos.target.alertStatus === "stop_crossed" ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-400 border border-amber-500/30">
                        <AlertTriangle className="w-3 h-3" />
                        {t.stopCrossedAlert} (
                        {formatToman(pos.target.stopPriceToman, lang)})
                      </span>
                    ) : (
                      <span className="text-[11px] opacity-65 font-mono">
                        {pos.target.targetPriceToman
                          ? `هدف: ${formatToman(
                              pos.target.targetPriceToman,
                              lang
                            )}`
                          : "-"}{" "}
                        /{" "}
                        {pos.target.stopPriceToman
                          ? `توقف: ${formatToman(
                              pos.target.stopPriceToman,
                              lang
                            )}`
                          : "-"}
                      </span>
                    )}
                  </td>

                  <td className="py-3.5 px-4 text-end">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenStockDetail(pos.symbolId)}
                        className="px-2.5 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-400 font-semibold transition"
                      >
                        {lang === "fa"
                          ? "جزئیات و شبیه‌ساز"
                          : "Detail / What-If"}
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </DashboardCard>
  );
}
