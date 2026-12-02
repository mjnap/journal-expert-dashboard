from __future__ import annotations

import calendar
import json
from datetime import date, datetime, time, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session, joinedload

from ..database import get_db
from ..models import Account, DailyReview, Trade

router = APIRouter(prefix="/api", tags=["daily-review"])

STRATEGY_VALUES = {
    "full",
    "mostly",
    "mixed",
    "off",
}


class DailyReviewOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int | None = None
    account_id: int
    review_date: date
    traded: bool | None = None
    no_trade_reasons: list[str] = Field(default_factory=list)
    no_trade_notes: str | None = None
    strategy_adherence: str | None = None
    discipline_score: int | None = None
    day_feeling: str | None = None
    notes: str | None = None
    updated_at: datetime | None = None


class DailyReviewUpdate(BaseModel):
    traded: bool | None = None
    no_trade_reasons: list[str] | None = None
    no_trade_notes: str | None = None
    strategy_adherence: str | None = None
    discipline_score: int | None = Field(default=None, ge=1, le=10)
    day_feeling: str | None = None
    notes: str | None = None


class IncompleteTradeOut(BaseModel):
    id: int
    symbol: str
    direction: str
    net_profit: float
    journal_status: str
    exit_time_ny: datetime


class DayStatsOut(BaseModel):
    trade_count: int
    wins: int
    losses: int
    break_evens: int
    net_profit: float
    completed_journals: int
    incomplete_journals: int
    journal_status: str  # all_done | has_incomplete | no_trades
    incomplete_trades: list[IncompleteTradeOut]


class DailyReviewResponse(BaseModel):
    review: DailyReviewOut
    stats: DayStatsOut


class CalendarDayOut(BaseModel):
    date: date
    trade_count: int
    incomplete_journals: int
    has_review: bool
    traded: bool | None = None
    strategy_adherence: str | None = None
    discipline_score: int | None = None
    # empty | rest | professional | weak | incomplete | pending
    quality: str


class MonthCalendarOut(BaseModel):
    year: int
    month: int
    days: list[CalendarDayOut]
    summary: dict[str, int]


def _parse_list(value: str | None) -> list[str]:
    if not value:
        return []
    try:
        data = json.loads(value)
        if isinstance(data, list):
            return [str(x) for x in data]
    except json.JSONDecodeError:
        pass
    return []


def _review_to_out(review: DailyReview | None, account_id: int, review_date: date) -> DailyReviewOut:
    if review is None:
        return DailyReviewOut(account_id=account_id, review_date=review_date)
    return DailyReviewOut(
        id=review.id,
        account_id=review.account_id,
        review_date=review.review_date,
        traded=review.traded,
        no_trade_reasons=_parse_list(review.no_trade_reasons),
        no_trade_notes=review.no_trade_notes,
        strategy_adherence=review.strategy_adherence,
        discipline_score=review.discipline_score,
        day_feeling=review.day_feeling,
        notes=review.notes,
        updated_at=review.updated_at,
    )


def _day_bounds(review_date: date) -> tuple[datetime, datetime]:
    start = datetime.combine(review_date, time.min)
    end = datetime.combine(review_date, time.max)
    return start, end


def _compute_stats(db: Session, account_id: int, review_date: date) -> DayStatsOut:
    start, end = _day_bounds(review_date)
    trades = (
        db.query(Trade)
        .options(joinedload(Trade.journal))
        .filter(
            Trade.account_id == account_id,
            Trade.exit_time_ny >= start,
            Trade.exit_time_ny <= end,
        )
        .order_by(Trade.exit_time_ny.asc())
        .all()
    )
    wins = sum(1 for t in trades if t.result == "Win")
    losses = sum(1 for t in trades if t.result == "Loss")
    break_evens = sum(1 for t in trades if t.result == "Break Even")
    net = sum(t.net_profit for t in trades)
    completed = sum(1 for t in trades if t.journal and t.journal.status == "completed")
    incomplete_trades: list[IncompleteTradeOut] = []
    for t in trades:
        status = t.journal.status if t.journal else "incomplete"
        if status != "completed":
            incomplete_trades.append(
                IncompleteTradeOut(
                    id=t.id,
                    symbol=t.symbol,
                    direction=t.direction,
                    net_profit=t.net_profit,
                    journal_status=status if t.journal else "incomplete",
                    exit_time_ny=t.exit_time_ny,
                )
            )
    incomplete = len(incomplete_trades)
    if not trades:
        journal_status = "no_trades"
    elif incomplete == 0:
        journal_status = "all_done"
    else:
        journal_status = "has_incomplete"

    return DayStatsOut(
        trade_count=len(trades),
        wins=wins,
        losses=losses,
        break_evens=break_evens,
        net_profit=round(net, 2),
        completed_journals=completed,
        incomplete_journals=incomplete,
        journal_status=journal_status,
        incomplete_trades=incomplete_trades,
    )


