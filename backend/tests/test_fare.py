"""Tests for single-source-of-truth fare engine, distance accumulation, and consistency."""

from app.config import ADMIN_API_KEY
from app.services.fare import (
    calculate_fare_breakdown,
    compute_leg_distance_km,
    compute_route_cumulative_km,
    fare_config,
)


def test_distance_accumulation_directions_and_fallback():
    # Unmapped route_id 999 uses haversine * 1.3 fallback
    stops = [
        (1, 15.4580, 75.0070),
        (2, 15.4530, 75.0120),
        (3, 15.4490, 75.0170),
    ]
    coords = {s[0]: (s[1], s[2]) for s in stops}
    cum = compute_route_cumulative_km(999, stops)
    assert cum[0] == 0.0
    assert cum[1] > 0.0
    assert cum[2] > cum[1]

    fwd_km = compute_leg_distance_km(999, [1, 2, 3], stops, coords)
    rev_km = compute_leg_distance_km(999, [3, 2, 1], stops, coords)
    assert fwd_km > 0.0
    assert fwd_km == rev_km


def test_fare_rounding_min_max_concessions_and_passengers():
    # Min fare applied when km * 5 < 5
    bd_min = calculate_fare_breakdown(
        [{
            "route_id": 1,
            "route_name": "R1",
            "from_stop_id": 1,
            "from_stop_name": "A",
            "to_stop_id": 2,
            "to_stop_name": "B",
            "km": 0.4,
        }],
        category="general",
        passengers=1,
    )
    assert bd_min["min_fare_applied"] is True
    assert bd_min["total_fare"] == 5

    # Max fare capped at 500
    bd_max = calculate_fare_breakdown(
        [{
            "route_id": 1,
            "route_name": "R1",
            "from_stop_id": 1,
            "from_stop_name": "A",
            "to_stop_id": 2,
            "to_stop_name": "B",
            "km": 150.0,
        }],
        category="general",
        passengers=1,
    )
    assert bd_max["max_fare_applied"] is True
    assert bd_max["total_fare"] == 500

    # Category concessions + passengers (6.4 km * 5 = Rs 32)
    base_leg = [{
        "route_id": 1,
        "route_name": "R1",
        "from_stop_id": 1,
        "from_stop_name": "A",
        "to_stop_id": 2,
        "to_stop_name": "B",
        "km": 6.4,
    }]
    assert calculate_fare_breakdown(base_leg, "general", 1)["total_fare"] == 32
    assert calculate_fare_breakdown(base_leg, "student", 1)["total_fare"] == 16
    assert calculate_fare_breakdown(base_leg, "senior", 1)["total_fare"] == 24
    assert calculate_fare_breakdown(base_leg, "differently_abled", 1)["total_fare"] == 16
    assert calculate_fare_breakdown(base_leg, "student", 3)["total_fare"] == 48


def test_consistency_across_search_estimate_calculate_and_order(client, monkeypatch):
    # Test transfer trip (Stop 1 -> Stop 4 via Route Alpha & Beta in conftest)
    search_resp = client.get(
        "/routes/search",
        params={"from": 1, "to": 4, "category": "student", "passengers": 2},
    ).json()
    assert len(search_resp) >= 1
    first = search_resp[0]
    assert first["total_km"] > 0
    assert first["total_fare"] > 0

    est_resp = client.get(
        "/fare/estimate",
        params={"from": 1, "to": 4, "category": "student", "passengers": 2},
    ).json()
    assert est_resp["total_km"] == first["total_km"]
    assert est_resp["total_fare"] == first["total_fare"]

    calc_legs = [
        {
            "route_id": l["route"]["id"],
            "from_stop_id": l["stops"][0]["id"],
            "to_stop_id": l["stops"][-1]["id"],
        }
        for l in first["legs"]
    ]
    calc_resp = client.post(
        "/fare/calculate",
        json={"legs": calc_legs, "category": "student", "passengers": 2},
    ).json()
    assert calc_resp["total_km"] == first["total_km"]
    assert calc_resp["total_fare"] == first["total_fare"]

    # Demo charge ON: client sends tampered amount_inr=999, server ignores it and charges Rs 1
    monkeypatch.setattr(fare_config, "demo_charge_enabled", True)
    monkeypatch.setattr(fare_config, "demo_charge_amount", 1)
    ord_demo = client.post(
        "/payments/orders",
        json={
            "item_type": "single_ride",
            "amount_inr": 999,
            "idempotency_key": "consistency-demo-1",
            "origin_stop_id": 1,
            "dest_stop_id": 4,
            "category": "student",
            "passengers": 2,
            "itinerary_legs": calc_legs,
        },
    ).json()
    assert ord_demo["calculated_fare_inr"] == first["total_fare"]
    assert ord_demo["total_km"] == first["total_km"]
    assert ord_demo["amount_inr"] == 1
    assert ord_demo["demo_charge_applied"] is True

    # Demo charge OFF: charges real calculated fare
    monkeypatch.setattr(fare_config, "demo_charge_enabled", False)
    monkeypatch.setattr(fare_config, "max_payment_amount", 500)
    ord_real = client.post(
        "/payments/orders",
        json={
            "item_type": "single_ride",
            "amount_inr": 1,  # tampered low amount ignored
            "idempotency_key": "consistency-real-1",
            "origin_stop_id": 1,
            "dest_stop_id": 4,
            "category": "student",
            "passengers": 2,
            "itinerary_legs": calc_legs,
        },
    ).json()
    assert ord_real["amount_inr"] == first["total_fare"]
    assert ord_real["demo_charge_applied"] is False


def test_admin_edit_rate_per_km_updates_fares(client, monkeypatch):
    monkeypatch.setattr(fare_config, "rate_per_km", 5.0)
    r5 = client.get("/fare/estimate", params={"from": 1, "to": 3}).json()

    upd = client.patch(
        "/admin/fare-config",
        json={"rate_per_km": 10.0},
        headers={"X-Admin-Key": ADMIN_API_KEY},
    )
    assert upd.status_code == 200
    assert upd.json()["rate_per_km"] == 10.0

    r10 = client.get("/fare/estimate", params={"from": 1, "to": 3}).json()
    assert r10["total_fare"] >= r5["total_fare"]

    # Restore default rate
    monkeypatch.setattr(fare_config, "rate_per_km", 5.0)
