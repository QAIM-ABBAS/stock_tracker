import type { ReactNode } from "react";
import type { Theme } from "@/types/ui";

export type DashboardTheme = Theme;

interface DashboardCardProps {
  theme: DashboardTheme;
  /** Extra utility classes, e.g. padding or `overflow-hidden` for the tables. */
  className?: string;
  children: ReactNode;
}

/**
 * Shared surface for every dashboard card: rounded panel, hairline border and a
 * theme-aware background. Keeping the chrome here means each card only owns its
 * own content instead of repeating the same Tailwind ternary.
 */
export function DashboardCard({
  theme,
  className = "",
  children,
}: DashboardCardProps) {
  return (
    <div
      className={`rounded-xl border ${
        theme === "dark"
          ? "bg-[#111827] border-slate-800"
          : "bg-white border-slate-200 shadow-sm"
      } ${className}`}
    >
      {children}
    </div>
  );
}
