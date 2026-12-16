import { useState } from "react";
import Decimal from "decimal.js";
import { X } from "lucide-react";
import { normalizeNumericInput } from "@/lib/format";
import { translations, Language } from "@/i18n/translations";
import type { BrokerDTO } from "@/types/api";
import type { BrokerInput } from "@/hooks/usePortfolio";
import type { Theme } from "@/types/ui";

interface BrokerModalProps {
  /** `null` puts the form in create mode; otherwise it edits this broker. */
  broker: BrokerDTO | null;
  lang: Language;
  theme: Theme;
  onClose: () => void;
  onSubmit: (input: BrokerInput) => void;
}

/** Add/edit dialog for a user-created broker (fees and tax are typed as percentages). */
export function BrokerModal({
  broker,
  lang,
  theme,
  onClose,
  onSubmit,
}: BrokerModalProps) {
  const t = translations[lang];
  const isDark = theme === "dark";

  // Stored rates are fractions; the form shows them as percentages.
  const [nameInput, setNameInput] = useState(broker?.name ?? "");
  const [buyFeeInput, setBuyFeeInput] = useState(
    broker ? new Decimal(broker.buyFeePct).mul(100).toFixed(4) : "0.3712"
  );
  const [sellFeeInput, setSellFeeInput] = useState(
    broker ? new Decimal(broker.sellFeePct).mul(100).toFixed(4) : "0.38"
  );
  const [sellTaxInput, setSellTaxInput] = useState(
    broker ? new Decimal(broker.sellTaxPct).mul(100).toFixed(4) : "0.50"
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 p-3 backdrop-blur-sm overflow-y-auto sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        dir={lang === "fa" ? "rtl" : "ltr"}
        className={`w-full max-w-md rounded-2xl border p-4 shadow-2xl sm:p-6 ${
          isDark
            ? "bg-slate-900 border-slate-800 text-slate-100"
            : "bg-white border-slate-200 text-slate-900"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-4 border-b border-slate-700/40">
          <h3 className="text-lg font-bold">
            {broker ? t.updateBrokerBtn : t.createBrokerBtn}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-800/50 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit({
              name: nameInput,
              buyFeePct: buyFeeInput,
              sellFeePct: sellFeeInput,
              sellTaxPct: sellTaxInput,
              isDefault: broker?.isDefault ?? false,
            });
          }}
          className="mt-4 space-y-4"
        >
          <div>
            <label className="block text-xs font-medium mb-1.5 opacity-80">
              {t.brokerNameLabel}
            </label>
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
                isDark
                  ? "bg-slate-950 border-slate-700 text-slate-100"
                  : "bg-white border-slate-300 text-slate-900"
              }`}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block mb-1.5 opacity-80">
                {t.buyFeeRateLabel}
              </label>
              <input
                type="text"
                dir="ltr"
                value={buyFeeInput}
                onChange={(e) =>
                  setBuyFeeInput(normalizeNumericInput(e.target.value))
                }
                className={`w-full rounded-lg border px-3 py-2 font-mono ${
                  isDark
                    ? "bg-slate-950 border-slate-700"
                    : "bg-slate-50 border-slate-300"
                }`}
                required
              />
            </div>
            <div>
              <label className="block mb-1.5 opacity-80">
                {t.sellFeeRateLabel}
              </label>
              <input
                type="text"
                dir="ltr"
                value={sellFeeInput}
                onChange={(e) =>
                  setSellFeeInput(normalizeNumericInput(e.target.value))
                }
                className={`w-full rounded-lg border px-3 py-2 font-mono ${
                  isDark
                    ? "bg-slate-950 border-slate-700"
                    : "bg-slate-50 border-slate-300"
                }`}
                required
              />
            </div>
            <div>
              <label className="block mb-1.5 opacity-80">
                {t.sellTaxRateLabel}
              </label>
              <input
                type="text"
                dir="ltr"
                value={sellTaxInput}
                onChange={(e) =>
                  setSellTaxInput(normalizeNumericInput(e.target.value))
                }
                className={`w-full rounded-lg border px-3 py-2 font-mono ${
                  isDark
                    ? "bg-slate-950 border-slate-700"
                    : "bg-slate-50 border-slate-300"
                }`}
                required
              />
            </div>
          </div>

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
              className="px-5 py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg transition"
            >
              {broker ? t.updateBrokerBtn : t.createBrokerBtn}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
