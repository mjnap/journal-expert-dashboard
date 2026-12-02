from __future__ import annotations

import csv
import io
from datetime import datetime

from openpyxl import Workbook
from sqlalchemy.orm import Session, joinedload

from ..models import Trade
from .trades import _apply_filters


def _rows(
    db: Session,
    *,
    account_id: int | None = None,
    symbol: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
) -> list[dict]:
    query = _apply_filters(
        db.query(Trade).options(
            joinedload(Trade.account),
            joinedload(Trade.journal),
        ),
        account_id=account_id,
        symbol=symbol,
        date_from=date_from,
        date_to=date_to,
    ).order_by(Trade.exit_time_ny.desc())
    trades = query.all()
    rows: list[dict] = []
    for t in trades:
        j = t.journal
        rows.append(
            {
                "id": t.id,
                "position_id": t.position_id,
                "account_number": t.account.account_number,
                "account_name": t.account.account_name,
                "broker": t.account.broker,
                "symbol": t.symbol,
                "direction": t.direction,
                "entry_time_ny": t.entry_time_ny.isoformat(),
                "exit_time_ny": t.exit_time_ny.isoformat(),
                "result": t.result,
                "volume": t.volume,
                "net_profit": t.net_profit,
                "commission": t.commission,
                "swap": t.swap,
                "risk_amount": t.risk_amount,
                "realized_r": t.realized_r,
                "journal_status": j.status if j else "incomplete",
                "risk_free": j.risk_free if j else None,
                "expected_reward": j.expected_reward if j else None,
                "final_expected_reward": j.final_expected_reward if j else None,
                "entry_reasons": j.entry_reasons if j else None,
                "exit_reasons": j.exit_reasons if j else None,
                "emotion_before": j.emotion_before if j else None,
                "emotion_after": j.emotion_after if j else None,
                "lessons_learned": j.lessons_learned if j else None,
                "notes": j.notes if j else None,
            }
        )
    return rows


HEADERS = [
    "id",
    "position_id",
    "account_number",
    "account_name",
    "broker",
    "symbol",
    "direction",
    "entry_time_ny",
    "exit_time_ny",
    "result",
    "volume",
    "net_profit",
    "commission",
    "swap",
    "risk_amount",
    "realized_r",
    "journal_status",
    "risk_free",
    "expected_reward",
    "final_expected_reward",
    "entry_reasons",
    "exit_reasons",
    "emotion_before",
    "emotion_after",
    "lessons_learned",
    "notes",
]


def export_csv(
    db: Session,
    *,
    account_id: int | None = None,
    symbol: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
) -> bytes:
    rows = _rows(
        db,
        account_id=account_id,
        symbol=symbol,
        date_from=date_from,
        date_to=date_to,
    )
    buffer = io.StringIO()
    writer = csv.DictWriter(buffer, fieldnames=HEADERS, extrasaction="ignore")
    writer.writeheader()
    for row in rows:
        writer.writerow(row)
    return buffer.getvalue().encode("utf-8-sig")


def export_xlsx(
    db: Session,
    *,
    account_id: int | None = None,
    symbol: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
) -> bytes:
    rows = _rows(
        db,
        account_id=account_id,
        symbol=symbol,
        date_from=date_from,
        date_to=date_to,
    )
    wb = Workbook()
    ws = wb.active
    ws.title = "Trades"
    ws.append(HEADERS)
    for row in rows:
        ws.append([row.get(h) for h in HEADERS])
    out = io.BytesIO()
    wb.save(out)
    return out.getvalue()
