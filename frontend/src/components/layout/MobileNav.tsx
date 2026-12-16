import { BarChart3, Layers, Briefcase, Settings, LogOut } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { translations, Language } from "@/i18n/translations";
import { routes } from "@/lib/routes";
import type { Theme } from "@/types/ui";

interface MobileNavProps {
  lang: Language;
  theme: Theme;
  /** Shown in the logout tooltip. */
  username: string;
  onLogout: () => void;
}

/**
 * Thumb-reachable bottom tab bar for phones and small tablets. It mirrors the
 * desktop sidebar's destinations plus logout, and disappears at `lg` where the
 * fixed sidebar takes over.
 */
export function MobileNav({ lang, theme, username, onLogout }: MobileNavProps) {
  const t = translations[lang];
  const isDark = theme === "dark";
  const { pathname } = useLocation();

  const items = [
    {
      to: routes.dashboard,
      label: t.navDashboardShort,
      icon: BarChart3,
      isActive: pathname === routes.dashboard,
    },
    {
      to: routes.transactions,
      label: t.navTransactionsShort,
      icon: Layers,
      isActive: pathname === routes.transactions,
    },
    {
      to: routes.brokers,
      label: t.navBrokersShort,
      icon: Briefcase,
      isActive: pathname === routes.brokers,
    },
    {
      to: routes.settings,
      label: t.navSettingsShort,
      icon: Settings,
      isActive: pathname === routes.settings,
    },
  ];

  return (
    <nav
      aria-label={lang === "fa" ? "ناوبری اصلی" : "Main navigation"}
      className={`fixed inset-x-0 bottom-0 z-40 border-t backdrop-blur-md lg:hidden ${
        isDark
          ? "bg-[#0B0F17]/95 border-slate-800 text-slate-300"
          : "bg-white/95 border-slate-200 text-slate-600"
      }`}
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="mx-auto flex max-w-md items-stretch justify-around px-1">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to}
              aria-current={item.isActive ? "page" : undefined}
              className={`flex min-w-0 flex-1 flex-col items-center gap-1 rounded-lg px-1 py-2.5 text-[10px] font-medium transition ${
                item.isActive
                  ? "text-emerald-400"
                  : "opacity-70 hover:opacity-100"
              }`}
            >
              <Icon className="h-5 w-5 shrink-0" />
              <span className="max-w-full truncate">{item.label}</span>
            </Link>
          );
        })}

        <button
          type="button"
          onClick={onLogout}
          title={`${t.logout} (${username})`}
          className="flex min-w-0 flex-1 flex-col items-center gap-1 rounded-lg px-1 py-2.5 text-[10px] font-medium text-rose-400 opacity-80 transition hover:opacity-100"
        >
          <LogOut className="h-5 w-5 shrink-0" />
          <span className="max-w-full truncate">{t.navLogoutShort}</span>
        </button>
      </div>
    </nav>
  );
}
