"""Smart Fare & Pass UPI QR payment router (manual verification demo)."""

from __future__ import annotations

import hashlib
import hmac
import json
import re
import secrets
import time
from collections import defaultdict, deque
from datetime import datetime, timedelta
from pathlib import Path
from urllib.parse import quote

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.config import (
    MAX_PAYMENT_AMOUNT,
    MERCHANT_NAME,
    MERCHANT_UPI_ID,
    PAYMENT_MODE,
    QR_SIGNING_KEY,
    mask_upi_id,
)
from app.database import get_db
from app.models import PaymentOrder, TransitPass
from app.schemas import (
    CreateOrderRequest,
    PassVerifyOut,
    PaymentOrderOut,
    SubmitUtrRequest,
    TransitPassOut,
)

router = APIRouter(prefix="/payments", tags=["payments"])

_ORDER_EXPIRY_MINUTES = 10
_UTR_REGEX = re.compile(r"^[0-9]{12}$")

_UPLOAD_DIR = Path(__file__).resolve().parent.parent.parent / "uploads"
_STATIC_QR_PNG = _UPLOAD_DIR / "static_qr.png"
_STATIC_QR_JPG = _UPLOAD_DIR / "static_qr.jpg"

_RATE_WINDOW_S = 60.0
_CREATE_LIMIT = 20
_UTR_LIMIT = 15
_create_buckets: dict[str, deque[float]] = defaultdict(deque)
_utr_buckets: dict[str, deque[float]] = defaultdict(deque)


def _check_rate(buckets: dict[str, deque[float]], key: str, limit: int) -> None:
    now = time.monotonic()
    q = buckets[key]
    while q and (now - q[0]) > _RATE_WINDOW_S:
        q.popleft()
    if len(q) >= limit:
        raise HTTPException(
            status_code=429,
            detail="Too many payment requests. Please wait a minute and retry.",
        )
    q.append(now)


def get_static_qr_path() -> Path | None:
    """Return the path to the uploaded static QR image if present."""
    if _STATIC_QR_PNG.exists():
        return _STATIC_QR_PNG
    if _STATIC_QR_JPG.exists():
        return _STATIC_QR_JPG
    return None


def build_upi_uri(order_code: str, amount_inr: int) -> str | None:
    """Build standard UPI deep-link URI when in upi_qr mode."""
    if PAYMENT_MODE != "upi_qr" or not MERCHANT_UPI_ID:
        return None
    pa = quote(MERCHANT_UPI_ID, safe="@._-")
    pn = quote(MERCHANT_NAME, safe="")
    tn = quote(order_code, safe="")
    tr = quote(order_code, safe="")
    return f"upi://pay?pa={pa}&pn={pn}&am={amount_inr}&cu=INR&tn={tn}&tr={tr}"


