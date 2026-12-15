import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { usePortfolio } from "@/hooks/usePortfolio";
import { Language } from "@/i18n/translations";
import type { PortfolioApiResponse } from "@/types/api";
import type { ActiveTab, Theme } from "@/types/ui";
import { Dashboard } from "./dashboard";
import { StockDetailView } from "./stock-detail/StockDetailView";
import { TransactionsView } from "./transactions/TransactionsView";
import { BrokersView } from "./brokers/BrokersView";
import { SettingsView } from "./settings/SettingsView";
import { AppHeader } from "./layout/AppHeader";
import { AppSidebar } from "./layout/AppSidebar";
import { AuthScreen } from "./auth/AuthScreen";
import { LoadingScreen } from "./loading/LoadingScreen";
import { TransactionModal, EditableTransaction } from "./TransactionModal";
import { CashModal } from "./CashModal";

/**
 * App shell: owns the UI preferences (language, theme, active tab, selection),
 * the toast, and the modal visibility. Data and every backend write live in
 * `usePortfolio`; the views themselves are self-contained.
 */
export function PortfolioApp() {
  const [lang, setLang] = useState<Language>("fa");
  const [theme, setTheme] = useState<Theme>("light");
  const [activeTab, setActiveTab] = useState<ActiveTab>("dashboard");
  const [selectedSymbolId, setSelectedSymbolId] = useState<string>("");

  // Modal & toast state
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [cashModalOpen, setCashModalOpen] = useState(false);
  const [editTx, setEditTx] = useState<EditableTransaction | null>(null);
  const [txDefaultSymbolId, setTxDefaultSymbolId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const notify = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 4000);
  }, []);

  const {
    portfolio,
    loading,
    isUnauthenticated,
    refreshingQuotes,
    refresh,
    apply,
    loadMorePositions,
    resetPositions,
    loadMoreTransactions,
    resetTransactions,
    deleteTransaction,
    saveSettings,
    changePassword,
    createBroker,
    updateBroker,
    deleteBroker,
    setDefaultBroker,
    login,
    register,
    logout,
  } = usePortfolio(lang, notify);

  const isDark = theme === "dark";

  // Keep the selection pointing at a position that still exists.
  useEffect(() => {
    if (!portfolio?.positions.length) return;
    setSelectedSymbolId((prev) =>
      portfolio.positions.some((p) => p.symbolId === prev)
        ? prev
        : portfolio.positions[0].symbolId
    );
  }, [portfolio]);

  const selectedPosition = useMemo(() => {
    if (!portfolio?.positions.length) return null;
    return (
      portfolio.positions.find((p) => p.symbolId === selectedSymbolId) ||
      portfolio.positions[0]
    );
  }, [portfolio, selectedSymbolId]);

  // Held shares map for TransactionModal
  const heldSharesBySymbolId = useMemo(() => {
    const map: Record<string, string> = {};
    portfolio?.positions.forEach((p) => {
      map[p.symbolId] = p.sharesHeld;
    });
    return map;
  }, [portfolio]);

  // symbolId -> brokerIds used to buy that symbol (sells are restricted to these).
  const buyBrokerIdsBySymbolId = useMemo(() => {
    const map: Record<string, string[]> = {};
    portfolio?.transactions.forEach((tx) => {
      if (tx.type === "buy" && tx.brokerId != null) {
        (map[tx.symbolId] ??= []).push(tx.brokerId);
      }
    });
    return map;
  }, [portfolio]);

  const toggleLang = () => setLang((l) => (l === "fa" ? "en" : "fa"));
  const toggleTheme = () =>
    setTheme((th) => (th === "dark" ? "light" : "dark"));

  if (loading) {
    return <LoadingScreen lang={lang} />;
  }

  if (isUnauthenticated || !portfolio) {
    return (
      <AuthScreen
        lang={lang}
        theme={theme}
        onToggleLang={toggleLang}
        onLogin={login}
        onRegister={register}
      />
    );
  }

  return (
    <div
      dir={lang === "fa" ? "rtl" : "ltr"}
      className={`min-h-screen transition-colors ${
        isDark ? "bg-[#0B0F17] text-[#F1F5F9]" : "bg-[#F8FAFC] text-[#0F172A]"
      }`}
    >
      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-5 left-5 z-50 flex items-center gap-2 rounded-xl bg-emerald-600 text-white px-4 py-3 text-xs font-bold shadow-2xl">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      <AppHeader
        lang={lang}
        theme={theme}
        refreshingQuotes={refreshingQuotes}
        onRefresh={() => refresh(true)}
        onAddTransaction={() => {
          setEditTx(null);
          setTxDefaultSymbolId(selectedSymbolId);
          setTxModalOpen(true);
        }}
        onOpenCashModal={() => setCashModalOpen(true)}
        onToggleLang={toggleLang}
        onToggleTheme={toggleTheme}
      />

      <AppSidebar
        lang={lang}
        theme={theme}
        activeTab={activeTab}
        username={portfolio.user.username}
        onSelectTab={setActiveTab}
        onLogout={logout}
      />

      {/* Main Content Container */}
      <main className="max-w-[1600px] pl-72 pr-4 sm:pr-6 py-6 space-y-6">
        {activeTab === "dashboard" && (
          <Dashboard
            portfolio={portfolio}
            lang={lang}
            theme={theme}
            onOpenStockDetail={(symbolId) => {
              setSelectedSymbolId(symbolId);
              setActiveTab("stock_detail");
            }}
            onOpenCashModal={() => setCashModalOpen(true)}
            onLoadMorePositions={loadMorePositions}
            onResetPositions={resetPositions}
          />
        )}

        {activeTab === "stock_detail" && selectedPosition && (
          <StockDetailView
            position={selectedPosition}
            lang={lang}
            theme={theme}
          />
        )}

        {activeTab === "transactions" && (
          <TransactionsView
            transactions={portfolio.transactions}
            transactionsTotal={portfolio.transactionsTotal}
            hasMore={
              portfolio.transactions.length < portfolio.transactionsTotal
            }
            positions={portfolio.positions}
            lang={lang}
            theme={theme}
            onEditTransaction={(tx) => {
              setEditTx(tx);
              setTxModalOpen(true);
            }}
            onDeleteTransaction={deleteTransaction}
            onLoadMore={loadMoreTransactions}
            onReset={resetTransactions}
          />
        )}

        {activeTab === "brokers" && (
          <BrokersView
            brokers={portfolio.brokers}
            lang={lang}
            theme={theme}
            onCreate={createBroker}
            onUpdate={updateBroker}
            onDelete={deleteBroker}
            onSetDefault={setDefaultBroker}
          />
        )}

        {activeTab === "settings" && (
          <SettingsView
            settings={portfolio.settings}
            lang={lang}
            theme={theme}
            onSaveSettings={saveSettings}
            onChangePassword={changePassword}
          />
        )}
      </main>

      {/* Buy / Sell Transaction Modal */}
      <TransactionModal
        open={txModalOpen}
        onClose={() => {
          setTxModalOpen(false);
          setEditTx(null);
        }}
        onSubmitted={(updated) => {
          apply(updated as PortfolioApiResponse);
          notify(
            lang === "fa"
              ? "تراکنش با موفقیت ثبت شد و موقعیت‌ها بازمحاسبه شدند."
              : "Transaction recorded and positions recomputed."
          );
        }}
        symbolsCatalog={portfolio.symbolsCatalog}
        brokers={portfolio.brokers}
        buyBrokerIdsBySymbolId={buyBrokerIdsBySymbolId}
        heldSharesBySymbolId={heldSharesBySymbolId}
        lang={lang}
        theme={theme}
        editTx={editTx}
        defaultSymbolId={txDefaultSymbolId}
        availableCashToman={portfolio.user.balance}
      />

      {/* Cash Wallet Modal */}
      <CashModal
        open={cashModalOpen}
        onClose={() => setCashModalOpen(false)}
        onSubmitted={(updated) => {
          apply(updated as PortfolioApiResponse);
          notify(
            lang === "fa"
              ? "موجودی نقد به‌روزرسانی شد."
              : "Cash balance updated."
          );
        }}
        balanceToman={portfolio.user.balance}
        lang={lang}
        theme={theme}
      />
    </div>
  );
}
