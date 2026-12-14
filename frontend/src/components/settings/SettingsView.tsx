import { useEffect, useState } from "react";
import { Lock } from "lucide-react";
import { translations, Language } from "@/i18n/translations";
import type { PortfolioApiResponse } from "@/types/api";
import type { SettingsInput } from "@/hooks/usePortfolio";
import type { Theme } from "@/types/ui";
import { DashboardCard } from "@/components/dashboard/cards/DashboardCard";

interface SettingsViewProps {
  settings: PortfolioApiResponse["settings"];
  lang: Language;
  theme: Theme;
  onSaveSettings: (input: SettingsInput) => Promise<boolean>;
  onChangePassword: (currentPassword: string, newPassword: string) => Promise<boolean>;
}

/** Market schedule + password forms. */
export function SettingsView({
  settings,
  lang,
  theme,
  onSaveSettings,
  onChangePassword,
}: SettingsViewProps) {
  const t = translations[lang];
  const isDark = theme === "dark";

  const [marketOpenInput, setMarketOpenInput] = useState(
    settings.marketOpenTime
  );
  const [marketCloseInput, setMarketCloseInput] = useState(
    settings.marketCloseTime
  );
  const [snapshotTimeInput, setSnapshotTimeInput] = useState(
    settings.snapshotTime
  );
  const [currentPasswordInput, setCurrentPasswordInput] = useState("");
  const [newPasswordInput, setNewPasswordInput] = useState("");

  // Re-seed the schedule fields whenever the server sends fresh settings.
  useEffect(() => {
    setMarketOpenInput(settings.marketOpenTime);
    setMarketCloseInput(settings.marketCloseTime);
    setSnapshotTimeInput(settings.snapshotTime);
  }, [settings]);

  const handleScheduleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings({
      marketOpenTime: marketOpenInput,
      marketCloseTime: marketCloseInput,
      snapshotTime: snapshotTimeInput,
    });
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const updated = await onChangePassword(
      currentPasswordInput,
      newPasswordInput
    );
    if (updated) {
      setCurrentPasswordInput("");
      setNewPasswordInput("");
    }
  };

  return (
    <div className="max-w-xl space-y-6">
      <form onSubmit={handleScheduleSubmit}>
        <DashboardCard theme={theme} className="p-6 space-y-6">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800/60">
            <h2 className="text-sm font-bold text-sky-400">
              {t.marketScheduleSection}
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block mb-1.5 opacity-80">
                {t.marketOpenTimeLabel}
              </label>
              <input
                type="text"
                dir="ltr"
                value={marketOpenInput}
                onChange={(e) => setMarketOpenInput(e.target.value)}
                className={`w-full rounded-lg border px-3 py-2 font-mono ${
                  isDark
                    ? "bg-slate-950 border-slate-700"
                    : "bg-slate-50 border-slate-300"
                }`}
              />
            </div>
            <div>
              <label className="block mb-1.5 opacity-80">
                {t.marketCloseTimeLabel}
              </label>
              <input
                type="text"
                dir="ltr"
                value={marketCloseInput}
                onChange={(e) => setMarketCloseInput(e.target.value)}
                className={`w-full rounded-lg border px-3 py-2 font-mono ${
                  isDark
                    ? "bg-slate-950 border-slate-700"
                    : "bg-slate-50 border-slate-300"
                }`}
              />
            </div>
            <div>
              <label className="block mb-1.5 opacity-80">
                {t.snapshotTimeLabel}
              </label>
              <input
                type="text"
                dir="ltr"
                value={snapshotTimeInput}
                onChange={(e) => setSnapshotTimeInput(e.target.value)}
                className={`w-full rounded-lg border px-3 py-2 font-mono ${
                  isDark
                    ? "bg-slate-950 border-slate-700"
                    : "bg-slate-50 border-slate-300"
                }`}
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-lg transition"
          >
            {t.saveSettings}
          </button>
        </DashboardCard>
      </form>

      {/* Change Password Card */}
      <form onSubmit={handlePasswordSubmit}>
        <DashboardCard theme={theme} className="p-6 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-amber-400 pb-3 border-b border-slate-800/60">
            <Lock className="w-4 h-4" />
            <span>{t.changePasswordTitle}</span>
          </div>
          <div className="space-y-3 text-xs">
            <div>
              <label className="block mb-1 opacity-80">{t.currentPassword}</label>
              <input
                type="password"
                dir="ltr"
                value={currentPasswordInput}
                onChange={(e) => setCurrentPasswordInput(e.target.value)}
                className={`w-full rounded-lg border px-3 py-2 ${
                  isDark
                    ? "bg-slate-950 border-slate-700"
                    : "bg-slate-50 border-slate-300"
                }`}
                required
              />
            </div>
            <div>
              <label className="block mb-1 opacity-80">{t.newPassword}</label>
              <input
                type="password"
                dir="ltr"
                value={newPasswordInput}
                onChange={(e) => setNewPasswordInput(e.target.value)}
                className={`w-full rounded-lg border px-3 py-2 ${
                  isDark
                    ? "bg-slate-950 border-slate-700"
                    : "bg-slate-50 border-slate-300"
                }`}
                required
              />
            </div>
          </div>
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold transition"
          >
            {t.updatePasswordBtn}
          </button>
        </DashboardCard>
      </form>
    </div>
  );
}
