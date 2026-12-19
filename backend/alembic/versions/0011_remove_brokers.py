"""remove brokers

Revision ID: 0011_remove_brokers
Revises: 0010_widen_daily_change_pct
Create Date: 2026-12-19 00:00:00

Drops the broker feature entirely: the ``brokers`` table and the
``transactions.broker_id`` reference (plus its index and foreign key).
Transactions no longer carry a broker; pricing uses the fixed default fee
rates in ``backend/app/services/calculator.py`` (``DEFAULT_FEES``).
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0011_remove_brokers"
down_revision = "0010_widen_daily_change_pct"
branch_labels = None
depends_on = None

FK_NAME = "transactions_broker_id_fkey"


def upgrade() -> None:
    op.drop_index("transactions_broker_id_idx", table_name="transactions")
    op.drop_constraint(FK_NAME, "transactions", type_="foreignkey")
    op.drop_column("transactions", "broker_id")
    op.drop_index("brokers_user_id_idx", table_name="brokers")
    op.drop_table("brokers")


def downgrade() -> None:
    op.create_table(
        "brokers",
        sa.Column("id", sa.Uuid(as_uuid=False), primary_key=True),
        sa.Column(
            "user_id",
            sa.Uuid(as_uuid=False),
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
            server_default=sa.text("0.003812"),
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
            server_default=sa.func.now(),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )
    op.create_index("brokers_user_id_idx", "brokers", ["user_id"])

    # Historical transactions have no broker reference to restore, so the
    # re-added column is nullable.
    op.add_column(
        "transactions",
        sa.Column(
            "broker_id",
            sa.Uuid(as_uuid=False),
            sa.ForeignKey("brokers.id", ondelete="RESTRICT"),
            nullable=True,
        ),
    )
    op.create_index("transactions_broker_id_idx", "transactions", ["broker_id"])
