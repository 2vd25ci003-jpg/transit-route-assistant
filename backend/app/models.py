"""SQLAlchemy models – mirrors SPEC.md Section 6 data model."""

from datetime import datetime

from sqlalchemy import (
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
)
from sqlalchemy.orm import relationship

from app.database import Base


class Stop(Base):
    """Bus stop with geographic coordinates."""

    __tablename__ = "stops"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    lat = Column(Float, nullable=False)
    lng = Column(Float, nullable=False)

    boardings = relationship("Boarding", back_populates="stop")

    def __repr__(self) -> str:
        return f"<Stop id={self.id} name={self.name!r}>"


class Route(Base):
    """A named bus route."""

    __tablename__ = "routes"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)

    route_stops = relationship(
        "RouteStop", back_populates="route", order_by="RouteStop.seq"
    )
    trips = relationship("Trip", back_populates="route")

    def __repr__(self) -> str:
        return f"<Route id={self.id} name={self.name!r}>"


class RouteStop(Base):
    """Association between a route and its ordered stops."""

    __tablename__ = "route_stops"

    id = Column(Integer, primary_key=True, index=True)
    route_id = Column(Integer, ForeignKey("routes.id"), nullable=False)
    stop_id = Column(Integer, ForeignKey("stops.id"), nullable=False)
    seq = Column(Integer, nullable=False)

    route = relationship("Route", back_populates="route_stops")
    stop = relationship("Stop")

    def __repr__(self) -> str:
        return f"<RouteStop route={self.route_id} stop={self.stop_id} seq={self.seq}>"


class Trip(Base):
    """A single scheduled trip on a route."""

    __tablename__ = "trips"

    id = Column(Integer, primary_key=True, index=True)
    route_id = Column(Integer, ForeignKey("routes.id"), nullable=False)
    start_time = Column(DateTime, nullable=False)

    route = relationship("Route", back_populates="trips")
    vehicle_positions = relationship("VehiclePosition", back_populates="trip")

    def __repr__(self) -> str:
        return f"<Trip id={self.id} route={self.route_id}>"


class VehiclePosition(Base):
    """Recorded (or simulated) GPS position of a vehicle on a trip."""

    __tablename__ = "vehicle_positions"

    id = Column(Integer, primary_key=True, index=True)
    trip_id = Column(Integer, ForeignKey("trips.id"), nullable=False)
    lat = Column(Float, nullable=False)
    lng = Column(Float, nullable=False)
    ts = Column(DateTime, nullable=False, default=datetime.utcnow)

    trip = relationship("Trip", back_populates="vehicle_positions")

    def __repr__(self) -> str:
        return f"<VehiclePosition id={self.id} trip={self.trip_id}>"


class Boarding(Base):
    """Passenger boarding count at a stop at a point in time."""

    __tablename__ = "boardings"

    id = Column(Integer, primary_key=True, index=True)
    stop_id = Column(Integer, ForeignKey("stops.id"), nullable=False)
    ts = Column(DateTime, nullable=False)
    count = Column(Integer, nullable=False)

    stop = relationship("Stop", back_populates="boardings")

    def __repr__(self) -> str:
        return f"<Boarding stop={self.stop_id} count={self.count}>"


class PaymentOrder(Base):
    """Smart Fare & Pass UPI QR payment order with 10-minute expiry."""

    __tablename__ = "payment_orders"

    id = Column(Integer, primary_key=True, index=True)
    order_code = Column(String, unique=True, nullable=False, index=True)
    idempotency_key = Column(String, unique=True, nullable=False, index=True)
    item_type = Column(String, nullable=False)  # single_ride | day_pass | test_1
    item_label = Column(String, nullable=False)
    origin_stop_id = Column(Integer, nullable=True)
    dest_stop_id = Column(Integer, nullable=True)
    total_km = Column(Float, nullable=False, default=0.0)
    category = Column(String, nullable=False, default="general")
    passengers = Column(Integer, nullable=False, default=1)
    calculated_fare_inr = Column(Integer, nullable=False, default=1)
    itinerary_json = Column(String, nullable=True)
    amount_inr = Column(Integer, nullable=False)
    status = Column(
        String, nullable=False, default="CREATED"
    )  # CREATED | PENDING_VERIFICATION | PAID | REJECTED | EXPIRED | CANCELLED | REFUNDED
    utr = Column(String, nullable=True, index=True)
    rejection_reason = Column(String, nullable=True)
    payment_mode = Column(String, nullable=False, default="demo")
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    expires_at = Column(DateTime, nullable=False)
    paid_at = Column(DateTime, nullable=True)
    refund_status = Column(String, nullable=True)  # None | REQUESTED | REFUNDED
    refund_amount_inr = Column(Integer, nullable=True)
    refund_reason = Column(String, nullable=True)
    refund_upi_id = Column(String, nullable=True)
    refund_utr = Column(String, nullable=True)
    cancelled_at = Column(DateTime, nullable=True)
    refunded_at = Column(DateTime, nullable=True)

    issued_pass = relationship(
        "TransitPass", back_populates="order", uselist=False
    )


class TransitPass(Base):
    """Signed pass/ticket issued once per PAID PaymentOrder."""

    __tablename__ = "transit_passes"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(
        Integer, ForeignKey("payment_orders.id"), unique=True, nullable=False
    )
    pass_code = Column(String, unique=True, nullable=False, index=True)
    item_label = Column(String, nullable=False)
    amount_inr = Column(Integer, nullable=False)
    total_km = Column(Float, nullable=False, default=0.0)
    calculated_fare_inr = Column(Integer, nullable=False, default=1)
    category = Column(String, nullable=False, default="general")
    passengers = Column(Integer, nullable=False, default=1)
    itinerary_json = Column(String, nullable=True)
    issued_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    valid_until = Column(DateTime, nullable=False)
    qr_payload = Column(String, nullable=False)
    signature = Column(String, nullable=False)

    order = relationship("PaymentOrder", back_populates="issued_pass")


class ServiceNotification(Base):
    """Operator-broadcast or disruption notification shown to passengers."""

    __tablename__ = "service_notifications"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String, nullable=False)
    message = Column(String, nullable=False)
    notif_type = Column(
        String, nullable=False, default="info"
    )  # breakdown | delay | diversion | info
    route_id = Column(Integer, nullable=True)
    active = Column(Integer, nullable=False, default=1)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)