def sign_pass_data(
    pass_code: str,
    order_code: str,
    amount_inr: int,
    valid_until: datetime,
) -> tuple[str, str]:
    """Create HMAC-SHA256 signed QR payload token and signature."""
    payload_obj = {
        "pass_code": pass_code,
        "order_code": order_code,
        "amount_inr": amount_inr,
        "valid_until": valid_until.isoformat(),
    }
    raw_json = json.dumps(payload_obj, separators=(",", ":"), sort_keys=True)
    sig = hmac.new(
        QR_SIGNING_KEY.encode("utf-8"),
        raw_json.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    token_obj = {**payload_obj, "sig": sig}
    return json.dumps(token_obj, separators=(",", ":")), sig


def verify_pass_token(token: str, now: datetime | None = None) -> PassVerifyOut:
    """Verify an HMAC-signed pass QR token for authenticity and expiry."""
    try:
        data = json.loads(token)
        sig = str(data.get("sig", ""))
        pass_code = str(data.get("pass_code", ""))
        order_code = str(data.get("order_code", ""))
        amount_inr = int(data.get("amount_inr", 0))
        valid_until_str = str(data.get("valid_until", ""))
        valid_until = datetime.fromisoformat(valid_until_str)
    except Exception:
        return PassVerifyOut(valid=False, reason="Malformed pass token")

    payload_obj = {
        "pass_code": pass_code,
        "order_code": order_code,
        "amount_inr": amount_inr,
        "valid_until": valid_until.isoformat(),
    }
    raw_json = json.dumps(payload_obj, separators=(",", ":"), sort_keys=True)
    expected_sig = hmac.new(
        QR_SIGNING_KEY.encode("utf-8"),
        raw_json.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()

    if not hmac.compare_digest(sig, expected_sig):
        return PassVerifyOut(valid=False, reason="Invalid signature")

    ref_now = now or datetime.utcnow()
    if ref_now > valid_until:
        return PassVerifyOut(
            valid=False,
            reason="Pass expired",
            pass_code=pass_code,
            valid_until=valid_until,
        )

    return PassVerifyOut(
        valid=True,
        pass_code=pass_code,
        valid_until=valid_until,
    )


def refresh_order_expiry(order: PaymentOrder, db: Session) -> None:
    """Transition CREATED or PENDING_VERIFICATION orders to EXPIRED after 10 min."""
    if order.status in ("CREATED", "PENDING_VERIFICATION"):
        if datetime.utcnow() > order.expires_at:
            order.status = "EXPIRED"
            db.commit()
            db.refresh(order)


def serialize_order(order: PaymentOrder) -> PaymentOrderOut:
    """Serialize a PaymentOrder safely (masking UPI ID and UTR)."""
    now = datetime.utcnow()
    secs_left = max(0, int((order.expires_at - now).total_seconds()))
    if order.status not in ("CREATED", "PENDING_VERIFICATION"):
        secs_left = 0

    static_qr = get_static_qr_path() is not None
    utr_last4 = order.utr[-4:] if order.utr and len(order.utr) >= 4 else None

    pass_out = None
    if order.status == "PAID" and order.issued_pass is not None:
        p = order.issued_pass
        pass_out = TransitPassOut(
            pass_code=p.pass_code,
            item_label=p.item_label,
            amount_inr=p.amount_inr,
            issued_at=p.issued_at,
            valid_until=p.valid_until,
            qr_payload=p.qr_payload,
            signature=p.signature,
        )

    return PaymentOrderOut(
        order_code=order.order_code,
        item_type=order.item_type,
        item_label=order.item_label,
        amount_inr=order.amount_inr,
        status=order.status,
        payment_mode=order.payment_mode,
        payee_name=MERCHANT_NAME,
        masked_upi_id=mask_upi_id(MERCHANT_UPI_ID),
        upi_uri=build_upi_uri(order.order_code, order.amount_inr),
        has_static_qr=static_qr,
        static_qr_url="/payments/static-qr" if static_qr else None,
        utr_last4=utr_last4,
        rejection_reason=order.rejection_reason,
        created_at=order.created_at,
        expires_at=order.expires_at,
        paid_at=order.paid_at,
        seconds_remaining=secs_left,
        issued_pass=pass_out,
    )


def _item_label_for(item_type: str, amount_inr: int) -> str:
    if item_type == "day_pass":
        return "Hubli-Dharwad Day Pass"
    if item_type == "test_1":
        return "Demo Test Ticket (Rs 1)"
    return f"Single Ride Ticket (Rs {amount_inr})"


@router.get("/config")
def get_public_payment_config() -> dict:
    """Return safe payment mode info for the passenger Pay screen."""
    static_qr = get_static_qr_path() is not None
    return {
        "payment_mode": PAYMENT_MODE,
        "payee_name": MERCHANT_NAME,
        "masked_upi_id": mask_upi_id(MERCHANT_UPI_ID),
        "max_payment_amount": MAX_PAYMENT_AMOUNT,
        "has_static_qr": static_qr,
        "static_qr_url": "/payments/static-qr" if static_qr else None,
    }


@router.get("/static-qr")
def serve_static_qr():
    """Serve the admin-uploaded fallback static UPI QR image."""
    path = get_static_qr_path()
    if path is None:
        raise HTTPException(status_code=404, detail="Static QR not uploaded yet")
    media_type = "image/png" if path.suffix == ".png" else "image/jpeg"
    return FileResponse(path, media_type=media_type)


@router.post("/orders", response_model=PaymentOrderOut)
def create_payment_order(
    payload: CreateOrderRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> PaymentOrderOut:
    """Create an idempotent UPI QR payment order (10-minute expiry)."""
    client_ip = request.client.host if request.client else "unknown"
    _check_rate(_create_buckets, client_ip, _CREATE_LIMIT)

    if payload.amount_inr < 1 or payload.amount_inr > MAX_PAYMENT_AMOUNT:
        raise HTTPException(
            status_code=422,
            detail=f"Amount must be between Rs 1 and Rs {MAX_PAYMENT_AMOUNT}",
        )

    # Idempotent lookup
    existing = (
        db.query(PaymentOrder)
        .filter(PaymentOrder.idempotency_key == payload.idempotency_key)
        .first()
    )
    if existing is not None:
        refresh_order_expiry(existing, db)
        return serialize_order(existing)

    now = datetime.utcnow()
    order_code = f"ORD-{now.strftime('%H%M%S')}-{secrets.token_hex(3).upper()}"
    order = PaymentOrder(
        order_code=order_code,
        idempotency_key=payload.idempotency_key,
        item_type=payload.item_type,
        item_label=_item_label_for(payload.item_type, payload.amount_inr),
        origin_stop_id=payload.origin_stop_id,
        dest_stop_id=payload.dest_stop_id,
        amount_inr=payload.amount_inr,
        status="CREATED",
        payment_mode=PAYMENT_MODE,
        created_at=now,
        expires_at=now + timedelta(minutes=_ORDER_EXPIRY_MINUTES),
    )
    db.add(order)
    db.commit()
    db.refresh(order)
    return serialize_order(order)


@router.get("/orders/{order_code}", response_model=PaymentOrderOut)
def get_payment_order(
    order_code: str,
    db: Session = Depends(get_db),
) -> PaymentOrderOut:
    """Poll payment order status, countdown, and issued pass if PAID."""
    order = (
        db.query(PaymentOrder)
        .filter(PaymentOrder.order_code == order_code)
        .first()
    )
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")

    refresh_order_expiry(order, db)
    return serialize_order(order)


@router.post("/orders/{order_code}/submit-utr", response_model=PaymentOrderOut)
def submit_utr(
    order_code: str,
    payload: SubmitUtrRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> PaymentOrderOut:
    """Submit 12-digit UTR after paying -> transitions to PENDING_VERIFICATION."""
    client_ip = request.client.host if request.client else "unknown"
    _check_rate(_utr_buckets, client_ip, _UTR_LIMIT)

    utr = payload.utr.strip()
    if not _UTR_REGEX.match(utr):
        raise HTTPException(
            status_code=422,
            detail="UTR must be exactly 12 numeric digits",
        )

    order = (
        db.query(PaymentOrder)
        .filter(PaymentOrder.order_code == order_code)
        .first()
    )
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")

    refresh_order_expiry(order, db)
    if order.status == "EXPIRED":
        raise HTTPException(
            status_code=409,
            detail="Order has expired. Please create a new order.",
        )
    if order.status == "PAID":
        return serialize_order(order)
    if order.status not in ("CREATED", "REJECTED"):
        raise HTTPException(
            status_code=409,
            detail=f"Cannot submit UTR in state {order.status}",
        )

    # Reject duplicate UTR used on any other order
    dup = (
        db.query(PaymentOrder)
        .filter(
            PaymentOrder.utr == utr,
            PaymentOrder.order_code != order_code,
        )
        .first()
    )
    if dup is not None:
        raise HTTPException(
            status_code=409,
            detail="This UTR has already been used on another order.",
        )

    order.utr = utr
    order.rejection_reason = None
    order.status = "PENDING_VERIFICATION"
    db.commit()
    db.refresh(order)
    return serialize_order(order)


@router.get("/passes/verify", response_model=PassVerifyOut)
def verify_pass_endpoint(
    token: str = Query(..., description="Signed pass QR JSON token"),
) -> PassVerifyOut:
    """Verify an HMAC-signed transit pass QR token."""
    return verify_pass_token(token)
