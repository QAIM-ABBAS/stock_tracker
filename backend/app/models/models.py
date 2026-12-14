"""SQLAlchemy 2.0 ORM models.

Mirrors ``frontend/src/db/schema.ts`` one-to-one (table names, column types, defaults,
indexes and constraints) so the FastAPI service can own the existing database.
"""

from __future__ import annotations

from datetime import datetime, timezone
from decimal import Decimal
from typing import Optional
from uuid import uuid4

from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Index,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    Uuid,
    func,
    text,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def new_uuid() -> str:
    """Primary/foreign key value: a UUID string (native UUID on PostgreSQL)."""
    return str(uuid4())


# ``as_uuid=False`` keeps ids as plain strings end to end: JSON payloads, query
# params and the React client all treat them as opaque strings, and PostgreSQL
# still stores them in its native ``uuid`` column type.
UUIDType = Uuid(as_uuid=False)


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(UUIDType, primary_key=True, default=new_uuid)
    email: Mapped[str] = mapped_column(Text, unique=True, nullable=False)
    username: Mapped[str] = mapped_column(Text, unique=True, nullable=False)
    full_name: Mapped[str] = mapped_column(Text, nullable=False)
    password_hash: Mapped[str] = mapped_column(Text, nullable=False)
    balance: Mapped[Decimal] = mapped_column(
        Numeric(20, 4), nullable=False, default=Decimal("0"), server_default=text("0")
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now()
    )


class UserSettings(Base):
    __tablename__ = "user_settings"

    id: Mapped[str] = mapped_column(UUIDType, primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        UUIDType, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True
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

    id: Mapped[str] = mapped_column(UUIDType, primary_key=True, default=new_uuid)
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


class Broker(Base):
    __tablename__ = "brokers"
    __table_args__ = (
        Index("brokers_user_id_idx", "user_id"),
    )

    id: Mapped[str] = mapped_column(UUIDType, primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        UUIDType, ForeignKey("users.id", ondelete="CASCADE"), nullable=False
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

    id: Mapped[str] = mapped_column(UUIDType, primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        UUIDType, ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    symbol_id: Mapped[str] = mapped_column(
        UUIDType, ForeignKey("symbols.id", ondelete="CASCADE"), nullable=False
    )
    broker_id: Mapped[str] = mapped_column(
        UUIDType, ForeignKey("brokers.id", ondelete="RESTRICT"), nullable=False
    )
    broker: Mapped["Broker"] = relationship(foreign_keys=[broker_id])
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


class SymbolDailyPrice(Base):
    """Daily close of one instrument, cached so charts work without TSETMC.

    One row per trading day. Populated on demand from the TSETMC daily closing
    list (``ClosingPrice/GetClosingPriceDailyList``) and reused for every range
    the user asks for, so 5,000 catalog symbols cost nothing until opened.
    """

    __tablename__ = "symbol_daily_prices"
    __table_args__ = (
        UniqueConstraint(
            "symbol_id", "price_date", name="symbol_daily_prices_symbol_date_idx"
        ),
    )

    id: Mapped[str] = mapped_column(UUIDType, primary_key=True, default=new_uuid)
    symbol_id: Mapped[str] = mapped_column(
        UUIDType, ForeignKey("symbols.id", ondelete="CASCADE"), nullable=False
    )
    price_date: Mapped[str] = mapped_column(String(10), nullable=False)
    close_price_toman: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False)
    volume: Mapped[Decimal] = mapped_column(
        Numeric(20, 0), nullable=False, default=Decimal("0"), server_default=text("0")
    )
    source: Mapped[str] = mapped_column(
        Text, nullable=False, default="tsetmc_daily", server_default=text("'tsetmc_daily'")
    )
    created_at: Mapped[datetime] = mapped_column(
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

    id: Mapped[str] = mapped_column(UUIDType, primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        UUIDType, ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    symbol_id: Mapped[str] = mapped_column(
        UUIDType, ForeignKey("symbols.id", ondelete="CASCADE"), nullable=False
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
