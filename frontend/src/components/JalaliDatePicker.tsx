import React, { useState, useRef, useEffect } from "react";
import { Calendar, ChevronLeft, ChevronRight, X } from "lucide-react";
import {
  JALALI_MONTHS_FA,
  JALALI_MONTHS_EN,
  getJalaliMonthLength,
  gregorianToJalali,
} from "@/lib/jalali";
import { toPersianDigits, normalizeNumericInput } from "@/lib/format";

interface JalaliDatePickerProps {
  value: string; // "YYYY/MM/DD" in ASCII or Persian digits
  onChange: (newJalaliAscii: string) => void;
  lang: "fa" | "en";
  theme: "dark" | "light";
  label?: string;
  /** When true the field can be cleared; an empty value means "today". */
  optional?: boolean;
}

export function JalaliDatePicker({
  value,
  onChange,
  lang,
  theme,
  label,
  optional = false,
}: JalaliDatePickerProps) {
  const todayJalali = gregorianToJalali(new Date());
  const normalizedVal = normalizeNumericInput(value || "").replace(/-/g, "/");
  const parts = normalizedVal.split("/");
  const initialJy = Number(parts[0]) || todayJalali.jy;
  const initialJm = Number(parts[1]) || todayJalali.jm;

  const [open, setOpen] = useState(false);
  const [viewJy, setViewJy] = useState(initialJy);
  const [viewJm, setViewJm] = useState(initialJm);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener("mousedown", handleOutside);
    }
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [open]);

  const daysInMonth = getJalaliMonthLength(viewJy, viewJm);
  const daysArray = Array.from({ length: daysInMonth }, (_, i) => i + 1);
  const months = lang === "fa" ? JALALI_MONTHS_FA : JALALI_MONTHS_EN;

  const handleSelectDay = (day: number) => {
    const formatted = `${viewJy}/${String(viewJm).padStart(2, "0")}/${String(
      day
    ).padStart(2, "0")}`;
    onChange(formatted);
    setOpen(false);
  };

  const prevMonth = () => {
    if (viewJm === 1) {
      setViewJm(12);
      setViewJy((y) => y - 1);
    } else {
      setViewJm((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewJm === 12) {
      setViewJm(1);
      setViewJy((y) => y + 1);
    } else {
      setViewJm((m) => m + 1);
    }
  };

  const displayStr =
    lang === "fa" ? toPersianDigits(normalizedVal) : normalizedVal;

  const isDark = theme === "dark";

  return (
    <div className="relative" ref={containerRef}>
      {label && (
        <label className="block text-xs font-medium mb-1.5 opacity-80">
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        <input
          type="text"
          dir="ltr"
          value={displayStr}
          onChange={(e) => {
            const raw = normalizeNumericInput(e.target.value);
            onChange(raw);
          }}
          placeholder={
            optional
              ? lang === "fa"
                ? "امروز (اختیاری)"
                : "Today (optional)"
              : "1404/01/25"
          }
          className={`w-full rounded-lg border px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
            isDark
              ? "bg-slate-900 border-slate-700 text-slate-100"
              : "bg-white border-slate-300 text-slate-900"
          } ${optional ? "pr-16" : ""}`}
        />
        {optional && normalizedVal && (
          <button
            type="button"
            onClick={() => onChange("")}
            className="absolute right-9 p-1 rounded hover:bg-rose-500/15 text-slate-400 hover:text-rose-400 transition"
            title={lang === "fa" ? "پاک کردن (امروز)" : "Clear (use today)"}
          >
            <X className="w-4 h-4" />
          </button>
        )}
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="absolute right-2.5 p-1 rounded hover:bg-emerald-500/15 text-emerald-500 transition"
          title="Jalali Calendar"
        >
          <Calendar className="w-4 h-4" />
        </button>
      </div>

      {open && (
        <div
          className={`absolute z-50 mt-2 w-64 max-w-full rounded-xl border p-3 shadow-2xl sm:w-72 ${
            isDark
              ? "bg-slate-900 border-slate-700 text-slate-100"
              : "bg-white border-slate-200 text-slate-900"
          }`}
        >
          <div className="flex items-center justify-between mb-3">
            <button
              type="button"
              onClick={prevMonth}
              className="p-1.5 rounded-lg hover:bg-slate-800/50 transition"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <div className="text-sm font-semibold">
              {months[viewJm - 1]}{" "}
              {lang === "fa" ? toPersianDigits(viewJy) : viewJy}
            </div>
            <button
              type="button"
              onClick={nextMonth}
              className="p-1.5 rounded-lg hover:bg-slate-800/50 transition"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center">
            {daysArray.map((day) => {
              const candidate = `${viewJy}/${String(viewJm).padStart(
                2,
                "0"
              )}/${String(day).padStart(2, "0")}`;
              const isSelected = candidate === normalizedVal;
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => handleSelectDay(day)}
                  className={`py-1.5 text-xs rounded-lg font-medium transition ${
                    isSelected
                      ? "bg-emerald-600 text-white font-bold"
                      : isDark
                      ? "hover:bg-slate-800 text-slate-200"
                      : "hover:bg-slate-100 text-slate-700"
                  }`}
                >
                  {lang === "fa" ? toPersianDigits(day) : day}
                </button>
              );
            })}
          </div>

          <div className="mt-3 pt-2 border-t border-slate-700/40 flex justify-between items-center">
            <button
              type="button"
              onClick={() => {
                setViewJy(todayJalali.jy);
                setViewJm(todayJalali.jm);
                onChange(todayJalali.formattedAscii);
                setOpen(false);
              }}
              className="text-xs text-emerald-500 hover:underline font-medium"
            >
              {lang === "fa"
                ? `امروز (${toPersianDigits(todayJalali.formattedAscii)})`
                : `Today (${todayJalali.formattedAscii})`}
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-xs opacity-70 hover:opacity-100"
            >
              {lang === "fa" ? "بستن" : "Close"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
