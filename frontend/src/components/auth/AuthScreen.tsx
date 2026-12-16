import { useState } from "react";
import { translations, Language } from "@/i18n/translations";
import type { RegisterInput } from "@/hooks/usePortfolio";
import type { Theme } from "@/types/ui";

interface AuthScreenProps {
  lang: Language;
  theme: Theme;
  onToggleLang: () => void;
  /** Resolves to an error message, or `null` when the session started. */
  onLogin: (identifier: string, password: string) => Promise<string | null>;
  /** Resolves to an error message, or `null` when the account was created. */
  onRegister: (input: RegisterInput) => Promise<string | null>;
}

/** Login / register screen shown whenever there is no authenticated session. */
export function AuthScreen({
  lang,
  theme,
  onToggleLang,
  onLogin,
  onRegister,
}: AuthScreenProps) {
  const t = translations[lang];
  const isDark = theme === "dark";

  const [mode, setMode] = useState<"login" | "register">("login");
  const [identifier, setIdentifier] = useState("");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const failure =
      mode === "login"
        ? await onLogin(identifier, password)
        : await onRegister({ email, username, fullName, password });
    if (failure) setError(failure);
  };

  return (
    <div
      dir={lang === "fa" ? "rtl" : "ltr"}
      className={`min-h-screen flex items-center justify-center p-3 sm:p-4 ${
        isDark ? "bg-[#0B0F17] text-slate-100" : "bg-slate-50 text-slate-900"
      }`}
    >
      <div
        className={`w-full max-w-md rounded-2xl border p-5 shadow-2xl space-y-5 sm:p-6 ${
          isDark ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"
        }`}
      >
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-extrabold text-emerald-400">
              {t.appName}
            </h1>
            <p className="text-xs opacity-70 mt-0.5">{t.appSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={onToggleLang}
            className="px-2.5 py-1 rounded-lg border border-slate-700 text-xs font-bold"
          >
            {lang === "fa" ? "EN" : "فارسی"}
          </button>
        </div>

        <div className="relative flex py-1 items-center">
          <div className="flex-grow border-t border-slate-700/50" />
          <span className="shrink mx-3 text-[11px] opacity-60">
            {lang === "fa" ? "یا ورود / ثبت‌نام اختصاصی" : "OR SIGN IN / REGISTER"}
          </span>
          <div className="flex-grow border-t border-slate-700/50" />
        </div>

        <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-800/40 text-xs font-bold">
          <button
            type="button"
            onClick={() => setMode("login")}
            className={`py-2 rounded-lg transition ${
              mode === "login" ? "bg-slate-700 text-white" : "opacity-70"
            }`}
          >
            {t.loginTitle}
          </button>
          <button
            type="button"
            onClick={() => setMode("register")}
            className={`py-2 rounded-lg transition ${
              mode === "register" ? "bg-slate-700 text-white" : "opacity-70"
            }`}
          >
            {t.registerTitle}
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          {mode === "login" ? (
            <div>
              <label className="block mb-1 opacity-80">
                {t.emailOrUsername}
              </label>
              <input
                type="text"
                dir="ltr"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder={t.emailOrUsername}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
                required
              />
            </div>
          ) : (
            <>
              <div>
                <label className="block mb-1 opacity-80">{t.fullName}</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
                  required
                />
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div>
                  <label className="block mb-1 opacity-80">{t.username}</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
                    required
                  />
                </div>
                <div>
                  <label className="block mb-1 opacity-80">{t.email}</label>
                  <input
                    type="email"
                    dir="ltr"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
                    required
                  />
                </div>
              </div>
            </>
          )}

          <div>
            <label className="block mb-1 opacity-80">{t.password}</label>
            <input
              type="password"
              dir="ltr"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
              required
            />
          </div>

          {error && (
            <div className="p-2.5 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-400">
              {error}
            </div>
          )}

          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold transition"
          >
            {mode === "login" ? t.loginTitle : t.registerTitle}
          </button>
        </form>
      </div>
    </div>
  );
}
