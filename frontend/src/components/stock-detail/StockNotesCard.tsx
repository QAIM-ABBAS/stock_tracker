import { useEffect, useState } from "react";
import { FileText } from "lucide-react";
import { translations, Language } from "@/i18n/translations";
import type { EnrichedPositionDTO } from "@/types/api";
import {
  DashboardCard,
  DashboardTheme,
} from "@/components/dashboard/cards/DashboardCard";

interface StockNotesCardProps {
  position: EnrichedPositionDTO;
  lang: Language;
  theme: DashboardTheme;
  onSaveNote: (symbolId: number, note: string) => Promise<boolean>;
}

/** Free-text analytical note attached to the selected symbol. */
export function StockNotesCard({
  position,
  lang,
  theme,
  onSaveNote,
}: StockNotesCardProps) {
  const t = translations[lang];
  const isDark = theme === "dark";

  const [noteInput, setNoteInput] = useState("");

  useEffect(() => {
    setNoteInput(position.note || "");
  }, [position]);

  return (
    <DashboardCard theme={theme} className="p-5 space-y-4">
      <div className="flex items-center gap-2 text-sm font-bold">
        <FileText className="w-4 h-4 text-sky-400" />
        <span>{t.stockNoteTitle}</span>
      </div>
      <textarea
        rows={3}
        value={noteInput}
        onChange={(e) => setNoteInput(e.target.value)}
        className={`w-full rounded-lg border p-3 text-xs ${
          isDark
            ? "bg-slate-950 border-slate-700 text-slate-100"
            : "bg-slate-50 border-slate-300 text-slate-900"
        }`}
      />
      <button
        type="button"
        onClick={() => onSaveNote(position.symbolId, noteInput)}
        className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold transition"
      >
        {t.saveNote}
      </button>
    </DashboardCard>
  );
}
