"""SQLAlchemy 2.0 ORM models.

Mirrors ``frontend/src/db/schema.ts`` one-to-one (table names, column types, defaults,
indexes and constraints) so the FastAPI service can own the existing database.
"""

from __future__ import annotations

from datetime import datetime, timezone
from decimal import Decimal
from typing import Optional

from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    JSON,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

# JSONB on PostgreSQL, plain JSON everywhere else (used by the SQLite test harness).
JsonType = JSON().with_variant(JSONB(), "postgresql")


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    email: Mapped[str] = mapped_column(Text, unique=True, nullable=False)
    username: Mapped[str] = mapped_column(Text, unique=True, nullable=False)
    full_name: Mapped[str] = mapped_column(Text, nullable=False)
    password_hash: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now()
    )


class UserSettings(Base):
    __tablename__ = "user_settings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True
    )
    buy_fee_pct: Mapped[Decimal] = mapped_column(
        Numeric(10, 6), nullable=False, default=Decimal("0.003712"),
        server_default=text("0.003712"),
    )
    sell_fee_pct: Mapped[Decimal] = mapped_column(
        Numeric(10, 6), nullable=False, default=Decimal("0.003800"),
        server_default=text("0.003800"),
    )
    sell_tax_pct: Mapped[Decimal] = mapped_column(
        Numeric(10, 6), nullable=False, default=Decimal("0.005000"),
        server_default=text("0.005000"),
    )
    show_with_fees: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    language: Mapped[str] = mapped_column(
        Text, nullable=False, default="fa", server_default=text("'fa'")
    )
    theme: Mapped[str] = mapped_column(
        Text, nullable=False, default="dark", server_default=text("'dark'")
    )
    market_days: Mapped[str] = mapped_column(
        Text, nullable=False, default="6,0,1,2,3", server_default=text("'6,0,1,2,3'")
    )
    market_open_time: Mapped[str] = mapped_column(
        Text, nullable=False, default="09:00", server_default=text("'09:00'")
    )
    market_close_time: Mapped[str] = mapped_column(
        Text, nullable=False, default="12:30", server_default=text("'12:30'")
    )
    snapshot_time: Mapped[str] = mapped_column(
        Text, nullable=False, default="13:00", server_default=text("'13:00'")
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now()
    )


class Symbol(Base):
    __tablename__ = "symbols"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    ticker: Mapped[str] = mapped_column(Text, unique=True, nullable=False)
    name_fa: Mapped[str] = mapped_column(Text, nullable=False)
    name_en: Mapped[str] = mapped_column(Text, nullable=False)
    tsetmc_ins_code: Mapped[str] = mapped_column(Text, nullable=False)
    sector_fa: Mapped[str] = mapped_column(Text, nullable=False)
    sector_en: Mapped[str] = mapped_column(Text, nullable=False)
    last_trade_price_toman: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False)
    close_price_toman: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False)
    prev_close_toman: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False)
    daily_change_pct: Mapped[Decimal] = mapped_column(
        Numeric(10, 4), nullable=False, default=Decimal("0"), server_default=text("0")
    )
    volume: Mapped[Decimal] = mapped_column(
        Numeric(20, 0), nullable=False, default=Decimal("0"), server_default=text("0")
    )
    trade_value_toman: Mapped[Decimal] = mapped_column(
        Numeric(22, 2), nullable=False, default=Decimal("0"), server_default=text("0")
    )
    high_toman: Mapped[Decimal] = mapped_column(
        Numeric(18, 4), nullable=False, default=Decimal("0"), server_default=text("0")
    )
    low_toman: Mapped[Decimal] = mapped_column(
        Numeric(18, 4), nullable=False, default=Decimal("0"), server_default=text("0")
    )
    price_source: Mapped[str] = mapped_column(
        Text, nullable=False, default="tsetmc_session", server_default=text("'tsetmc_session'")
    )
    price_updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now()
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now()
    )


class ManualPrice(Base):
    __tablename__ = "manual_prices"
    __table_args__ = (
        UniqueConstraint("user_id", "symbol_id", name="manual_prices_user_symbol_idx"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    symbol_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("symbols.id", ondelete="CASCADE"), nullable=False
    )
    manual_price_toman: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False)
    is_active: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default=text("true")
    )
    note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now()
    )


