import React, { useState, useEffect } from "react";
import { X, Wallet, Plus, Minus, AlertCircle } from "lucide-react";
import { formatToman, normalizeNumericInput, toPersianDigits } from "@/lib/format";
import { translations, Language } from "@/i18n/translations";

interface CashModalProps {
  open: boolean;
  onClose: () => void;
  onSubmitted: (updatedPortfolioState: unknown) => void;
  balanceToman: string;
  lang: Language;
  theme: "dark" | "light";
}

/**
 * Lets the user top up (deposit) or withdraw from their uninvested cash budget.
 * Buys deduct from this balance and sells add to it; the backend rejects a buy
 * whose cost exceeds the available balance.
 */
export function CashModal({
  open,
  onClose,
  onSubmitted,
  balanceToman,
  lang,
  theme,
}: CashModalProps) {
  const t = translations[lang];
  const isDark = theme === "dark";

  const [mode, setMode] = useState<"add" | "deduct">("add");
  const [amountInput, setAmountInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setMode("add");
      setAmountInput("");
      setErrorMsg(null);
    }
  }, [open]);

  if (!open) return null;

  const cleanAmount = normalizeNumericInput(amountInput);
  const numericAmount = Number(cleanAmount);
  const balance = Number(balanceToman) || 0;
  const projected =
    mode === "add" ? balance + (numericAmount || 0) : balance - (numericAmount || 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!cleanAmount || numericAmount <= 0) {
      setErrorMsg(
        lang === "fa"
          ? "مبلغ باید بزرگتر از صفر باشد."
          : "Amount must be greater than zero."
      );
      return;
    }
    if (mode === "deduct" && numericAmount > balance) {
      setErrorMsg(
        lang === "fa"
          ? "مبلغ برداشت بیشتر از موجودی نقد است."
          : "Withdrawal exceeds the available cash balance."
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/portfolio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "cash_adjust",
          direction: mode,
          amountToman: cleanAmount,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "خطا در ثبت موجودی نقد");
      } else {
        onSubmitted(data);
        onClose();
      }
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 p-3 backdrop-blur-sm overflow-y-auto sm:items-center sm:p-4">
      <div
        dir={lang === "fa" ? "rtl" : "ltr"}
        className={`w-full max-w-md rounded-2xl border p-4 shadow-2xl sm:p-6 ${
          isDark
            ? "bg-slate-900 border-slate-800 text-slate-100"
            : "bg-white border-slate-200 text-slate-900"
        }`}
      >
        <div className="flex items-center justify-between pb-4 border-b border-slate-700/40">
          <h3 className="flex items-center gap-2 text-lg font-bold">
            <Wallet className="w-5 h-5 text-amber-400" />
            {t.cashWalletTitle}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-800/50 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div
            className={`rounded-xl border p-3.5 ${
              isDark
                ? "bg-amber-950/20 border-amber-800/50"
                : "bg-amber-50 border-amber-200"
            }`}
          >
            <div className="text-xs opacity-70">{t.cashBalance}</div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="font-mono text-xl font-extrabold tabular-nums text-amber-400">
                {formatToman(balanceToman, lang)}
              </span>
              <span className="text-xs opacity-70">{t.toman}</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <button
              type="button"
              onClick={() => setMode("add")}
              className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border font-medium transition ${
                mode === "add"
                  ? "border-emerald-500 bg-emerald-500/15 text-emerald-400"
                  : "border-slate-700/60 opacity-70"
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              {t.cashDeposit}
            </button>
            <button
              type="button"
              onClick={() => setMode("deduct")}
              className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border font-medium transition ${
                mode === "deduct"
                  ? "border-rose-500 bg-rose-500/15 text-rose-400"
                  : "border-slate-700/60 opacity-70"
              }`}
            >
              <Minus className="w-3.5 h-3.5" />
              {t.cashWithdraw}
            </button>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1.5 opacity-80">
              {t.cashAmountLabel}
            </label>
            <input
              type="text"
              dir="ltr"
              value={lang === "fa" ? toPersianDigits(amountInput) : amountInput}
              onChange={(e) =>
                setAmountInput(normalizeNumericInput(e.target.value))
              }
              placeholder="1000000"
              className={`w-full rounded-lg border px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
                isDark
                  ? "bg-slate-950 border-slate-700 text-slate-100"
                  : "bg-white border-slate-300 text-slate-900"
              }`}
              required
            />
          </div>

          {cleanAmount && numericAmount > 0 && (
            <div className="text-xs flex items-center justify-between rounded-lg bg-slate-800/40 px-3 py-2">
              <span className="opacity-70">{t.cashProjectedBalance}</span>
              <span
                className={`font-mono font-bold tabular-nums ${
                  projected < 0 ? "text-rose-400" : "text-emerald-400"
                }`}
              >
                {formatToman(String(projected), lang)} {t.toman}
              </span>
            </div>
          )}

          {errorMsg && (
            <div className="flex items-center gap-2 rounded-lg bg-rose-500/15 border border-rose-500/40 p-3 text-xs text-rose-400">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-medium border border-slate-700 hover:bg-slate-800/50 transition"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 rounded-lg text-xs font-bold bg-amber-600 hover:bg-amber-500 text-white shadow-lg shadow-amber-600/25 transition disabled:opacity-50"
            >
              {submitting ? "..." : t.saveCash}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}