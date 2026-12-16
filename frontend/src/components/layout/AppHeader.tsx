import { RefreshCw, Plus, Wallet, Globe, Sun, Moon } from "lucide-react";
import { translations, Language } from "@/i18n/translations";
import type { Theme } from "@/types/ui";

interface AppHeaderProps {
  lang: Language;
  theme: Theme;
  refreshingQuotes: boolean;
  onRefresh: () => void;
  onAddTransaction: () => void;
  onOpenCashModal: () => void;
  onToggleLang: () => void;
  onToggleTheme: () => void;
}

/**
 * Sticky top bar: brand, quote refresh, quick actions and theme/language
 * toggles. Labels collapse to icons on phones so the whole bar fits one row.
 */
export function AppHeader({
  lang,
  theme,
  refreshingQuotes,
  onRefresh,
  onAddTransaction,
  onOpenCashModal,
  onToggleLang,
  onToggleTheme,
}: AppHeaderProps) {
  const t = translations[lang];
  const isDark = theme === "dark";

  return (
    <header
      className={`sticky top-0 z-30 border-b backdrop-blur-md ${
        isDark
          ? "bg-[#0B0F17]/90 border-slate-800/80"
          : "bg-white/90 border-slate-200"
      }`}
    >
      <div className="mx-auto flex h-16 max-w-[1600px] items-center justify-between gap-2 px-3 sm:gap-3 sm:px-6">
        {/* Brand */}
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-500/40 bg-emerald-500/15 text-base font-black text-emerald-400">
            ب
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-extrabold tracking-tight sm:text-base">
              {t.appName}
            </div>
            <div className="hidden truncate text-[11px] opacity-65 sm:block">
              {t.appSubtitle}
            </div>
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          {/* Refresh Prices Button */}
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshingQuotes}
            className={`flex h-9 items-center justify-center gap-1.5 rounded-lg border px-2 text-xs font-medium transition disabled:opacity-70 sm:px-3 ${
              isDark
                ? "bg-slate-900 border-slate-700 hover:bg-slate-800"
                : "bg-white border-slate-300 hover:bg-slate-50"
            }`}
            title={t.refreshPrices}
            aria-label={t.refreshPrices}
          >
            <RefreshCw
              className={`h-4 w-4 ${
                refreshingQuotes ? "animate-spin text-emerald-400" : ""
              }`}
            />
            <span className="hidden md:inline">
              {refreshingQuotes ? t.refreshing : t.refreshPrices}
            </span>
          </button>

          {/* Add Buy / Sell Transaction CTA */}
          <button
            type="button"
            onClick={onAddTransaction}
            className="flex h-9 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-2 text-xs font-bold text-white shadow-lg shadow-emerald-600/20 transition hover:bg-emerald-500 sm:px-3.5"
            title={t.addTransaction}
            aria-label={t.addTransaction}
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span className="hidden sm:inline">{t.addTransaction}</span>
          </button>

          {/* Cash Wallet CTA */}
          <button
            type="button"
            onClick={onOpenCashModal}
            className="flex h-9 items-center justify-center gap-1.5 rounded-lg bg-amber-600 px-2 text-xs font-bold text-white shadow-lg shadow-amber-600/20 transition hover:bg-amber-500 sm:px-3.5"
            title={t.cashWallet}
            aria-label={t.cashWallet}
          >
            <Wallet className="h-4 w-4 shrink-0" />
            <span className="hidden sm:inline">{t.cashWallet}</span>
          </button>

          {/* FA / EN Language Toggle */}
          <button
            type="button"
            onClick={onToggleLang}
            className={`flex h-9 items-center justify-center gap-1 rounded-lg border px-2 text-xs font-bold transition sm:px-2.5 ${
              isDark
                ? "bg-slate-900 border-slate-700 hover:bg-slate-800"
                : "bg-white border-slate-300 hover:bg-slate-100"
            }`}
            title="Switch Language (FA / EN)"
            aria-label="Switch Language (FA / EN)"
          >
            <Globe className="h-4 w-4 text-emerald-400" />
            <span>{lang === "fa" ? "EN" : "فا"}</span>
          </button>

          {/* Dark / Light Theme Toggle */}
          <button
            type="button"
            onClick={onToggleTheme}
            className={`flex h-9 w-9 items-center justify-center rounded-lg border transition ${
              isDark
                ? "bg-slate-900 border-slate-700 text-amber-400 hover:bg-slate-800"
                : "bg-white border-slate-300 text-slate-700 hover:bg-slate-100"
            }`}
            title="Toggle Theme"
            aria-label="Toggle Theme"
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </header>
  );
}
