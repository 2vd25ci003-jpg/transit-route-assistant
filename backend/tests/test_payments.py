"""Tests for Smart Fare & Pass UPI QR payments, state machine, HMAC passes, and security."""

import json
from datetime import datetime, timedelta

from sqlalchemy.orm import sessionmaker

from app.config import ADMIN_API_KEY, MAX_PAYMENT_AMOUNT, mask_upi_id
from app.models import PaymentOrder, TransitPass
from app.routers import payments as pay_router


def test_mask_upi_id():
    assert mask_upi_id("alice.dev@okicici") == "al***@okicici"
    assert mask_upi_id("a@upi") == "a***@upi"
    assert mask_upi_id("") == "Not configured"


def test_amount_limits_and_rs1_demo(client, monkeypatch):
    from app.services.fare import fare_config

    # Below 1 -> 422
    r0 = client.post(
        "/payments/orders",
        json={"item_type": "test_1", "amount_inr": 0, "idempotency_key": "k-zero"},
    )
    assert r0.status_code == 422

    # When demo_charge_enabled=False and fare exceeds MAX_PAYMENT_AMOUNT -> 422
    monkeypatch.setattr(fare_config, "demo_charge_enabled", False)
    monkeypatch.setattr(fare_config, "max_payment_amount", 10)
    r_high = client.post(
        "/payments/orders",
        json={
            "item_type": "day_pass",
            "idempotency_key": "k-high",
        },
    )
    assert r_high.status_code == 422

    # Rs 1 allowed
    r1 = client.post(
        "/payments/orders",
        json={"item_type": "test_1", "amount_inr": 1, "idempotency_key": "k-rs1-ok"},
    )
    assert r1.status_code == 200
    assert r1.json()["amount_inr"] == 1
    assert r1.json()["status"] == "CREATED"


def test_order_creation_idempotency(client):
    payload = {
        "item_type": "single_ride",
        "amount_inr": 15,
        "idempotency_key": "idem-unique-12345",
    }
    first = client.post("/payments/orders", json=payload)
    second = client.post("/payments/orders", json=payload)
    assert first.status_code == 200
    assert second.status_code == 200
    assert first.json()["order_code"] == second.json()["order_code"]


def test_upi_link_format_in_upi_qr_mode(client, monkeypatch):
    monkeypatch.setattr(pay_router, "PAYMENT_MODE", "upi_qr")
    monkeypatch.setattr(pay_router, "MERCHANT_UPI_ID", "owner@okaxis")
    monkeypatch.setattr(pay_router, "MERCHANT_NAME", "Hubli Transit")

    resp = client.post(
        "/payments/orders",
        json={"item_type": "test_1", "amount_inr": 1, "idempotency_key": "k-upi-link"},
    )
    assert resp.status_code == 200
    data = resp.json()
    code = data["order_code"]
    assert data["masked_upi_id"] == "ow***@okaxis"
    assert data["upi_uri"] == (
        f"upi://pay?pa=owner@okaxis&pn=Hubli%20Transit&am=1&cu=INR&tn={code}&tr={code}"
    )


