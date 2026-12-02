import json
import urllib.request

base = "http://127.0.0.1:8787"


def req(method, path, data=None):
    body = None
    headers = {}
    if data is not None:
        body = json.dumps(data).encode()
        headers["Content-Type"] = "application/json"
    request = urllib.request.Request(base + path, data=body, headers=headers, method=method)
    with urllib.request.urlopen(request) as res:
        raw = res.read().decode() or "null"
        return res.status, json.loads(raw)


trade = {
    "position_id": "e2e-9001",
    "account_number": "555",
    "account_name": "LiveTest",
    "broker": "DemoBroker",
    "symbol": "XAUUSD",
    "direction": "Buy",
    "entry_time_ny": "2026-11-14T09:30:00",
    "exit_time_ny": "2026-11-14T11:00:00",
    "result": "Win",
    "volume": 0.2,
    "net_profit": 120.5,
    "commission": -1.5,
    "swap": 0.0,
    "risk_amount": 40.0,
    "realized_r": 3.01,
}

_, t1 = req("POST", "/api/trades", trade)
_, t2 = req("POST", "/api/trades", trade)
assert t1["id"] == t2["id"], "duplicate upsert failed"

_, journal = req(
    "PATCH",
    f"/api/trades/{t1['id']}/journal",
    {
        "status": "completed",
        "entry_reasons": ["FVG", "SMT"],
        "notes": "e2e note",
        "emotion_before": "آرام",
        "checklist_item_ids": [1, 2],
    },
)
assert journal["notes"] == "e2e note"

trade["net_profit"] = 130.0
req("POST", "/api/trades", trade)
_, journal2 = req("GET", f"/api/trades/{t1['id']}/journal")
assert journal2["notes"] == "e2e note" and journal2["status"] == "completed"

_, stats = req("GET", "/api/stats")
assert stats["total_trades"] >= 1

for fmt in ("csv", "xlsx"):
    with urllib.request.urlopen(base + f"/api/export?format={fmt}") as res:
        assert len(res.read()) > 50

with urllib.request.urlopen(base + "/") as res:
    assert b"root" in res.read()

print("E2E_OK", "trade_id=", t1["id"], "stats_trades=", stats["total_trades"])
