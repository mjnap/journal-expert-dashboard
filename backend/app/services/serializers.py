from __future__ import annotations

import json

from ..models import Journal, Trade, TradeImage
from ..schemas import AccountOut, JournalOut, TradeImageOut, TradeOut


def _parse_json_list(value: str | None) -> list[str]:
    if not value:
        return []
    try:
        data = json.loads(value)
        if isinstance(data, list):
            return [str(item) for item in data]
    except json.JSONDecodeError:
        pass
    return []


def journal_to_out(journal: Journal | None) -> JournalOut | None:
    if journal is None:
        return None
    return JournalOut(
        id=journal.id,
        trade_id=journal.trade_id,
        status=journal.status,
        risk_free=journal.risk_free,
        expected_reward=journal.expected_reward,
        final_expected_reward=journal.final_expected_reward,
        entry_reasons=_parse_json_list(journal.entry_reasons),
        entry_notes=journal.entry_notes,
        exit_reasons=_parse_json_list(journal.exit_reasons),
        exit_notes=journal.exit_notes,
        emotion_before=journal.emotion_before,
        energy_level=journal.energy_level,
        setup_confidence=journal.setup_confidence,
        entry_motivation=journal.entry_motivation,
        emotion_after=journal.emotion_after,
        plan_execution_quality=journal.plan_execution_quality,
        behavioral_mistakes=_parse_json_list(journal.behavioral_mistakes),
        lessons_learned=journal.lessons_learned,
        notes=journal.notes,
        checklist_item_ids=[link.checklist_item_id for link in journal.checklist_links if link.checked],
        updated_at=journal.updated_at,
    )


def image_to_out(image: TradeImage) -> TradeImageOut:
    return TradeImageOut(
        id=image.id,
        filename=image.filename,
        original_name=image.original_name,
        timeframe_note=image.timeframe_note,
        url=f"/uploads/trades/{image.filename}",
        created_at=image.created_at,
    )


def trade_to_out(trade: Trade, include_journal: bool = True) -> TradeOut:
    journal_status = "incomplete"
    journal_out = None
    if trade.journal:
        journal_status = trade.journal.status if trade.journal.status == "completed" else "draft"
        if include_journal:
            journal_out = journal_to_out(trade.journal)
    return TradeOut(
        id=trade.id,
        position_id=trade.position_id,
        symbol=trade.symbol,
        direction=trade.direction,
        entry_time_ny=trade.entry_time_ny,
        exit_time_ny=trade.exit_time_ny,
        result=trade.result,
        volume=trade.volume,
        net_profit=trade.net_profit,
        commission=trade.commission,
        swap=trade.swap,
        risk_amount=trade.risk_amount,
        realized_r=trade.realized_r,
        account=AccountOut.model_validate(trade.account),
        journal_status=journal_status,
        journal=journal_out,
        images=[image_to_out(img) for img in trade.images],
    )
