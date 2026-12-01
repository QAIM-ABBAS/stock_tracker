"""Toman / number formatting helpers (Persian digits, separators, percentages).

Port of ``frontend/src/lib/format.ts`` so API responses and AI reports stay identical.
"""

from __future__ import annotations

from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from typing import Union

DecimalLike = Union[Decimal, int, float, str, None]

PERSIAN_DIGITS = ("۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹")

_PERSIAN_ZERO = "\u06f0"  # ۰
_PERSIAN_NINE = "\u06f9"
_ARABIC_ZERO = "\u0660"  # ٠
_ARABIC_NINE = "\u0669"


def to_persian_digits(value: object) -> str:
    """Converts ASCII digits (0-9) into Persian digits (۰-۹)."""
    out = []
    for ch in str(value):
        if "0" <= ch <= "9":
            out.append(PERSIAN_DIGITS[ord(ch) - 48])
        else:
            out.append(ch)
    return "".join(out)


def normalize_numeric_input(raw: str | None) -> str:
    """Normalizes Persian/Arabic digits to ASCII and strips separators."""
    if not raw:
        return ""
    out = []
    for ch in raw:
        if _PERSIAN_ZERO <= ch <= _PERSIAN_NINE:
            out.append(str(ord(ch) - 1776))
        elif _ARABIC_ZERO <= ch <= _ARABIC_NINE:
            out.append(str(ord(ch) - 1632))
        elif ch in {",", "\u066c", "\u060c", " ", "\t", "\n", "\r", "\u200c"}:
            continue
        else:
            out.append(ch)
    return "".join(out)


def _to_decimal(value: DecimalLike) -> Decimal | None:
    if value is None or value == "":
        return None
    try:
        return Decimal(str(value))
    except (InvalidOperation, ValueError):
        return None


def dec_str(value: DecimalLike) -> str:
    """Plain decimal string without exponent or trailing zeros (decimal.js ``toString``)."""
    dec = _to_decimal(value)
    if dec is None:
        return ""
    if dec == dec.to_integral_value():
        return str(int(dec))
    return format(dec.normalize(), "f")


def to_fixed(value: DecimalLike, fraction_digits: int = 0) -> str:
    """decimal.js compatible ``toFixed`` using ROUND_HALF_UP."""
    dec = _to_decimal(value)
    if dec is None:
        dec = Decimal("0")
    quantum = Decimal(1).scaleb(-fraction_digits)
    return str(dec.quantize(quantum, rounding=ROUND_HALF_UP))


def _group_thousands(int_part: str) -> str:
    negative = int_part.startswith("-")
    digits = int_part[1:] if negative else int_part
    chunks = []
    while len(digits) > 3:
        chunks.insert(0, digits[-3:])
        digits = digits[:-3]
    chunks.insert(0, digits)
    return ("-" if negative else "") + ",".join(chunks)


def format_toman(value: DecimalLike, lang: str = "fa", fraction_digits: int = 0) -> str:
    """Formats a Toman amount with thousands separators and optional Persian digits."""
    dec = _to_decimal(value)
    if dec is None:
        return "۰" if lang == "fa" else "0"

    is_negative = dec.is_signed() and dec != 0
    fixed = to_fixed(dec.copy_abs(), fraction_digits)
    int_part, _, frac_part = fixed.partition(".")
    combined = _group_thousands(int_part)
    if fraction_digits > 0 and frac_part and int(frac_part) != 0:
        combined = f"{combined}.{frac_part.rstrip('0')}"
    signed = f"-{combined}" if is_negative else combined
    return to_persian_digits(signed) if lang == "fa" else signed


def format_number(value: DecimalLike, lang: str = "fa", fraction_digits: int = 0) -> str:
    return format_toman(value, lang, fraction_digits)


def format_percent(
    value: DecimalLike,
    lang: str = "fa",
    decimals: int = 2,
    include_plus: bool = True,
) -> str:
    """Formats a percentage with explicit sign, e.g. ``+۲.۲۳٪``."""
    dec = _to_decimal(value)
    if dec is None:
        return "۰.۰۰٪" if lang == "fa" else "0.00%"

    fixed = to_fixed(dec.copy_abs(), decimals)
    sign = ""
    if dec > 0 and include_plus:
        sign = "+"
    if dec < 0:
        sign = "-"
    formatted = f"{sign}{fixed}%"
    if lang == "fa":
        return to_persian_digits(formatted).replace("%", "٪")
    return formatted
