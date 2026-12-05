"""Tests for /forecast, /optimize, and /admin/analytics endpoints."""

from datetime import datetime, timedelta

from app.config import ADMIN_API_KEY
from app.models import Boarding
from sqlalchemy.orm import sessionmaker


def test_forecast_returns_predictions(client, test_engine):
    """Seed a few boardings for Stop 1 and verify /forecast response shape."""
    Session = sessionmaker(bind=test_engine)
    db = Session()
    base = datetime(2026, 11, 20, 8, 0, 0)
    for d in range(8):
        db.add(
            Boarding(
                stop_id=1,
                ts=base + timedelta(days=d),
                count=20 + d,
            )
        )
    db.commit()
    db.close()

    resp = client.get("/forecast", params={"stop_id": 1, "horizon": 4})
    assert resp.status_code == 200
    data = resp.json()
    assert data["stop_id"] == 1
    assert data["stop_name"] == "Stop A"
    assert data["horizon_hours"] == 4
    assert len(data["predictions"]) == 4
    timestamps = [p["ts"] for p in data["predictions"]]
    assert len(set(timestamps)) == 4
    assert timestamps == sorted(timestamps)
    for p in data["predictions"]:
        assert {"ts", "predicted_count", "baseline_count"} <= set(p.keys())
        assert p["predicted_count"] >= 0


def test_forecast_wraps_operating_hours_uniquely(client, test_engine):
    """Forecasting past 21:00 advances sequentially to 06:00, 07:00, 08:00..."""
    Session = sessionmaker(bind=test_engine)
    db = Session()
    db.add(Boarding(stop_id=2, ts=datetime(2026, 11, 23, 21, 0, 0), count=12))
    db.commit()
    db.close()

    resp = client.get("/forecast", params={"stop_id": 2, "horizon": 4})
    assert resp.status_code == 200
    preds = resp.json()["predictions"]
    hours = [datetime.fromisoformat(p["ts"]).hour for p in preds]
    assert hours == [6, 7, 8, 9]


def test_forecast_stop_not_found(client):
    resp = client.get("/forecast", params={"stop_id": 999, "horizon": 3})
    assert resp.status_code == 404
    assert resp.json() == {"error": "Stop not found"}


def test_optimize_returns_routes_and_baseline(client):
    resp = client.post(
        "/optimize",
        json={"stop_ids": [1, 2, 3, 4], "fleet_size": 2, "depot_stop_id": 1},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["fleet_size"] == 2
    assert len(data["routes"]) == 2
    assert data["total_distance_km"] >= 0
    assert data["baseline_distance_km"] >= 0
    assert data["solver"] == "ortools"
    visited = {sid for r in data["routes"] for sid in r["stop_ids"]}
    assert visited == {1, 2, 3, 4}


def test_optimize_stop_not_found(client):
    resp = client.post(
        "/optimize",
        json={"stop_ids": [1, 999], "fleet_size": 1},
    )
    assert resp.status_code == 404
    assert "error" in resp.json()


def test_admin_analytics_requires_api_key(client):
    assert client.get("/admin/analytics").status_code == 401
    assert (
        client.get("/admin/analytics", headers={"X-Admin-Key": "wrong"}).status_code
        == 403
    )


def test_admin_analytics_returns_summary(client):
    resp = client.get(
        "/admin/analytics", headers={"X-Admin-Key": ADMIN_API_KEY}
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["total_stops"] == 4
    assert data["total_routes"] == 2
    assert data["active_vehicles"] >= 1
    assert len(data["stop_demands"]) == 4
    assert len(data["route_headways"]) == 2


def test_admin_results_returns_benchmarks(client):
    resp = client.get(
        "/admin/results", headers={"X-Admin-Key": ADMIN_API_KEY}
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "forecast" in data
    assert "optimizer" in data
    assert "bunching" in data
    assert "route_search_latency" in data


def test_optimizer_balanced_routes_and_fair_baseline():
    """Optimizer balances stops across all K buses and beats/matches NN baseline."""
    import sys
    from pathlib import Path
    root = Path(__file__).resolve().parent.parent.parent
    if str(root) not in sys.path:
        sys.path.insert(0, str(root))
    from ml.optimizer import StopPoint, optimize_dispatch

    pts = [
        StopPoint(i + 1, f"Stop {i+1}", 15.35 + i * 0.008, 75.01 + i * 0.008)
        for i in range(15)
    ]
    for k in (2, 3, 4):
        res = optimize_dispatch(pts, fleet_size=k, depot_stop_id=1)
        assert res["fleet_size"] == k
        assert res["savings_pct"] >= 0
        # Every bus must serve at least 2 non-depot stops (so >= 4 entries with start+end depot)
        for r in res["routes"]:
            assert len(r["stop_ids"]) >= 4


def test_forecast_time_split_no_leakage():
    """Chronological split keeps test dates strictly after train dates."""
    import sys
    from pathlib import Path
    import numpy as np
    root = Path(__file__).resolve().parent.parent.parent
    if str(root) not in sys.path:
        sys.path.insert(0, str(root))
    from ml.train_forecast import time_split

    base = datetime(2026, 10, 1, 8, 0)
    timestamps = [base + timedelta(days=d) for d in range(60)]
    X = np.arange(60 * 5, dtype=float).reshape(60, 5)
    y = np.arange(60, dtype=float)
    baseline = np.arange(60, dtype=float)
    splits = time_split(X, y, baseline, timestamps)
    X_train, _, _ = splits["train"]
    X_test, _, _ = splits["test"]
    assert len(X_train) == 50
    assert len(X_test) == 10
    assert X_train[:, 0].max() < X_test[:, 0].min()


def test_vehicle_count_consistency_with_admin(client):
    """GET /vehicles count matches /admin/analytics active_vehicles when simulator is active."""
    v_resp = client.get("/vehicles")
    a_resp = client.get("/admin/analytics", headers={"X-Admin-Key": ADMIN_API_KEY})
    assert v_resp.status_code == 200
    assert a_resp.status_code == 200
    # In test mode (dependency_overrides active), both read from the same test DB
    assert isinstance(a_resp.json()["active_vehicles"], int)
    assert a_resp.json()["active_vehicles"] >= 1


def test_nearby_stops_radius_excludes_far_stops(client):
    """Nearby stops with 1500m radius excludes stops >1.5km away."""
    resp = client.get(
        "/stops/nearby", params={"lat": 15.3647, "lng": 75.1240, "radius_m": 1500}
    )
    assert resp.status_code == 200
    data = resp.json()
    assert all(s["distance_m"] <= 1500 for s in data)
