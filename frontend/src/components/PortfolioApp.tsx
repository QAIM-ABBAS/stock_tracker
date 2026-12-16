import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Navigate, Route, Routes, useMatch, useNavigate } from "react-router-dom";
import { usePortfolio } from "@/hooks/usePortfolio";
import { Language } from "@/i18n/translations";
import { routes } from "@/lib/routes";
import type { PortfolioApiResponse } from "@/types/api";
import type { Theme } from "@/types/ui";
import { Dashboard } from "./dashboard";
import { StockDetailView } from "./stock-detail/StockDetailView";
import { TransactionsView } from "./transactions/TransactionsView";
import { BrokersView } from "./brokers/BrokersView";
import { SettingsView } from "./settings/SettingsView";
import { AppHeader } from "./layout/AppHeader";
import { AppSidebar } from "./layout/AppSidebar";
import { MobileNav } from "./layout/MobileNav";
import { AuthScreen } from "./auth/AuthScreen";
import { LoadingScreen } from "./loading/LoadingScreen";
import { TransactionModal, EditableTransaction } from "./TransactionModal";
import { CashModal } from "./CashModal";

/**
 * App shell: owns the UI preferences (language, theme), the toast, and the modal
 * visibility. The active view comes from the browser URL, so the back/forward
 * buttons work and every view can be linked to. Data and every backend write
 * live in `usePortfolio`; the views themselves are self-contained.
 */
export function PortfolioApp() {
  const [lang, setLang] = useState<Language>("fa");
  const [theme, setTheme] = useState<Theme>("light");

  const navigate = useNavigate();
  // The open symbol (if any) is part of the URL: /stocks/:symbolId
  const stockMatch = useMatch("/stocks/:symbolId");
  const openSymbolId = stockMatch?.params.symbolId ?? null;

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

  // Deep links can point at a position that is not on the first page yet, so keep
  // pulling pages until it shows up (each page is guarded against re-requesting).
  const lastAutoLoadRef = useRef<string | null>(null);
  useEffect(() => {
    if (!openSymbolId || !portfolio) return;
    if (portfolio.positions.some((p) => p.symbolId === openSymbolId)) return;
    if (portfolio.positions.length >= portfolio.positionsTotal) return;
    const key = `${openSymbolId}:${portfolio.positions.length}`;
    if (lastAutoLoadRef.current === key) return;
    lastAutoLoadRef.current = key;
    void loadMorePositions();
  }, [openSymbolId, portfolio, loadMorePositions]);

  const selectedPosition = useMemo(() => {
    if (!portfolio?.positions.length) return null;
    if (openSymbolId) {
      return (
        portfolio.positions.find((p) => p.symbolId === openSymbolId) ?? null
      );
    }
    return portfolio.positions[0];
  }, [portfolio, openSymbolId]);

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
        <div className="fixed inset-x-3 bottom-20 z-50 flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-xs font-bold text-white shadow-2xl lg:inset-x-auto lg:bottom-5 lg:left-5">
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
          setTxDefaultSymbolId(
            openSymbolId ?? portfolio.positions[0]?.symbolId ?? null
          );
          setTxModalOpen(true);
        }}
        onOpenCashModal={() => setCashModalOpen(true)}
        onToggleLang={toggleLang}
        onToggleTheme={toggleTheme}
      />

      <AppSidebar
        lang={lang}
        theme={theme}
        username={portfolio.user.username}
        onLogout={logout}
      />

      {/* Main Content Container — the URL decides which view renders */}
      <main className="mx-auto w-full max-w-[1600px] space-y-4 px-3 pb-24 pt-4 sm:space-y-6 sm:px-4 sm:pt-5 lg:pl-72 lg:pr-6 lg:pb-6 lg:pt-6">
        <Routes>
          <Route
            path="/"
            element={<Navigate to={routes.dashboard} replace />}
          />

          <Route
            path={routes.dashboard}
            element={
              <Dashboard
                portfolio={portfolio}
                lang={lang}
                theme={theme}
                onOpenStockDetail={(symbolId) =>
                  navigate(routes.stockDetail(symbolId))
                }
                onOpenCashModal={() => setCashModalOpen(true)}
                onLoadMorePositions={loadMorePositions}
                onResetPositions={resetPositions}
              />
            }
          />

          <Route
            path="/stocks/:symbolId"
            element={
              selectedPosition ? (
                <StockDetailView
                  position={selectedPosition}
                  lang={lang}
                  theme={theme}
                />
              ) : portfolio.positions.length < portfolio.positionsTotal ? (
                <InlineLoader />
              ) : (
                // Unknown symbol (or it was sold off): fall back to the dashboard.
                <Navigate to={routes.dashboard} replace />
              )
            }
          />

          <Route
            path={routes.transactions}
            element={
              <TransactionsView
                transactions={portfolio.transactions}
                transactionsTotal={portfolio.transactionsTotal}
                hasMore={
                  portfolio.transactions.length < portfolio.transactionsTotal
                }
                positions={portfolio.positions}
                lang={lang}
                theme={theme}
                onOpenStockDetail={(symbolId) =>
                  navigate(routes.stockDetail(symbolId))
                }
                onEditTransaction={(tx) => {
                  setEditTx(tx);
                  setTxModalOpen(true);
                }}
                onDeleteTransaction={deleteTransaction}
                onLoadMore={loadMoreTransactions}
                onReset={resetTransactions}
              />
            }
          />

          <Route
            path={routes.brokers}
            element={
              <BrokersView
                brokers={portfolio.brokers}
                lang={lang}
                theme={theme}
                onCreate={createBroker}
                onUpdate={updateBroker}
                onDelete={deleteBroker}
                onSetDefault={setDefaultBroker}
              />
            }
          />

          <Route
            path={routes.settings}
            element={
              <SettingsView
                settings={portfolio.settings}
                lang={lang}
                theme={theme}
                onSaveSettings={saveSettings}
                onChangePassword={changePassword}
              />
            }
          />

          <Route path="*" element={<Navigate to={routes.dashboard} replace />} />
        </Routes>
      </main>

      <MobileNav
        lang={lang}
        theme={theme}
        username={portfolio.user.username}
        onLogout={logout}
      />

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

/** Small in-content spinner, used while a deep-linked position is being paged in. */
function InlineLoader() {
  return (
    <div className="flex items-center justify-center py-24">
      <div className="w-8 h-8 rounded-full border-2 border-emerald-500 border-t-transparent animate-spin" />
    </div>
  );
}