def test_utr_validation_duplicate_rejection_and_approval_flow(client, test_engine):
    o1 = client.post(
        "/payments/orders",
        json={"item_type": "test_1", "amount_inr": 1, "idempotency_key": "k-flow-1"},
    ).json()
    o2 = client.post(
        "/payments/orders",
        json={"item_type": "test_1", "amount_inr": 1, "idempotency_key": "k-flow-2"},
    ).json()

    # Invalid UTR (non-numeric or wrong length)
    bad = client.post(
        f"/payments/orders/{o1['order_code']}/submit-utr",
        json={"utr": "12345678901A"},
    )
    assert bad.status_code == 422

    # Valid 12-digit UTR -> PENDING_VERIFICATION
    ok = client.post(
        f"/payments/orders/{o1['order_code']}/submit-utr",
        json={"utr": "123456789012"},
    )
    assert ok.status_code == 200
    assert ok.json()["status"] == "PENDING_VERIFICATION"
    assert ok.json()["issued_pass"] is None  # No pass before approval

    # Duplicate UTR on another order -> 409
    dup = client.post(
        f"/payments/orders/{o2['order_code']}/submit-utr",
        json={"utr": "123456789012"},
    )
    assert dup.status_code == 409

    # Approve o1 -> PAID + pass issued once
    app_resp = client.post(
        f"/admin/payments/orders/{o1['order_code']}/approve",
        headers={"X-Admin-Key": ADMIN_API_KEY},
    )
    assert app_resp.status_code == 200
    assert app_resp.json()["status"] == "PAID"

    # Second approve is idempotent and does not issue a second pass
    app_resp2 = client.post(
        f"/admin/payments/orders/{o1['order_code']}/approve",
        headers={"X-Admin-Key": ADMIN_API_KEY},
    )
    assert app_resp2.status_code == 200

    # Poll order -> PAID with signed pass & UTR last 4
    polled = client.get(f"/payments/orders/{o1['order_code']}").json()
    assert polled["status"] == "PAID"
    assert polled["utr_last4"] == "9012"
    assert polled["issued_pass"] is not None
    token = polled["issued_pass"]["qr_payload"]

    # Verify pass signature: valid by JSON token AND by PASS-* code
    v_ok = client.get("/payments/passes/verify", params={"token": token}).json()
    assert v_ok["valid"] is True

    v_code = client.get(
        "/payments/passes/verify",
        params={"token": polled["issued_pass"]["pass_code"]},
    ).json()
    assert v_code["valid"] is True
    assert v_code["pass_code"] == polled["issued_pass"]["pass_code"]

    v_missing = client.get(
        "/payments/passes/verify", params={"token": "PASS-NOTEXIST"}
    ).json()
    assert v_missing["valid"] is False

    tampered_obj = json.loads(token)
    tampered_obj["amount_inr"] = 999
    v_bad = client.get(
        "/payments/passes/verify",
        params={"token": json.dumps(tampered_obj)},
    ).json()
    assert v_bad["valid"] is False
    assert v_bad["reason"] == "Invalid signature"

    # Expired pass token check
    expired_token, _ = pay_router.sign_pass_data(
        pass_code="PASS-EXPIRED",
        order_code=o1["order_code"],
        amount_inr=1,
        valid_until=datetime.utcnow() - timedelta(minutes=1),
    )
    v_exp = client.get("/payments/passes/verify", params={"token": expired_token}).json()
    assert v_exp["valid"] is False
    assert v_exp["reason"] == "Pass expired"

    # Verify only 1 TransitPass row exists for o1
    Session = sessionmaker(bind=test_engine)
    db = Session()
    order_row = db.query(PaymentOrder).filter_by(order_code=o1["order_code"]).first()
    pass_count = db.query(TransitPass).filter_by(order_id=order_row.id).count()
    db.close()
    assert pass_count == 1


def test_reject_and_retry_flow(client):
    o = client.post(
        "/payments/orders",
        json={"item_type": "test_1", "amount_inr": 1, "idempotency_key": "k-reject-1"},
    ).json()
    client.post(
        f"/payments/orders/{o['order_code']}/submit-utr",
        json={"utr": "999988887777"},
    )
    rej = client.post(
        f"/admin/payments/orders/{o['order_code']}/reject",
        json={"reason": "UTR mismatch"},
        headers={"X-Admin-Key": ADMIN_API_KEY},
    )
    assert rej.status_code == 200
    assert rej.json()["status"] == "REJECTED"
    assert rej.json()["rejection_reason"] == "UTR mismatch"

    # User retries with a new UTR
    retry = client.post(
        f"/payments/orders/{o['order_code']}/submit-utr",
        json={"utr": "111122223333"},
    )
    assert retry.status_code == 200
    assert retry.json()["status"] == "PENDING_VERIFICATION"


def test_order_expiry_after_10_minutes(client, test_engine):
    o = client.post(
        "/payments/orders",
        json={"item_type": "test_1", "amount_inr": 1, "idempotency_key": "k-expire-1"},
    ).json()

    Session = sessionmaker(bind=test_engine)
    db = Session()
    row = db.query(PaymentOrder).filter_by(order_code=o["order_code"]).first()
    row.expires_at = datetime.utcnow() - timedelta(seconds=5)
    db.commit()
    db.close()

    polled = client.get(f"/payments/orders/{o['order_code']}")
    assert polled.status_code == 200
    assert polled.json()["status"] == "EXPIRED"

    # Cannot submit UTR to expired order
    sub = client.post(
        f"/payments/orders/{o['order_code']}/submit-utr",
        json={"utr": "555566667777"},
    )
    assert sub.status_code == 409


def test_static_qr_upload_validation(client):
    # Invalid file type
    bad = client.post(
        "/admin/payment-settings/static-qr",
        files={"file": ("evil.txt", b"not an image", "text/plain")},
        headers={"X-Admin-Key": ADMIN_API_KEY},
    )
    assert bad.status_code == 422

    # Valid minimal PNG header
    png_bytes = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR"
    ok = client.post(
        "/admin/payment-settings/static-qr",
        files={"file": ("qr.png", png_bytes, "image/png")},
        headers={"X-Admin-Key": ADMIN_API_KEY},
    )
    assert ok.status_code == 200
    assert ok.json()["has_static_qr"] is True
