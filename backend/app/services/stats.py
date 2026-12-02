from __future__ import annotations

from datetime import datetime

from sqlalchemy.orm import Session

from ..models import Journal, Trade
from ..schemas import EquityPoint, StatsOut
from .trades import _apply_filters


def compute_stats(
    db: Session,
    *,
    account_id: int | None = None,
    symbol: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
) -> StatsOut:
    query = _apply_filters(
        db.query(Trade),
        account_id=account_id,
        symbol=symbol,
        date_from=date_from,
        date_to=date_to,
    )
    trades = query.order_by(Trade.exit_time_ny.asc()).all()

    total = len(trades)
    wins = sum(1 for t in trades if t.result == "Win")
    losses = sum(1 for t in trades if t.result == "Loss")
    break_evens = sum(1 for t in trades if t.result == "Break Even")
    net_profit = sum(t.net_profit for t in trades)
    decided = wins + losses
    win_rate = (wins / decided * 100.0) if decided else 0.0

    r_values = [t.realized_r for t in trades if t.realized_r is not None]
    average_r = (sum(r_values) / len(r_values)) if r_values else None

    gross_profit = sum(t.net_profit for t in trades if t.net_profit > 0)
    gross_loss = abs(sum(t.net_profit for t in trades if t.net_profit < 0))
    if gross_loss > 0:
        profit_factor = gross_profit / gross_loss
    else:
        profit_factor = None

    incomplete_q = _apply_filters(
        db.query(Trade).outerjoin(Journal, Journal.trade_id == Trade.id),
        account_id=account_id,
        symbol=symbol,
        date_from=date_from,
        date_to=date_to,
    ).filter((Journal.id.is_(None)) | (Journal.status != "completed"))
    incomplete = incomplete_q.count()

    equity = 0.0
    curve: list[EquityPoint] = []
    for trade in trades:
        equity += trade.net_profit
        curve.append(EquityPoint(time=trade.exit_time_ny, equity=round(equity, 2)))

    return StatsOut(
        total_trades=total,
        wins=wins,
        losses=losses,
        break_evens=break_evens,
        win_rate=round(win_rate, 2),
        net_profit=round(net_profit, 2),
        average_r=round(average_r, 3) if average_r is not None else None,
        profit_factor=round(profit_factor, 3) if profit_factor is not None else None,
        incomplete_journals=incomplete,
        equity_curve=curve,
    )
