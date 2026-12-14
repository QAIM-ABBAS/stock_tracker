"""remove daily portfolio snapshots

Revision ID: 0009_remove_snapshots
Revises: 0008_symbol_daily_prices
Create Date: 2026-12-15 00:00:00

Drops the daily snapshot feature: the ``snapshots`` table (one row per
user/symbol/day) and the ``user_settings.snapshot_time`` schedule column.
Portfolio charts now read live positions and the transaction log only.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0009_remove_snapshots"
down_revision = "0008_symbol_daily_prices"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.drop_index("snapshots_user_date_idx", table_name="snapshots")
    op.drop_table("snapshots")
    op.drop_column("user_settings", "snapshot_time")


def downgrade() -> None:
    op.add_column(
        "user_settings",
        sa.Column(
            "snapshot_time",
            sa.Text(),
            nullable=False,
            server_default=sa.text("'13:00'"),
        ),
    )
    op.create_table(
        "snapshots",
        sa.Column("id", sa.Uuid(as_uuid=False), primary_key=True),
        sa.Column(
            "user_id",
            sa.Uuid(as_uuid=False),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "symbol_id",
            sa.Uuid(as_uuid=False),
            sa.ForeignKey("symbols.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("snapshot_date", sa.String(length=16), nullable=False),
        sa.Column("shares", sa.Numeric(18, 0), nullable=False),
        sa.Column("avg_cost_toman", sa.Numeric(18, 4), nullable=False),
        sa.Column("total_cost_toman", sa.Numeric(20, 4), nullable=False),
        sa.Column("price_toman", sa.Numeric(18, 4), nullable=False),
        sa.Column("current_value_toman", sa.Numeric(20, 4), nullable=False),
        sa.Column("unrealized_pl_toman", sa.Numeric(20, 4), nullable=False),
        sa.Column("unrealized_pl_pct", sa.Numeric(10, 4), nullable=False),
        sa.Column(
            "realized_pl_toman",
            sa.Numeric(20, 4),
            nullable=False,
            server_default=sa.text("0"),
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.UniqueConstraint(
            "user_id", "symbol_id", "snapshot_date", name="snapshots_user_symbol_date_idx"
        ),
    )
    op.create_index(
        "snapshots_user_date_idx", "snapshots", ["user_id", "snapshot_date"]
    )
