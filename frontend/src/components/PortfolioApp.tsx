import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Navigate, Route, Routes, useLocation, useMatch, useNavigate } from "react-router-dom";
import { usePortfolio } from "@/hooks/usePortfolio";
import { Language } from "@/i18n/translations";
import { routes } from "@/lib/routes";
import type { PortfolioApiResponse } from "@/types/api";
import type { Theme } from "@/types/ui";
import { Dashboard } from "./dashboard";
import { StockDetailView } from "./stock-detail/StockDetailView";
import { TransactionsView } from "./transactions/TransactionsView";
import { SettingsView } from "./settings/SettingsView";
import { AppHeader } from "./layout/AppHeader";
import { AppSidebar } from "./layout/AppSidebar";
import { MobileNav } from "./layout/MobileNav";
import { AuthScreen } from "./auth/AuthScreen";
import { LoadingScreen } from "./loading/LoadingScreen";
import { TransactionPage, EditableTransaction } from "./transactions/TransactionPage";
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
  const location = useLocation();
  const isTransactionsRoute = location.pathname === routes.transactions;
  // The open symbol (if any) is part of the URL: /stocks/:symbolId
  const stockMatch = useMatch("/stocks/:symbolId");
  const openSymbolId = stockMatch?.params.symbolId ?? null;
  // Buy / Sell form routes: /transactions/new and /transactions/:txId/edit
  const editTxMatch = useMatch("/transactions/:txId/edit");
  const editTxId = editTxMatch?.params.txId ?? null;
  const isEditTransactionRoute = editTxId !== null;
  const newTxSymbolId = useMemo(
    () => new URLSearchParams(location.search).get("symbol"),
    [location.search]
  );

  // Toast and cash-wallet modal state
  const [cashModalOpen, setCashModalOpen] = useState(false);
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
    transactions,
    transactionsTotal,
    transactionsLoading,
    transactionsLoaded,
    refresh,
    apply,
    loadMorePositions,
    resetPositions,
    loadTransactions,
    loadMoreTransactions,
    resetTransactions,
    deleteTransaction,
    saveSettings,
    changePassword,
    login,
    register,
    logout,
  } = usePortfolio(lang, notify);

  const sessionReady = !loading && !isUnauthenticated && portfolio !== null;

  // Fetch the transaction log while on the transaction log or the edit page.
  useEffect(() => {
    if (!sessionReady || (!isTransactionsRoute && !isEditTransactionRoute)) return;
    void loadTransactions();
  }, [sessionReady, isTransactionsRoute, isEditTransactionRoute, loadTransactions]);

  // The edit page resolves its row from navigation state (set by the log's edit
  // button) or from the loaded transaction list for direct links.
  const editTx = useMemo<EditableTransaction | null>(() => {
    if (!editTxId) return null;
    const stateTx = (location.state as { tx?: EditableTransaction } | null)?.tx;
    if (stateTx && stateTx.id === editTxId) return stateTx;
    const row = transactions.find((tx) => tx.id === editTxId);
    if (!row) return null;
    return {
      id: row.id,
      symbolId: row.symbolId,
      ticker: row.ticker,
      type: row.type,
      priceToman: row.priceToman,
      shares: row.shares,
      jalaliDateEn: row.jalaliDateEn,
      note: row.note,
    };
  }, [editTxId, location.state, transactions]);

  const handleTransactionSubmitted = useCallback(
    (updated: PortfolioApiResponse) => {
      apply(updated);
      notify(
        lang === "fa"
          ? "تراکنش با موفقیت ثبت شد و موقعیت‌ها بازمحاسبه شدند."
          : "Transaction recorded and positions recomputed."
      );
    },
    [apply, lang, notify]
  );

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

  // Held shares map for the Buy / Sell transaction page
  const heldSharesBySymbolId = useMemo(() => {
    const map: Record<string, string> = {};
    portfolio?.positions.forEach((p) => {
      map[p.symbolId] = p.sharesHeld;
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
          const target = openSymbolId
            ? `${routes.newTransaction}?symbol=${encodeURIComponent(openSymbolId)}`
            : routes.newTransaction;
          navigate(target);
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
                transactions={transactions}
                transactionsTotal={transactionsTotal}
                hasMore={transactions.length < transactionsTotal}
                loading={transactionsLoading}
                positions={portfolio.positions}
                lang={lang}
                theme={theme}
                onOpenStockDetail={(symbolId) =>
                  navigate(routes.stockDetail(symbolId))
                }
                onEditTransaction={(tx) =>
                  navigate(routes.editTransaction(tx.id), { state: { tx } })
                }
                onDeleteTransaction={deleteTransaction}
                onLoadMore={loadMoreTransactions}
                onReset={resetTransactions}
              />
            }
          />

          <Route
            path={routes.newTransaction}
            element={
              <TransactionPage
                key={`new-${newTxSymbolId ?? ""}`}
                onDone={() => navigate(routes.transactions)}
                onSubmitted={handleTransactionSubmitted}
                symbolsCatalog={portfolio.symbolsCatalog}
                fees={portfolio.fees}
                heldSharesBySymbolId={heldSharesBySymbolId}
                lang={lang}
                theme={theme}
                defaultSymbolId={newTxSymbolId}
                availableCashToman={portfolio.user.balance}
              />
            }
          />

          <Route
            path="/transactions/:txId/edit"
            element={
              editTx ? (
                <TransactionPage
                  key={`edit-${editTx.id}`}
                  onDone={() => navigate(routes.transactions)}
                  onSubmitted={handleTransactionSubmitted}
                  symbolsCatalog={portfolio.symbolsCatalog}
                  fees={portfolio.fees}
                  heldSharesBySymbolId={heldSharesBySymbolId}
                  lang={lang}
                  theme={theme}
                  editTx={editTx}
                  availableCashToman={portfolio.user.balance}
                />
              ) : !transactionsLoaded || transactionsLoading ? (
                <InlineLoader />
              ) : (
                <Navigate to={routes.transactions} replace />
              )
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

