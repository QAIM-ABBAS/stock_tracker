"""fix seeded TSETMC instrument codes

Several of the 15 seeded symbols carried wrong ``tsetmc_ins_code`` values: one was
invalid (TSETMC returns HTTP 500) and others pointed at a different instrument, so
the UI showed a stale/incorrect price. Correct them by ticker for existing installs;
``seed.INITIAL_SYMBOLS`` is fixed for fresh ones.

Revision ID: 0002_fix_ins_codes
Revises: 0001_initial
Create Date: 2026-12-03 00:00:00
"""

from __future__ import annotations

from alembic import op

revision = "0002_fix_ins_codes"
down_revision = "0001_initial"
branch_labels = None
depends_on = None

# ticker -> (old code, new code)
FIXES: dict[str, tuple[str, str]] = {
    "فباهنر": ("43554791090339990", "66772024744156373"),
    "فارس": ("68635710163497089", "25244329144808274"),
    "چادر": ("22811176775480091", "18027801615184692"),
    "وغدیر": ("38032926345253296", "26014913469567886"),
    "همراه": ("9923084387564477", "68635710163497089"),
    "زفکا": ("19451636386538108", "5427792638736934"),
    "پترول": ("7395271748414592", "69143674941561637"),
}


def _update(pairs: list[tuple[str, str, str]]) -> None:
    for ticker, old, new in pairs:
        op.execute(
            "UPDATE symbols SET tsetmc_ins_code = "
            f"'{new}' WHERE ticker = '{ticker}' AND tsetmc_ins_code = '{old}'"
        )


def upgrade() -> None:
    _update([(ticker, old, new) for ticker, (old, new) in FIXES.items()])


def downgrade() -> None:
    _update([(ticker, new, old) for ticker, (old, new) in FIXES.items()])
