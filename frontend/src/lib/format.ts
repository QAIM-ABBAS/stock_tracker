import Decimal from "decimal.js";

const PERSIAN_DIGITS = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];

// Arabic-script letters (used by TSETMC data) -> Persian equivalents typed on
// Persian keyboards. Joiners/marks become spaces; every entry maps one char to
// one char so string indices stay aligned for highlight slicing.
const PERSIAN_CHAR_MAP: Record<string, string> = {
  "\u064a": "\u06cc", // ي -> ی
  "\u0649": "\u06cc", // ى -> ی
  "\u0626": "\u06cc", // ئ -> ی
  "\u0643": "\u06a9", // ك -> ک
  "\u0629": "\u0647", // ة -> ه
  "\u06c0": "\u0647", // ۀ -> ه
  "\u0623": "\u0627", // أ -> ا
  "\u0625": "\u0627", // إ -> ا
  "\u0622": "\u0627", // آ -> ا
  "\u0624": "\u0648", // ؤ -> و
  "\u200c": " ", // ZWNJ
  "\u200d": " ",
  "\u200e": " ",
  "\u200f": " ",
};

/**
 * Normalizes Arabic-script spellings to Persian typed forms, length-preserving,
 * for client-side match highlighting (mirrors backend `normalize_persian`).
 */
export function normalizePersianText(value: string): string {
  if (!value) return "";
  let out = "";
  for (const ch of value) out += PERSIAN_CHAR_MAP[ch] ?? ch;
  return out;
}

/**
 * Converts ASCII digits (0-9) in a string or number into Persian digits (۰-۹).
 */
export function toPersianDigits(value: string | number): string {
  return String(value).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)] ?? d);
}

/**
 * Normalizes Persian (۰-۹) and Arabic-Indic (٠-٩) digits to ASCII (0-9) and strips commas.
 */
export function normalizeNumericInput(raw: string): string {
  if (!raw) return "";
  return raw
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
    .replace(/[,٬،\s]/g, "");
}

/**
 * Formats a Decimal/number/string value in Toman with thousands separators.
 * Rounds only at display time as required.
 */
export function formatToman(
  value: Decimal.Value | null | undefined,
  lang: "fa" | "en" = "fa",
  fractionDigits = 0
): string {
  if (value === null || value === undefined || value === "") {
    return lang === "fa" ? "۰" : "0";
  }
  try {
    const dec = new Decimal(value);
    const isNeg = dec.isNegative() && !dec.isZero();
    const absDec = dec.abs();
    const fixed = absDec.toFixed(fractionDigits, Decimal.ROUND_HALF_UP);
    const [intPart, fracPart] = fixed.split(".");
    const withCommas = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    const combined =
      fractionDigits > 0 && fracPart && Number(fracPart) !== 0
        ? `${withCommas}.${fracPart.replace(/0+$/, "")}`
        : withCommas;
    const signed = isNeg ? `-${combined}` : combined;
    return lang === "fa" ? toPersianDigits(signed) : signed;
  } catch {
    return lang === "fa" ? "۰" : "0";
  }
}

/**
 * Formats a Toman value with an explicit "+" for positive amounts and "-" for
 * negative ones (zero stays unsigned).
 */
export function formatSignedToman(
  value: Decimal.Value | null | undefined,
  lang: "fa" | "en" = "fa",
  fractionDigits = 0
): string {
  if (value === null || value === undefined || value === "") {
    return formatToman(value, lang, fractionDigits);
  }
  try {
    const dec = new Decimal(value);
    const sign = dec.gt(0) ? "+" : "";
    return `${sign}${formatToman(value, lang, fractionDigits)}`;
  } catch {
    return formatToman(value, lang, fractionDigits);
  }
}

/**
 * Formats share count as integer with thousands separators.
 */
export function formatNumber(
  value: Decimal.Value | null | undefined,
  lang: "fa" | "en" = "fa",
  fractionDigits = 0
): string {
  return formatToman(value, lang, fractionDigits);
}

/**
 * Formats a percentage value with explicit + / - sign and 2 decimal places.
 */
export function formatPercent(
  value: Decimal.Value | null | undefined,
  lang: "fa" | "en" = "fa",
  decimals = 2,
  includePlus = true
): string {
  if (value === null || value === undefined || value === "") {
    return lang === "fa" ? "۰.۰۰٪" : "0.00%";
  }
  try {
    const dec = new Decimal(value);
    const fixed = dec.abs().toFixed(decimals, Decimal.ROUND_HALF_UP);
    let sign = "";
    if (dec.gt(0) && includePlus) sign = "+";
    if (dec.lt(0)) sign = "-";
    const formatted = `${sign}${fixed}%`;
    return lang === "fa"
      ? toPersianDigits(formatted).replace("%", "٪")
      : formatted;
  } catch {
    return lang === "fa" ? "۰.۰۰٪" : "0.00%";
  }
}
