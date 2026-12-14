"""symbol daily price history cache

Revision ID: 0008_symbol_daily_prices
Revises: 0007_uuid_ids
Create Date: 2026-12-15 00:00:00

Adds ``symbol_daily_prices``: one row per instrument per trading day, filled on
demand from the TSETMC daily closing list and reused by the stock detail chart
(1m / 3m / 6m / 1y). Only the rows for symbols a user opens are ever written, so
the table grows with actual traffic, not with the catalog size.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0008_symbol_daily_prices"
down_revision = "0007_uuid_ids"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "symbol_daily_prices",
        sa.Column("id", sa.Uuid(as_uuid=False), primary_key=True),
        sa.Column(
            "symbol_id",
            sa.Uuid(as_uuid=False),
            sa.ForeignKey("symbols.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("price_date", sa.String(length=10), nullable=False),
        sa.Column("close_price_toman", sa.Numeric(18, 4), nullable=False),
        sa.Column("volume", sa.Numeric(20, 0), nullable=False, server_default=sa.text("0")),
        sa.Column(
            "source",
            sa.Text(),
            nullable=False,
            server_default=sa.text("'tsetmc_daily'"),
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.UniqueConstraint(
            "symbol_id", "price_date", name="symbol_daily_prices_symbol_date_idx"
        ),
    )


def downgrade() -> None:
    op.drop_table("symbol_daily_prices")
