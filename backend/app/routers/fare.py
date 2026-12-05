"""Fare estimation and calculation router (single-source fare engine)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.routers.routes import _build_route_graph, _shortest_leg_stop_ids
from app.schemas import FareBreakdownOut, FareCalculateRequest, FareConfigOut
from app.services.fare import (
    calculate_fare_breakdown,
    compute_leg_distance_km,
    fare_config,
)

router = APIRouter(prefix="/fare", tags=["fare"])


@router.get("/config", response_model=FareConfigOut)
def get_fare_config() -> FareConfigOut:
    """Return current fare rules and demo-charge configuration."""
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


@router.get("/estimate", response_model=FareBreakdownOut)
def estimate_fare(
    from_stop_id: int = Query(..., alias="from", description="Origin stop ID"),
    to_stop_id: int = Query(..., alias="to", description="Destination stop ID"),
    category: str = Query("general", description="Passenger category"),
    passengers: int = Query(1, ge=1, le=10, description="Passenger count"),
    db: Session = Depends(get_db),
) -> FareBreakdownOut:
    """Estimate fare for the best route between *from* and *to* stops."""
    from app.routers.routes import search_routes

    results = search_routes(
        from_stop_id=from_stop_id,
        to_stop_id=to_stop_id,
        category=category,
        passengers=passengers,
        db=db,
    )
    if not results or results[0].fare_breakdown is None:
        raise HTTPException(
            status_code=404,
            detail="No route found between these stops to estimate fare.",
        )
    return results[0].fare_breakdown


@router.post("/calculate", response_model=FareBreakdownOut)
def calculate_itinerary_fare(
    payload: FareCalculateRequest,
    db: Session = Depends(get_db),
) -> FareBreakdownOut:
    """Calculate exact fare for an explicit multi-leg itinerary."""
    graph = _build_route_graph(db)
    stops_coords = {
        sid: (s.lat, s.lng) for sid, s in graph.stops_by_id.items()
    }

    legs_input: list[dict] = []
    for leg in payload.legs:
        if leg.route_id not in graph.routes_by_id:
            raise HTTPException(
                status_code=404, detail=f"Route {leg.route_id} not found"
            )
        if (
            leg.from_stop_id not in graph.stops_by_id
            or leg.to_stop_id not in graph.stops_by_id
        ):
            raise HTTPException(status_code=404, detail="Stop not found in leg")

        seq_stops = graph.route_stops[leg.route_id]
        path = _shortest_leg_stop_ids(
            seq_stops,
            leg.from_stop_id,
            leg.to_stop_id,
            leg.route_id in graph.circular_routes,
        )
        if not path:
            raise HTTPException(
                status_code=422,
                detail=f"Stops {leg.from_stop_id} -> {leg.to_stop_id} not connected on route {leg.route_id}",
            )
        ordered_coords = [
            (sid, graph.stops_by_id[sid].lat, graph.stops_by_id[sid].lng)
            for sid in seq_stops
        ]
        km = compute_leg_distance_km(
            leg.route_id, path, ordered_coords, stops_coords
        )
        legs_input.append({
            "route_id": leg.route_id,
            "route_name": graph.routes_by_id[leg.route_id].name,
            "from_stop_id": leg.from_stop_id,
            "from_stop_name": graph.stops_by_id[leg.from_stop_id].name,
            "to_stop_id": leg.to_stop_id,
            "to_stop_name": graph.stops_by_id[leg.to_stop_id].name,
            "km": km,
        })

    bd = calculate_fare_breakdown(
        legs_input, category=payload.category, passengers=payload.passengers
    )
    return FareBreakdownOut(**bd)
