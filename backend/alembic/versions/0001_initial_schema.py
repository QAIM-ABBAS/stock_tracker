"""initial portfolio tracker schema

Revision ID: 0001_initial
Revises:
Create Date: 2026-01-01 00:00:00
"""

from __future__ import annotations

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0001_initial"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("email", sa.Text(), nullable=False),
        sa.Column("username", sa.Text(), nullable=False),
        sa.Column("full_name", sa.Text(), nullable=False),
        sa.Column("password_hash", sa.Text(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.UniqueConstraint("email", name="users_email_key"),
        sa.UniqueConstraint("username", name="users_username_key"),
    )

    op.create_table(
        "symbols",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("ticker", sa.Text(), nullable=False),
        sa.Column("name_fa", sa.Text(), nullable=False),
        sa.Column("name_en", sa.Text(), nullable=False),
        sa.Column("tsetmc_ins_code", sa.Text(), nullable=False),
        sa.Column("sector_fa", sa.Text(), nullable=False),
        sa.Column("sector_en", sa.Text(), nullable=False),
        sa.Column("last_trade_price_toman", sa.Numeric(18, 4), nullable=False),
        sa.Column("close_price_toman", sa.Numeric(18, 4), nullable=False),
        sa.Column("prev_close_toman", sa.Numeric(18, 4), nullable=False),
        sa.Column(
            "daily_change_pct",
            sa.Numeric(10, 4),
            nullable=False,
            server_default=sa.text("0"),
        ),
        sa.Column("volume", sa.Numeric(20, 0), nullable=False, server_default=sa.text("0")),
        sa.Column(
            "trade_value_toman", sa.Numeric(22, 2), nullable=False, server_default=sa.text("0")
        ),
        sa.Column("high_toman", sa.Numeric(18, 4), nullable=False, server_default=sa.text("0")),
        sa.Column("low_toman", sa.Numeric(18, 4), nullable=False, server_default=sa.text("0")),
        sa.Column(
            "price_source", sa.Text(), nullable=False, server_default=sa.text("'tsetmc_session'")
        ),
        sa.Column(
            "price_updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")
        ),
        sa.UniqueConstraint("ticker", name="symbols_ticker_key"),
    )

    op.create_table(
        "user_settings",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "user_id",
            sa.Integer(),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
            unique=True,
        ),
        sa.Column(
            "buy_fee_pct", sa.Numeric(10, 6), nullable=False, server_default=sa.text("0.003712")
        ),
        sa.Column(
            "sell_fee_pct", sa.Numeric(10, 6), nullable=False, server_default=sa.text("0.003800")
        ),
        sa.Column(
            "sell_tax_pct", sa.Numeric(10, 6), nullable=False, server_default=sa.text("0.005000")
        ),
        sa.Column(
            "show_with_fees", sa.Boolean(), nullable=False, server_default=sa.text("false")
        ),
        sa.Column("language", sa.Text(), nullable=False, server_default=sa.text("'fa'")),
        sa.Column("theme", sa.Text(), nullable=False, server_default=sa.text("'dark'")),
        sa.Column(
            "market_days", sa.Text(), nullable=False, server_default=sa.text("'6,0,1,2,3'")
        ),
        sa.Column(
            "market_open_time", sa.Text(), nullable=False, server_default=sa.text("'09:00'")
        ),
        sa.Column(
            "market_close_time", sa.Text(), nullable=False, server_default=sa.text("'12:30'")
        ),
        sa.Column(
            "snapshot_time", sa.Text(), nullable=False, server_default=sa.text("'13:00'")
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")
        ),
    )

    op.create_table(
        "manual_prices",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column(
            "symbol_id", sa.Integer(), sa.ForeignKey("symbols.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("manual_price_toman", sa.Numeric(18, 4), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")
        ),
        sa.UniqueConstraint("user_id", "symbol_id", name="manual_prices_user_symbol_idx"),
    )

    op.create_table(
        "transactions",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column(
            "symbol_id", sa.Integer(), sa.ForeignKey("symbols.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("type", sa.String(length=16), nullable=False),
        sa.Column("price_toman", sa.Numeric(18, 4), nullable=False),
        sa.Column("shares", sa.Numeric(18, 0), nullable=False),
        sa.Column("invested_amount_input_toman", sa.Numeric(20, 4), nullable=True),
        sa.Column(
            "leftover_cash_toman",
            sa.Numeric(18, 4),
            nullable=False,
            server_default=sa.text("0"),
        ),
        sa.Column("date", sa.DateTime(timezone=True), nullable=False),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")
        ),
    )
    op.create_index(
        "transactions_user_symbol_date_idx",
        "transactions",
        ["user_id", "symbol_id", "date"],
    )

    op.create_table(
        "stock_notes",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column(
            "symbol_id", sa.Integer(), sa.ForeignKey("symbols.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("note", sa.Text(), nullable=False, server_default=sa.text("''")),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")
        ),
        sa.UniqueConstraint("user_id", "symbol_id", name="stock_notes_user_symbol_idx"),
    )

    op.create_table(
        "targets",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column(
            "symbol_id", sa.Integer(), sa.ForeignKey("symbols.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("target_price_toman", sa.Numeric(18, 4), nullable=True),
        sa.Column("stop_price_toman", sa.Numeric(18, 4), nullable=True),
        sa.Column("horizon_months", sa.Integer(), nullable=True, server_default=sa.text("3")),
        sa.Column("horizon_end", sa.DateTime(timezone=True), nullable=True),
        sa.Column("rationale", sa.Text(), nullable=True),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")
        ),
        sa.UniqueConstraint("user_id", "symbol_id", name="targets_user_symbol_idx"),
    )

    op.create_table(
        "snapshots",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column(
            "symbol_id", sa.Integer(), sa.ForeignKey("symbols.id", ondelete="CASCADE"), nullable=False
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
            "realized_pl_toman", sa.Numeric(20, 4), nullable=False, server_default=sa.text("0")
        ),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")
        ),
        sa.UniqueConstraint(
            "user_id", "symbol_id", "snapshot_date", name="snapshots_user_symbol_date_idx"
        ),
    )
    op.create_index("snapshots_user_date_idx", "snapshots", ["user_id", "snapshot_date"])

    op.create_table(
        "reports",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column(
            "symbol_id", sa.Integer(), sa.ForeignKey("symbols.id", ondelete="CASCADE"), nullable=False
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
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")
        ),
    )
    op.create_index(
        "reports_user_symbol_date_idx", "reports", ["user_id", "symbol_id", "created_at"]
    )


def downgrade() -> None:
    op.drop_index("reports_user_symbol_date_idx", table_name="reports")
    op.drop_table("reports")
    op.drop_index("snapshots_user_date_idx", table_name="snapshots")
    op.drop_table("snapshots")
    op.drop_table("targets")
    op.drop_table("stock_notes")
    op.drop_index("transactions_user_symbol_date_idx", table_name="transactions")
    op.drop_table("transactions")
    op.drop_table("manual_prices")
    op.drop_table("user_settings")
    op.drop_table("symbols")
    op.drop_table("users")
