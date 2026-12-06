"""Pydantic response schemas for the Transit API."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


# ---------------------------------------------------------------------------
# Stops
# ---------------------------------------------------------------------------


class StopOut(BaseModel):
    """Public representation of a bus stop."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    lat: float
    lng: float


class NearbyStopOut(StopOut):
    """Stop with computed distance from a reference point."""

    distance_m: float


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------


class RouteOut(BaseModel):
    """Minimal route info (id + name)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str


class RouteStopOut(BaseModel):
    """A stop within a route, including its sequence position."""

    model_config = ConfigDict(from_attributes=True)

    seq: int
    stop: StopOut


class RouteDetailOut(RouteOut):
    """Route with its ordered list of stops."""

    stops: list[RouteStopOut]


# ---------------------------------------------------------------------------
# Route search
# ---------------------------------------------------------------------------


class FareLegOut(BaseModel):
    """Per-leg distance and fare in a route or fare estimate."""

    route_id: int
    route_name: str
    from_stop_id: int
    from_stop_name: str
    to_stop_id: int
    to_stop_name: str
    km: float
    fare: int


class FareBreakdownOut(BaseModel):
    """Complete fare calculation breakdown from the single-source fare engine."""

    legs: list[FareLegOut]
    total_km: float
    rate_per_km: float
    category: str = "general"
    discount_pct: int = 0
    passengers: int = 1
    min_fare: int = 5
    max_fare: int = 500
    min_fare_applied: bool = False
    max_fare_applied: bool = False
    rounding: float = 0.0
    subtotal: int
    discount: int
    total_fare: int


class FareConfigOut(BaseModel):
    """Public/Admin view of the fare & demo-charge configuration."""

    rate_per_km: float
    min_fare: int
    max_fare: int
    rounding: str
    day_pass_fare: int
    category_discounts: dict[str, float]
    demo_charge_enabled: bool
    demo_charge_amount: int
    max_payment_amount: int
    demo_rules_note: str = "Illustrative demo concession rules"


class FareConfigUpdateRequest(BaseModel):
    """Admin update payload for fare rate and demo-charge settings."""

    rate_per_km: float | None = Field(default=None, ge=1.0, le=50.0)
    demo_charge_enabled: bool | None = None
    demo_charge_amount: int | None = Field(default=None, ge=1, le=50)
    max_payment_amount: int | None = Field(default=None, ge=1, le=5000)


class ItineraryLegInput(BaseModel):
    """A single route leg for POST /fare/calculate or order creation."""

    route_id: int
    from_stop_id: int
    to_stop_id: int


class FareCalculateRequest(BaseModel):
    """Calculate fare for a specific multi-leg itinerary."""

    legs: list[ItineraryLegInput] = Field(..., min_length=1)
    category: str = "general"
    passengers: int = Field(1, ge=1, le=10)


class RouteLegOut(BaseModel):
    """A single route leg within a journey."""

    route: RouteOut
    stops: list[StopOut]
    estimated_minutes: float
    distance_km: float = 0.0
    fare: int = 0


class DirectRouteResult(BaseModel):
    """A single route that connects origin to destination directly."""

    type: Literal["direct"] = "direct"
    num_transfers: int = 0
    estimated_minutes: float = 0.0
    total_km: float = 0.0
    total_fare: int = 0
    fare_breakdown: FareBreakdownOut | None = None
    route: RouteOut
    legs: list[RouteLegOut] = []
    transfer_stops: list[StopOut] = []


class TransferRouteResult(BaseModel):
    """Multi-leg journey with one or two transfers."""

    type: Literal["transfer"] = "transfer"
    num_transfers: int = 1
    estimated_minutes: float = 0.0
    total_km: float = 0.0
    total_fare: int = 0
    fare_breakdown: FareBreakdownOut | None = None
    first_route: RouteOut | None = None
    second_route: RouteOut | None = None
    transfer_stop: StopOut | None = None
    legs: list[RouteLegOut] = []
    transfer_stops: list[StopOut] = []


# ---------------------------------------------------------------------------
# ETA
# ---------------------------------------------------------------------------


class EtaOut(BaseModel):
    """Estimated arrival of a bus at a stop."""

    route_id: int
    route_name: str
    trip_id: int
    eta_minutes: float
    eta_uncertainty_min: float = 1.0
    bunched: bool = False
    simulated: bool = False


# ---------------------------------------------------------------------------
# Vehicles
# ---------------------------------------------------------------------------


class VehicleOut(BaseModel):
    """Latest known position of a vehicle (one per active trip)."""

    trip_id: int
    route_id: int
    route_name: str
    lat: float
    lng: float
    ts: datetime
    speed_kmh: float | None = None
    simulated: bool = False


# ---------------------------------------------------------------------------
# Forecast
# ---------------------------------------------------------------------------


class ForecastPoint(BaseModel):
    """Single hourly boarding demand prediction."""

    ts: datetime
    predicted_count: float
    baseline_count: float
    actual_count: int | None = None


class ForecastOut(BaseModel):
    """Demand forecast response for a stop."""

    stop_id: int
    stop_name: str
    horizon_hours: int
    model_type: str
    predictions: list[ForecastPoint]


# ---------------------------------------------------------------------------
# Optimizer
# ---------------------------------------------------------------------------


class OptimizeRequest(BaseModel):
    """Request payload for fleet dispatch optimization."""

    stop_ids: list[int] = Field(..., min_length=2)
    fleet_size: int = Field(2, ge=1, le=20)
    depot_stop_id: int | None = None


class OptimizedRouteOut(BaseModel):
    """Ordered stop sequence for one vehicle."""

    vehicle_id: int
    stop_ids: list[int]
    stop_names: list[str]
    distance_km: float


class OptimizeOut(BaseModel):
    """Fleet dispatch optimization result with baseline comparison."""

    fleet_size: int
    routes: list[OptimizedRouteOut]
    total_distance_km: float
    baseline_distance_km: float
    savings_pct: float
    solver: str


# ---------------------------------------------------------------------------
# Admin Analytics
# ---------------------------------------------------------------------------


class StopDemandOut(BaseModel):
    """Aggregated demand stats for a stop (for heatmap)."""

    stop_id: int
    stop_name: str
    lat: float
    lng: float
    avg_hourly_boardings: float
    peak_hour: int
    total_boardings: int


class RouteHeadwayOut(BaseModel):
    """Headway variance and bunching stats for a route."""

    route_id: int
    route_name: str
    target_headway_min: float
    avg_headway_min: float
    headway_std_min: float
    bunching_events: int
    status: str


class HourlyDemandPoint(BaseModel):
    """Hourly actual vs forecast demand point."""

    hour: int
    label: str
    actual_avg: float
    forecast_avg: float


class AdminAnalyticsOut(BaseModel):
    """Operator dashboard summary metrics."""

    active_vehicles: int
    total_stops: int
    total_routes: int
    avg_headway_min: float
    bunching_alerts: int
    stop_demands: list[StopDemandOut]
    route_headways: list[RouteHeadwayOut]
    hourly_demand_series: list[HourlyDemandPoint]


class BunchingExperimentArmOut(BaseModel):
    """Aggregated headway metrics for one simulator configuration."""

    headway_mean_min: float
    headway_std_min: float
    bunching_count: int
    sample_series: list[float]


class BunchingExperimentOut(BaseModel):
    """Simulated comparison of headway variance without vs with holding strategy."""

    simulated: bool = True
    seeds: list[int]
    without_holding: BunchingExperimentArmOut
    with_holding: BunchingExperimentArmOut
    std_reduction_pct: float


# ---------------------------------------------------------------------------
# Smart Fare & Pass UPI Payments
# ---------------------------------------------------------------------------


class CreateOrderRequest(BaseModel):
    """Request to create an idempotent fare/pass payment order."""

    item_type: Literal["single_ride", "day_pass", "test_1"] = "single_ride"
    amount_inr: int | None = Field(default=None, ge=1)
    idempotency_key: str = Field(..., min_length=4, max_length=128)
    origin_stop_id: int | None = None
    dest_stop_id: int | None = None
    category: str = "general"
    passengers: int = Field(1, ge=1, le=10)
    itinerary_legs: list[ItineraryLegInput] | None = None


class SubmitUtrRequest(BaseModel):
    """12-digit UTR submitted by passenger after paying via UPI."""

    utr: str = Field(..., min_length=12, max_length=12)


class TransitPassOut(BaseModel):
    """HMAC-signed transit pass issued once per PAID order."""

    pass_code: str
    item_label: str
    amount_inr: int
    total_km: float = 0.0
    calculated_fare_inr: int = 1
    category: str = "general"
    passengers: int = 1
    itinerary_summary: str | None = None
    issued_at: datetime
    valid_until: datetime
    qr_payload: str
    signature: str


class PaymentOrderOut(BaseModel):
    """Public/passenger representation of a payment order (UPI ID masked)."""

    order_code: str
    item_type: str
    item_label: str
    amount_inr: int
    calculated_fare_inr: int = 1
    total_km: float = 0.0
    category: str = "general"
    passengers: int = 1
    itinerary_summary: str | None = None
    demo_charge_applied: bool = False
    status: str
    payment_mode: str
    payee_name: str
    masked_upi_id: str
    upi_uri: str | None = None
    has_static_qr: bool = False
    static_qr_url: str | None = None
    utr_last4: str | None = None
    rejection_reason: str | None = None
    created_at: datetime
    expires_at: datetime
    paid_at: datetime | None = None
    seconds_remaining: int = 0
    refund_status: str | None = None
    refund_amount_inr: int | None = None
    refund_reason: str | None = None
    refund_utr: str | None = None
    cancelled_at: datetime | None = None
    refunded_at: datetime | None = None
    issued_pass: TransitPassOut | None = None


class AdminOrderOut(BaseModel):
    """Admin view of a payment order including full UTR for manual verification."""

    order_code: str
    item_type: str
    item_label: str
    amount_inr: int
    calculated_fare_inr: int = 1
    total_km: float = 0.0
    category: str = "general"
    passengers: int = 1
    itinerary_summary: str | None = None
    status: str
    payment_mode: str
    utr: str | None = None
    rejection_reason: str | None = None
    created_at: datetime
    expires_at: datetime
    paid_at: datetime | None = None
    refund_status: str | None = None
    refund_amount_inr: int | None = None
    refund_reason: str | None = None
    refund_upi_id: str | None = None
    refund_upi_uri: str | None = None
    refund_utr: str | None = None
    cancelled_at: datetime | None = None
    refunded_at: datetime | None = None


class CancelOrderRequest(BaseModel):
    """Passenger request to cancel a paid booking and request a refund."""

    reason: str = Field("Passenger requested cancellation", min_length=2, max_length=200)
    refund_upi_id: str | None = Field(None, max_length=120)


class AdminRefundRequest(BaseModel):
    """Operator request to process/issue a refund for a paid or cancelled order."""

    refund_utr: str | None = Field(None, max_length=60)
    refund_amount_inr: int | None = Field(None, ge=1)
    reason: str | None = Field(None, max_length=200)


class AdminRejectRequest(BaseModel):
    """Optional rejection reason provided by admin."""

    reason: str = Field("UTR not found in bank statement", min_length=2, max_length=200)


class PaymentSettingsOut(BaseModel):
    """Safe payment configuration summary (UPI ID masked)."""

    payment_mode: str
    merchant_name: str
    masked_upi_id: str
    max_payment_amount: int
    demo_charge_enabled: bool = True
    demo_charge_amount: int = 1
    has_static_qr: bool
    static_qr_url: str | None = None


class PaymentsLedgerOut(BaseModel):
    """Admin payments ledger with daily totals and order history."""

    today_collected_inr: int
    paid_orders_count: int
    pending_count: int
    refund_pending_count: int = 0
    refunded_count: int = 0
    refunded_inr: int = 0
    total_orders_count: int
    orders: list[AdminOrderOut]


class PassVerifyOut(BaseModel):
    """Result of verifying an HMAC-signed pass QR token."""

    valid: bool
    reason: str | None = None
    pass_code: str | None = None
    item_label: str | None = None
    total_km: float | None = None
    calculated_fare_inr: int | None = None
    category: str | None = None
    passengers: int | None = None
    itinerary_summary: str | None = None
    valid_until: datetime | None = None


class NotificationCreateRequest(BaseModel):
    """Admin request to broadcast a bus/service notification to passengers."""

    title: str = Field(..., min_length=2, max_length=120)
    message: str = Field(..., min_length=2, max_length=400)
    notif_type: Literal["breakdown", "accident", "delay", "diversion", "info", "refund"] = "info"
    route_id: int | None = None
    auto_refund_orders: bool = False


class NotificationOut(BaseModel):
    """Public passenger-facing service notification."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    message: str
    notif_type: str
    route_id: int | None = None
    active: int
    created_at: datetime

