"""convert every primary/foreign key from integer to uuid

Revision ID: 0007_uuid_ids
Revises: 0006_user_balance
Create Date: 2026-12-15 00:00:00

All surrogate keys (``users``, ``symbols``, ``user_settings``, ``brokers``,
``transactions``, ``snapshots``) and every column referencing them become
PostgreSQL ``uuid`` values. Existing rows are preserved: each table's old
integer id is kept as ``id_old`` while a fresh ``gen_random_uuid()`` is assigned,
foreign keys are remapped through those old ids, and the old columns are then
dropped and the constraints/indexes recreated with their original names.
"""

from __future__ import annotations

from alembic import op

revision = "0007_uuid_ids"
down_revision = "0006_user_balance"
branch_labels = None
depends_on = None

TABLES = ("users", "symbols", "user_settings", "brokers", "transactions", "snapshots")

# (child table, foreign key column, parent table)
FOREIGN_KEYS = (
    ("user_settings", "user_id", "users", "CASCADE"),
    ("brokers", "user_id", "users", "CASCADE"),
    ("transactions", "user_id", "users", "CASCADE"),
    ("transactions", "symbol_id", "symbols", "CASCADE"),
    ("transactions", "broker_id", "brokers", "RESTRICT"),
    ("snapshots", "user_id", "users", "CASCADE"),
    ("snapshots", "symbol_id", "symbols", "CASCADE"),
)

INDEXES = (
    ("brokers_user_id_idx", "brokers", "user_id"),
    ("transactions_broker_id_idx", "transactions", "broker_id"),
)


def _fk_name(table: str, column: str) -> str:
    return f"{table}_{column}_fkey"


def _drop_shared_constraints() -> None:
    for table, column, _parent, _ondelete in FOREIGN_KEYS:
        op.execute(f"ALTER TABLE {table} DROP CONSTRAINT {_fk_name(table, column)}")
    op.execute("ALTER TABLE user_settings DROP CONSTRAINT user_settings_user_id_key")
    op.execute("ALTER TABLE snapshots DROP CONSTRAINT snapshots_user_symbol_date_idx")
    op.execute("DROP INDEX brokers_user_id_idx")
    op.execute("DROP INDEX transactions_broker_id_idx")
    op.execute("DROP INDEX transactions_user_symbol_date_idx")
    op.execute("DROP INDEX snapshots_user_date_idx")


def _create_shared_constraints() -> None:
    for table in TABLES:
        op.execute(f"ALTER TABLE {table} ADD CONSTRAINT {table}_pkey PRIMARY KEY (id)")
    op.execute(
        "ALTER TABLE user_settings ADD CONSTRAINT user_settings_user_id_key UNIQUE (user_id)"
    )
    op.execute(
        "ALTER TABLE snapshots ADD CONSTRAINT snapshots_user_symbol_date_idx "
        "UNIQUE (user_id, symbol_id, snapshot_date)"
    )
    for table, column, parent, ondelete in FOREIGN_KEYS:
        op.execute(
            f"ALTER TABLE {table} ADD CONSTRAINT {_fk_name(table, column)} "
            f"FOREIGN KEY ({column}) REFERENCES {parent}(id) ON DELETE {ondelete}"
        )
    op.execute("CREATE INDEX brokers_user_id_idx ON brokers (user_id)")
    op.execute("CREATE INDEX transactions_broker_id_idx ON transactions (broker_id)")
    op.execute(
        "CREATE INDEX transactions_user_symbol_date_idx "
        "ON transactions (user_id, symbol_id, date)"
    )
    op.execute("CREATE INDEX snapshots_user_date_idx ON snapshots (user_id, snapshot_date)")


def upgrade() -> None:
    _drop_shared_constraints()

    # Keep the old integer ids around to remap foreign keys, and give every row
    # a fresh UUID primary key.
    for table in TABLES:
        op.execute(f"ALTER TABLE {table} RENAME COLUMN id TO id_old")
        op.execute(
            f"ALTER TABLE {table} ADD COLUMN id uuid NOT NULL DEFAULT gen_random_uuid()"
        )
        op.execute(f"ALTER TABLE {table} ALTER COLUMN id DROP DEFAULT")

    # Remap every foreign key through the parent's old integer id.
    for table, column, parent, _ondelete in FOREIGN_KEYS:
        op.execute(f"ALTER TABLE {table} ADD COLUMN new_{column} uuid")
        op.execute(
            f"UPDATE {table} AS child SET new_{column} = parent.id "
            f"FROM {parent} AS parent WHERE parent.id_old = child.{column}"
        )
        op.execute(f"ALTER TABLE {table} ALTER COLUMN new_{column} SET NOT NULL")
        op.execute(f"ALTER TABLE {table} DROP COLUMN {column}")
        op.execute(f"ALTER TABLE {table} RENAME COLUMN new_{column} TO {column}")

    for table in TABLES:
        op.execute(f"ALTER TABLE {table} DROP COLUMN id_old")

    _create_shared_constraints()


def downgrade() -> None:
    _drop_shared_constraints()

    # Assign fresh sequential integers to every row, keeping the UUIDs around to
    # remap the foreign keys back.
    for table in TABLES:
        op.execute(f"ALTER TABLE {table} ADD COLUMN id_int serial")

    for table, column, parent, _ondelete in FOREIGN_KEYS:
        op.execute(f"ALTER TABLE {table} ADD COLUMN {column}_int integer")
        op.execute(
            f"UPDATE {table} AS child SET {column}_int = parent.id_int "
            f"FROM {parent} AS parent WHERE parent.id = child.{column}"
        )
        op.execute(f"ALTER TABLE {table} ALTER COLUMN {column}_int SET NOT NULL")
        op.execute(f"ALTER TABLE {table} DROP COLUMN {column}")
        op.execute(f"ALTER TABLE {table} RENAME COLUMN {column}_int TO {column}")

    for table in TABLES:
        op.execute(f"ALTER TABLE {table} DROP COLUMN id")
        op.execute(f"ALTER TABLE {table} RENAME COLUMN id_int TO id")

    _create_shared_constraints()
