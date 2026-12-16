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

/** Broker management: the user's brokers with fees, default selection and CRUD. */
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
    <div className="max-w-xl space-y-4 sm:space-y-6">
      {/* Broker List Management */}
      <DashboardCard theme={theme} className="p-4 space-y-5 sm:p-6">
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
          {brokers.map((b) => {
            const pct = (value: string) =>
              formatPercent(new Decimal(value).mul(100), lang, 4, false);
            return (
              <div
                key={b.id}
                className="flex flex-col gap-2 rounded-lg border px-3 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className={`truncate font-bold ${
                      b.isDefault ? "text-emerald-400" : "text-purple-400"
                    }`}
                  >
                    {b.name}
                  </span>
                  {b.isDefault && (
                    <span className="shrink-0 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                      {lang === "fa" ? "پیش‌فرض" : "Default"}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] opacity-70">
                  <span>
                    {lang === "fa" ? "خرید" : "Buy"}: {pct(b.buyFeePct)}
                  </span>
                  <span>
                    {lang === "fa" ? "فروش" : "Sell"}: {pct(b.sellFeePct)}
                  </span>
                  <span>
                    {lang === "fa" ? "مالیات" : "Tax"}: {pct(b.sellTaxPct)}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {!b.isDefault && (
                    <button
                      type="button"
                      onClick={() => onSetDefault(b.id)}
                      className="rounded border border-emerald-500/30 px-2 py-1 text-[10px] font-bold text-emerald-400 transition hover:bg-emerald-500/10"
                      title={t.setDefaultBrokerBtn}
                    >
                      {t.setDefaultBrokerBtn}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openEdit(b)}
                    className="rounded border border-purple-500/30 px-2 py-1 text-[10px] font-bold text-purple-400 transition hover:bg-purple-500/10"
                    title={t.updateBrokerBtn}
                  >
                    {t.updateBrokerBtn}
                  </button>
                  {!b.isDefault && (
                    <button
                      type="button"
                      onClick={() => onDelete(b.id)}
                      className="rounded border border-rose-500/30 px-2 py-1 text-[10px] font-bold text-rose-400 transition hover:bg-rose-500/10"
                      title={t.deleteBrokerBtn}
                    >
                      {t.deleteBrokerBtn}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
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
