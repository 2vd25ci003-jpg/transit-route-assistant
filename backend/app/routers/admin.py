"""Admin analytics router – protected by X-Admin-Key, using grouped SQL queries."""

from __future__ import annotations

import json
import statistics
from collections import defaultdict, deque
from datetime import datetime, timedelta
from pathlib import Path
import secrets
import time

import numpy as np
from fastapi import APIRouter, Depends, File, Header, HTTPException, Request, UploadFile
from sqlalchemy import extract, func
from sqlalchemy.orm import Session

from app.config import (
    ADMIN_API_KEY,
    MERCHANT_NAME,
    MERCHANT_UPI_ID,
    PAYMENT_MODE,
    mask_upi_id,
)
from app.database import get_db
from app.models import (
    Boarding,
    PaymentOrder,
    Route,
    ServiceNotification,
    Stop,
    TransitPass,
    Trip,
    VehiclePosition,
)
from app.routers.forecast import _get_model
from app.routers.payments import (
    _STATIC_QR_JPG,
    _STATIC_QR_PNG,
    _UPLOAD_DIR,
    _itinerary_summary_from_json,
    build_refund_upi_uri,
    get_static_qr_path,
    refresh_order_expiry,
    sign_pass_data,
)
from app.schemas import (
    AdminAnalyticsOut,
    AdminOrderOut,
    AdminRefundRequest,
    AdminRejectRequest,
    BunchingExperimentOut,
    FareConfigOut,
    FareConfigUpdateRequest,
    HourlyDemandPoint,
    NotificationCreateRequest,
    NotificationOut,
    PaymentSettingsOut,
    PaymentsLedgerOut,
    RouteHeadwayOut,
    StopDemandOut,
)
from app.services.fare import fare_config
from app.services.simulator import (
    load_route_geometries,
    realtime_simulator,
    run_bunching_experiment,
)

_RATE_LIMIT_WINDOW_S = 60.0
_RATE_LIMIT_MAX_REQUESTS = 60
_admin_rate_buckets: dict[str, deque[float]] = defaultdict(deque)


def _check_admin_rate_limit(request: Request) -> None:
    """Basic sliding-window rate limiter on admin endpoints."""
    client_ip = request.client.host if request.client else "unknown"
    now = time.monotonic()
    bucket = _admin_rate_buckets[client_ip]
    while bucket and (now - bucket[0]) > _RATE_LIMIT_WINDOW_S:
        bucket.popleft()
    if len(bucket) >= _RATE_LIMIT_MAX_REQUESTS:
        raise HTTPException(
            status_code=429,
            detail="Too many admin requests. Please retry shortly.",
        )
    bucket.append(now)


def verify_admin_key(
    request: Request,
    x_admin_key: str | None = Header(default=None, alias="X-Admin-Key"),
) -> str:
    """Validate the X-Admin-Key header against ADMIN_API_KEY."""
    _check_admin_rate_limit(request)
    if not ADMIN_API_KEY:
        raise HTTPException(
            status_code=503,
            detail="Admin API key is not configured on the server",
        )
    if not x_admin_key:
        raise HTTPException(status_code=401, detail="Missing X-Admin-Key header")
    if x_admin_key != ADMIN_API_KEY:
        raise HTTPException(status_code=403, detail="Invalid admin API key")
    return x_admin_key


router = APIRouter(
    prefix="/admin",
    tags=["admin"],
    dependencies=[Depends(verify_admin_key)],
)

_TARGET_HEADWAY_MIN = 10.0
_BUNCHING_HEADWAY_RATIO = 0.40
_BUNCHING_THRESHOLD_MIN = _TARGET_HEADWAY_MIN * _BUNCHING_HEADWAY_RATIO  # 4.0 min


