import { formatToman, formatNumber } from "@/lib/format";
import { translations, Language } from "@/i18n/translations";
import type { EnrichedPositionDTO } from "@/types/api";
import {
  DashboardCard,
  DashboardTheme,
} from "@/components/dashboard/cards/DashboardCard";

interface LotHistoryCardProps {
  position: EnrichedPositionDTO;
  lang: Language;
  theme: DashboardTheme;
}

/** Weighted-average cost audit trail: every lot that built this position. */
export function LotHistoryCard({ position, lang, theme }: LotHistoryCardProps) {
  const t = translations[lang];
  const isDark = theme === "dark";

  return (
    <DashboardCard theme={theme} className="overflow-hidden">
      <div className="p-4 border-b border-slate-800/60 font-bold text-sm">
        {t.lotHistoryTitle}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr
              className={`border-b opacity-75 ${
                isDark
                  ? "bg-slate-900/60 border-slate-800"
                  : "bg-slate-50 border-slate-200"
              }`}
            >
              <th className="py-2.5 px-4 text-start">{t.jalaliDateLabel}</th>
              <th className="py-2.5 px-3 text-start">{t.actions}</th>
              <th className="py-2.5 px-3 text-start">{t.shares}</th>
              <th className="py-2.5 px-3 text-start">{t.unitPriceLabel}</th>
              <th className="py-2.5 px-3 text-start">{t.sharesHeld}</th>
              <th className="py-2.5 px-3 text-start">{t.avgBuyCost}</th>
              <th className="py-2.5 px-3 text-start">{t.realizedPl}</th>
              <th className="py-2.5 px-4 text-start">{t.leftoverCashLabel}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/40">
            {position.lotHistory.map((lot, idx) => (
              <tr key={idx}>
                <td className="py-3 px-4 font-mono">
                  {lang === "fa" ? lot.jalaliDateFa : lot.jalaliDateEn}
                </td>
                <td className="py-3 px-3">
                  <span
                    className={`px-2 py-0.5 rounded font-bold ${
                      lot.type === "buy"
                        ? "bg-emerald-500/15 text-emerald-400"
                        : "bg-rose-500/15 text-rose-400"
                    }`}
                  >
                    {lot.type === "buy" ? t.txTypeBuy : t.txTypeSell}
                  </span>
                </td>
                <td className="py-3 px-3 font-mono tabular-nums">
                  {formatNumber(lot.shares, lang)}
                </td>
                <td className="py-3 px-3 font-mono tabular-nums">
                  {formatToman(lot.priceToman, lang)} {t.toman}
                </td>
                <td className="py-3 px-3 font-mono font-bold tabular-nums">
                  {formatNumber(lot.sharesAfter, lang)}
                </td>
                <td className="py-3 px-3 font-mono tabular-nums">
                  {formatToman(lot.avgCostAfter, lang, 2)} {t.toman}
                </td>
                <td className="py-3 px-3 font-mono tabular-nums text-emerald-400">
                  {lot.type === "sell"
                    ? `${formatToman(lot.realizedPl, lang, 2)} ${t.toman}`
                    : "-"}
                </td>
                <td className="py-3 px-4 font-mono tabular-nums text-amber-400">
                  {Number(lot.leftoverCashToman) > 0
                    ? `${formatToman(lot.leftoverCashToman, lang)} ${t.toman}`
                    : "-"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </DashboardCard>
  );
}
