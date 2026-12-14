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

/** Sticky top bar: brand, quote refresh, quick actions and theme/language toggles. */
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
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        {/* Brand */}
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-emerald-400 font-black text-base">
              ب
            </div>
            <div>
              <div className="font-extrabold text-sm sm:text-base tracking-tight">
                {t.appName}
              </div>
              <div className="text-[11px] opacity-65 hidden sm:block">
                {t.appSubtitle}
              </div>
            </div>
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Refresh Prices Button */}
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshingQuotes}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
              isDark
                ? "bg-slate-900 border-slate-700 hover:bg-slate-800"
                : "bg-white border-slate-300 hover:bg-slate-50"
            }`}
            title={t.refreshPrices}
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${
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
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-600/20 transition"
          >
            <Plus className="w-4 h-4" />
            <span>{t.addTransaction}</span>
          </button>

          {/* Cash Wallet CTA */}
          <button
            type="button"
            onClick={onOpenCashModal}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold bg-amber-600 hover:bg-amber-500 text-white shadow-lg shadow-amber-600/20 transition"
          >
            <Wallet className="w-4 h-4" />
            <span>{t.cashWallet}</span>
          </button>

          {/* FA / EN Language Toggle */}
          <button
            type="button"
            onClick={onToggleLang}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold border transition ${
              isDark
                ? "bg-slate-900 border-slate-700 hover:bg-slate-800"
                : "bg-white border-slate-300 hover:bg-slate-100"
            }`}
            title="Switch Language (FA / EN)"
          >
            <Globe className="w-3.5 h-3.5 text-emerald-400" />
            <span>{lang === "fa" ? "EN" : "فا"}</span>
          </button>

          {/* Dark / Light Theme Toggle */}
          <button
            type="button"
            onClick={onToggleTheme}
            className={`p-1.5 rounded-lg border transition ${
              isDark
                ? "bg-slate-900 border-slate-700 text-amber-400 hover:bg-slate-800"
                : "bg-white border-slate-300 text-slate-700 hover:bg-slate-100"
            }`}
            title="Toggle Theme"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </header>
  );
}