@router.get("/analytics", response_model=AdminAnalyticsOut)
def get_admin_analytics(db: Session = Depends(get_db)) -> AdminAnalyticsOut:
    """Aggregate live fleet, headway variance, stop demand, and hourly series via grouped SQL."""
    total_stops = db.query(func.count(Stop.id)).scalar() or 0
    total_routes = db.query(func.count(Route.id)).scalar() or 0

    # Active vehicles: live simulator if active, otherwise 5-min DB window
    if realtime_simulator.engine is not None:
        active_vehicles = len(realtime_simulator.engine.get_active_vehicles())
    else:
        active_vehicles = 0

    if active_vehicles == 0:
        latest_vp_ts = db.query(func.max(VehiclePosition.ts)).scalar()
        if latest_vp_ts is not None:
            window_start = latest_vp_ts - timedelta(minutes=5)
            active_vehicles = (
                db.query(func.count(func.distinct(VehiclePosition.trip_id)))
                .filter(
                    VehiclePosition.ts >= window_start,
                    VehiclePosition.ts <= latest_vp_ts,
                )
                .scalar()
                or 0
            )

    # Grouped SQL: per-stop average and total boardings (eliminates N+1 per-stop queries)
    stop_totals = {
        row.stop_id: (float(row.avg_cnt), int(row.sum_cnt))
        for row in db.query(
            Boarding.stop_id,
            func.avg(Boarding.count).label("avg_cnt"),
            func.sum(Boarding.count).label("sum_cnt"),
        )
        .group_by(Boarding.stop_id)
        .all()
    }

    # Grouped SQL: per-(stop_id, hour) average boardings for peak hour & hourly series
    hour_expr = extract("hour", Boarding.ts)
    stop_hour_rows = (
        db.query(
            Boarding.stop_id,
            hour_expr.label("hr"),
            func.avg(Boarding.count).label("avg_cnt"),
        )
        .group_by(Boarding.stop_id, hour_expr)
        .all()
    )
    peak_hour_by_stop: dict[int, tuple[int, float]] = {}
    by_hour_all: dict[int, list[float]] = {}
    for row in stop_hour_rows:
        hr = int(row.hr)
        avg_val = float(row.avg_cnt)
        by_hour_all.setdefault(hr, []).append(avg_val)
        prev = peak_hour_by_stop.get(row.stop_id)
        if prev is None or avg_val > prev[1]:
            peak_hour_by_stop[row.stop_id] = (hr, avg_val)

    stops = db.query(Stop).order_by(Stop.id).all()
    stop_demands: list[StopDemandOut] = []
    for s in stops:
        avg_b, total_b = stop_totals.get(s.id, (0.0, 0))
        peak_h = peak_hour_by_stop.get(s.id, (8, 0.0))[0]
        stop_demands.append(
            StopDemandOut(
                stop_id=s.id,
                stop_name=s.name,
                lat=s.lat,
                lng=s.lng,
                avg_hourly_boardings=round(avg_b, 1),
                peak_hour=peak_h,
                total_boardings=total_b,
            )
        )

    # Batched query for recent trips & their VP timestamps
    routes = db.query(Route).order_by(Route.id).all()
    recent_trips_by_route: dict[int, list[Trip]] = {}
    for r in routes:
        trips = (
            db.query(Trip)
            .filter(Trip.route_id == r.id)
            .order_by(Trip.start_time.desc())
            .limit(12)
            .all()
        )
        trips.reverse()
        recent_trips_by_route[r.id] = trips

    all_trip_ids = [
        t.id for trips in recent_trips_by_route.values() for t in trips
    ]
    vps_by_trip: dict[int, list] = {}
    if all_trip_ids:
        vp_rows = (
            db.query(VehiclePosition.trip_id, VehiclePosition.ts)
            .filter(VehiclePosition.trip_id.in_(all_trip_ids))
            .order_by(VehiclePosition.trip_id, VehiclePosition.ts)
            .all()
        )
        for tid, ts in vp_rows:
            vps_by_trip.setdefault(tid, []).append(ts)

    route_headways: list[RouteHeadwayOut] = []
    all_headways: list[float] = []
    total_bunching_alerts = 0

    for r in routes:
        trip_times = [
            vps_by_trip[t.id]
            for t in recent_trips_by_route.get(r.id, [])
            if t.id in vps_by_trip
        ]
        headways: list[float] = []
        bunching_count = 0
        for idx in range(len(trip_times) - 1):
            t_a, t_b = trip_times[idx], trip_times[idx + 1]
            start_gap = (t_b[0] - t_a[0]).total_seconds() / 60.0
            if 0 < start_gap < 60.0:
                for stop_i in range(min(len(t_a), len(t_b))):
                    hw = (t_b[stop_i] - t_a[stop_i]).total_seconds() / 60.0
                    headways.append(hw)
                    if hw < _BUNCHING_THRESHOLD_MIN:
                        bunching_count += 1

        avg_hw = statistics.mean(headways) if headways else _TARGET_HEADWAY_MIN
        std_hw = statistics.stdev(headways) if len(headways) > 1 else 0.0
        all_headways.extend(headways)
        total_bunching_alerts += bunching_count
        # Consistent single rule: headway < 40% of scheduled headway (< 4.0 min)
        status = "bunching" if bunching_count > 0 else "nominal"
        route_headways.append(
            RouteHeadwayOut(
                route_id=r.id,
                route_name=r.name,
                target_headway_min=_TARGET_HEADWAY_MIN,
                avg_headway_min=round(avg_hw, 2),
                headway_std_min=round(std_hw, 2),
                bunching_events=bunching_count,
                status=status,
            )
        )

    # Hourly demand series: evaluate RF on held-out test window using lag_7d (no target leakage)
    hourly_demand_series: list[HourlyDemandPoint] = []
    model = _get_model()
    max_ts = db.query(func.max(Boarding.ts)).scalar()
    if model is not None and max_ts is not None:
        test_start = max_ts - timedelta(days=10)
        all_boardings = (
            db.query(Boarding.stop_id, Boarding.ts, Boarding.count)
            .filter(Boarding.ts >= test_start - timedelta(days=7))
            .all()
        )
        lookup: dict[tuple[int, object], int] = {
            (r.stop_id, r.ts): r.count for r in all_boardings
        }
        test_actual_by_hr: dict[int, list[float]] = {}
        test_pred_rows: list[tuple[int, list[float]]] = []
        for r in all_boardings:
            if r.ts < test_start:
                continue
            lag_7d = lookup.get((r.stop_id, r.ts - timedelta(days=7)))
            if lag_7d is None:
                continue
            hr = r.ts.hour
            test_actual_by_hr.setdefault(hr, []).append(float(r.count))
            test_pred_rows.append((
                hr,
                [
                    float(r.stop_id),
                    float(hr),
                    float(r.ts.weekday()),
                    1.0 if r.ts.weekday() >= 5 else 0.0,
                    float(lag_7d),
                ],
            ))

        if test_pred_rows:
            X_test_rows = np.array([row[1] for row in test_pred_rows], dtype=float)
            preds = np.maximum(0.0, model.predict(X_test_rows))
            test_pred_by_hr: dict[int, list[float]] = {}
            for (hr, _), pred_val in zip(test_pred_rows, preds):
                test_pred_by_hr.setdefault(hr, []).append(float(pred_val))
            for h in sorted(test_actual_by_hr.keys()):
                hourly_demand_series.append(
                    HourlyDemandPoint(
                        hour=h,
                        label=f"{h:02d}:00",
                        actual_avg=round(float(np.mean(test_actual_by_hr[h])), 1),
                        forecast_avg=round(float(np.mean(test_pred_by_hr[h])), 1),
                    )
                )

    if not hourly_demand_series:
        for h in sorted(by_hour_all.keys()):
            actual_avg = float(np.mean(by_hour_all[h]))
            hourly_demand_series.append(
                HourlyDemandPoint(
                    hour=h,
                    label=f"{h:02d}:00",
                    actual_avg=round(actual_avg, 1),
                    forecast_avg=round(actual_avg, 1),
                )
            )

    overall_avg_hw = (
        round(statistics.mean(all_headways), 1)
        if all_headways
        else _TARGET_HEADWAY_MIN
    )

    return AdminAnalyticsOut(
        active_vehicles=active_vehicles,
        total_stops=total_stops,
        total_routes=total_routes,
        avg_headway_min=overall_avg_hw,
        bunching_alerts=total_bunching_alerts,
        stop_demands=stop_demands,
        route_headways=route_headways,
        hourly_demand_series=hourly_demand_series,
    )


