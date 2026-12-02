from __future__ import annotations

import csv
import io
import json
from datetime import datetime
from pathlib import Path
from uuid import uuid4

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session, joinedload

from ..config import get_settings
from ..database import get_db
from ..models import BacktestCase, BacktestImage, Strategy

router = APIRouter(prefix="/api/backtest", tags=["backtest"])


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


def _dump_list(value: list[str] | None) -> str | None:
    if value is None:
        return None
    return json.dumps(value, ensure_ascii=False)


_WEEKDAYS_EN = (
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
    "Sunday",
)


def _weekday_from_ny(value: datetime | None) -> str | None:
    if value is None:
        return None
    return _WEEKDAYS_EN[value.weekday()]


def _session_from_ny(value: datetime | None) -> str | None:
    """Detect session from NY wall-clock time (half-open intervals)."""
    if value is None:
        return None
    minutes = value.hour * 60 + value.minute
    # Asia: 8pm–12am  [20:00, 24:00)
    if 20 * 60 <= minutes < 24 * 60:
        return "Asia"
    # London Open: 2am–5am  [02:00, 05:00)
    if 2 * 60 <= minutes < 5 * 60:
        return "London Open"
    # New York: 7am–10am  [07:00, 10:00)
    if 7 * 60 <= minutes < 10 * 60:
        return "New York"
    # London Close: 10am–12pm  [10:00, 12:00)
    if 10 * 60 <= minutes < 12 * 60:
        return "London Close"
    return None


# ----- schemas -----


class StrategyCreate(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    checklist: list[str] = Field(default_factory=list)
    rules_summary: str | None = None  # توضیحات
    status: str = "active"


class StrategyUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=255)
    checklist: list[str] | None = None
    rules_summary: str | None = None
    status: str | None = None


class StrategyOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    checklist: list[str] = Field(default_factory=list)
    rules_summary: str | None = None
    status: str
    case_count: int = 0
    win_rate: float = 0.0
    average_r: float | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None


class BacktestImageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    filename: str
    original_name: str
    timeframe_note: str | None = None
    url: str | None = None
    created_at: datetime | None = None


class CaseIn(BaseModel):
    setup_time_ny: datetime
    symbol: str
    direction: str
    entry_timeframe: str | None = None
    entry_reasons: list[str] = Field(default_factory=list)
    entry_notes: str | None = None
    checklist_labels: list[str] = Field(default_factory=list)
    expected_rr: float | None = None
    realized_r: float | None = None
    mfe_r: float | None = None
    duration_minutes: float | None = None
    result: str | None = None
    exit_reasons: list[str] = Field(default_factory=list)
    exit_notes: str | None = None
    notes: str | None = None


class CaseOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    strategy_id: int
    setup_time_ny: datetime
    weekday: str | None = None
    symbol: str
    direction: str
    entry_timeframe: str | None = None
    session: str | None = None
    entry_reasons: list[str] = Field(default_factory=list)
    entry_notes: str | None = None
    checklist_labels: list[str] = Field(default_factory=list)
    expected_rr: float | None = None
    realized_r: float | None = None
    mfe_r: float | None = None
    duration_minutes: float | None = None
    result: str | None = None
    exit_reasons: list[str] = Field(default_factory=list)
    exit_notes: str | None = None
    notes: str | None = None
    images: list[BacktestImageOut] = Field(default_factory=list)
    updated_at: datetime | None = None


class CaseListResponse(BaseModel):
    items: list[CaseOut]
    total: int


class BacktestStats(BaseModel):
    total_cases: int
    wins: int
    losses: int
    break_evens: int
    invalids: int
    win_rate: float
    average_r: float | None
    profit_factor: float | None
    by_quality: dict[str, dict[str, float | int]]
    by_entry_reason: dict[str, dict[str, float | int]]


def _strategy_summary_stats(cases: list[BacktestCase] | None) -> tuple[int, float, float | None]:
    rows = cases or []
    case_count = len(rows)
    wins = sum(1 for c in rows if c.result == "Win")
    losses = sum(1 for c in rows if c.result == "Loss")
    decided = wins + losses
    win_rate = round((wins / decided * 100.0) if decided else 0.0, 2)
    r_vals = [c.realized_r for c in rows if c.realized_r is not None]
    average_r = round(sum(r_vals) / len(r_vals), 3) if r_vals else None
    return case_count, win_rate, average_r


