"""Tests for passenger service notifications and admin incident broadcasts."""

from app.config import ADMIN_API_KEY


def test_admin_notification_requires_auth(client):
    res = client.post(
        "/admin/notifications",
        json={
            "title": "Bus Breakdown",
            "message": "Bus stalled near Vidyanagar",
            "notif_type": "breakdown",
        },
    )
    assert res.status_code in (401, 403)


def test_create_list_and_resolve_notification(client):
    headers = {"X-Admin-Key": ADMIN_API_KEY}
    create_res = client.post(
        "/admin/notifications",
        headers=headers,
        json={
            "title": "Bus KA-25-F-104 Breakdown",
            "message": "Mechanical issue near Toll Naka. Replacement bus dispatched.",
            "notif_type": "breakdown",
            "route_id": 1,
        },
    )
    assert create_res.status_code == 200
    created = create_res.json()
    assert created["title"] == "Bus KA-25-F-104 Breakdown"
    assert created["notif_type"] == "breakdown"
    assert created["route_id"] == 1
    assert created["active"] == 1

    list_res = client.get("/notifications")
    assert list_res.status_code == 200
    items = list_res.json()
    assert any(item["id"] == created["id"] for item in items)

    del_res = client.delete(f"/admin/notifications/{created['id']}", headers=headers)
    assert del_res.status_code == 200
    assert del_res.json()["resolved"] is True

    list_after = client.get("/notifications").json()
    assert all(item["id"] != created["id"] for item in list_after)


def test_disruption_creates_and_reset_clears_notification(client):
    headers = {"X-Admin-Key": ADMIN_API_KEY}
    disrupt_res = client.post(
        "/admin/disruption",
        headers=headers,
        params={"route_id": 1, "delay_minutes": 8, "breakdown": True},
    )
    assert disrupt_res.status_code == 200

    items = client.get("/notifications").json()
    assert any(
        item["notif_type"] == "breakdown" and item["route_id"] == 1
        for item in items
    )

    reset_res = client.post("/admin/disruption/reset", headers=headers)
    assert reset_res.status_code == 200

    items_after = client.get("/notifications").json()
    assert not any(
        item["notif_type"] == "breakdown" and item["route_id"] == 1
        for item in items_after
    )
