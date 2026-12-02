from datetime import datetime, timezone

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.main import app
from app.seed import seed_all
from app.services.aggregation import Deal, aggregate_deals

engine = create_engine(
    "sqlite://",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base.metadata.create_all(bind=engine)


def override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = override_get_db

with TestingSessionLocal() as db:
    seed_all(db)

client = TestClient(app)


def _sample_trade(position_id: str = "1001", profit: float = 50.0):
    return {
        "position_id": position_id,
        "account_number": "12345",
        "account_name": "Demo",
        "broker": "TestBroker",
        "symbol": "EURUSD",
        "direction": "Buy",
        "entry_time_ny": "2026-03-10T10:00:00",
        "exit_time_ny": "2026-03-10T12:00:00",
        "result": "Win" if profit > 0 else ("Loss" if profit < 0 else "Break Even"),
        "volume": 1.0,
        "net_profit": profit,
        "commission": -2.0,
        "swap": 0.0,
        "risk_amount": 25.0,
        "realized_r": profit / 25.0,
    }


def test_upsert_no_duplicate():
    r1 = client.post("/api/trades", json=_sample_trade())
    assert r1.status_code == 200
    id1 = r1.json()["id"]
    r2 = client.post("/api/trades", json=_sample_trade())
    assert r2.status_code == 200
    assert r2.json()["id"] == id1
    listed = client.get("/api/trades")
    assert listed.json()["total"] == 1


def test_journal_survives_auto_update():
    trade = client.post("/api/trades", json=_sample_trade("2002")).json()
    patch = client.patch(
        f"/api/trades/{trade['id']}/journal",
        json={
            "status": "completed",
            "entry_reasons": ["FVG", "SMT"],
            "notes": "keep me",
            "emotion_before": "آرام",
        },
    )
    assert patch.status_code == 200
    assert patch.json()["notes"] == "keep me"

    updated = _sample_trade("2002", profit=80.0)
    client.post("/api/trades", json=updated)
    journal = client.get(f"/api/trades/{trade['id']}/journal").json()
    assert journal["notes"] == "keep me"
    assert journal["status"] == "completed"
    assert "FVG" in journal["entry_reasons"]


def test_stats_and_export():
    client.post("/api/trades", json=_sample_trade("3003", 40))
    client.post("/api/trades", json=_sample_trade("3004", -20))
    stats = client.get("/api/stats").json()
    assert stats["total_trades"] >= 2
    assert "win_rate" in stats
    csv_resp = client.get("/api/export?format=csv")
    assert csv_resp.status_code == 200
    assert b"position_id" in csv_resp.content
    xlsx_resp = client.get("/api/export?format=xlsx")
    assert xlsx_resp.status_code == 200
    assert len(xlsx_resp.content) > 100


def test_partial_close_aggregation():
    t0 = datetime(2026, 3, 10, 10, 0, tzinfo=timezone.utc)
    t1 = datetime(2026, 3, 10, 11, 0, tzinfo=timezone.utc)
    t2 = datetime(2026, 3, 10, 12, 0, tzinfo=timezone.utc)
    deals = [
        Deal("P1", True, 1.0, 0, -1, 0, t0, 1.1000),
        Deal("P1", False, 0.4, 20, 0, 0, t1, 1.1050),
        Deal("P1", False, 0.6, 30, 0, 0, t2, 1.1060),
    ]
    positions = aggregate_deals(deals)
    pos = positions["P1"]
    assert pos.is_closed
    assert abs(pos.volume_in - 1.0) < 1e-9
    assert abs(pos.volume_out - 1.0) < 1e-9
    assert pos.result() == "Win"
    assert pos.entry_time == t0
    assert pos.exit_time == t2
