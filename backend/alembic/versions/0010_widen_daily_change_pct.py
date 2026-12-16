"""widen symbols.daily_change_pct for derivative instruments

Revision ID: 0010_widen_daily_change_pct
Revises: 0009_remove_snapshots
Create Date: 2026-12-16 00:00:00

Derivative options can carry a tiny previous close (0.1 Toman) against a much
larger last price, producing percentage moves well above the original
``Numeric(10, 4)`` ceiling of 1,000,000. Widen the column to ``Numeric(18, 4)``
so the full TSETMC market watch can be seeded without overflow.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0010_widen_daily_change_pct"
down_revision = "0009_remove_snapshots"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.alter_column(
        "symbols",
        "daily_change_pct",
        existing_type=sa.Numeric(10, 4),
        type_=sa.Numeric(18, 4),
        existing_nullable=False,
    )


def downgrade() -> None:
    op.alter_column(
        "symbols",
        "daily_change_pct",
        existing_type=sa.Numeric(18, 4),
        type_=sa.Numeric(10, 4),
        existing_nullable=False,
    )
