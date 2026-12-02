from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import ChecklistItem, OptionItem
from ..schemas import (
    ChecklistItemCreate,
    ChecklistItemOut,
    ChecklistItemUpdate,
    MessageOut,
    OptionItemCreate,
    OptionItemOut,
    OptionItemUpdate,
    SettingsBundle,
)
from ..seed import OPTION_CATEGORIES

router = APIRouter(prefix="/api", tags=["settings"])


def _next_sort(db: Session, model, **filters) -> int:
    q = db.query(model)
    for key, value in filters.items():
        q = q.filter(getattr(model, key) == value)
    current = q.count()
    return current


@router.get("/settings", response_model=SettingsBundle)
def get_settings_bundle(
    include_inactive: bool = False,
    db: Session = Depends(get_db),
) -> SettingsBundle:
    opt_q = db.query(OptionItem)
    chk_q = db.query(ChecklistItem)
    if not include_inactive:
        opt_q = opt_q.filter(OptionItem.is_active.is_(True))
        chk_q = chk_q.filter(ChecklistItem.is_active.is_(True))

    options = opt_q.order_by(OptionItem.category, OptionItem.sort_order, OptionItem.id).all()
    checklist = chk_q.order_by(ChecklistItem.sort_order, ChecklistItem.id).all()

    grouped: dict[str, list[OptionItemOut]] = {c: [] for c in OPTION_CATEGORIES}
    for item in options:
        if item.category in grouped:
            grouped[item.category].append(OptionItemOut.model_validate(item))

    return SettingsBundle(
        entry_reason=grouped["entry_reason"],
        exit_reason=grouped["exit_reason"],
        emotion_before=grouped["emotion_before"],
        emotion_after=grouped["emotion_after"],
        entry_motivation=grouped["entry_motivation"],
        no_trade_reason=grouped["no_trade_reason"],
        day_feeling=grouped["day_feeling"],
        checklist=[ChecklistItemOut.model_validate(i) for i in checklist],
    )


@router.get("/options", response_model=list[OptionItemOut])
def list_options(
    category: str = Query(...),
    include_inactive: bool = False,
    db: Session = Depends(get_db),
) -> list[OptionItemOut]:
    if category not in OPTION_CATEGORIES:
        raise HTTPException(status_code=400, detail="دسته نامعتبر است")
    q = db.query(OptionItem).filter(OptionItem.category == category)
    if not include_inactive:
        q = q.filter(OptionItem.is_active.is_(True))
    items = q.order_by(OptionItem.sort_order, OptionItem.id).all()
    return [OptionItemOut.model_validate(i) for i in items]


@router.post("/options", response_model=OptionItemOut)
def create_option(payload: OptionItemCreate, db: Session = Depends(get_db)) -> OptionItemOut:
    existing = (
        db.query(OptionItem)
        .filter(OptionItem.category == payload.category, OptionItem.label == payload.label.strip())
        .first()
    )
    if existing:
        if not existing.is_active:
            existing.is_active = True
            db.commit()
            db.refresh(existing)
            return OptionItemOut.model_validate(existing)
        raise HTTPException(status_code=400, detail="این مورد از قبل وجود دارد")

    item = OptionItem(
        category=payload.category,
        label=payload.label.strip(),
        sort_order=_next_sort(db, OptionItem, category=payload.category),
        is_active=True,
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return OptionItemOut.model_validate(item)


@router.patch("/options/{item_id}", response_model=OptionItemOut)
def update_option(
    item_id: int,
    payload: OptionItemUpdate,
    db: Session = Depends(get_db),
) -> OptionItemOut:
    item = db.query(OptionItem).filter(OptionItem.id == item_id).first()
    if item is None:
        raise HTTPException(status_code=404, detail="مورد پیدا نشد")
    data = payload.model_dump(exclude_unset=True)
    if "label" in data and data["label"] is not None:
        data["label"] = data["label"].strip()
        clash = (
            db.query(OptionItem)
            .filter(
                OptionItem.category == item.category,
                OptionItem.label == data["label"],
                OptionItem.id != item.id,
            )
            .first()
        )
        if clash:
            raise HTTPException(status_code=400, detail="برچسب تکراری است")
    for key, value in data.items():
        setattr(item, key, value)
    db.commit()
    db.refresh(item)
    return OptionItemOut.model_validate(item)


@router.delete("/options/{item_id}", response_model=MessageOut)
def delete_option(item_id: int, db: Session = Depends(get_db)) -> MessageOut:
    item = db.query(OptionItem).filter(OptionItem.id == item_id).first()
    if item is None:
        raise HTTPException(status_code=404, detail="مورد پیدا نشد")
    item.is_active = False
    db.commit()
    return MessageOut(message="حذف شد", id=item_id)


@router.post("/checklist-items", response_model=ChecklistItemOut)
def create_checklist_item(
    payload: ChecklistItemCreate,
    db: Session = Depends(get_db),
) -> ChecklistItemOut:
    label = payload.label.strip()
    existing = db.query(ChecklistItem).filter(ChecklistItem.label == label).first()
    if existing:
        if not existing.is_active:
            existing.is_active = True
            db.commit()
            db.refresh(existing)
            return ChecklistItemOut.model_validate(existing)
        raise HTTPException(status_code=400, detail="این مورد از قبل وجود دارد")
    item = ChecklistItem(label=label, sort_order=_next_sort(db, ChecklistItem), is_active=True)
    db.add(item)
    db.commit()
    db.refresh(item)
    return ChecklistItemOut.model_validate(item)


@router.patch("/checklist-items/{item_id}", response_model=ChecklistItemOut)
def update_checklist_item(
    item_id: int,
    payload: ChecklistItemUpdate,
    db: Session = Depends(get_db),
) -> ChecklistItemOut:
    item = db.query(ChecklistItem).filter(ChecklistItem.id == item_id).first()
    if item is None:
        raise HTTPException(status_code=404, detail="مورد پیدا نشد")
    data = payload.model_dump(exclude_unset=True)
    if "label" in data and data["label"] is not None:
        data["label"] = data["label"].strip()
        clash = (
            db.query(ChecklistItem)
            .filter(ChecklistItem.label == data["label"], ChecklistItem.id != item.id)
            .first()
        )
        if clash:
            raise HTTPException(status_code=400, detail="برچسب تکراری است")
    for key, value in data.items():
        setattr(item, key, value)
    db.commit()
    db.refresh(item)
    return ChecklistItemOut.model_validate(item)


@router.delete("/checklist-items/{item_id}", response_model=MessageOut)
def delete_checklist_item(item_id: int, db: Session = Depends(get_db)) -> MessageOut:
    item = db.query(ChecklistItem).filter(ChecklistItem.id == item_id).first()
    if item is None:
        raise HTTPException(status_code=404, detail="مورد پیدا نشد")
    item.is_active = False
    db.commit()
    return MessageOut(message="حذف شد", id=item_id)
