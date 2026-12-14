import {
  Settings,
  BarChart3,
  Layers,
  LogOut,
  Sliders,
} from "lucide-react";
import { translations, Language } from "@/i18n/translations";
import type { ActiveTab, Theme } from "@/types/ui";

interface AppSidebarProps {
  lang: Language;
  theme: Theme;
  activeTab: ActiveTab;
  /** Shown in the logout tooltip. */
  username: string;
  onSelectTab: (tab: ActiveTab) => void;
  onLogout: () => void;
}

/** Fixed sidebar with the primary views plus settings/logout shortcuts. */
export function AppSidebar({
  lang,
  theme,
  activeTab,
  username,
  onSelectTab,
  onLogout,
}: AppSidebarProps) {
  const t = translations[lang];
  const isDark = theme === "dark";

  const navItems: Array<{
    id: ActiveTab;
    label: string;
    icon: typeof BarChart3;
  }> = [
    { id: "dashboard", label: t.navDashboard, icon: BarChart3 },
    { id: "stock_detail", label: t.navStockDetail, icon: Sliders },
    { id: "transactions", label: t.navTransactions, icon: Layers },
    { id: "brokers", label: t.navBrokers, icon: Settings },
  ];

  return (
    <aside
      className={`fixed top-16 bottom-0 left-0 z-20 w-64 border-r flex flex-col ${
        isDark
          ? "bg-[#0B0F17] border-slate-800 text-slate-300"
          : "bg-white border-slate-200 text-slate-700"
      }`}
    >
      <div className="flex flex-col h-full">
        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`flex items-center gap-3 w-full px-3 py-2.5 rounded-lg text-sm font-medium transition ${
                  isActive
                    ? "bg-emerald-500/20 text-emerald-400"
                    : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Settings & Logout */}
        <div
          className={`p-3 flex-shrink-0 sticky bottom-0 z-10 border-t ${
            isDark
              ? "border-slate-800/40 bg-[#0B0F17]/90 backdrop-blur-sm"
              : "border-slate-200/40 bg-white/90 backdrop-blur-sm"
          }`}
        >
          <div className="space-y-2">
            {/* Settings Button */}
            <button
              type="button"
              onClick={() => onSelectTab("settings")}
              className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium border transition ${
                isDark
                  ? "bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800"
                  : "bg-white border-slate-300 text-slate-700 hover:bg-slate-100"
              }`}
              title={t.navSettings}
            >
              <Settings className="w-4 h-4" />
              <span>{t.navSettings}</span>
            </button>
            {/* Logout Button */}
            <button
              type="button"
              onClick={onLogout}
              className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium border transition ${
                isDark
                  ? "bg-slate-900 border-slate-700 text-rose-400 hover:bg-rose-500/10"
                  : "bg-white border-slate-300 text-rose-600 hover:bg-rose-50"
              }`}
              title={`${t.logout} (${username})`}
            >
              <LogOut className="w-4 h-4" />
              <span>{t.logout}</span>
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
