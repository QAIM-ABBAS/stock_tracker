import { useMemo, useState } from "react";
import { Edit3, Trash2 } from "lucide-react";
import { formatToman, formatNumber } from "@/lib/format";
import { translations, Language } from "@/i18n/translations";
import type { EditableTransaction } from "@/components/TransactionModal";
import type { EnrichedPositionDTO, TransactionDTO } from "@/types/api";
import type { Theme } from "@/types/ui";
import { DashboardCard } from "@/components/dashboard/cards/DashboardCard";

/** Number of transaction rows shown per page. Matches the backend default. */
const PAGE_SIZE = 10;

type TransactionRow = TransactionDTO;

interface TransactionsViewProps {
  transactions: TransactionDTO[];
  /** Total number of transactions across all pages. */
  transactionsTotal: number;
  /** Whether more transactions remain to be loaded. */
  hasMore: boolean;
  /** True while the initial `GET /api/transactions` request is in flight. */
  loading: boolean;
  /** Only used to populate the symbol filter. */
  positions: EnrichedPositionDTO[];
  lang: Language;
  theme: Theme;
  onOpenStockDetail: (symbolId: string) => void;
  onEditTransaction: (tx: EditableTransaction) => void;
  onDeleteTransaction: (id: string) => Promise<boolean>;
  onLoadMore: () => void;
  onReset: () => void;
}

/**
 * Full transaction log with symbol/type filters, edit and delete actions.
 * Renders as a table from `md` up and as stacked cards on phones.
 */