def _strategy_to_out(s: Strategy, case_count: int | None = None) -> StrategyOut:
    count, win_rate, average_r = _strategy_summary_stats(s.cases)
    if case_count is not None:
        count = case_count
    return StrategyOut(
        id=s.id,
        name=s.name,
        checklist=_parse_list(getattr(s, "checklist", None)),
        rules_summary=s.rules_summary,
        status=s.status,
        case_count=count,
        win_rate=win_rate,
        average_r=average_r,
        created_at=s.created_at,
        updated_at=s.updated_at,
    )


def _image_to_out(img: BacktestImage) -> BacktestImageOut:
    return BacktestImageOut(
        id=img.id,
        filename=img.filename,
        original_name=img.original_name,
        timeframe_note=img.timeframe_note,
        url=f"/uploads/backtest/{img.filename}",
        created_at=img.created_at,
    )


def _case_to_out(c: BacktestCase) -> CaseOut:
    weekday = getattr(c, "weekday", None) or _weekday_from_ny(c.setup_time_ny)
    session = _session_from_ny(c.setup_time_ny) or c.session
    return CaseOut(
        id=c.id,
        strategy_id=c.strategy_id,
        setup_time_ny=c.setup_time_ny,
        weekday=weekday,
        symbol=c.symbol,
        direction=c.direction,
        entry_timeframe=c.entry_timeframe,
        session=session,
        entry_reasons=_parse_list(c.entry_reasons),
        entry_notes=c.entry_notes,
        checklist_labels=_parse_list(c.checklist_labels),
        expected_rr=c.expected_rr,
        realized_r=c.realized_r,
        mfe_r=getattr(c, "mfe_r", None),
        duration_minutes=getattr(c, "duration_minutes", None),
        result=c.result,
        exit_reasons=_parse_list(c.exit_reasons),
        exit_notes=c.exit_notes,
        notes=c.notes,
        images=[_image_to_out(i) for i in (c.images or [])],
        updated_at=c.updated_at,
    )


def _apply_case_fields(case: BacktestCase, payload: CaseIn) -> None:
    case.setup_time_ny = payload.setup_time_ny
    case.weekday = _weekday_from_ny(payload.setup_time_ny)
    case.session = _session_from_ny(payload.setup_time_ny)
    case.symbol = payload.symbol.strip()
    case.direction = payload.direction
    case.entry_timeframe = payload.entry_timeframe
    case.entry_reasons = _dump_list(payload.entry_reasons)
    case.entry_notes = payload.entry_notes
    case.checklist_labels = _dump_list(payload.checklist_labels)
    case.expected_rr = payload.expected_rr
    case.realized_r = payload.realized_r
    case.mfe_r = payload.mfe_r
    case.duration_minutes = payload.duration_minutes
    case.result = payload.result
    case.exit_reasons = _dump_list(payload.exit_reasons)
    case.exit_notes = payload.exit_notes
    case.notes = payload.notes


# ----- strategies -----


@router.get("/strategies", response_model=list[StrategyOut])
def list_strategies(
    status: str | None = None,
    db: Session = Depends(get_db),
) -> list[StrategyOut]:
    q = db.query(Strategy).options(joinedload(Strategy.cases))
    if status:
        q = q.filter(Strategy.status == status)
    rows = q.order_by(Strategy.updated_at.desc()).all()
    return [_strategy_to_out(s, len(s.cases)) for s in rows]


@router.post("/strategies", response_model=StrategyOut)
def create_strategy(payload: StrategyCreate, db: Session = Depends(get_db)) -> StrategyOut:
    exists = db.query(Strategy).filter(Strategy.name == payload.name.strip()).first()
    if exists:
        raise HTTPException(status_code=400, detail="نام استراتژی تکراری است")
    s = Strategy(
        name=payload.name.strip(),
        checklist=_dump_list(payload.checklist),
        rules_summary=payload.rules_summary,
        status=payload.status or "active",
    )
    db.add(s)
    db.commit()
    db.refresh(s)
    return _strategy_to_out(s, 0)


@router.get("/strategies/{strategy_id}", response_model=StrategyOut)
def get_strategy(strategy_id: int, db: Session = Depends(get_db)) -> StrategyOut:
    s = (
        db.query(Strategy)
        .options(joinedload(Strategy.cases))
        .filter(Strategy.id == strategy_id)
        .first()
    )
    if not s:
        raise HTTPException(status_code=404, detail="استراتژی پیدا نشد")
    return _strategy_to_out(s, len(s.cases))


