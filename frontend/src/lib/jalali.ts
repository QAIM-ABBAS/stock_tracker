import {
  toJalaali,
  toGregorian,
  isValidJalaaliDate,
  jalaaliMonthLength,
} from "jalaali-js";
import { normalizeNumericInput, toPersianDigits } from "./format";

export const JALALI_MONTHS_FA = [
  "فروردین",
  "اردیبهشت",
  "خرداد",
  "تیر",
  "مرداد",
  "شهریور",
  "مهر",
  "آبان",
  "آذر",
  "دی",
  "بهمن",
  "اسفند",
];

export const JALALI_MONTHS_EN = [
  "Farvardin",
  "Ordibehesht",
  "Khordad",
  "Tir",
  "Mordad",
  "Shahrivar",
  "Mehr",
  "Aban",
  "Azar",
  "Dey",
  "Bahman",
  "Esfand",
];

export function gregorianToJalali(dateInput: Date | string): {
  jy: number;
  jm: number;
  jd: number;
  formattedAscii: string;
} {
  const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  const safeDate = Number.isNaN(d.getTime()) ? new Date() : d;
  const { jy, jm, jd } = toJalaali(
    safeDate.getUTCFullYear(),
    safeDate.getUTCMonth() + 1,
    safeDate.getUTCDate()
  );
  const formattedAscii = `${jy}/${String(jm).padStart(2, "0")}/${String(jd).padStart(2, "0")}`;
  return { jy, jm, jd, formattedAscii };
}

export function jalaliToGregorianUtc(jalaliInput: string): Date {
  const normalized = normalizeNumericInput(jalaliInput.trim()).replace(/-/g, "/");
  const parts = normalized.split("/");
  if (parts.length !== 3) {
    throw new Error(`Invalid Jalali date format: ${jalaliInput}. Expected YYYY/MM/DD.`);
  }
  const jy = Number(parts[0]);
  const jm = Number(parts[1]);
  const jd = Number(parts[2]);

  if (!isValidJalaaliDate(jy, jm, jd)) {
    throw new Error(`Invalid Jalali calendar date: ${jy}/${jm}/${jd}`);
  }

  const { gy, gm, gd } = toGregorian(jy, jm, jd);
  return new Date(Date.UTC(gy, gm - 1, gd, 9, 0, 0));
}

export function formatJalaliDate(
  dateInput: Date | string | null | undefined,
  lang: "fa" | "en" = "fa",
  includeTime = false
): string {
  if (!dateInput) return "-";
  const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(d.getTime())) return "-";

  const { formattedAscii } = gregorianToJalali(d);
  let result = formattedAscii;

  if (includeTime) {
    // Convert to Asia/Tehran local time for display
    const tehranStr = d.toLocaleTimeString("en-GB", {
      timeZone: "Asia/Tehran",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    result = `${formattedAscii} - ${tehranStr}`;
  }

  return lang === "fa" ? toPersianDigits(result) : result;
}

export function getJalaliMonthLength(jy: number, jm: number): number {
  return jalaaliMonthLength(jy, jm);
}

export function isValidJalaliString(jalaliInput: string): boolean {
  try {
    jalaliToGregorianUtc(jalaliInput);
    return true;
  } catch {
    return false;
  }
}
