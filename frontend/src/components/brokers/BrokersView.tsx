import { useState } from "react";
import Decimal from "decimal.js";
import { formatPercent } from "@/lib/format";
import { translations, Language } from "@/i18n/translations";
import type { BrokerDTO } from "@/types/api";
import type { BrokerInput } from "@/hooks/usePortfolio";
import type { Theme } from "@/types/ui";
import { DashboardCard } from "@/components/dashboard/cards/DashboardCard";
import { BrokerModal } from "./BrokerModal";

interface BrokersViewProps {
  brokers: BrokerDTO[];
  lang: Language;
  theme: Theme;
  onCreate: (input: BrokerInput) => Promise<boolean>;
  onUpdate: (id: string, input: BrokerInput) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
  onSetDefault: (id: string) => Promise<boolean>;
}

/** Broker management: read-only bourse defaults plus the user's custom brokers. */
export function BrokersView({
  brokers,
  lang,
  theme,
  onCreate,
  onUpdate,
  onDelete,
  onSetDefault,
}: BrokersViewProps) {
  const t = translations[lang];

  const [modalOpen, setModalOpen] = useState(false);
  const [editingBroker, setEditingBroker] = useState<BrokerDTO | null>(null);

  const openCreate = () => {
    setEditingBroker(null);
    setModalOpen(true);
  };

  const openEdit = (broker: BrokerDTO) => {
    setEditingBroker(broker);
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditingBroker(null);
  };

  const handleSubmit = async (input: BrokerInput) => {
    const saved = editingBroker
      ? await onUpdate(editingBroker.id, input)
      : await onCreate(input);
    if (saved) closeModal();
  };

  return (
    <div className="max-w-xl space-y-6">
      {/* Iranian Defaults (Read-Only Reference) */}
      <DashboardCard theme={theme} className="p-6 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-800/60">
          <h2 className="text-sm font-bold text-amber-400">
            {t.settingsFeesSection}
          </h2>
          <span className="text-[10px] px-2 py-0.5 rounded bg-amber-100 text-amber-700 font-bold">
            {lang === "fa" ? "فقط خواندنی" : "Read-Only"}
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div>
            <label className="block mb-1 opacity-60">{t.buyFeeLabel}</label>
            <div className="font-mono font-bold text-amber-400 tabular-nums">
              0.3712%
            </div>
          </div>
          <div>
            <label className="block mb-1 opacity-60">{t.sellFeeLabel}</label>
            <div className="font-mono font-bold text-amber-400 tabular-nums">
              0.38%
            </div>
          </div>
          <div>
            <label className="block mb-1 opacity-60">{t.sellTaxLabel}</label>
            <div className="font-mono font-bold text-amber-400 tabular-nums">
              0.50%
            </div>
          </div>
        </div>
        <p className="text-[10px] opacity-50">
          {lang === "fa"
            ? "نرخ‌های پیش‌فرض بورس ایران قابل ویرایش نیستند. برای نرخ‌های سفارشی، یک کارگزاری جدید بسازید."
            : "Iranian Bourse default rates are read-only. Create a new broker for custom rates."}
        </p>
      </DashboardCard>

      {/* Broker List Management */}
      <DashboardCard theme={theme} className="p-6 space-y-5">
        <div className="flex items-center justify-between pb-3 border-b border-slate-800/60">
          <h2 className="text-sm font-bold text-purple-400">
            {t.brokerListTitle}
          </h2>
          <button
            type="button"
            onClick={openCreate}
            className="text-xs text-sky-400 hover:underline"
          >
            {t.createBrokerBtn}
          </button>
        </div>
        <div className="space-y-2">
          {brokers.map((b) => (
            <div
              key={b.id}
              className="flex items-center justify-between px-3 py-2 rounded-lg border bg-slate-50/30"
            >
              <div className="flex items-center gap-3">
                <span
                  className={`font-bold ${
                    b.isDefault ? "text-emerald-400" : "text-purple-400"
                  }`}
                >
                  {b.name}
                </span>
                {b.isDefault && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 font-bold">
                    {lang === "fa" ? "پیش‌فرض" : "Default"}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 text-xs font-mono">
                <span className="opacity-70">
                  {lang === "fa"
                    ? `خرید: ${formatPercent(
                        new Decimal(b.buyFeePct).mul(100),
                        lang,
                        4,
                        false
                      )} | فروش: ${formatPercent(
                        new Decimal(b.sellFeePct).mul(100),
                        lang,
                        4,
                        false
                      )} | مالیت: ${formatPercent(
                        new Decimal(b.sellTaxPct).mul(100),
                        lang,
                        4,
                        false
                      )}`
                    : `Buy: ${formatPercent(
                        new Decimal(b.buyFeePct).mul(100),
                        lang,
                        4,
                        false
                      )} | Sell: ${formatPercent(
                        new Decimal(b.sellFeePct).mul(100),
                        lang,
                        4,
                        false
                      )} | Tax: ${formatPercent(
                        new Decimal(b.sellTaxPct).mul(100),
                        lang,
                        4,
                        false
                      )}`}
                </span>
              </div>
              <div className="flex items-center gap-1">
                {!b.isDefault && (
                  <button
                    type="button"
                    onClick={() => onSetDefault(b.id)}
                    className="px-2 py-1 rounded text-[10px] font-bold border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10 transition"
                    title={t.setDefaultBrokerBtn}
                  >
                    {t.setDefaultBrokerBtn}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openEdit(b)}
                  className="px-2 py-1 rounded text-[10px] font-bold border border-purple-500/30 text-purple-400 hover:bg-purple-500/10 transition"
                  title={t.updateBrokerBtn}
                >
                  {t.updateBrokerBtn}
                </button>
                {!b.isDefault && (
                  <button
                    type="button"
                    onClick={() => onDelete(b.id)}
                    className="px-2 py-1 rounded text-[10px] font-bold border border-rose-500/30 text-rose-400 hover:bg-rose-500/10 transition"
                    title={t.deleteBrokerBtn}
                  >
                    {t.deleteBrokerBtn}
                  </button>
                )}
              </div>
            </div>
          ))}
          {brokers.length === 0 && (
            <div className="text-xs opacity-60 text-center py-4">
              {lang === "fa"
                ? "هیچ Brokerی ثبت نشده است."
                : "No brokers yet."}
            </div>
          )}
        </div>
      </DashboardCard>

      {modalOpen && (
        <BrokerModal
          broker={editingBroker}
          lang={lang}
          theme={theme}
          onClose={closeModal}
          onSubmit={handleSubmit}
        />
      )}
    </div>
  );
}