class Broker(Base):
    __tablename__ = "brokers"
    __table_args__ = (
        Index("brokers_user_id_idx", "user_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    name: Mapped[str] = mapped_column(Text, nullable=False)
    buy_fee_pct: Mapped[Decimal] = mapped_column(
        Numeric(10, 6), nullable=False, default=Decimal("0.003712"),
        server_default=text("0.003712"),
    )
    sell_fee_pct: Mapped[Decimal] = mapped_column(
        Numeric(10, 6), nullable=False, default=Decimal("0.003800"),
        server_default=text("0.003800"),
    )
    sell_tax_pct: Mapped[Decimal] = mapped_column(
        Numeric(10, 6), nullable=False, default=Decimal("0.005000"),
        server_default=text("0.005000"),
    )
    is_default: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now()
    )


class Transaction(Base):
    __tablename__ = "transactions"
    __table_args__ = (
        Index("transactions_user_symbol_date_idx", "user_id", "symbol_id", "date"),
        Index("transactions_broker_id_idx", "broker_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    symbol_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("symbols.id", ondelete="CASCADE"), nullable=False
    )
    broker_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("brokers.id", ondelete="SET NULL"), nullable=True
    )
    broker: Mapped[Optional["Broker"]] = relationship(foreign_keys=[broker_id])
    type: Mapped[str] = mapped_column(String(16), nullable=False)
    price_toman: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False)
    shares: Mapped[Decimal] = mapped_column(Numeric(18, 0), nullable=False)
    invested_amount_input_toman: Mapped[Optional[Decimal]] = mapped_column(
        Numeric(20, 4), nullable=True
    )
    leftover_cash_toman: Mapped[Decimal] = mapped_column(
        Numeric(18, 4), nullable=False, default=Decimal("0"), server_default=text("0")
    )
    date: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now()
    )


class StockNote(Base):
    __tablename__ = "stock_notes"
    __table_args__ = (
        UniqueConstraint("user_id", "symbol_id", name="stock_notes_user_symbol_idx"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    symbol_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("symbols.id", ondelete="CASCADE"), nullable=False
    )
    note: Mapped[str] = mapped_column(
        Text, nullable=False, default="", server_default=text("''")
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now()
    )


class CashAccount(Base):
    """User's total available cash budget for buying stocks (not yet invested)."""

    __tablename__ = "cash_accounts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True
    )
    balance_toman: Mapped[Decimal] = mapped_column(
        Numeric(20, 4), nullable=False, default=Decimal("0"), server_default=text("0")
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now()
    )


class Target(Base):
    __tablename__ = "targets"
    __table_args__ = (
        UniqueConstraint("user_id", "symbol_id", name="targets_user_symbol_idx"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    symbol_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("symbols.id", ondelete="CASCADE"), nullable=False
    )
    target_price_toman: Mapped[Optional[Decimal]] = mapped_column(Numeric(18, 4), nullable=True)
    stop_price_toman: Mapped[Optional[Decimal]] = mapped_column(Numeric(18, 4), nullable=True)
    horizon_months: Mapped[Optional[int]] = mapped_column(Integer, default=3)
    horizon_end: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    rationale: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now()
    )


class Snapshot(Base):
    __tablename__ = "snapshots"
    __table_args__ = (
        UniqueConstraint(
            "user_id", "symbol_id", "snapshot_date", name="snapshots_user_symbol_date_idx"
        ),
        Index("snapshots_user_date_idx", "user_id", "snapshot_date"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    symbol_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("symbols.id", ondelete="CASCADE"), nullable=False
    )
    snapshot_date: Mapped[str] = mapped_column(String(16), nullable=False)
    shares: Mapped[Decimal] = mapped_column(Numeric(18, 0), nullable=False)
    avg_cost_toman: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False)
    total_cost_toman: Mapped[Decimal] = mapped_column(Numeric(20, 4), nullable=False)
    price_toman: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False)
    current_value_toman: Mapped[Decimal] = mapped_column(Numeric(20, 4), nullable=False)
    unrealized_pl_toman: Mapped[Decimal] = mapped_column(Numeric(20, 4), nullable=False)
    unrealized_pl_pct: Mapped[Decimal] = mapped_column(Numeric(10, 4), nullable=False)
    realized_pl_toman: Mapped[Decimal] = mapped_column(
        Numeric(20, 4), nullable=False, default=Decimal("0"), server_default=text("0")
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now()
    )


class Report(Base):
    __tablename__ = "reports"
    __table_args__ = (
        Index("reports_user_symbol_date_idx", "user_id", "symbol_id", "created_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    symbol_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("symbols.id", ondelete="CASCADE"), nullable=False
    )
    provider: Mapped[str] = mapped_column(
        Text, nullable=False, default="claude-3-5-sonnet",
        server_default=text("'claude-3-5-sonnet'"),
    )
    report_data: Mapped[dict] = mapped_column(JsonType, nullable=False)
    report_markdown: Mapped[str] = mapped_column(Text, nullable=False)
    data_timestamp: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now()
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now()
    )
