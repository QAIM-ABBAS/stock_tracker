"""move cash balance onto the user and drop unused feature tables

Revision ID: 0006_user_balance
Revises: 0005_require_broker
Create Date: 2026-12-14 00:00:00

Removals:
- ``cash_accounts`` -> ``users.balance`` (one Numeric column per user, copied over
  before the old table is dropped).
- ``targets``, ``reports``, ``manual_prices`` and ``stock_notes`` are dropped along
  with their application code (target levels, AI reports, manual price override and
  per-stock notes are no longer part of the product).
"""

from __future__ import annotations

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0006_user_balance"
down_revision = "0005_require_broker"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column(
            "balance",
            sa.Numeric(20, 4),
            nullable=False,
            server_default=sa.text("0"),
        ),
    )

    # Preserve any cash already recorded in the per-user cash account.
    op.execute(
        "UPDATE users SET balance = cash_accounts.balance_toman "
        "FROM cash_accounts WHERE cash_accounts.user_id = users.id"
    )

    op.drop_index("reports_user_symbol_date_idx", table_name="reports")
    op.drop_table("reports")
    op.drop_table("targets")
    op.drop_table("stock_notes")
    op.drop_table("manual_prices")
    op.drop_table("cash_accounts")


def downgrade() -> None:
    op.create_table(
        "cash_accounts",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "user_id",
            sa.Integer(),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
            unique=True,
        ),
        sa.Column(
            "balance_toman",
            sa.Numeric(20, 4),
            nullable=False,
            server_default=sa.text("0"),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
    )
    op.execute(
        "INSERT INTO cash_accounts (user_id, balance_toman) "
        "SELECT id, balance FROM users"
    )

    op.create_table(
        "manual_prices",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "user_id",
            sa.Integer(),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "symbol_id",
            sa.Integer(),
            sa.ForeignKey("symbols.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("manual_price_toman", sa.Numeric(18, 4), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.UniqueConstraint("user_id", "symbol_id", name="manual_prices_user_symbol_idx"),
    )

    op.create_table(
        "stock_notes",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "user_id",
            sa.Integer(),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "symbol_id",
            sa.Integer(),
            sa.ForeignKey("symbols.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("note", sa.Text(), nullable=False, server_default=sa.text("''")),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.UniqueConstraint("user_id", "symbol_id", name="stock_notes_user_symbol_idx"),
    )

    op.create_table(
        "targets",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "user_id",
            sa.Integer(),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "symbol_id",
            sa.Integer(),
            sa.ForeignKey("symbols.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("target_price_toman", sa.Numeric(18, 4), nullable=True),
        sa.Column("stop_price_toman", sa.Numeric(18, 4), nullable=True),
        sa.Column("horizon_months", sa.Integer(), nullable=True, server_default=sa.text("3")),
        sa.Column("horizon_end", sa.DateTime(timezone=True), nullable=True),
        sa.Column("rationale", sa.Text(), nullable=True),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.UniqueConstraint("user_id", "symbol_id", name="targets_user_symbol_idx"),
    )

    op.create_table(
        "reports",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "user_id",
            sa.Integer(),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "symbol_id",
            sa.Integer(),
            sa.ForeignKey("symbols.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "provider",
            sa.Text(),
            nullable=False,
            server_default=sa.text("'claude-3-5-sonnet'"),
        ),
        sa.Column("report_data", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("report_markdown", sa.Text(), nullable=False),
        sa.Column(
            "data_timestamp",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
    )
    op.create_index(
        "reports_user_symbol_date_idx",
        "reports",
        ["user_id", "symbol_id", "created_at"],
    )

    op.drop_column("users", "balance")
