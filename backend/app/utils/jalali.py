"""Jalali (Shamsi) <-> Gregorian conversion.

Faithful port of the ``jalaali-js`` algorithms used by ``frontend/src/lib/jalali.ts``,
so dates rendered by the API match the existing UI byte for byte.
"""

from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from typing import Union

try:
    from zoneinfo import ZoneInfo
except Exception:  # pragma: no cover
    ZoneInfo = None  # type: ignore[assignment]

from .format import normalize_numeric_input, to_persian_digits

BREAKS = (
    -61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181,
    1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178,
)

JALALI_MONTHS_FA = (
    "فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور",
    "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند",
)

JALALI_MONTHS_EN = (
    "Farvardin", "Ordibehesht", "Khordad", "Tir", "Mordad", "Shahrivar",
    "Mehr", "Aban", "Azar", "Dey", "Bahman", "Esfand",
)

TEHRAN = ZoneInfo("Asia/Tehran") if ZoneInfo is not None else timezone(timedelta(hours=3, minutes=30))

DateLike = Union[datetime, date, str, None]


def _div(a: int, b: int) -> int:
    """JavaScript-style truncating division."""
    return int(a / b)


def _mod(a: int, b: int) -> int:
    return a - _div(a, b) * b


def _jal_cal(jy: int, without_leap: bool = False):
    """Returns (leap, gy, march) for a Jalali year. ``leap`` is 0 for leap years."""
    bl = len(BREAKS)
    gy = jy + 621
    leap_j = -14
    jp = BREAKS[0]
    jump = 0

    if jy < BREAKS[0] or jy >= BREAKS[bl - 1]:
        raise ValueError(f"Invalid Jalaali year {jy}")

    for i in range(1, bl):
        jm = BREAKS[i]
        jump = jm - jp
        if jy < jm:
            break
        leap_j += _div(jump, 33) * 8 + _div(_mod(jump, 33), 4)
        jp = jm

    n = jy - jp
    leap_j += _div(n, 33) * 8 + _div(_mod(n, 33) + 3, 4)
    if _mod(jump, 33) == 4 and jump - n == 4:
        leap_j += 1

    leap_g = _div(gy, 4) - _div((_div(gy, 100) + 1) * 3, 4) - 150
    march = 20 + leap_j - leap_g

    if without_leap:
        return None, gy, march

    if jump - n < 6:
        n = n - jump + _div(jump + 4, 33) * 33
    leap = _mod(_mod(n + 1, 33) - 1, 4)
    if leap == -1:
        leap = 4
    return leap, gy, march


def is_leap_jalali_year(jy: int) -> bool:
    leap, _, _ = _jal_cal(jy)
    return leap == 0


def _g2d(gy: int, gm: int, gd: int) -> int:
    d = (
        _div((gy + _div(gm - 8, 6) + 100100) * 1461, 4)
        + _div(153 * _mod(gm + 9, 12) + 2, 5)
        + gd
        - 34840408
    )
    return d - _div(_div(gy + 100100 + _div(gm - 8, 6), 100) * 3, 4) + 752


def _d2g(jdn: int):
    j = 4 * jdn + 139361631
    j = j + _div(_div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908
    i = _div(_mod(j, 1461), 4) * 5 + 308
    gd = _div(_mod(i, 153), 5) + 1
    gm = _mod(_div(i, 153), 12) + 1
    gy = _div(j, 1461) - 100100 + _div(8 - gm, 6)
    return gy, gm, gd


def _j2d(jy: int, jm: int, jd: int) -> int:
    _, gy, march = _jal_cal(jy, without_leap=True)
    return _g2d(gy, 3, march) + (jm - 1) * 31 - _div(jm, 7) * (jm - 7) + jd - 1


def _d2j(jdn: int):
    gy, _, _ = _d2g(jdn)
    jy = gy - 621
    leap, _, march = _jal_cal(jy)
    jdn1f = _g2d(gy, 3, march)
    k = jdn - jdn1f

    if k >= 0:
        if k <= 185:
            return jy, 1 + _div(k, 31), _mod(k, 31) + 1
        k -= 186
    else:
        jy -= 1
        k += 179
        if leap == 1:
            k += 1

    return jy, 7 + _div(k, 30), _mod(k, 30) + 1


def to_jalaali(gy: int, gm: int, gd: int) -> tuple[int, int, int]:
    return _d2j(_g2d(gy, gm, gd))


def to_gregorian(jy: int, jm: int, jd: int) -> tuple[int, int, int]:
    return _d2g(_j2d(jy, jm, jd))


def jalaali_month_length(jy: int, jm: int) -> int:
    if jm <= 6:
        return 31
    if jm <= 11:
        return 30
    return 30 if is_leap_jalali_year(jy) else 29


def is_valid_jalaali_date(jy: int, jm: int, jd: int) -> bool:
    return (
        -61 <= jy <= 3177
        and 1 <= jm <= 12
        and 1 <= jd <= jalaali_month_length(jy, jm)
    )


def _as_datetime(value: DateLike) -> datetime | None:
    if value is None:
        return None
    if isinstance(value, datetime):
        return value
    if isinstance(value, date):
        return datetime(value.year, value.month, value.day, tzinfo=timezone.utc)
    try:
        parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except ValueError:
        return None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed


def gregorian_to_jalali(date_input: DateLike) -> dict:
    """Returns dict(jy, jm, jd, formatted_ascii) computed on the UTC calendar date."""
    dt = _as_datetime(date_input)
    if dt is None:
        dt = datetime.now(timezone.utc)
    utc = dt.astimezone(timezone.utc)
    jy, jm, jd = to_jalaali(utc.year, utc.month, utc.day)
    return {
        "jy": jy,
        "jm": jm,
        "jd": jd,
        "formatted_ascii": f"{jy}/{jm:02d}/{jd:02d}",
    }


def jalali_to_gregorian_utc(jalali_input: str) -> datetime:
    """Parses ``YYYY/MM/DD`` (Persian digits allowed) into 09:00 UTC of that day."""
    normalized = normalize_numeric_input(jalali_input.strip()).replace("-", "/")
    parts = normalized.split("/")
    if len(parts) != 3:
        raise ValueError(
            f"Invalid Jalali date format: {jalali_input}. Expected YYYY/MM/DD."
        )
    jy, jm, jd = (int(part) for part in parts)
    if not is_valid_jalaali_date(jy, jm, jd):
        raise ValueError(f"Invalid Jalali calendar date: {jy}/{jm}/{jd}")
    gy, gm, gd = to_gregorian(jy, jm, jd)
    return datetime(gy, gm, gd, 9, 0, 0, tzinfo=timezone.utc)


def format_jalali_date(
    date_input: DateLike,
    lang: str = "fa",
    include_time: bool = False,
) -> str:
    dt = _as_datetime(date_input)
    if dt is None:
        return "-"

    formatted = gregorian_to_jalali(dt)["formatted_ascii"]

    if include_time:
        tehrans = dt.astimezone(TEHRAN)
        formatted = f"{formatted} - {tehrans.strftime('%H:%M')}"

    return to_persian_digits(formatted) if lang == "fa" else formatted


def is_valid_jalali_string(jalali_input: str) -> bool:
    try:
        jalali_to_gregorian_utc(jalali_input)
        return True
    except (ValueError, TypeError):
        return False