@router.patch("/strategies/{strategy_id}", response_model=StrategyOut)
def update_strategy(
    strategy_id: int,
    payload: StrategyUpdate,
    db: Session = Depends(get_db),
) -> StrategyOut:
    s = (
        db.query(Strategy)
        .options(joinedload(Strategy.cases))
        .filter(Strategy.id == strategy_id)
        .first()
    )
    if not s:
        raise HTTPException(status_code=404, detail="استراتژی پیدا نشد")
    data = payload.model_dump(exclude_unset=True)
    if "name" in data and data["name"]:
        data["name"] = data["name"].strip()
        clash = (
            db.query(Strategy)
            .filter(Strategy.name == data["name"], Strategy.id != strategy_id)
            .first()
        )
        if clash:
            raise HTTPException(status_code=400, detail="نام استراتژی تکراری است")
    if "checklist" in data:
        s.checklist = _dump_list(data.pop("checklist") or [])
    for key, value in data.items():
        setattr(s, key, value)
    db.commit()
    db.refresh(s)
    return _strategy_to_out(s, len(s.cases))


@router.delete("/strategies/{strategy_id}")
def delete_strategy(strategy_id: int, db: Session = Depends(get_db)):
    s = db.query(Strategy).filter(Strategy.id == strategy_id).first()
    if not s:
        raise HTTPException(status_code=404, detail="استراتژی پیدا نشد")
    db.delete(s)
    db.commit()
    return {"message": "حذف شد", "id": strategy_id}


# ----- cases -----


