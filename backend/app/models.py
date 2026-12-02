from __future__ import annotations

from datetime import date, datetime

from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


class Account(Base):
    __tablename__ = "accounts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    account_number: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    account_name: Mapped[str] = mapped_column(String(255), default="")
    broker: Mapped[str] = mapped_column(String(255), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())

    trades: Mapped[list[Trade]] = relationship(back_populates="account")
    daily_reviews: Mapped[list[DailyReview]] = relationship(back_populates="account")


class Trade(Base):
    __tablename__ = "trades"
    __table_args__ = (UniqueConstraint("account_id", "position_id", name="uq_account_position"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    account_id: Mapped[int] = mapped_column(ForeignKey("accounts.id"), index=True)
    position_id: Mapped[str] = mapped_column(String(64), index=True)
    symbol: Mapped[str] = mapped_column(String(64), index=True)
    direction: Mapped[str] = mapped_column(String(8))  # Buy / Sell
    entry_time_ny: Mapped[datetime] = mapped_column(DateTime, index=True)
    exit_time_ny: Mapped[datetime] = mapped_column(DateTime, index=True)
    result: Mapped[str] = mapped_column(String(16))  # Win / Loss / Break Even
    volume: Mapped[float] = mapped_column(Float, default=0.0)
    net_profit: Mapped[float] = mapped_column(Float, default=0.0)
    commission: Mapped[float] = mapped_column(Float, default=0.0)
    swap: Mapped[float] = mapped_column(Float, default=0.0)
    risk_amount: Mapped[float | None] = mapped_column(Float, nullable=True)
    realized_r: Mapped[float | None] = mapped_column(Float, nullable=True)
    raw_payload: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, server_default=func.now(), onupdate=func.now()
    )

    account: Mapped[Account] = relationship(back_populates="trades")
    journal: Mapped[Journal | None] = relationship(
        back_populates="trade", uselist=False, cascade="all, delete-orphan"
    )
    images: Mapped[list[TradeImage]] = relationship(
        back_populates="trade", cascade="all, delete-orphan"
    )


class Journal(Base):
    __tablename__ = "journals"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    trade_id: Mapped[int] = mapped_column(ForeignKey("trades.id"), unique=True, index=True)
    status: Mapped[str] = mapped_column(String(16), default="draft")  # draft | completed

    risk_free: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    expected_reward: Mapped[float | None] = mapped_column(Float, nullable=True)
    final_expected_reward: Mapped[float | None] = mapped_column(Float, nullable=True)

    entry_reasons: Mapped[str | None] = mapped_column(Text, nullable=True)  # JSON array
    entry_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    exit_reasons: Mapped[str | None] = mapped_column(Text, nullable=True)  # JSON array
    exit_notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    emotion_before: Mapped[str | None] = mapped_column(String(64), nullable=True)
    energy_level: Mapped[int | None] = mapped_column(Integer, nullable=True)
    setup_confidence: Mapped[int | None] = mapped_column(Integer, nullable=True)
    entry_motivation: Mapped[str | None] = mapped_column(String(64), nullable=True)

    emotion_after: Mapped[str | None] = mapped_column(String(64), nullable=True)
    plan_execution_quality: Mapped[int | None] = mapped_column(Integer, nullable=True)
    behavioral_mistakes: Mapped[str | None] = mapped_column(Text, nullable=True)  # JSON array
    lessons_learned: Mapped[str | None] = mapped_column(Text, nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, server_default=func.now(), onupdate=func.now()
    )

    trade: Mapped[Trade] = relationship(back_populates="journal")
    checklist_links: Mapped[list[JournalChecklist]] = relationship(
        back_populates="journal", cascade="all, delete-orphan"
    )


class ChecklistItem(Base):
    __tablename__ = "checklist_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    label: Mapped[str] = mapped_column(String(255), unique=True)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class OptionItem(Base):
    """Editable lists: entry/exit reasons and emotions."""

    __tablename__ = "option_items"
    __table_args__ = (UniqueConstraint("category", "label", name="uq_option_category_label"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    category: Mapped[str] = mapped_column(String(64), index=True)
    label: Mapped[str] = mapped_column(String(255))
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class JournalChecklist(Base):
    __tablename__ = "journal_checklist"
    __table_args__ = (UniqueConstraint("journal_id", "checklist_item_id", name="uq_journal_check"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    journal_id: Mapped[int] = mapped_column(ForeignKey("journals.id"), index=True)
    checklist_item_id: Mapped[int] = mapped_column(ForeignKey("checklist_items.id"), index=True)
    checked: Mapped[bool] = mapped_column(Boolean, default=True)

    journal: Mapped[Journal] = relationship(back_populates="checklist_links")
    item: Mapped[ChecklistItem] = relationship()


class TradeImage(Base):
    __tablename__ = "trade_images"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    trade_id: Mapped[int] = mapped_column(ForeignKey("trades.id"), index=True)
    filename: Mapped[str] = mapped_column(String(255))
    original_name: Mapped[str] = mapped_column(String(255), default="")
    timeframe_note: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())

    trade: Mapped[Trade] = relationship(back_populates="images")


class DailyReview(Base):
    __tablename__ = "daily_reviews"
    __table_args__ = (UniqueConstraint("account_id", "review_date", name="uq_account_review_date"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    account_id: Mapped[int] = mapped_column(ForeignKey("accounts.id"), index=True)
    review_date: Mapped[date] = mapped_column(Date, index=True)

    traded: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    no_trade_reasons: Mapped[str | None] = mapped_column(Text, nullable=True)  # JSON array
    no_trade_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    strategy_adherence: Mapped[str | None] = mapped_column(String(64), nullable=True)
    discipline_score: Mapped[int | None] = mapped_column(Integer, nullable=True)
    day_feeling: Mapped[str | None] = mapped_column(String(64), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, server_default=func.now(), onupdate=func.now()
    )

    account: Mapped[Account] = relationship(back_populates="daily_reviews")


class Strategy(Base):
    __tablename__ = "strategies"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(255), unique=True)
    checklist: Mapped[str | None] = mapped_column(Text, nullable=True)  # JSON array of labels
    rules_summary: Mapped[str | None] = mapped_column(Text, nullable=True)  # توضیحات
    # legacy optional fields (kept for older DBs)
    symbols: Mapped[str | None] = mapped_column(Text, nullable=True)
    timeframe: Mapped[str | None] = mapped_column(String(32), nullable=True)
    bias: Mapped[str | None] = mapped_column(String(32), nullable=True)
    status: Mapped[str] = mapped_column(String(16), default="active")  # active | archived
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, server_default=func.now(), onupdate=func.now()
    )

    cases: Mapped[list[BacktestCase]] = relationship(
        back_populates="strategy", cascade="all, delete-orphan"
    )


class BacktestCase(Base):
    __tablename__ = "backtest_cases"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    strategy_id: Mapped[int] = mapped_column(ForeignKey("strategies.id"), index=True)

    setup_time_ny: Mapped[datetime] = mapped_column(DateTime, index=True)
    weekday: Mapped[str | None] = mapped_column(String(16), nullable=True)  # derived from setup_time_ny
    symbol: Mapped[str] = mapped_column(String(64), index=True)
    direction: Mapped[str] = mapped_column(String(8))  # Buy / Sell
    entry_timeframe: Mapped[str | None] = mapped_column(String(32), nullable=True)
    session: Mapped[str | None] = mapped_column(String(64), nullable=True)

    entry_reasons: Mapped[str | None] = mapped_column(Text, nullable=True)  # JSON
    entry_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    checklist_labels: Mapped[str | None] = mapped_column(Text, nullable=True)  # JSON labels

    entry_price: Mapped[float | None] = mapped_column(Float, nullable=True)
    stop_loss: Mapped[float | None] = mapped_column(Float, nullable=True)
    take_profit: Mapped[float | None] = mapped_column(Float, nullable=True)
    expected_rr: Mapped[float | None] = mapped_column(Float, nullable=True)
    realized_r: Mapped[float | None] = mapped_column(Float, nullable=True)
    mfe_r: Mapped[float | None] = mapped_column(Float, nullable=True)  # max favorable excursion in R
    duration_minutes: Mapped[float | None] = mapped_column(Float, nullable=True)
    result: Mapped[str | None] = mapped_column(String(16), nullable=True)  # Win/Loss/BE/Invalid
    followed_rules: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    exit_reasons: Mapped[str | None] = mapped_column(Text, nullable=True)  # JSON
    exit_notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    setup_model: Mapped[str | None] = mapped_column(String(128), nullable=True)
    setup_quality: Mapped[str | None] = mapped_column(String(8), nullable=True)  # A/B/C
    filters_passed: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, server_default=func.now(), onupdate=func.now()
    )

    strategy: Mapped[Strategy] = relationship(back_populates="cases")
    images: Mapped[list[BacktestImage]] = relationship(
        back_populates="case", cascade="all, delete-orphan"
    )


class BacktestImage(Base):
    __tablename__ = "backtest_images"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    case_id: Mapped[int] = mapped_column(ForeignKey("backtest_cases.id"), index=True)
    filename: Mapped[str] = mapped_column(String(255))
    original_name: Mapped[str] = mapped_column(String(255), default="")
    timeframe_note: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())

    case: Mapped[BacktestCase] = relationship(back_populates="images")