@router.get("/bunching-experiment", response_model=BunchingExperimentOut)
def get_bunching_experiment(
    db: Session = Depends(get_db),
) -> BunchingExperimentOut:
    """Run simulated 5-seed experiment comparing headway variance with vs without holding."""
    geometries = load_route_geometries(db)
    result = run_bunching_experiment(geometries)
    return BunchingExperimentOut(**result)


_RESULTS_JSON_PATH = (
    Path(__file__).resolve().parent.parent.parent.parent / "ml" / "results.json"
)


@router.get("/results")
def get_benchmark_results() -> dict:
    """Return real benchmark metrics generated by scripts/benchmark.py."""
    if not _RESULTS_JSON_PATH.exists():
        raise HTTPException(
            status_code=404,
            detail="Benchmark results not generated yet. Run scripts/benchmark.py.",
        )
    return json.loads(_RESULTS_JSON_PATH.read_text(encoding="utf-8"))


@router.post("/disruption")
def simulate_disruption(
    route_id: int = 1,
    delay_minutes: float = 8.0,
    breakdown: bool = False,
    db: Session = Depends(get_db),
) -> dict:
    """Inject a simulated breakdown or traffic delay into the in-process simulator."""
    if realtime_simulator.engine is None:
        realtime_simulator.initialize(db)
    engine = realtime_simulator.engine
    if engine is None:
        raise HTTPException(status_code=400, detail="Simulator not initialized")

    route_buses = [
        b for b in engine.buses if b.route_id == route_id and b.started and not b.finished
    ]
    if not route_buses:
        route_buses = [b for b in engine.buses if b.started and not b.finished]
    if not route_buses:
        raise HTTPException(status_code=404, detail="No active bus available to disrupt")

    target_bus = route_buses[0]
    if breakdown:
        target_bus.finished = True
        target_bus.speed_kmh = 0.0
    else:
        target_bus.stall_remaining_s += max(60.0, delay_minutes * 60.0)
        target_bus.speed_kmh = 8.0

    # Advance a few ticks so trailing buses catch up and bunching is visible
    for _ in range(4):
        engine.step(dt_seconds=15.0)

    msg = (
        f"Simulated {'breakdown' if breakdown else f'{delay_minutes:.0f}m traffic delay'} "
        f"on Trip #{target_bus.trip_id} ({target_bus.route_name})."
    )
    if breakdown:
        now_dt = datetime.utcnow()
        paid_orders = (
            db.query(PaymentOrder)
            .filter(PaymentOrder.status == "PAID")
            .all()
        )
        for po in paid_orders:
            po.status = "CANCELLED"
            po.refund_status = "REQUESTED"
            po.refund_amount_inr = po.amount_inr
            po.refund_reason = f"Bus Breakdown on {target_bus.route_name} — refund initiated"
            po.cancelled_at = now_dt
        msg = (
            f"{msg} Your booking has been delayed or cancelled due to this incident — "
            f"your amount will be refunded."
        )
    db.add(
        ServiceNotification(
            title="Bus Breakdown Alert" if breakdown else "Traffic Delay Alert",
            message=msg,
            notif_type="breakdown" if breakdown else "delay",
            route_id=target_bus.route_id,
            active=1,
        )
    )
    db.commit()

    return {
        "simulated": True,
        "disrupted_trip_id": target_bus.trip_id,
        "route_id": target_bus.route_id,
        "route_name": target_bus.route_name,
        "mode": "breakdown" if breakdown else "traffic_delay",
        "delay_minutes": delay_minutes if not breakdown else None,
        "active_vehicles": len(engine.get_active_vehicles()),
        "message": msg,
    }


