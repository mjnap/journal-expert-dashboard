"""Pure helpers for position aggregation (mirrors EA logic for tests)."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime


@dataclass
class Deal:
    position_id: str
    entry: bool  # True = in, False = out
    volume: float
    profit: float
    commission: float
    swap: float
    time: datetime
    price: float
    sl: float | None = None


@dataclass
class AggregatedPosition:
    position_id: str
    entry_time: datetime | None = None
    exit_time: datetime | None = None
    volume_in: float = 0.0
    volume_out: float = 0.0
    net_profit: float = 0.0
    commission: float = 0.0
    swap: float = 0.0
    entry_price_sum: float = 0.0
    exit_price_sum: float = 0.0
    deals: list[Deal] = field(default_factory=list)

    @property
    def is_closed(self) -> bool:
        return self.volume_in > 0 and abs(self.volume_in - self.volume_out) < 1e-8

    @property
    def avg_entry_price(self) -> float | None:
        if self.volume_in <= 0:
            return None
        return self.entry_price_sum / self.volume_in

    def result(self) -> str:
        if abs(self.net_profit) < 1e-8:
            return "Break Even"
        return "Win" if self.net_profit > 0 else "Loss"


def aggregate_deals(deals: list[Deal]) -> dict[str, AggregatedPosition]:
    positions: dict[str, AggregatedPosition] = {}
    for deal in sorted(deals, key=lambda d: d.time):
        pos = positions.setdefault(deal.position_id, AggregatedPosition(position_id=deal.position_id))
        pos.deals.append(deal)
        pos.commission += deal.commission
        pos.swap += deal.swap
        pos.net_profit += deal.profit + deal.commission + deal.swap
        if deal.entry:
            pos.volume_in += deal.volume
            pos.entry_price_sum += deal.price * deal.volume
            if pos.entry_time is None or deal.time < pos.entry_time:
                pos.entry_time = deal.time
        else:
            pos.volume_out += deal.volume
            pos.exit_price_sum += deal.price * deal.volume
            if pos.exit_time is None or deal.time > pos.exit_time:
                pos.exit_time = deal.time
    return positions