def _day_quality(
    *,
    trade_count: int,
    incomplete: int,
    review: DailyReview | None,
) -> str:
    """Classify a day for calendar glance view."""
    has_review = review is not None and (
        review.traded is not None
        or review.discipline_score is not None
        or bool(review.notes)
        or bool(review.day_feeling)
        or bool(review.strategy_adherence)
        or bool(_parse_list(review.no_trade_reasons))
    )

    if trade_count == 0 and not has_review:
        return "empty"

    if trade_count > 0 and incomplete > 0:
        return "incomplete"

    if trade_count == 0 and has_review:
        # Conscious no-trade day
        if review and review.traded is False:
            score = review.discipline_score
            if score is None or score >= 6:
                return "rest"
            return "weak"
        return "pending"

    # Has trades, all journals done
    if not has_review:
        return "pending"

    assert review is not None
    adherence = review.strategy_adherence
    score = review.discipline_score
    good_strategy = adherence in {"full", "mostly"}
    good_score = score is not None and score >= 7

    if good_strategy and good_score:
        return "professional"
    if adherence == "off" or (score is not None and score <= 4):
        return "weak"
    if adherence == "mixed" or (score is not None and score < 7):
        return "weak"
    # review exists but incomplete answers
    return "pending"


@router.get("/daily-review/calendar", response_model=MonthCalendarOut)
def get_month_calendar(
    year: int = Query(..., ge=2000, le=2100),
    month: int = Query(..., ge=1, le=12),
    account_id: int = Query(...),
    db: Session = Depends(get_db),
) -> MonthCalendarOut:
    account = db.query(Account).filter(Account.id == account_id).first()
    if account is None:
        raise HTTPException(status_code=404, detail="حساب پیدا نشد")

    first = date(year, month, 1)
    last_day = calendar.monthrange(year, month)[1]
    last = date(year, month, last_day)
    start_dt = datetime.combine(first, time.min)
    end_dt = datetime.combine(last, time.max)

    trades = (
        db.query(Trade)
        .options(joinedload(Trade.journal))
        .filter(
            Trade.account_id == account_id,
            Trade.exit_time_ny >= start_dt,
            Trade.exit_time_ny <= end_dt,
        )
        .all()
    )
    reviews = (
        db.query(DailyReview)
        .filter(
            DailyReview.account_id == account_id,
            DailyReview.review_date >= first,
            DailyReview.review_date <= last,
        )
        .all()
    )
    reviews_by_day = {r.review_date: r for r in reviews}

    trades_by_day: dict[date, list[Trade]] = {}
    for t in trades:
        d = t.exit_time_ny.date()
        trades_by_day.setdefault(d, []).append(t)

    days: list[CalendarDayOut] = []
    summary = {
        "professional": 0,
        "weak": 0,
        "incomplete": 0,
        "rest": 0,
        "pending": 0,
        "empty": 0,
    }

    cursor = first
    while cursor <= last:
        day_trades = trades_by_day.get(cursor, [])
        incomplete = sum(
            1
            for t in day_trades
            if not t.journal or t.journal.status != "completed"
        )
        review = reviews_by_day.get(cursor)
        quality = _day_quality(
            trade_count=len(day_trades),
            incomplete=incomplete,
            review=review,
        )
        summary[quality] = summary.get(quality, 0) + 1
        days.append(
            CalendarDayOut(
                date=cursor,
                trade_count=len(day_trades),
                incomplete_journals=incomplete,
                has_review=review is not None,
                traded=review.traded if review else None,
                strategy_adherence=review.strategy_adherence if review else None,
                discipline_score=review.discipline_score if review else None,
                quality=quality,
            )
        )
        cursor += timedelta(days=1)

    return MonthCalendarOut(year=year, month=month, days=days, summary=summary)


@router.get("/daily-review", response_model=DailyReviewResponse)
def get_daily_review(
    review_date: date = Query(...),
    account_id: int = Query(...),
    db: Session = Depends(get_db),
) -> DailyReviewResponse:
    account = db.query(Account).filter(Account.id == account_id).first()
    if account is None:
        raise HTTPException(status_code=404, detail="حساب پیدا نشد")

    review = (
        db.query(DailyReview)
        .filter(DailyReview.account_id == account_id, DailyReview.review_date == review_date)
        .first()
    )
    return DailyReviewResponse(
        review=_review_to_out(review, account_id, review_date),
        stats=_compute_stats(db, account_id, review_date),
    )


@router.put("/daily-review", response_model=DailyReviewResponse)
def upsert_daily_review(
    payload: DailyReviewUpdate,
    review_date: date = Query(...),
    account_id: int = Query(...),
    db: Session = Depends(get_db),
) -> DailyReviewResponse:
    account = db.query(Account).filter(Account.id == account_id).first()
    if account is None:
        raise HTTPException(status_code=404, detail="حساب پیدا نشد")

    if payload.strategy_adherence is not None and payload.strategy_adherence not in STRATEGY_VALUES:
        raise HTTPException(status_code=400, detail="مقدار پایبندی به استراتژی نامعتبر است")

    review = (
        db.query(DailyReview)
        .filter(DailyReview.account_id == account_id, DailyReview.review_date == review_date)
        .first()
    )
    if review is None:
        review = DailyReview(account_id=account_id, review_date=review_date)
        db.add(review)

    data = payload.model_dump(exclude_unset=True)
    if "no_trade_reasons" in data:
        reasons = data.pop("no_trade_reasons")
        review.no_trade_reasons = json.dumps(reasons or [], ensure_ascii=False)
    for key, value in data.items():
        setattr(review, key, value)

    # If marked as traded, clear no-trade fields for cleanliness
    if review.traded is True:
        review.no_trade_reasons = json.dumps([], ensure_ascii=False)
        review.no_trade_notes = None
    # If not traded, clear strategy adherence
    if review.traded is False:
        review.strategy_adherence = None

    db.commit()
    db.refresh(review)
    return DailyReviewResponse(
        review=_review_to_out(review, account_id, review_date),
        stats=_compute_stats(db, account_id, review_date),
    )
