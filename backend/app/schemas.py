from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


class TradeIngest(BaseModel):
    position_id: str
    account_number: str
    account_name: str = ""
    broker: str = ""
    symbol: str
    direction: Literal["Buy", "Sell"]
    entry_time_ny: datetime
    exit_time_ny: datetime
    result: Literal["Win", "Loss", "Break Even"]
    volume: float
    net_profit: float
    commission: float = 0.0
    swap: float = 0.0
    risk_amount: float | None = None
    realized_r: float | None = None
    raw_payload: dict[str, Any] | None = None


class AccountOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    account_number: str
    account_name: str
    broker: str


class TradeImageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    filename: str
    original_name: str
    timeframe_note: str | None = None
    url: str | None = None
    created_at: datetime


class ChecklistItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    label: str
    sort_order: int
    is_active: bool


class ChecklistItemCreate(BaseModel):
    label: str = Field(min_length=1, max_length=255)


class ChecklistItemUpdate(BaseModel):
    label: str | None = Field(default=None, min_length=1, max_length=255)
    sort_order: int | None = None
    is_active: bool | None = None


class OptionItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    category: str
    label: str
    sort_order: int
    is_active: bool


class OptionItemCreate(BaseModel):
    category: Literal[
        "entry_reason",
        "exit_reason",
        "emotion_before",
        "emotion_after",
        "entry_motivation",
        "no_trade_reason",
        "day_feeling",
    ]
    label: str = Field(min_length=1, max_length=255)


class OptionItemUpdate(BaseModel):
    label: str | None = Field(default=None, min_length=1, max_length=255)
    sort_order: int | None = None
    is_active: bool | None = None


class SettingsBundle(BaseModel):
    entry_reason: list[OptionItemOut]
    exit_reason: list[OptionItemOut]
    emotion_before: list[OptionItemOut]
    emotion_after: list[OptionItemOut]
    entry_motivation: list[OptionItemOut]
    no_trade_reason: list[OptionItemOut]
    day_feeling: list[OptionItemOut]
    checklist: list[ChecklistItemOut]


class JournalOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    trade_id: int
    status: str
    risk_free: bool | None = None
    expected_reward: float | None = None
    final_expected_reward: float | None = None
    entry_reasons: list[str] = Field(default_factory=list)
    entry_notes: str | None = None
    exit_reasons: list[str] = Field(default_factory=list)
    exit_notes: str | None = None
    emotion_before: str | None = None
    energy_level: int | None = None
    setup_confidence: int | None = None
    entry_motivation: str | None = None
    emotion_after: str | None = None
    plan_execution_quality: int | None = None
    behavioral_mistakes: list[str] = Field(default_factory=list)
    lessons_learned: str | None = None
    notes: str | None = None
    checklist_item_ids: list[int] = Field(default_factory=list)
    updated_at: datetime | None = None


class JournalUpdate(BaseModel):
    status: Literal["draft", "completed"] = "draft"
    risk_free: bool | None = None
    expected_reward: float | None = None
    final_expected_reward: float | None = None
    entry_reasons: list[str] | None = None
    entry_notes: str | None = None
    exit_reasons: list[str] | None = None
    exit_notes: str | None = None
    emotion_before: str | None = None
    energy_level: int | None = Field(default=None, ge=1, le=10)
    setup_confidence: int | None = Field(default=None, ge=1, le=10)
    entry_motivation: str | None = None
    emotion_after: str | None = None
    plan_execution_quality: int | None = Field(default=None, ge=1, le=10)
    behavioral_mistakes: list[str] | None = None
    lessons_learned: str | None = None
    notes: str | None = None
    checklist_item_ids: list[int] | None = None


class TradeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    position_id: str
    symbol: str
    direction: str
    entry_time_ny: datetime
    exit_time_ny: datetime
    result: str
    volume: float
    net_profit: float
    commission: float
    swap: float
    risk_amount: float | None = None
    realized_r: float | None = None
    account: AccountOut
    journal_status: str = "incomplete"
    journal: JournalOut | None = None
    images: list[TradeImageOut] = Field(default_factory=list)


class TradeListResponse(BaseModel):
    items: list[TradeOut]
    total: int


class EquityPoint(BaseModel):
    time: datetime
    equity: float


class StatsOut(BaseModel):
    total_trades: int
    wins: int
    losses: int
    break_evens: int
    win_rate: float
    net_profit: float
    average_r: float | None
    profit_factor: float | None
    incomplete_journals: int
    equity_curve: list[EquityPoint]


class MessageOut(BaseModel):
    message: str
    id: int | None = None