@router.post("/disruption/reset")
def reset_disruption(db: Session = Depends(get_db)) -> dict:
    """Reset the in-process simulator back to nominal state."""
    realtime_simulator.initialize(db)
    db.query(ServiceNotification).filter(
        ServiceNotification.notif_type.in_(["breakdown", "delay"]),
        ServiceNotification.active == 1,
    ).update({"active": 0}, synchronize_session=False)
    db.commit()
    count = (
        len(realtime_simulator.engine.get_active_vehicles())
        if realtime_simulator.engine
        else 0
    )
    return {"simulated": True, "active_vehicles": count, "message": "Simulator reset to nominal."}


@router.post("/notifications", response_model=NotificationOut)
def create_admin_notification(
    payload: NotificationCreateRequest,
    db: Session = Depends(get_db),
) -> NotificationOut:
    """Broadcast a bus breakdown/accident/delay/service notification to passengers."""
    msg = payload.message.strip()
    if payload.auto_refund_orders:
        now_dt = datetime.utcnow()
        paid_orders = (
            db.query(PaymentOrder)
            .filter(PaymentOrder.status == "PAID")
            .all()
        )
        for po in paid_orders:
            po.status = "CANCELLED"
            po.refund_status = "REQUESTED"
            po.refund_amount_inr = po.amount_inr
            po.refund_reason = f"Incident ({payload.notif_type}): {payload.title.strip()}"
            po.cancelled_at = now_dt
        if "refund" not in msg.lower():
            msg = f"{msg} Your order has been delayed/cancelled due to the incident — your amount will be refunded."

    notif = ServiceNotification(
        title=payload.title.strip(),
        message=msg,
        notif_type=payload.notif_type,
        route_id=payload.route_id,
        active=1,
    )
    db.add(notif)
    db.commit()
    db.refresh(notif)
    return NotificationOut.model_validate(notif)


