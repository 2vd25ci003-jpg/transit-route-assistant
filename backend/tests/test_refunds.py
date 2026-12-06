"""Tests for booking cancellation, admin refunds, pass invalidation, and incident auto-refunds."""

from app.config import ADMIN_API_KEY


def _create_paid_order(client, idem_key: str, utr: str) -> dict:
    headers = {"X-Admin-Key": ADMIN_API_KEY}
    r1 = client.post(
        "/payments/orders",
        json={"item_type": "test_1", "amount_inr": 1, "idempotency_key": idem_key},
    )
    assert r1.status_code == 200, r1.text
    code = r1.json()["order_code"]
    r2 = client.post(f"/payments/orders/{code}/submit-utr", json={"utr": utr})
    assert r2.status_code == 200, r2.text
    r3 = client.post(f"/admin/payments/orders/{code}/approve", headers=headers)
    assert r3.status_code == 200, r3.text
    return client.get(f"/payments/orders/{code}").json()


def test_customer_cancel_invalidates_pass_and_admin_refunds(client):
    headers = {"X-Admin-Key": ADMIN_API_KEY}
    paid = _create_paid_order(client, "k-refund-1", "777711112222")
    code = paid["order_code"]
    pass_code = paid["issued_pass"]["pass_code"]

    # Pass is initially valid
    v1 = client.get("/payments/passes/verify", params={"token": pass_code}).json()
    assert v1["valid"] is True

    # Customer cancels booking
    cancel_res = client.post(
        f"/payments/orders/{code}/cancel",
        json={"reason": "Change of travel plans", "refund_upi_id": "user@okaxis"},
    )
    assert cancel_res.status_code == 200
    cancelled = cancel_res.json()
    assert cancelled["status"] == "CANCELLED"
    assert cancelled["refund_status"] == "REQUESTED"
    assert cancelled["refund_amount_inr"] == 1
    assert cancelled["issued_pass"] is None

    # Pass verification now rejects cancelled pass
    v2 = client.get("/payments/passes/verify", params={"token": pass_code}).json()
    assert v2["valid"] is False
    assert "cancelled" in v2["reason"].lower()

    # Admin ledger exposes real UPI deep link for refunding customer
    ledger_pre = client.get("/admin/payments/orders", headers=headers).json()
    match = next(o for o in ledger_pre["orders"] if o["order_code"] == code)
    assert match["refund_upi_id"] == "user@okaxis"
    assert match["refund_upi_uri"].startswith("upi://pay?pa=user@okaxis")
    assert "am=1" in match["refund_upi_uri"]

    # Admin processes refund
    refund_res = client.post(
        f"/admin/payments/orders/{code}/refund",
        headers=headers,
        json={"refund_utr": "999988887777"},
    )
    assert refund_res.status_code == 200
    refunded = refund_res.json()
    assert refunded["status"] == "REFUNDED"
    assert refunded["refund_status"] == "REFUNDED"
    assert refunded["refund_utr"] == "999988887777"

    # Ledger reflects refunded totals
    ledger = client.get("/admin/payments/orders", headers=headers).json()
    assert ledger["refunded_count"] >= 1
    assert ledger["refunded_inr"] >= 1

    # Customer notification was created for the refund
    notifs = client.get("/notifications").json()
    assert any(
        n["notif_type"] == "refund" and code in n["title"]
        for n in notifs
    )


def test_accident_incident_auto_cancels_paid_orders_and_notifies(client):
    headers = {"X-Admin-Key": ADMIN_API_KEY}
    paid = _create_paid_order(client, "k-accident-1", "444455556666")
    code = paid["order_code"]

    notif_res = client.post(
        "/admin/notifications",
        headers=headers,
        json={
            "title": "Bus Accident Reported",
            "message": "Bus involved in minor accident near Vidyanagar.",
            "notif_type": "accident",
            "route_id": 1,
            "auto_refund_orders": True,
        },
    )
    assert notif_res.status_code == 200
    notif = notif_res.json()
    assert notif["notif_type"] == "accident"
    assert "refund" in notif["message"].lower()

    updated = client.get(f"/payments/orders/{code}").json()
    assert updated["status"] == "CANCELLED"
    assert updated["refund_status"] == "REQUESTED"
    assert "accident" in updated["refund_reason"].lower()


def test_passenger_order_history_endpoint(client):
    paid = _create_paid_order(client, "k-history-1", "888811112222")
    code = paid["order_code"]

    all_res = client.get("/payments/orders")
    assert all_res.status_code == 200
    items = all_res.json()
    assert any(item["order_code"] == code for item in items)

    filtered_res = client.get("/payments/orders", params={"codes": code})
    assert filtered_res.status_code == 200
    filtered = filtered_res.json()
    assert len(filtered) == 1
    assert filtered[0]["order_code"] == code
    assert filtered[0]["utr_last4"] == "2222"
