"""Single-source-of-truth fare engine and cumulative road-distance calculator."""

from __future__ import annotations

import json
import math
from dataclasses import dataclass, field
from pathlib import Path

from app.config import (
    CATEGORY_DISCOUNTS,
    DEMO_CHARGE_AMOUNT,
    DEMO_CHARGE_ENABLED,
    MAX_FARE,
    MAX_PAYMENT_AMOUNT,
    MIN_FARE,
    RATE_PER_KM,
)

_GEOJSON_PATH = Path(__file__).resolve().parent.parent / "data" / "routes-geojson.json"
_ROAD_HAVERSINE_FACTOR = 1.3


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Great-circle distance in kilometres between two coordinates."""
    r = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlam = math.radians(lng2 - lng1)
    a = (
        math.sin(dphi / 2) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(dlam / 2) ** 2
    )
    return r * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


@dataclass
class FareRuntimeConfig:
    """Mutable runtime fare & demo-charge configuration (single source of truth)."""

    rate_per_km: float = RATE_PER_KM
    min_fare: int = MIN_FARE
    max_fare: int = MAX_FARE
    rounding: str = "nearest_1"
    category_discounts: dict[str, float] = field(
        default_factory=lambda: dict(CATEGORY_DISCOUNTS)
    )
    demo_charge_enabled: bool = DEMO_CHARGE_ENABLED
    demo_charge_amount: int = DEMO_CHARGE_AMOUNT
    max_payment_amount: int = MAX_PAYMENT_AMOUNT

    @property
    def day_pass_fare(self) -> int:
        """Day pass price derived from rate_per_km (8 km equivalent, clamped)."""
        raw = round(self.rate_per_km * 8)
        return min(self.max_fare, max(self.min_fare, raw))


fare_config = FareRuntimeConfig()


def _load_route_polylines() -> dict[int, list[list[float]]]:
    if not _GEOJSON_PATH.exists():
        return {}
    try:
        raw = json.loads(_GEOJSON_PATH.read_text(encoding="utf-8"))
        return {int(k): v for k, v in raw.items() if isinstance(v, list)}
    except Exception:
        return {}


_ROUTE_POLYLINES: dict[int, list[list[float]]] = _load_route_polylines()


def compute_route_cumulative_km(
    route_id: int,
    ordered_stops: list[tuple[int, float, float]],
) -> list[float]:
    """Compute cumulative road distance (km) at each stop along a route.

    Uses precomputed road-snapped GeoJSON polyline when available; falls back to
    haversine * 1.3 if polyline data is missing or does not match the stops.
    """
    n = len(ordered_stops)
    if n == 0:
        return []
    if n == 1:
        return [0.0]

    poly = _ROUTE_POLYLINES.get(route_id)
    if poly and len(poly) >= 2:
        # Verify endpoints roughly match the route's first stop (< 2 km)
        first_lat, first_lng = ordered_stops[0][1], ordered_stops[0][2]
        if haversine_km(first_lat, first_lng, poly[0][1], poly[0][0]) < 2.0:
            poly_cum: list[float] = [0.0]
            for i in range(len(poly) - 1):
                lng1, lat1 = poly[i][0], poly[i][1]
                lng2, lat2 = poly[i + 1][0], poly[i + 1][1]
                poly_cum.append(poly_cum[-1] + haversine_km(lat1, lng1, lat2, lng2))

            stop_cum: list[float] = []
            search_start = 0
            for _, slat, slng in ordered_stops:
                best_idx = search_start
                best_d = float("inf")
                for idx in range(search_start, len(poly)):
                    d = haversine_km(slat, slng, poly[idx][1], poly[idx][0])
                    if d < best_d:
                        best_d = d
                        best_idx = idx
                stop_cum.append(round(poly_cum[best_idx], 3))
                search_start = best_idx
            return stop_cum

    # Fallback: haversine * 1.3
    cum = [0.0]
    for i in range(n - 1):
        _, lat1, lng1 = ordered_stops[i]
        _, lat2, lng2 = ordered_stops[i + 1]
        d = haversine_km(lat1, lng1, lat2, lng2) * _ROAD_HAVERSINE_FACTOR
        cum.append(round(cum[-1] + d, 3))
    return cum


def compute_leg_distance_km(
    route_id: int,
    leg_stop_ids: list[int],
    route_ordered_stops: list[tuple[int, float, float]],
    stops_coords: dict[int, tuple[float, float]],
) -> float:
    """Compute positive road distance (km) along *leg_stop_ids* in travel direction."""
    if len(leg_stop_ids) < 2:
        return 0.0

    cum_km = compute_route_cumulative_km(route_id, route_ordered_stops)
    seq_stop_ids = [s[0] for s in route_ordered_stops]

    # Build adjacent segment distance lookup from cumulative road km
    adj_km: dict[tuple[int, int], float] = {}
    for i in range(len(seq_stop_ids) - 1):
        u, v = seq_stop_ids[i], seq_stop_ids[i + 1]
        seg = max(0.0, cum_km[i + 1] - cum_km[i])
        adj_km[(u, v)] = seg
        adj_km[(v, u)] = seg

    total = 0.0
    for i in range(len(leg_stop_ids) - 1):
        u, v = leg_stop_ids[i], leg_stop_ids[i + 1]
        if (u, v) in adj_km:
            total += adj_km[(u, v)]
        elif u in stops_coords and v in stops_coords:
            lat1, lng1 = stops_coords[u]
            lat2, lng2 = stops_coords[v]
            total += haversine_km(lat1, lng1, lat2, lng2) * _ROAD_HAVERSINE_FACTOR
    return round(total, 2)


def calculate_fare_breakdown(
    legs_input: list[dict],
    category: str = "general",
    passengers: int = 1,
) -> dict:
    """Compute full fare breakdown from leg distances using fare_config.

    Each item in *legs_input* must have: route_id, route_name, from_stop_id,
    from_stop_name, to_stop_id, to_stop_name, km.
    """
    cat = category if category in fare_config.category_discounts else "general"
    pax = max(1, min(10, int(passengers)))
    rate = fare_config.rate_per_km
    discount_rate = fare_config.category_discounts[cat]

    legs_out: list[dict] = []
    raw_total_km = 0.0
    for leg in legs_input:
        km = round(max(0.0, float(leg["km"])), 2)
        raw_total_km += km
        leg_fare = max(1, round(km * rate))
        legs_out.append({
            "route_id": leg["route_id"],
            "route_name": leg["route_name"],
            "from_stop_id": leg["from_stop_id"],
            "from_stop_name": leg["from_stop_name"],
            "to_stop_id": leg["to_stop_id"],
            "to_stop_name": leg["to_stop_name"],
            "km": km,
            "fare": leg_fare,
        })

    total_km = round(raw_total_km, 2)
    raw_fare = total_km * rate
    rounded_base = round(raw_fare)
    rounding_delta = round(rounded_base - raw_fare, 2)
    min_fare_applied = rounded_base < fare_config.min_fare
    max_fare_applied = rounded_base > fare_config.max_fare
    subtotal_per_pax = min(
        fare_config.max_fare, max(fare_config.min_fare, rounded_base)
    )
    discount_per_pax = round(subtotal_per_pax * discount_rate)
    fare_per_pax = max(1, subtotal_per_pax - discount_per_pax)

    subtotal_all = subtotal_per_pax * pax
    discount_all = discount_per_pax * pax
    total_fare = fare_per_pax * pax

    return {
        "legs": legs_out,
        "total_km": total_km,
        "rate_per_km": rate,
        "category": cat,
        "discount_pct": int(round(discount_rate * 100)),
        "passengers": pax,
        "min_fare": fare_config.min_fare,
        "max_fare": fare_config.max_fare,
        "min_fare_applied": min_fare_applied,
        "max_fare_applied": max_fare_applied,
        "rounding": rounding_delta,
        "subtotal": subtotal_all,
        "discount": discount_all,
        "total_fare": total_fare,
    }