@router.get("/strategies/{strategy_id}/cases", response_model=CaseListResponse)
def list_cases(
    strategy_id: int,
    symbol: str | None = None,
    direction: str | None = None,
    result: str | None = None,
    setup_quality: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    limit: int = Query(default=200, ge=1, le=1000),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
) -> CaseListResponse:
    if not db.query(Strategy).filter(Strategy.id == strategy_id).first():
        raise HTTPException(status_code=404, detail="استراتژی پیدا نشد")
    q = db.query(BacktestCase).filter(BacktestCase.strategy_id == strategy_id)
    if symbol:
        q = q.filter(BacktestCase.symbol == symbol)
    if direction:
        q = q.filter(BacktestCase.direction == direction)
    if result:
        q = q.filter(BacktestCase.result == result)
    if setup_quality:
        q = q.filter(BacktestCase.setup_quality == setup_quality)
    if date_from:
        q = q.filter(BacktestCase.setup_time_ny >= date_from)
    if date_to:
        q = q.filter(BacktestCase.setup_time_ny <= date_to)
    total = q.count()
    rows = (
        q.options(joinedload(BacktestCase.images))
        .order_by(BacktestCase.setup_time_ny.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )
    return CaseListResponse(items=[_case_to_out(c) for c in rows], total=total)


@router.post("/strategies/{strategy_id}/cases", response_model=CaseOut)
def create_case(strategy_id: int, payload: CaseIn, db: Session = Depends(get_db)) -> CaseOut:
    if not db.query(Strategy).filter(Strategy.id == strategy_id).first():
        raise HTTPException(status_code=404, detail="استراتژی پیدا نشد")
    if payload.direction not in {"Buy", "Sell"}:
        raise HTTPException(status_code=400, detail="جهت نامعتبر است")
    case = BacktestCase(strategy_id=strategy_id)
    _apply_case_fields(case, payload)
    db.add(case)
    db.commit()
    case = (
        db.query(BacktestCase)
        .options(joinedload(BacktestCase.images))
        .filter(BacktestCase.id == case.id)
        .one()
    )
    return _case_to_out(case)


@router.get("/cases/{case_id}", response_model=CaseOut)
def get_case(case_id: int, db: Session = Depends(get_db)) -> CaseOut:
    case = (
        db.query(BacktestCase)
        .options(joinedload(BacktestCase.images))
        .filter(BacktestCase.id == case_id)
        .first()
    )
    if not case:
        raise HTTPException(status_code=404, detail="کیس پیدا نشد")
    return _case_to_out(case)


@router.put("/cases/{case_id}", response_model=CaseOut)
def update_case(case_id: int, payload: CaseIn, db: Session = Depends(get_db)) -> CaseOut:
    case = db.query(BacktestCase).filter(BacktestCase.id == case_id).first()
    if not case:
        raise HTTPException(status_code=404, detail="کیس پیدا نشد")
    if payload.direction not in {"Buy", "Sell"}:
        raise HTTPException(status_code=400, detail="جهت نامعتبر است")
    _apply_case_fields(case, payload)
    db.commit()
    case = (
        db.query(BacktestCase)
        .options(joinedload(BacktestCase.images))
        .filter(BacktestCase.id == case_id)
        .one()
    )
    return _case_to_out(case)


@router.delete("/cases/{case_id}")
def delete_case(case_id: int, db: Session = Depends(get_db)):
    case = db.query(BacktestCase).filter(BacktestCase.id == case_id).first()
    if not case:
        raise HTTPException(status_code=404, detail="کیس پیدا نشد")
    settings = get_settings()
    for img in case.images:
        path = Path(settings.uploads_dir) / "backtest" / img.filename
        if path.exists():
            path.unlink()
    db.delete(case)
    db.commit()
    return {"message": "حذف شد", "id": case_id}


@router.post("/cases/{case_id}/images", response_model=BacktestImageOut)
async def upload_case_image(
    case_id: int,
    file: UploadFile = File(...),
    timeframe_note: str | None = Form(default=None),
    db: Session = Depends(get_db),
) -> BacktestImageOut:
    case = db.query(BacktestCase).filter(BacktestCase.id == case_id).first()
    if not case:
        raise HTTPException(status_code=404, detail="کیس پیدا نشد")
    settings = get_settings()
    upload_dir = Path(settings.uploads_dir) / "backtest"
    upload_dir.mkdir(parents=True, exist_ok=True)
    suffix = Path(file.filename or "image.png").suffix or ".png"
    filename = f"{case_id}_{uuid4().hex}{suffix}"
    dest = upload_dir / filename
    dest.write_bytes(await file.read())
    img = BacktestImage(
        case_id=case_id,
        filename=filename,
        original_name=file.filename or filename,
        timeframe_note=timeframe_note,
    )
    db.add(img)
    db.commit()
    db.refresh(img)
    return _image_to_out(img)


@router.delete("/cases/{case_id}/images/{image_id}")
def delete_case_image(case_id: int, image_id: int, db: Session = Depends(get_db)):
    img = (
        db.query(BacktestImage)
        .filter(BacktestImage.id == image_id, BacktestImage.case_id == case_id)
        .first()
    )
    if not img:
        raise HTTPException(status_code=404, detail="تصویر پیدا نشد")
    settings = get_settings()
    path = Path(settings.uploads_dir) / "backtest" / img.filename
    if path.exists():
        path.unlink()
    db.delete(img)
    db.commit()
    return {"message": "حذف شد", "id": image_id}


# ----- stats & export -----


@router.get("/strategies/{strategy_id}/stats", response_model=BacktestStats)
def strategy_stats(strategy_id: int, db: Session = Depends(get_db)) -> BacktestStats:
    cases = db.query(BacktestCase).filter(BacktestCase.strategy_id == strategy_id).all()
    wins = sum(1 for c in cases if c.result == "Win")
    losses = sum(1 for c in cases if c.result == "Loss")
    bes = sum(1 for c in cases if c.result in {"BE", "Break Even"})
    invalids = sum(1 for c in cases if c.result == "Invalid")
    decided = wins + losses
    win_rate = (wins / decided * 100.0) if decided else 0.0
    r_vals = [c.realized_r for c in cases if c.realized_r is not None]
    average_r = (sum(r_vals) / len(r_vals)) if r_vals else None
    gross_win = sum(c.realized_r for c in cases if c.realized_r and c.realized_r > 0)
    gross_loss = abs(sum(c.realized_r for c in cases if c.realized_r and c.realized_r < 0))
    profit_factor = (gross_win / gross_loss) if gross_loss > 0 else None

    by_reason: dict[str, dict[str, float | int]] = {}
    for c in cases:
        for reason in _parse_list(c.entry_reasons):
            bucket = by_reason.setdefault(reason, {"count": 0, "wins": 0, "losses": 0, "win_rate": 0.0})
            bucket["count"] = int(bucket["count"]) + 1
            if c.result == "Win":
                bucket["wins"] = int(bucket["wins"]) + 1
            elif c.result == "Loss":
                bucket["losses"] = int(bucket["losses"]) + 1
    for reason, bucket in by_reason.items():
        d = int(bucket["wins"]) + int(bucket["losses"])
        bucket["win_rate"] = round((int(bucket["wins"]) / d * 100.0) if d else 0.0, 2)

    return BacktestStats(
        total_cases=len(cases),
        wins=wins,
        losses=losses,
        break_evens=bes,
        invalids=invalids,
        win_rate=round(win_rate, 2),
        average_r=round(average_r, 3) if average_r is not None else None,
        profit_factor=round(profit_factor, 3) if profit_factor is not None else None,
        by_quality={},
        by_entry_reason=by_reason,
    )


def _export_rows(cases: list[BacktestCase]) -> list[dict]:
    rows = []
    for c in cases:
        rows.append(
            {
                "id": c.id,
                "strategy_id": c.strategy_id,
                "setup_time_ny": c.setup_time_ny.isoformat(),
                "weekday": getattr(c, "weekday", None) or _weekday_from_ny(c.setup_time_ny),
                "symbol": c.symbol,
                "direction": c.direction,
                "entry_timeframe": c.entry_timeframe,
                "session": _session_from_ny(c.setup_time_ny) or c.session,
                "entry_reasons": ",".join(_parse_list(c.entry_reasons)),
                "entry_notes": c.entry_notes,
                "checklist": ",".join(_parse_list(c.checklist_labels)),
                "expected_rr": c.expected_rr,
                "realized_r": c.realized_r,
                "mfe_r": getattr(c, "mfe_r", None),
                "duration_minutes": getattr(c, "duration_minutes", None),
                "result": c.result,
                "exit_reasons": ",".join(_parse_list(c.exit_reasons)),
                "exit_notes": c.exit_notes,
                "notes": c.notes,
            }
        )
    return rows


@router.get("/strategies/{strategy_id}/export")
def export_strategy(
    strategy_id: int,
    format: str = Query(default="csv", pattern="^(csv|xlsx|json)$"),
    db: Session = Depends(get_db),
):
    s = db.query(Strategy).filter(Strategy.id == strategy_id).first()
    if not s:
        raise HTTPException(status_code=404, detail="استراتژی پیدا نشد")
    cases = (
        db.query(BacktestCase)
        .filter(BacktestCase.strategy_id == strategy_id)
        .order_by(BacktestCase.setup_time_ny.asc())
        .all()
    )
    rows = _export_rows(cases)

    if format == "json":
        strategy_checklist = _parse_list(getattr(s, "checklist", None))
        spec = {
            "strategy": {
                "id": s.id,
                "name": s.name,
                "checklist": strategy_checklist,
                "rules_summary": s.rules_summary,
                "status": s.status,
            },
            "cases": rows,
            "rule_hints": {
                "entry_conditions": sorted(
                    {r for c in cases for r in _parse_list(c.entry_reasons)}
                ),
                "checklist": strategy_checklist,
                "exit_conditions": sorted(
                    {r for c in cases for r in _parse_list(c.exit_reasons)}
                ),
            },
        }
        raw = json.dumps(spec, ensure_ascii=False, indent=2).encode("utf-8")
        return Response(
            content=raw,
            media_type="application/json",
            headers={"Content-Disposition": f'attachment; filename="strategy_{s.id}.json"'},
        )

    if format == "xlsx":
        from openpyxl import Workbook

        wb = Workbook()
        ws = wb.active
        ws.title = "Backtest"
        headers = list(rows[0].keys()) if rows else ["id"]
        ws.append(headers)
        for row in rows:
            ws.append([row.get(h) for h in headers])
        buf = io.BytesIO()
        wb.save(buf)
        return Response(
            content=buf.getvalue(),
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": f'attachment; filename="strategy_{s.id}.xlsx"'},
        )

    buf = io.StringIO()
    headers = list(rows[0].keys()) if rows else ["id"]
    writer = csv.DictWriter(buf, fieldnames=headers, extrasaction="ignore")
    writer.writeheader()
    for row in rows:
        writer.writerow(row)
    return Response(
        content=buf.getvalue().encode("utf-8-sig"),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="strategy_{s.id}.csv"'},
    )
