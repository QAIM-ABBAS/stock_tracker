import { useEffect, useState } from "react";
import { ShieldAlert } from "lucide-react";
import { normalizeNumericInput, toPersianDigits } from "@/lib/format";
import { translations, Language } from "@/i18n/translations";
import type { EnrichedPositionDTO } from "@/types/api";
import type { TargetInput } from "@/hooks/usePortfolio";
import { DashboardTheme } from "@/components/dashboard/cards/DashboardCard";

interface TargetsCardProps {
  position: EnrichedPositionDTO;
  lang: Language;
  theme: DashboardTheme;
  onSaveTargets: (input: TargetInput) => Promise<boolean>;
}

/** Analytical target/stop levels for the selected symbol. */
export function TargetsCard({
  position,
  lang,
  theme,
  onSaveTargets,
}: TargetsCardProps) {
  const t = translations[lang];
  const isDark = theme === "dark";

  const [targetPriceInput, setTargetPriceInput] = useState("");
  const [stopPriceInput, setStopPriceInput] = useState("");
  const [horizonMonthsInput, setHorizonMonthsInput] = useState<number>(3);

  useEffect(() => {
    setTargetPriceInput(position.target.targetPriceToman || "");
    setStopPriceInput(position.target.stopPriceToman || "");
    setHorizonMonthsInput(position.target.horizonMonths || 3);
  }, [position]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveTargets({
      symbolId: position.symbolId,
      targetPriceToman: targetPriceInput,
      stopPriceToman: stopPriceInput,
      horizonMonths: horizonMonthsInput,
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className={`rounded-xl border p-5 space-y-4 ${
        isDark
          ? "bg-[#111827] border-slate-800"
          : "bg-white border-slate-200 shadow-sm"
      }`}
    >
      <div className="flex items-center gap-2 text-sm font-bold text-amber-400">
        <ShieldAlert className="w-4 h-4" />
        <span>{t.targetsTitle}</span>
      </div>
      <p className="text-[11px] opacity-75 leading-relaxed">
        {t.targetsDisclaimer}
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div>
          <label className="block mb-1 opacity-80">{t.targetPriceLabel}</label>
          <input
            type="text"
            dir="ltr"
            value={
              lang === "fa"
                ? toPersianDigits(targetPriceInput)
                : targetPriceInput
            }
            onChange={(e) =>
              setTargetPriceInput(normalizeNumericInput(e.target.value))
            }
            className={`w-full rounded-lg border px-3 py-2 font-mono ${
              isDark
                ? "bg-slate-950 border-slate-700"
                : "bg-slate-50 border-slate-300"
            }`}
          />
        </div>
        <div>
          <label className="block mb-1 opacity-80">{t.stopPriceLabel}</label>
          <input
            type="text"
            dir="ltr"
            value={
              lang === "fa" ? toPersianDigits(stopPriceInput) : stopPriceInput
            }
            onChange={(e) =>
              setStopPriceInput(normalizeNumericInput(e.target.value))
            }
            className={`w-full rounded-lg border px-3 py-2 font-mono ${
              isDark
                ? "bg-slate-950 border-slate-700"
                : "bg-slate-50 border-slate-300"
            }`}
          />
        </div>
        <div>
          <label className="block mb-1 opacity-80">{t.horizonLabel}</label>
          <select
            value={horizonMonthsInput}
            onChange={(e) => setHorizonMonthsInput(Number(e.target.value))}
            className={`w-full rounded-lg border px-3 py-2 ${
              isDark
                ? "bg-slate-950 border-slate-700"
                : "bg-slate-50 border-slate-300"
            }`}
          >
            <option value={3}>{t.horizon3Months}</option>
            <option value={6}>{t.horizon6Months}</option>
          </select>
        </div>
      </div>

      <button
        type="submit"
        className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition"
      >
        {t.saveTargets}
      </button>
    </form>
  );
}
