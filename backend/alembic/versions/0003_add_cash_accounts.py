"""add cash_accounts table

Revision ID: 0003_add_cash_accounts
Revises: 0002_fix_ins_codes
Create Date: 2026-12-05 00:00:00
"""

from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0003_add_cash_accounts"
down_revision = "0002_fix_ins_codes"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "cash_accounts",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "user_id",
            sa.Integer(),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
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
        sa.UniqueConstraint("user_id", name="cash_accounts_user_id_key"),
    )


def downgrade() -> None:
    op.drop_table("cash_accounts")