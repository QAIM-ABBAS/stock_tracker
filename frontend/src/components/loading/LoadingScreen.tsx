import { Language } from "@/i18n/translations";

interface LoadingScreenProps {
  lang: Language;
}

/** Full-page spinner shown while the first portfolio fetch is in flight. */
export function LoadingScreen({ lang }: LoadingScreenProps) {
  return (
    <div
      dir={lang === "fa" ? "rtl" : "ltr"}
      className="min-h-screen bg-[#0B0F17] text-slate-100 flex items-center justify-center p-6"
    >
      <div className="flex flex-col items-center gap-3">
        <div className="w-10 h-10 rounded-full border-2 border-emerald-500 border-t-transparent animate-spin" />
        <div className="text-sm font-medium opacity-80">
          {lang === "fa"
            ? "در حال بارگذاری پرتفوی‌بان بورس تهران..."
            : "Loading Bourse Portfolio Tracker..."}
        </div>
      </div>
    </div>
  );
}
