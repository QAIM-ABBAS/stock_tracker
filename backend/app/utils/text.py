"""Persian/Arabic text normalization shared by symbol search.

TSETMC ships tickers and company names with Arabic-script characters (e.g.
``كپارس`` with U+0643 and ``فملي`` with U+064A), while Persian keyboards type
``ک`` (U+06A9) and ``ی`` (U+06CC). Comparing the raw strings with LIKE/ILIKE
therefore misses those instruments. Both the stored columns and the incoming
query are normalized to the Persian forms before comparison.
"""

from __future__ import annotations

from typing import Any

from sqlalchemy import func

# Arabic letter -> Persian/preferred equivalent.
_ARABIC_TO_PERSIAN: tuple[tuple[str, str], ...] = (
    ("\u064a", "\u06cc"),  # ي -> ی
    ("\u0649", "\u06cc"),  # ى -> ی
    ("\u0626", "\u06cc"),  # ئ -> ی
    ("\u0643", "\u06a9"),  # ك -> ک
    ("\u0629", "\u0647"),  # ة -> ه
    ("\u06c0", "\u0647"),  # ۀ -> ه
    ("\u0623", "\u0627"),  # أ -> ا
    ("\u0625", "\u0627"),  # إ -> ا
    ("\u0622", "\u0627"),  # آ -> ا
    ("\u0624", "\u0648"),  # ؤ -> و
)

# Zero-width non-joiner and directional marks become plain spaces (then the
# query collapses repeated spaces), so "کاشی‌پارس" and "کاشی پارس" both match.
_ZWNJ = "\u200c"
_DIRECTIONAL_MARKS = ("\u200d", "\u200e", "\u200f", "\u202a", "\u202b", "\u202c", "\u202d", "\u202e")


def normalize_persian(value: str | None) -> str:
    """Normalize Arabic-script letters and joiners to a canonical Persian form."""
    if not value:
        return ""
    out = value
    for src, dst in _ARABIC_TO_PERSIAN:
        out = out.replace(src, dst)
    out = out.replace(_ZWNJ, " ")
    for mark in _DIRECTIONAL_MARKS:
        out = out.replace(mark, "")
    return " ".join(out.split())


def normalized_sql(column: Any) -> Any:
    """SQL expression matching :func:`normalize_persian` for a text column.

    Uses nested ``replace()`` so it works on both PostgreSQL and SQLite (which
    lacks ``translate()``).
    """
    expr = column
    for src, dst in _ARABIC_TO_PERSIAN:
        expr = func.replace(expr, src, dst)
    expr = func.replace(expr, _ZWNJ, " ")
    for mark in _DIRECTIONAL_MARKS:
        expr = func.replace(expr, mark, "")
    # Collapse repeated spaces left by ZWNJ (e.g. "كاشي\u200c پارس") so the
    # stored value matches the whitespace-collapsed query; a few passes cover
    # runs up to 8 spaces.
    for _ in range(3):
        expr = func.replace(expr, "  ", " ")
    return func.trim(expr)