@router.delete("/notifications/{notif_id}")
def resolve_admin_notification(
    notif_id: int,
    db: Session = Depends(get_db),
) -> dict:
    """Mark an active notification as resolved."""
    notif = db.get(ServiceNotification, notif_id)
    if notif is None:
        raise HTTPException(status_code=404, detail="Notification not found")
    notif.active = 0
    db.commit()
    return {"resolved": True, "id": notif_id}


# ---------------------------------------------------------------------------
# Admin Payment Settings, Verification & Ledger
# ---------------------------------------------------------------------------

_MAX_QR_BYTES = 1024 * 1024  # 1 MB


@router.get("/fare-config", response_model=FareConfigOut)
def get_admin_fare_config() -> FareConfigOut:
    """Return current fare & demo-charge configuration."""
    return FareConfigOut(
        rate_per_km=fare_config.rate_per_km,
        min_fare=fare_config.min_fare,
        max_fare=fare_config.max_fare,
        rounding=fare_config.rounding,
        day_pass_fare=fare_config.day_pass_fare,
        category_discounts=fare_config.category_discounts,
        demo_charge_enabled=fare_config.demo_charge_enabled,
        demo_charge_amount=fare_config.demo_charge_amount,
        max_payment_amount=fare_config.max_payment_amount,
    )


@router.patch("/fare-config", response_model=FareConfigOut)
def update_admin_fare_config(payload: FareConfigUpdateRequest) -> FareConfigOut:
    """Update RATE_PER_KM or demo-charge settings (protected by X-Admin-Key)."""
    if payload.rate_per_km is not None:
        fare_config.rate_per_km = payload.rate_per_km
    if payload.demo_charge_enabled is not None:
        fare_config.demo_charge_enabled = payload.demo_charge_enabled
    if payload.demo_charge_amount is not None:
        fare_config.demo_charge_amount = payload.demo_charge_amount
    if payload.max_payment_amount is not None:
        fare_config.max_payment_amount = payload.max_payment_amount
    return get_admin_fare_config()


@router.get("/payment-settings", response_model=PaymentSettingsOut)
def get_admin_payment_settings() -> PaymentSettingsOut:
    """Return payee name, masked UPI ID, and static QR status."""
    has_qr = get_static_qr_path() is not None
    return PaymentSettingsOut(
        payment_mode=PAYMENT_MODE,
        merchant_name=MERCHANT_NAME,
        masked_upi_id=mask_upi_id(MERCHANT_UPI_ID),
        max_payment_amount=fare_config.max_payment_amount,
        demo_charge_enabled=fare_config.demo_charge_enabled,
        demo_charge_amount=fare_config.demo_charge_amount,
        has_static_qr=has_qr,
        static_qr_url="/payments/static-qr" if has_qr else None,
    )