export function TransactionsView({
  transactions,
  positions,
  lang,
  theme,
  onOpenStockDetail,
  onEditTransaction,
  onDeleteTransaction,
  onLoadMore,
  onReset,
  hasMore,
  loading,
}: TransactionsViewProps) {
  const t = translations[lang];
  const isDark = theme === "dark";

  const [filterSymbolId, setFilterSymbolId] = useState<string>("all");
  const [filterType, setFilterType] = useState<string>("all");

  const filteredTransactions = useMemo(
    () =>
      transactions.filter((tx) => {
        if (filterSymbolId !== "all" && String(tx.symbolId) !== filterSymbolId) {
          return false;
        }
        if (filterType !== "all" && tx.type !== filterType) {
          return false;
        }
        return true;
      }),
    [transactions, filterSymbolId, filterType]
  );

  const isEmpty = filteredTransactions.length === 0;
  const showCollapse = filteredTransactions.length > PAGE_SIZE;

  const handleEdit = (tx: TransactionRow) =>
    onEditTransaction({
      id: tx.id,
      symbolId: tx.symbolId,
      ticker: tx.ticker,
      type: tx.type,
      priceToman: tx.priceToman,
      shares: tx.shares,
      jalaliDateEn: tx.jalaliDateEn,
      note: tx.note,
    });

  const selectClass = `w-full rounded-lg border px-3 py-2 text-xs sm:w-auto sm:py-1.5 ${
    isDark ? "bg-slate-900 border-slate-700" : "bg-slate-50 border-slate-300"
  }`;

  return (
    <DashboardCard theme={theme} className="overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-slate-800/60 p-3 sm:p-4 md:flex-row md:items-center md:justify-between">
        <h2 className="text-sm font-bold sm:text-base">{t.navTransactions}</h2>
        <div className="grid grid-cols-1 gap-2 text-xs sm:flex sm:flex-wrap sm:items-center">
          <select
            value={filterSymbolId}
            onChange={(e) => setFilterSymbolId(e.target.value)}
            aria-label={t.filterAllSymbols}
            className={selectClass}
          >
            <option value="all">{t.filterAllSymbols}</option>
            {positions.map((p) => (
              <option key={p.symbolId} value={String(p.symbolId)}>
                {p.ticker}
              </option>
            ))}
          </select>

          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            aria-label={t.filterAllTypes}
            className={selectClass}
          >
            <option value="all">{t.filterAllTypes}</option>
            <option value="buy">{t.txTypeBuy}</option>
            <option value="sell">{t.txTypeSell}</option>
          </select>
        </div>
      </div>

      {loading && transactions.length === 0 ? (
        <div className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
          {lang === "fa" ? "در حال بارگذاری تراکنش‌ها..." : "Loading transactions..."}
        </div>
      ) : isEmpty ? (
        <div className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
          {lang === "fa" ? "هیچ تراکنشی ثبت نشده است." : "No transactions yet."}
        </div>
      ) : (
        <>
          {/* Desktop / tablet: table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-xs">
              <thead>
                <tr
                  className={`border-b opacity-75 ${
                    isDark
                      ? "bg-slate-900/60 border-slate-800"
                      : "bg-slate-50 border-slate-200"
                  }`}
                >
                  <th className="py-3 px-4 text-start">{t.jalaliDateLabel}</th>
                  <th className="py-3 px-3 text-start">{t.symbol}</th>
                  <th className="py-3 px-3 text-start">{t.actions}</th>
                  <th className="py-3 px-3 text-start">{t.shares}</th>
                  <th className="py-3 px-3 text-start">{t.unitPriceLabel}</th>
                  <th className="py-3 px-3 text-start">{t.totalCost}</th>
                  <th className="py-3 px-3 text-start">{t.leftoverCashLabel}</th>
                  <th className="py-3 px-3 text-start">{t.txNoteLabel}</th>
                  <th className="py-3 px-4 text-end">{t.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/40">
                {filteredTransactions.map((tx) => (
                  <tr key={tx.id}>
                    <td className="py-3 px-4 font-mono">
                      {lang === "fa" ? tx.jalaliDateFa : tx.jalaliDateEn}
                    </td>
                    <td className="py-3 px-3 font-bold">
                      <button
                        type="button"
                        onClick={() => onOpenStockDetail(tx.symbolId)}
                        className="text-emerald-400 hover:underline"
                        title={tx.ticker}
                      >
                        {tx.ticker}
                      </button>
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`px-2 py-0.5 rounded font-bold ${
                          tx.type === "buy"
                            ? "bg-emerald-500/15 text-emerald-400"
                            : "bg-rose-500/15 text-rose-400"
                        }`}
                      >
                        {tx.type === "buy" ? t.txTypeBuy : t.txTypeSell}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-mono font-bold tabular-nums">
                      {formatNumber(tx.shares, lang)}
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums">
                      {formatToman(tx.priceToman, lang)} {t.toman}
                    </td>
                    <td className="py-3 px-3 font-mono font-bold tabular-nums">
                      {formatToman(tx.totalAmountToman, lang)} {t.toman}
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums text-amber-400">
                      {Number(tx.leftoverCashToman) > 0
                        ? `${formatToman(tx.leftoverCashToman, lang)} ${t.toman}`
                        : "-"}
                    </td>
                    <td className="py-3 px-3 opacity-80 max-w-xs truncate">
                      {tx.note || "-"}
                    </td>
                    <td className="py-3 px-4 text-end">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleEdit(tx)}
                          className="p-1.5 rounded-lg hover:bg-sky-500/15 text-sky-400 transition"
                          title={t.editTx}
                          aria-label={t.editTx}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteTransaction(tx.id)}
                          className="p-1.5 rounded-lg hover:bg-rose-500/15 text-rose-400 transition"
                          title={t.deleteTx}
                          aria-label={t.deleteTx}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile: stacked transaction cards */}
          <div
            className={`divide-y md:hidden ${
              isDark ? "divide-slate-800/60" : "divide-slate-200"
            }`}
          >
            {filteredTransactions.map((tx) => (
              <div key={tx.id} className="space-y-2 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="truncate font-mono text-[11px] opacity-70">
                      {lang === "fa" ? tx.jalaliDateFa : tx.jalaliDateEn}
                    </span>
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                        tx.type === "buy"
                          ? "bg-emerald-500/15 text-emerald-400"
                          : "bg-rose-500/15 text-rose-400"
                      }`}
                    >
                      {tx.type === "buy" ? t.txTypeBuy : t.txTypeSell}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleEdit(tx)}
                      className="p-1.5 rounded-lg text-sky-400 transition active:bg-sky-500/15"
                      title={t.editTx}
                      aria-label={t.editTx}
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteTransaction(tx.id)}
                      className="p-1.5 rounded-lg text-rose-400 transition active:bg-rose-500/15"
                      title={t.deleteTx}
                      aria-label={t.deleteTx}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="flex items-baseline justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenStockDetail(tx.symbolId)}
                    className="truncate font-bold text-emerald-400"
                    title={tx.ticker}
                  >
                    {tx.ticker}
                  </button>
                  <div className="shrink-0 text-end font-mono text-sm font-bold tabular-nums">
                    {formatToman(tx.totalAmountToman, lang)}
                    <span className="ms-1 text-[10px] font-normal opacity-70">
                      {t.toman}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="opacity-60">{t.shares}</span>
                    <span className="font-mono font-bold tabular-nums">
                      {formatNumber(tx.shares, lang)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="opacity-60">{t.unitPriceLabel}</span>
                    <span className="truncate font-mono tabular-nums">
                      {formatToman(tx.priceToman, lang)}
                    </span>
                  </div>
                  {Number(tx.leftoverCashToman) > 0 && (
                    <div className="col-span-2 flex items-center justify-between gap-2 text-amber-400">
                      <span className="opacity-80">{t.leftoverCashLabel}</span>
                      <span className="font-mono tabular-nums">
                        {formatToman(tx.leftoverCashToman, lang)} {t.toman}
                      </span>
                    </div>
                  )}
                </div>

                {tx.note && (
                  <p className="line-clamp-2 text-[11px] opacity-70">
                    {tx.note}
                  </p>
                )}
              </div>
            ))}
          </div>
        </>
      )}

      {(hasMore || showCollapse) && !isEmpty && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 border-t p-3 ${
            isDark ? "border-slate-800/60" : "border-slate-200"
          }`}
        >
          {hasMore && (
            <button
              type="button"
              onClick={onLoadMore}
              className={`rounded-lg border px-3 py-1.5 text-xs transition hover:bg-slate-800/50 ${
                isDark
                  ? "border-slate-600/60 text-slate-300"
                  : "border-slate-300 text-slate-700 hover:text-slate-900"
              }`}
            >
              {t.showMore} (+{PAGE_SIZE})
            </button>
          )}
          {showCollapse && (
            <button
              type="button"
              onClick={onReset}
              className={`rounded-lg border px-3 py-1.5 text-xs transition hover:bg-slate-800/50 ${
                isDark
                  ? "border-slate-600/60 text-slate-300"
                  : "border-slate-300 text-slate-700 hover:text-slate-900"
              }`}
            >
              {t.collapseAll}
            </button>
          )}
        </div>
      )}
    </DashboardCard>
  );
}
