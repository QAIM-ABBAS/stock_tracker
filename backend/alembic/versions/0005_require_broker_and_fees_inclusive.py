"""require broker on every transaction and make all pricing fee-inclusive

Revision ID: 0005_require_broker_and_fees_inclusive
Revises: 0004_add_brokers
Create Date: 2026-12-07 00:00:00

Broker rules:
- Every transaction (buy and sell) must reference one of the user's brokers
  (``transactions.broker_id`` becomes NOT NULL). Existing rows that still have
  NULL ``broker_id`` must be cleaned up before running this migration
  (there is no automatic backfill by design).
- A sell may only reference a broker the user already bought that symbol from
  (enforced in the application layer in ``backend/app/routers/transactions.py``).
- Deleting a broker that is referenced by any transaction is rejected
  (FK ``ON DELETE RESTRICT`` plus an application-level guard).

Fee rules:
- There is no "without fees" mode anymore; every price / P&L includes the
  transacting broker's buy / sell fee and sell tax.
- User-level fee columns (``user_settings.buy_fee_pct`` etc.) and the
  ``show_with_fees`` toggle are dropped. Fees now live only on the broker row
  attached to each transaction.

NOTE: this production database is PostgreSQL (see .env). The FK ondelete
change below relies on PostgreSQL's auto-generated constraint name
``transactions_broker_id_fkey``. The test suite builds the schema straight
from the SQLAlchemy models (``Base.metadata.create_all``), so it does not run
Alembic migrations.
"""

from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0005_require_broker"
down_revision = "0004_add_brokers"
branch_labels = None
depends_on = None

FK_NAME = "transactions_broker_id_fkey"


def upgrade() -> None:
    # --- transactions.broker_id: optional -> mandatory ---------------------
    op.alter_column(
        "transactions",
        "broker_id",
        existing_type=sa.Integer(),
        nullable=False,
        existing_nullable=True,
    )

    # --- transactions.broker_id FK: SET NULL -> RESTRICT -------------------
    # A broker that has transactions can no longer be deleted.
    op.drop_constraint(FK_NAME, "transactions", type_="foreignkey")
    op.create_foreign_key(
        FK_NAME,
        "transactions",
        "brokers",
        ["broker_id"],
        ["id"],
        ondelete="RESTRICT",
    )

    # --- user_settings: drop user-level fees and the without-fees toggle ---
    op.drop_column("user_settings", "buy_fee_pct")
    op.drop_column("user_settings", "sell_fee_pct")
    op.drop_column("user_settings", "sell_tax_pct")
    op.drop_column("user_settings", "show_with_fees")


def downgrade() -> None:
    op.add_column(
        "user_settings",
        sa.Column(
            "show_with_fees",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
        ),
    )
    op.add_column(
        "user_settings",
        sa.Column(
            "sell_tax_pct",
            sa.Numeric(10, 6),
            nullable=False,
            server_default=sa.text("0.005000"),
        ),
    )
    op.add_column(
        "user_settings",
        sa.Column(
            "sell_fee_pct",
            sa.Numeric(10, 6),
            nullable=False,
            server_default=sa.text("0.003800"),
        ),
    )
    op.add_column(
        "user_settings",
        sa.Column(
            "buy_fee_pct",
            sa.Numeric(10, 6),
            nullable=False,
            server_default=sa.text("0.003712"),
        ),
    )

    op.drop_constraint(FK_NAME, "transactions", type_="foreignkey")
    op.create_foreign_key(
        FK_NAME,
        "transactions",
        "brokers",
        ["broker_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.alter_column(
        "transactions",
        "broker_id",
        existing_type=sa.Integer(),
        nullable=True,
        existing_nullable=False,
    )
