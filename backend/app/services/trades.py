from __future__ import annotations

import json
from datetime import datetime

from sqlalchemy import func, or_
from sqlalchemy.orm import Session, joinedload

from ..models import Account, Journal, JournalChecklist, Trade
from ..schemas import JournalUpdate, TradeIngest


def get_or_create_account(
    db: Session,
    account_number: str,
    account_name: str = "",
    broker: str = "",
) -> Account:
    account = db.query(Account).filter(Account.account_number == account_number).first()
    if account is None:
        account = Account(
            account_number=account_number,
            account_name=account_name or account_number,
            broker=broker or "",
        )
        db.add(account)
        db.flush()
        return account

    updated = False
    if account_name and account.account_name != account_name:
        account.account_name = account_name
        updated = True
    if broker and account.broker != broker:
        account.broker = broker
        updated = True
    if updated:
        db.flush()
    return account


def upsert_trade(db: Session, payload: TradeIngest) -> Trade:
    account = get_or_create_account(
        db,
        account_number=payload.account_number,
        account_name=payload.account_name,
        broker=payload.broker,
    )
    trade = (
        db.query(Trade)
        .filter(Trade.account_id == account.id, Trade.position_id == payload.position_id)
        .first()
    )
    raw = json.dumps(payload.raw_payload, ensure_ascii=False) if payload.raw_payload else None

    if trade is None:
        trade = Trade(
            account_id=account.id,
            position_id=payload.position_id,
            symbol=payload.symbol,
            direction=payload.direction,
            entry_time_ny=payload.entry_time_ny,
            exit_time_ny=payload.exit_time_ny,
            result=payload.result,
            volume=payload.volume,
            net_profit=payload.net_profit,
            commission=payload.commission,
            swap=payload.swap,
            risk_amount=payload.risk_amount,
            realized_r=payload.realized_r,
            raw_payload=raw,
        )
        db.add(trade)
        db.flush()
        db.add(Journal(trade_id=trade.id, status="draft"))
    else:
        trade.symbol = payload.symbol
        trade.direction = payload.direction
        trade.entry_time_ny = payload.entry_time_ny
        trade.exit_time_ny = payload.exit_time_ny
        trade.result = payload.result
        trade.volume = payload.volume
        trade.net_profit = payload.net_profit
        trade.commission = payload.commission
        trade.swap = payload.swap
        trade.risk_amount = payload.risk_amount
        trade.realized_r = payload.realized_r
        if raw is not None:
            trade.raw_payload = raw
        if trade.journal is None:
            db.add(Journal(trade_id=trade.id, status="draft"))

    db.commit()
    return get_trade(db, trade.id)  # type: ignore[return-value]


def _base_trade_query(db: Session):
    return db.query(Trade).options(
        joinedload(Trade.account),
        joinedload(Trade.journal).joinedload(Journal.checklist_links),
        joinedload(Trade.images),
    )


def _apply_filters(
    query,
    *,
    account_id: int | None = None,
    symbol: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    journal_status: str | None = None,
):
    if account_id is not None:
        query = query.filter(Trade.account_id == account_id)
    if symbol:
        query = query.filter(Trade.symbol == symbol)
    if date_from is not None:
        query = query.filter(Trade.exit_time_ny >= date_from)
    if date_to is not None:
        query = query.filter(Trade.exit_time_ny <= date_to)
    if journal_status:
        query = query.outerjoin(Journal, Journal.trade_id == Trade.id)
        if journal_status == "incomplete":
            query = query.filter(or_(Journal.id.is_(None), Journal.status != "completed"))
        elif journal_status == "completed":
            query = query.filter(Journal.status == "completed")
        elif journal_status == "draft":
            query = query.filter(Journal.status == "draft")
    return query


def list_trades(
    db: Session,
    *,
    account_id: int | None = None,
    symbol: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    journal_status: str | None = None,
    limit: int = 100,
    offset: int = 0,
) -> tuple[list[Trade], int]:
    count_q = _apply_filters(
        db.query(func.count(Trade.id)),
        account_id=account_id,
        symbol=symbol,
        date_from=date_from,
        date_to=date_to,
        journal_status=journal_status,
    )
    total = count_q.scalar() or 0

    loaded = _apply_filters(
        _base_trade_query(db),
        account_id=account_id,
        symbol=symbol,
        date_from=date_from,
        date_to=date_to,
        journal_status=journal_status,
    )
    items = loaded.order_by(Trade.exit_time_ny.desc()).offset(offset).limit(limit).all()
    return items, int(total)


def get_trade(db: Session, trade_id: int) -> Trade | None:
    return _base_trade_query(db).filter(Trade.id == trade_id).first()


def update_journal(db: Session, trade_id: int, payload: JournalUpdate) -> Journal | None:
    trade = get_trade(db, trade_id)
    if trade is None:
        return None
    journal = trade.journal
    if journal is None:
        journal = Journal(trade_id=trade.id, status="draft")
        db.add(journal)
        db.flush()

    data = payload.model_dump(exclude_unset=True)
    checklist_ids = data.pop("checklist_item_ids", None)
    for key, value in data.items():
        if key in {"entry_reasons", "exit_reasons", "behavioral_mistakes"} and value is not None:
            setattr(journal, key, json.dumps(value, ensure_ascii=False))
        else:
            setattr(journal, key, value)

    if checklist_ids is not None:
        journal.checklist_links.clear()
        db.flush()
        for item_id in checklist_ids:
            journal.checklist_links.append(
                JournalChecklist(checklist_item_id=item_id, checked=True)
            )

    db.commit()
    refreshed = get_trade(db, trade_id)
    return refreshed.journal if refreshed else None


def delete_trade(db: Session, trade_id: int) -> bool:
    trade = db.query(Trade).filter(Trade.id == trade_id).first()
    if trade is None:
        return False
    db.delete(trade)
    db.commit()
    return True


def list_accounts(db: Session) -> list[Account]:
    return db.query(Account).order_by(Account.account_number).all()


def list_symbols(db: Session) -> list[str]:
    rows = db.query(Trade.symbol).distinct().order_by(Trade.symbol).all()
    return [row[0] for row in rows]