@router.post("/payment-settings/static-qr", response_model=PaymentSettingsOut)
async def upload_static_qr(
    file: UploadFile = File(...),
) -> PaymentSettingsOut:
    """Upload fallback static UPI QR image (PNG or JPG, < 1 MB)."""
    if file.content_type not in ("image/png", "image/jpeg", "image/jpg"):
        raise HTTPException(
            status_code=422,
            detail="Static QR must be a PNG or JPG image.",
        )

    raw = await file.read()
    if len(raw) == 0 or len(raw) >= _MAX_QR_BYTES:
        raise HTTPException(
            status_code=422,
            detail="Static QR image must be non-empty and under 1 MB.",
        )

    is_png = raw.startswith(b"\x89PNG\r\n\x1a\n")
    is_jpg = raw.startswith(b"\xff\xd8\xff")
    if not (is_png or is_jpg):
        raise HTTPException(
            status_code=422,
            detail="Invalid image file signature. Upload a valid PNG or JPG.",
        )

    _UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    # Remove any previous static QR
    for old in (_STATIC_QR_PNG, _STATIC_QR_JPG):
        if old.exists():
            old.unlink()

    target = _STATIC_QR_PNG if is_png else _STATIC_QR_JPG
    target.write_bytes(raw)
    return get_admin_payment_settings()


def _to_admin_order_out(o: PaymentOrder) -> AdminOrderOut:
    return AdminOrderOut(
        order_code=o.order_code,
        item_type=o.item_type,
        item_label=o.item_label,
        amount_inr=o.amount_inr,
        calculated_fare_inr=o.calculated_fare_inr,
        total_km=o.total_km,
        category=o.category,
        passengers=o.passengers,
        itinerary_summary=_itinerary_summary_from_json(o.itinerary_json),
        status=o.status,
        payment_mode=o.payment_mode,
        utr=o.utr,
        rejection_reason=o.rejection_reason,
        created_at=o.created_at,
        expires_at=o.expires_at,
        paid_at=o.paid_at,
        refund_status=o.refund_status,
        refund_amount_inr=o.refund_amount_inr,
        refund_reason=o.refund_reason,
        refund_upi_id=o.refund_upi_id,
        refund_upi_uri=build_refund_upi_uri(
            o.refund_upi_id, o.order_code, o.refund_amount_inr or o.amount_inr
        ),
        refund_utr=o.refund_utr,
        cancelled_at=o.cancelled_at,
        refunded_at=o.refunded_at,
    )


@router.get("/payments/orders", response_model=PaymentsLedgerOut)
def list_admin_payment_orders(
    db: Session = Depends(get_db),
) -> PaymentsLedgerOut:
    """List all payment orders, today's collected total, and pending count."""
    orders = (
        db.query(PaymentOrder)
        .order_by(PaymentOrder.created_at.desc())
        .limit(200)
        .all()
    )
    for o in orders:
        refresh_order_expiry(o, db)

    today = datetime.utcnow().date()
    today_collected = sum(
        o.amount_inr
        for o in orders
        if o.status == "PAID" and o.paid_at is not None and o.paid_at.date() == today
    )
    paid_count = sum(1 for o in orders if o.status == "PAID")
    pending_count = sum(1 for o in orders if o.status == "PENDING_VERIFICATION")
    refund_pending_count = sum(
        1 for o in orders if o.status == "CANCELLED" and o.refund_status == "REQUESTED"
    )
    refunded_count = sum(1 for o in orders if o.status == "REFUNDED")
    refunded_inr = sum(
        (o.refund_amount_inr or o.amount_inr) for o in orders if o.status == "REFUNDED"
    )

    return PaymentsLedgerOut(
        today_collected_inr=today_collected,
        paid_orders_count=paid_count,
        pending_count=pending_count,
        refund_pending_count=refund_pending_count,
        refunded_count=refunded_count,
        refunded_inr=refunded_inr,
        total_orders_count=len(orders),
        orders=[_to_admin_order_out(o) for o in orders],
    )


