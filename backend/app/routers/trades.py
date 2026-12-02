from __future__ import annotations

from datetime import datetime
from pathlib import Path
from uuid import uuid4

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import Response
from sqlalchemy.orm import Session

from ..config import get_settings
from ..database import get_db
from ..models import ChecklistItem, TradeImage
from ..schemas import (
    AccountOut,
    ChecklistItemOut,
    JournalOut,
    JournalUpdate,
    MessageOut,
    StatsOut,
    TradeIngest,
    TradeListResponse,
    TradeOut,
)
from ..services import export as export_service
from ..services import stats as stats_service
from ..services import trades as trade_service
from ..services.serializers import journal_to_out, trade_to_out

router = APIRouter(prefix="/api", tags=["api"])


@router.post("/trades", response_model=TradeOut)
def ingest_trade(payload: TradeIngest, db: Session = Depends(get_db)) -> TradeOut:
    trade = trade_service.upsert_trade(db, payload)
    return trade_to_out(trade)


@router.get("/trades", response_model=TradeListResponse)
def get_trades(
    account_id: int | None = None,
    symbol: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    journal_status: str | None = None,
    limit: int = Query(default=100, ge=1, le=1000),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
) -> TradeListResponse:
    items, total = trade_service.list_trades(
        db,
        account_id=account_id,
        symbol=symbol,
        date_from=date_from,
        date_to=date_to,
        journal_status=journal_status,
        limit=limit,
        offset=offset,
    )
    return TradeListResponse(items=[trade_to_out(t, include_journal=False) for t in items], total=total)


@router.get("/trades/{trade_id}", response_model=TradeOut)
def get_trade(trade_id: int, db: Session = Depends(get_db)) -> TradeOut:
    trade = trade_service.get_trade(db, trade_id)
    if trade is None:
        raise HTTPException(status_code=404, detail="معامله پیدا نشد")
    return trade_to_out(trade)


@router.delete("/trades/{trade_id}", response_model=MessageOut)
def remove_trade(trade_id: int, db: Session = Depends(get_db)) -> MessageOut:
    ok = trade_service.delete_trade(db, trade_id)
    if not ok:
        raise HTTPException(status_code=404, detail="معامله پیدا نشد")
    return MessageOut(message="حذف شد", id=trade_id)


@router.get("/trades/{trade_id}/journal", response_model=JournalOut)
def get_journal(trade_id: int, db: Session = Depends(get_db)) -> JournalOut:
    trade = trade_service.get_trade(db, trade_id)
    if trade is None:
        raise HTTPException(status_code=404, detail="معامله پیدا نشد")
    out = journal_to_out(trade.journal)
    if out is None:
        raise HTTPException(status_code=404, detail="ژورنال پیدا نشد")
    return out


@router.patch("/trades/{trade_id}/journal", response_model=JournalOut)
def patch_journal(
    trade_id: int,
    payload: JournalUpdate,
    db: Session = Depends(get_db),
) -> JournalOut:
    journal = trade_service.update_journal(db, trade_id, payload)
    if journal is None:
        raise HTTPException(status_code=404, detail="معامله پیدا نشد")
    out = journal_to_out(journal)
    assert out is not None
    return out


@router.post("/trades/{trade_id}/images")
async def upload_image(
    trade_id: int,
    file: UploadFile = File(...),
    timeframe_note: str | None = Form(default=None),
    db: Session = Depends(get_db),
):
    trade = trade_service.get_trade(db, trade_id)
    if trade is None:
        raise HTTPException(status_code=404, detail="معامله پیدا نشد")

    settings = get_settings()
    upload_dir = Path(settings.uploads_dir) / "trades"
    upload_dir.mkdir(parents=True, exist_ok=True)

    suffix = Path(file.filename or "image.png").suffix or ".png"
    filename = f"{trade_id}_{uuid4().hex}{suffix}"
    dest = upload_dir / filename
    content = await file.read()
    dest.write_bytes(content)

    image = TradeImage(
        trade_id=trade_id,
        filename=filename,
        original_name=file.filename or filename,
        timeframe_note=timeframe_note,
    )
    db.add(image)
    db.commit()
    db.refresh(image)
    return {
        "id": image.id,
        "filename": image.filename,
        "original_name": image.original_name,
        "timeframe_note": image.timeframe_note,
        "url": f"/uploads/trades/{image.filename}",
        "created_at": image.created_at,
    }


@router.delete("/trades/{trade_id}/images/{image_id}", response_model=MessageOut)
def delete_image(trade_id: int, image_id: int, db: Session = Depends(get_db)) -> MessageOut:
    image = (
        db.query(TradeImage)
        .filter(TradeImage.id == image_id, TradeImage.trade_id == trade_id)
        .first()
    )
    if image is None:
        raise HTTPException(status_code=404, detail="تصویر پیدا نشد")
    settings = get_settings()
    path = Path(settings.uploads_dir) / "trades" / image.filename
    if path.exists():
        path.unlink()
    db.delete(image)
    db.commit()
    return MessageOut(message="تصویر حذف شد", id=image_id)


@router.get("/stats", response_model=StatsOut)
def get_stats(
    account_id: int | None = None,
    symbol: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    db: Session = Depends(get_db),
) -> StatsOut:
    return stats_service.compute_stats(
        db,
        account_id=account_id,
        symbol=symbol,
        date_from=date_from,
        date_to=date_to,
    )


@router.get("/accounts", response_model=list[AccountOut])
def get_accounts(db: Session = Depends(get_db)) -> list[AccountOut]:
    return [AccountOut.model_validate(a) for a in trade_service.list_accounts(db)]


@router.get("/symbols", response_model=list[str])
def get_symbols(db: Session = Depends(get_db)) -> list[str]:
    return trade_service.list_symbols(db)


@router.get("/checklist-items", response_model=list[ChecklistItemOut])
def get_checklist(db: Session = Depends(get_db)) -> list[ChecklistItemOut]:
    items = (
        db.query(ChecklistItem)
        .filter(ChecklistItem.is_active.is_(True))
        .order_by(ChecklistItem.sort_order)
        .all()
    )
    return [ChecklistItemOut.model_validate(i) for i in items]


@router.get("/export")
def export_trades(
    format: str = Query(default="csv", pattern="^(csv|xlsx)$"),
    account_id: int | None = None,
    symbol: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    db: Session = Depends(get_db),
):
    if format == "xlsx":
        data = export_service.export_xlsx(
            db,
            account_id=account_id,
            symbol=symbol,
            date_from=date_from,
            date_to=date_to,
        )
        return Response(
            content=data,
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": "attachment; filename=trades.xlsx"},
        )
    data = export_service.export_csv(
        db,
        account_id=account_id,
        symbol=symbol,
        date_from=date_from,
        date_to=date_to,
    )
    return Response(
        content=data,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": "attachment; filename=trades.csv"},
    )


@router.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
