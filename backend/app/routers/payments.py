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
    MERCHANT_NAME,
    MERCHANT_UPI_ID,
    PAYMENT_MODE,
    QR_SIGNING_KEY,
    mask_upi_id,
)
from app.database import get_db
from app.models import PaymentOrder, TransitPass
from app.schemas import (
    CancelOrderRequest,
    CreateOrderRequest,
    FareCalculateRequest,
    PassVerifyOut,
    PaymentOrderOut,
    SubmitUtrRequest,
    TransitPassOut,
)
from app.services.fare import fare_config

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


def build_refund_upi_uri(
    refund_upi_id: str | None, order_code: str, amount_inr: int
) -> str | None:
    """Build a standard UPI deep-link URI to refund a passenger's UPI ID."""
    if not refund_upi_id or "@" not in refund_upi_id:
        return None
    pa = quote(refund_upi_id.strip(), safe="@._-")
    pn = quote("TransitAI Passenger Refund", safe="")
    tn = quote(f"REFUND-{order_code}", safe="")
    tr = quote(f"RFND-{order_code}", safe="")
    return f"upi://pay?pa={pa}&pn={pn}&am={amount_inr}&cu=INR&tn={tn}&tr={tr}"


def sign_pass_data(
    pass_code: str,
    order_code: str,
    amount_inr: int,
    valid_until: datetime,
    total_km: float = 0.0,
    calculated_fare_inr: int = 1,
    category: str = "general",
    passengers: int = 1,
    itinerary_summary: str | None = None,
) -> tuple[str, str]:
    """Create HMAC-SHA256 signed QR payload token and signature."""
    payload_obj = {
        "pass_code": pass_code,
        "order_code": order_code,
        "amount_inr": amount_inr,
        "total_km": total_km,
        "calculated_fare_inr": calculated_fare_inr,
        "category": category,
        "passengers": passengers,
        "itinerary_summary": itinerary_summary or "",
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
        total_km = float(data.get("total_km", 0.0))
        calculated_fare_inr = int(data.get("calculated_fare_inr", amount_inr))
        category = str(data.get("category", "general"))
        passengers = int(data.get("passengers", 1))
        itinerary_summary = str(data.get("itinerary_summary", ""))
        valid_until_str = str(data.get("valid_until", ""))
        valid_until = datetime.fromisoformat(valid_until_str)
    except Exception:
        return PassVerifyOut(valid=False, reason="Malformed pass token")

    payload_obj = {
        "pass_code": pass_code,
        "order_code": order_code,
        "amount_inr": amount_inr,
        "total_km": total_km,
        "calculated_fare_inr": calculated_fare_inr,
        "category": category,
        "passengers": passengers,
        "itinerary_summary": itinerary_summary,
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
            total_km=total_km,
            calculated_fare_inr=calculated_fare_inr,
            category=category,
            passengers=passengers,
            itinerary_summary=itinerary_summary or None,
            valid_until=valid_until,
        )

    return PassVerifyOut(
        valid=True,
        pass_code=pass_code,
        total_km=total_km,
        calculated_fare_inr=calculated_fare_inr,
        category=category,
        passengers=passengers,
        itinerary_summary=itinerary_summary or None,
        valid_until=valid_until,
    )


def refresh_order_expiry(order: PaymentOrder, db: Session) -> None:
    """Transition CREATED or PENDING_VERIFICATION orders to EXPIRED after 10 min."""
    if order.status in ("CREATED", "PENDING_VERIFICATION"):
        if datetime.utcnow() > order.expires_at:
            order.status = "EXPIRED"
            db.commit()
            db.refresh(order)


def _itinerary_summary_from_json(raw_json: str | None) -> str | None:
    if not raw_json:
        return None
    try:
        legs = json.loads(raw_json)
        if not legs:
            return None
        parts = [
            f"{l['route_name']}: {l['from_stop_name']} → {l['to_stop_name']} ({l['km']} km)"
            for l in legs
        ]
        return " | ".join(parts)
    except Exception:
        return None


def serialize_order(order: PaymentOrder) -> PaymentOrderOut:
    """Serialize a PaymentOrder safely (masking UPI ID and UTR)."""
    now = datetime.utcnow()
    secs_left = max(0, int((order.expires_at - now).total_seconds()))
    if order.status not in ("CREATED", "PENDING_VERIFICATION"):
        secs_left = 0

    static_qr = get_static_qr_path() is not None
    utr_last4 = order.utr[-4:] if order.utr and len(order.utr) >= 4 else None
    summary = _itinerary_summary_from_json(order.itinerary_json)

    pass_out = None
    if order.status == "PAID" and order.issued_pass is not None:
        p = order.issued_pass
        pass_out = TransitPassOut(
            pass_code=p.pass_code,
            item_label=p.item_label,
            amount_inr=p.amount_inr,
            total_km=p.total_km,
            calculated_fare_inr=p.calculated_fare_inr,
            category=p.category,
            passengers=p.passengers,
            itinerary_summary=_itinerary_summary_from_json(p.itinerary_json),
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
        calculated_fare_inr=order.calculated_fare_inr,
        total_km=order.total_km,
        category=order.category,
        passengers=order.passengers,
        itinerary_summary=summary,
        demo_charge_applied=(order.amount_inr != order.calculated_fare_inr),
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
        refund_status=order.refund_status,
        refund_amount_inr=order.refund_amount_inr,
        refund_reason=order.refund_reason,
        refund_utr=order.refund_utr,
        cancelled_at=order.cancelled_at,
        refunded_at=order.refunded_at,
        issued_pass=pass_out,
    )


def _item_label_for(item_type: str, amount_inr: int) -> str:
    if item_type == "day_pass":
        return f"Hubli-Dharwad Day Pass (Rs {amount_inr})"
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
        "max_payment_amount": fare_config.max_payment_amount,
        "demo_charge_enabled": fare_config.demo_charge_enabled,
        "demo_charge_amount": fare_config.demo_charge_amount,
        "day_pass_fare": fare_config.day_pass_fare,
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
    """Create an idempotent UPI QR payment order with server-side fare computation."""
    client_ip = request.client.host if request.client else "unknown"
    _check_rate(_create_buckets, client_ip, _CREATE_LIMIT)

    # Idempotent lookup first
    existing = (
        db.query(PaymentOrder)
        .filter(PaymentOrder.idempotency_key == payload.idempotency_key)
        .first()
    )
    if existing is not None:
        refresh_order_expiry(existing, db)
        return serialize_order(existing)

    # Recompute fare server-side (never trust client amount_inr for itineraries/passes)
    total_km = 0.0
    itinerary_json: str | None = None
    cat = payload.category if payload.category in fare_config.category_discounts else "general"
    pax = max(1, min(10, payload.passengers))

    if payload.item_type == "test_1":
        calculated_fare = 1
        charged_amount = 1
    elif payload.item_type == "day_pass":
        calculated_fare = fare_config.day_pass_fare
        charged_amount = (
            fare_config.demo_charge_amount
            if fare_config.demo_charge_enabled
            else calculated_fare
        )
    else:
        # single_ride: compute from itinerary_legs or origin/dest stops
        from app.routers.fare import calculate_itinerary_fare, estimate_fare

        if payload.itinerary_legs:
            bd = calculate_itinerary_fare(
                FareCalculateRequest(
                    legs=payload.itinerary_legs,
                    category=cat,
                    passengers=pax,
                ),
                db=db,
            )
            total_km = bd.total_km
            calculated_fare = bd.total_fare
            itinerary_json = json.dumps([l.model_dump() for l in bd.legs])
        elif payload.origin_stop_id is not None and payload.dest_stop_id is not None:
            bd = estimate_fare(
                from_stop_id=payload.origin_stop_id,
                to_stop_id=payload.dest_stop_id,
                category=cat,
                passengers=pax,
                db=db,
            )
            total_km = bd.total_km
            calculated_fare = bd.total_fare
            itinerary_json = json.dumps([l.model_dump() for l in bd.legs])
        else:
            # Generic single ride without stop pair -> min_fare * pax
            calculated_fare = fare_config.min_fare * pax

        charged_amount = (
            fare_config.demo_charge_amount
            if fare_config.demo_charge_enabled
            else calculated_fare
        )

    if charged_amount < 1 or charged_amount > fare_config.max_payment_amount:
        raise HTTPException(
            status_code=422,
            detail=(
                f"Charged amount Rs {charged_amount} exceeds MAX_PAYMENT_AMOUNT "
                f"(Rs {fare_config.max_payment_amount}). Enable Demo Charge mode in Admin or increase MAX_PAYMENT_AMOUNT."
            ),
        )

    now = datetime.utcnow()
    order_code = f"ORD-{now.strftime('%H%M%S')}-{secrets.token_hex(3).upper()}"
    order = PaymentOrder(
        order_code=order_code,
        idempotency_key=payload.idempotency_key,
        item_type=payload.item_type,
        item_label=_item_label_for(payload.item_type, calculated_fare),
        origin_stop_id=payload.origin_stop_id,
        dest_stop_id=payload.dest_stop_id,
        total_km=total_km,
        category=cat,
        passengers=pax,
        calculated_fare_inr=calculated_fare,
        itinerary_json=itinerary_json,
        amount_inr=charged_amount,
        status="CREATED",
        payment_mode=PAYMENT_MODE,
        created_at=now,
        expires_at=now + timedelta(minutes=_ORDER_EXPIRY_MINUTES),
    )
    db.add(order)
    db.commit()
    db.refresh(order)
    return serialize_order(order)


@router.get("/orders", response_model=list[PaymentOrderOut])
def list_payment_orders(
    codes: str | None = Query(None, description="Optional comma-separated order codes"),
    limit: int = Query(25, ge=1, le=100),
    db: Session = Depends(get_db),
) -> list[PaymentOrderOut]:
    """List recent passenger payment orders (safely masked) for transaction history."""
    q = db.query(PaymentOrder).order_by(PaymentOrder.created_at.desc())
    if codes:
        code_list = [c.strip() for c in codes.split(",") if c.strip()]
        if code_list:
            q = q.filter(PaymentOrder.order_code.in_(code_list))
    orders = q.limit(limit).all()
    for o in orders:
        refresh_order_expiry(o, db)
    return [serialize_order(o) for o in orders]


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


@router.post("/orders/{order_code}/cancel", response_model=PaymentOrderOut)
def cancel_payment_order(
    order_code: str,
    payload: CancelOrderRequest | None = None,
    db: Session = Depends(get_db),
) -> PaymentOrderOut:
    """Cancel a PAID booking and initiate a refund request."""
    order = (
        db.query(PaymentOrder)
        .filter(PaymentOrder.order_code == order_code)
        .first()
    )
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")

    if order.status in ("CANCELLED", "REFUNDED"):
        return serialize_order(order)

    if order.status != "PAID":
        raise HTTPException(
            status_code=409,
            detail=f"Only paid bookings can be cancelled (current state: {order.status})",
        )

    req = payload or CancelOrderRequest()
    order.status = "CANCELLED"
    order.refund_status = "REQUESTED"
    order.refund_amount_inr = order.amount_inr
    order.refund_reason = req.reason.strip()
    order.refund_upi_id = (req.refund_upi_id or "").strip() or None
    order.cancelled_at = datetime.utcnow()
    db.commit()
    db.refresh(order)
    return serialize_order(order)


@router.get("/passes/verify", response_model=PassVerifyOut)
def verify_pass_endpoint(
    token: str = Query(..., description="Signed pass QR JSON token or PASS-XXXXXXXX code"),
    db: Session = Depends(get_db),
) -> PassVerifyOut:
    """Verify an HMAC-signed transit pass QR token or look up a PASS-* code."""
    clean = token.strip()
    if clean.upper().startswith("PASS-"):
        p = (
            db.query(TransitPass)
            .filter(TransitPass.pass_code == clean.upper())
            .first()
        )
        if p is None:
            return PassVerifyOut(valid=False, reason="Pass code not found")
        if p.order and p.order.status in ("CANCELLED", "REFUNDED"):
            return PassVerifyOut(
                valid=False,
                reason="Pass cancelled / refunded",
                pass_code=p.pass_code,
            )
        return verify_pass_token(p.qr_payload)

    res = verify_pass_token(clean)
    if res.valid and res.pass_code:
        p = (
            db.query(TransitPass)
            .filter(TransitPass.pass_code == res.pass_code)
            .first()
        )
        if p is not None and p.order and p.order.status in ("CANCELLED", "REFUNDED"):
            return PassVerifyOut(
                valid=False,
                reason="Pass cancelled / refunded",
                pass_code=res.pass_code,
            )
    return res