@router.post("/payments/orders/{order_code}/approve", response_model=AdminOrderOut)
def approve_payment_order(
    order_code: str,
    db: Session = Depends(get_db),
) -> AdminOrderOut:
    """Approve a PENDING_VERIFICATION order -> PAID and issue pass once."""
    order = (
        db.query(PaymentOrder)
        .filter(PaymentOrder.order_code == order_code)
        .first()
    )
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")

    refresh_order_expiry(order, db)
    if order.status == "EXPIRED":
        raise HTTPException(status_code=409, detail="Order has expired")

    if order.status == "PAID":
        return _to_admin_order_out(order)

    if order.status != "PENDING_VERIFICATION":
        raise HTTPException(
            status_code=409,
            detail=f"Order cannot be approved from state {order.status}",
        )

    now = datetime.utcnow()
    order.status = "PAID"
    order.paid_at = now
    order.rejection_reason = None

    # Issue pass only once per order
    existing_pass = (
        db.query(TransitPass).filter(TransitPass.order_id == order.id).first()
    )
    if existing_pass is None:
        pass_code = f"PASS-{secrets.token_hex(4).upper()}"
        valid_until = (
            now + timedelta(hours=24)
            if order.item_type == "day_pass"
            else now + timedelta(hours=4)
        )
        summary = _itinerary_summary_from_json(order.itinerary_json)
        qr_payload, sig = sign_pass_data(
            pass_code=pass_code,
            order_code=order.order_code,
            amount_inr=order.amount_inr,
            valid_until=valid_until,
            total_km=order.total_km,
            calculated_fare_inr=order.calculated_fare_inr,
            category=order.category,
            passengers=order.passengers,
            itinerary_summary=summary,
        )
        db.add(
            TransitPass(
                order_id=order.id,
                pass_code=pass_code,
                item_label=order.item_label,
                amount_inr=order.amount_inr,
                total_km=order.total_km,
                calculated_fare_inr=order.calculated_fare_inr,
                category=order.category,
                passengers=order.passengers,
                itinerary_json=order.itinerary_json,
                issued_at=now,
                valid_until=valid_until,
                qr_payload=qr_payload,
                signature=sig,
            )
        )

    db.commit()
    db.refresh(order)
    return _to_admin_order_out(order)


@router.post("/payments/orders/{order_code}/reject", response_model=AdminOrderOut)
def reject_payment_order(
    order_code: str,
    payload: AdminRejectRequest | None = None,
    db: Session = Depends(get_db),
) -> AdminOrderOut:
    """Reject a PENDING_VERIFICATION order with a reason so user can retry."""
    order = (
        db.query(PaymentOrder)
        .filter(PaymentOrder.order_code == order_code)
        .first()
    )
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")

    refresh_order_expiry(order, db)
    if order.status != "PENDING_VERIFICATION":
        raise HTTPException(
            status_code=409,
            detail=f"Order cannot be rejected from state {order.status}",
        )

    order.status = "REJECTED"
    order.rejection_reason = (
        payload.reason if payload else "UTR not found in bank statement"
    )
    db.commit()
    db.refresh(order)
    return _to_admin_order_out(order)


@router.post("/payments/orders/{order_code}/refund", response_model=AdminOrderOut)
def refund_payment_order(
    order_code: str,
    payload: AdminRefundRequest | None = None,
    db: Session = Depends(get_db),
) -> AdminOrderOut:
    """Process a refund for a PAID or CANCELLED order and notify the passenger."""
    order = (
        db.query(PaymentOrder)
        .filter(PaymentOrder.order_code == order_code)
        .first()
    )
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")

    if order.status == "REFUNDED":
        return _to_admin_order_out(order)

    if order.status not in ("PAID", "CANCELLED"):
        raise HTTPException(
            status_code=409,
            detail=f"Order cannot be refunded from state {order.status}",
        )

    now_dt = datetime.utcnow()
    amount = (
        payload.refund_amount_inr
        if payload and payload.refund_amount_inr is not None
        else (order.refund_amount_inr or order.amount_inr)
    )
    if amount > order.amount_inr:
        raise HTTPException(
            status_code=422,
            detail="Refund amount cannot exceed original paid amount",
        )

    utr_ref = (
        payload.refund_utr.strip()
        if payload and payload.refund_utr and payload.refund_utr.strip()
        else f"RFND-{order.order_code[-6:]}"
    )
    reason = (
        payload.reason.strip()
        if payload and payload.reason and payload.reason.strip()
        else (order.refund_reason or "Refund processed by operator")
    )

    order.status = "REFUNDED"
    order.refund_status = "REFUNDED"
    order.refund_amount_inr = amount
    order.refund_utr = utr_ref
    order.refund_reason = reason
    order.cancelled_at = order.cancelled_at or now_dt
    order.refunded_at = now_dt

    db.add(
        ServiceNotification(
            title=f"Refund Processed ({order.order_code})",
            message=f"₹{amount} has been refunded (Ref: {utr_ref}). Reason: {reason}",
            notif_type="refund",
            route_id=None,
            active=1,
        )
    )
    db.commit()
    db.refresh(order)
    return _to_admin_order_out(order)
