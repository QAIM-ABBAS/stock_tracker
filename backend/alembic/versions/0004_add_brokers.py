"""add brokers table and broker_id on transactions

Revision ID: 0004_add_brokers
Revises: 0003_add_cash_accounts
Create Date: 2026-12-06 00:00:00
"""

from __future__ import annotations

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0004_add_brokers"
down_revision = "0003_add_cash_accounts"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "brokers",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "user_id",
            sa.Integer(),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column(
            "buy_fee_pct",
            sa.Numeric(10, 6),
            nullable=False,
            server_default=sa.text("0.003712"),
        ),
        sa.Column(
            "sell_fee_pct",
            sa.Numeric(10, 6),
            nullable=False,
            server_default=sa.text("0.003800"),
        ),
        sa.Column(
            "sell_tax_pct",
            sa.Numeric(10, 6),
            nullable=False,
            server_default=sa.text("0.005000"),
        ),
        sa.Column(
            "is_default",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
    )
    op.create_index("brokers_user_id_idx", "brokers", ["user_id"])

    op.add_column(
        "transactions",
        sa.Column(
            "broker_id",
            sa.Integer(),
            sa.ForeignKey("brokers.id", ondelete="SET NULL"),
            nullable=True,
        ),
    )
    op.create_index("transactions_broker_id_idx", "transactions", ["broker_id"])


def downgrade() -> None:
    op.drop_index("transactions_broker_id_idx", table_name="transactions")
    op.drop_column("transactions", "broker_id")
    op.drop_index("brokers_user_id_idx", table_name="brokers")
    op.drop_table("brokers")
