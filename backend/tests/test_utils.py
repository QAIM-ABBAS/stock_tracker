"""Tests for Jalali date conversion and Persian formatting parity with the TS helpers."""

from __future__ import annotations

from decimal import Decimal

import pytest

from backend.app.utils.format import (
    dec_str,
    format_percent,
    format_toman,
    normalize_numeric_input,
    to_fixed,
    to_persian_digits,
)
from backend.app.utils.jalali import (
    format_jalali_date,
    gregorian_to_jalali,
    is_leap_jalali_year,
    jalaali_month_length,
    jalali_to_gregorian_utc,
    to_gregorian,
    to_jalaali,
)


@pytest.mark.parametrize(
    ("gregorian", "jalali"),
    [
        ("2024-03-20", "1403/01/01"),
        ("2025-12-01", "1404/09/10"),
        ("2026-01-01", "1404/10/11"),
        ("1971-03-21", "1350/01/01"),
        ("2000-01-01", "1378/10/11"),
    ],
)
def test_gregorian_to_jalali(gregorian: str, jalali: str) -> None:
    assert gregorian_to_jalali(gregorian)["formatted_ascii"] == jalali


@pytest.mark.parametrize(
    ("jalali", "iso"),
    [
        ("1403/01/01", "2024-03-20"),
        ("1404/09/10", "2025-12-01"),
        ("1350/01/01", "1971-03-21"),
    ],
)
def test_jalali_to_gregorian_utc(jalali: str, iso: str) -> None:
    parsed = jalali_to_gregorian_utc(jalali)
    assert parsed.date().isoformat() == iso
    assert parsed.hour == 9  # 09:00 UTC, matching the TS helper


def test_jalali_accepts_persian_digits_and_dashes() -> None:
    assert jalali_to_gregorian_utc("۱۴۰۴-۰۹-۱۰").date().isoformat() == "2025-12-01"


def test_jalali_leap_years_and_month_lengths() -> None:
    assert is_leap_jalali_year(1403) is True
    assert is_leap_jalali_year(1404) is False
    assert jalaali_month_length(1403, 12) == 30
    assert jalaali_month_length(1404, 12) == 29
    assert jalaali_month_length(1404, 6) == 31
    assert jalaali_month_length(1404, 7) == 30


def test_jalali_roundtrip() -> None:
    for year, month, day in [(2026, 12, 1), (2024, 3, 20), (1999, 7, 15)]:
        jy, jm, jd = to_jalaali(year, month, day)
        assert to_gregorian(jy, jm, jd) == (year, month, day)


def test_invalid_jalali_dates_raise() -> None:
    with pytest.raises(ValueError):
        jalali_to_gregorian_utc("1404/13/01")
    with pytest.raises(ValueError):
        jalali_to_gregorian_utc("1404/09")


def test_format_jalali_date_includes_tehran_time() -> None:
    assert format_jalali_date("2025-12-01T10:30:00Z", "fa", True) == "۱۴۰۴/۰۹/۱۰ - ۱۴:۰۰"
    assert format_jalali_date("2025-12-01T10:30:00Z", "en") == "1404/09/10"
    assert format_jalali_date(None) == "-"


def test_number_formatting() -> None:
    assert format_toman(1234567) == "۱,۲۳۴,۵۶۷"
    assert format_toman(-232855) == "-۲۳۲,۸۵۵"
    assert format_toman(1489.5369, "fa", 2) == "۱,۴۸۹.۵۴"
    assert format_toman(1489.5369, "en", 2) == "1,489.54"
    assert format_toman(None) == "۰"
    assert to_fixed(Decimal("220917.55"), 0) == "220918"
    assert to_fixed(Decimal("-232855.4"), 0) == "-232855"
    assert dec_str(Decimal("1489.5300")) == "1489.53"
    assert dec_str(Decimal("6653.0000")) == "6653"


def test_percent_formatting() -> None:
    assert format_percent(2.2345) == "+۲.۲۳٪"
    assert format_percent(-1.81) == "-۱.۸۱٪"
    assert format_percent(0) == "۰.۰۰٪"
    assert format_percent(2.2345, "en") == "+2.23%"


def test_digit_helpers() -> None:
    assert to_persian_digits("1404") == "۱۴۰۴"
    assert normalize_numeric_input("۱٬۲۳۴٬۵۶۷") == "1234567"
    assert normalize_numeric_input(" 1,234.5 ") == "1234.5"
