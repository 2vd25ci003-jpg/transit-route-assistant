export interface Stop {
  id: number;
  name: string;
  lat: number;
  lng: number;
}

export interface NearbyStop extends Stop {
  distance_m: number;
}

export interface Route {
  id: number;
  name: string;
}

export interface RouteStop {
  seq: number;
  stop: Stop;
}

export interface RouteDetail extends Route {
  stops: RouteStop[];
}

export interface FareLeg {
  route_id: number;
  route_name: string;
  from_stop_id: number;
  from_stop_name: string;
  to_stop_id: number;
  to_stop_name: string;
  km: number;
  fare: number;
}

export interface FareBreakdown {
  legs: FareLeg[];
  total_km: number;
  rate_per_km: number;
  category: string;
  discount_pct: number;
  passengers: number;
  min_fare: number;
  max_fare: number;
  min_fare_applied: boolean;
  max_fare_applied: boolean;
  rounding: number;
  subtotal: number;
  discount: number;
  total_fare: number;
}

export interface FareConfig {
  rate_per_km: number;
  min_fare: number;
  max_fare: number;
  rounding: string;
  day_pass_fare: number;
  category_discounts: Record<string, number>;
  demo_charge_enabled: boolean;
  demo_charge_amount: number;
  max_payment_amount: number;
  demo_rules_note: string;
}

export interface RouteLeg {
  route: Route;
  stops: Stop[];
  estimated_minutes: number;
  distance_km?: number;
  fare?: number;
}

export interface DirectRouteResult {
  type: "direct";
  num_transfers: number;
  estimated_minutes: number;
  total_km?: number;
  total_fare?: number;
  fare_breakdown?: FareBreakdown | null;
  route: Route;
  legs: RouteLeg[];
  transfer_stops: Stop[];
}

export interface TransferRouteResult {
  type: "transfer";
  num_transfers: number;
  estimated_minutes: number;
  total_km?: number;
  total_fare?: number;
  fare_breakdown?: FareBreakdown | null;
  first_route?: Route | null;
  second_route?: Route | null;
  transfer_stop?: Stop | null;
  legs: RouteLeg[];
  transfer_stops: Stop[];
}

export type RouteSearchResult = DirectRouteResult | TransferRouteResult;

export interface EtaItem {
  route_id: number;
  route_name: string;
  trip_id: number;
  eta_minutes: number;
  eta_uncertainty_min?: number;
  bunched?: boolean;
  simulated?: boolean;
}

export interface Vehicle {
  trip_id: number;
  route_id: number;
  route_name: string;
  lat: number;
  lng: number;
  ts: string;
  speed_kmh?: number | null;
  simulated?: boolean;
}

export interface ForecastPoint {
  ts: string;
  predicted_count: number;
  baseline_count: number;
  actual_count: number | null;
}

export interface ForecastResponse {
  stop_id: number;
  stop_name: string;
  horizon_hours: number;
  model_type: string;
  predictions: ForecastPoint[];
}

export interface OptimizedRoute {
  vehicle_id: number;
  stop_ids: number[];
  stop_names: string[];
  distance_km: number;
}

export interface OptimizeResponse {
  fleet_size: number;
  routes: OptimizedRoute[];
  total_distance_km: number;
  baseline_distance_km: number;
  savings_pct: number;
  solver: string;
}

export interface StopDemand {
  stop_id: number;
  stop_name: string;
  lat: number;
  lng: number;
  avg_hourly_boardings: number;
  peak_hour: number;
  total_boardings: number;
}

export interface RouteHeadway {
  route_id: number;
  route_name: string;
  target_headway_min: number;
  avg_headway_min: number;
  headway_std_min: number;
  bunching_events: number;
  status: string;
}

export interface HourlyDemandPoint {
  hour: number;
  label: string;
  actual_avg: number;
  forecast_avg: number;
}

export interface AdminAnalytics {
  active_vehicles: number;
  total_stops: number;
  total_routes: number;
  avg_headway_min: number;
  bunching_alerts: number;
  stop_demands: StopDemand[];
  route_headways: RouteHeadway[];
  hourly_demand_series: HourlyDemandPoint[];
}

export interface BenchmarkResults {
  generated_at: string;
  synthetic_data_note: string;
  forecast: {
    baseline_mae: number;
    baseline_rmse: number;
    rf_mae: number;
    rf_rmse: number;
    mae_improvement_pct: number;
    rmse_improvement_pct: number;
  };
  optimizer: Array<{
    fleet_size: number;
    num_stops: number;
    ortools_km: number;
    baseline_km: number;
    savings_pct: number;
  }>;
  bunching: {
    simulated: boolean;
    seeds: number[];
    without_holding: {
      headway_mean_min: number;
      headway_std_min: number;
      bunching_count: number;
      sample_series: number[];
    };
    with_holding: {
      headway_mean_min: number;
      headway_std_min: number;
      bunching_count: number;
      sample_series: number[];
    };
    std_reduction_pct: number;
  };
  route_search_latency: {
    samples: number;
    p50_ms: number;
    p95_ms: number;
    max_ms: number;
    under_1s: boolean;
  };
}

export interface TransitPass {
  pass_code: string;
  item_label: string;
  amount_inr: number;
  total_km?: number;
  calculated_fare_inr?: number;
  category?: string;
  passengers?: number;
  itinerary_summary?: string | null;
  issued_at: string;
  valid_until: string;
  qr_payload: string;
  signature: string;
}

export interface PaymentOrder {
  order_code: string;
  item_type: string;
  item_label: string;
  amount_inr: number;
  calculated_fare_inr?: number;
  total_km?: number;
  category?: string;
  passengers?: number;
  itinerary_summary?: string | null;
  demo_charge_applied?: boolean;
  status:
    | "CREATED"
    | "PENDING_VERIFICATION"
    | "PAID"
    | "REJECTED"
    | "EXPIRED"
    | "CANCELLED"
    | "REFUNDED";
  payment_mode: "demo" | "upi_qr";
  payee_name: string;
  masked_upi_id: string;
  upi_uri: string | null;
  has_static_qr: boolean;
  static_qr_url: string | null;
  utr_last4: string | null;
  rejection_reason: string | null;
  created_at: string;
  expires_at: string;
  paid_at: string | null;
  seconds_remaining: number;
  refund_status?: "REQUESTED" | "REFUNDED" | null;
  refund_amount_inr?: number | null;
  refund_reason?: string | null;
  refund_utr?: string | null;
  cancelled_at?: string | null;
  refunded_at?: string | null;
  issued_pass: TransitPass | null;
}

export interface PaymentConfig {
  payment_mode: "demo" | "upi_qr";
  payee_name: string;
  masked_upi_id: string;
  max_payment_amount: number;
  demo_charge_enabled?: boolean;
  demo_charge_amount?: number;
  day_pass_fare?: number;
  has_static_qr: boolean;
  static_qr_url: string | null;
}

export interface AdminPaymentOrder {
  order_code: string;
  item_type: string;
  item_label: string;
  amount_inr: number;
  calculated_fare_inr?: number;
  total_km?: number;
  category?: string;
  passengers?: number;
  itinerary_summary?: string | null;
  status:
    | "CREATED"
    | "PENDING_VERIFICATION"
    | "PAID"
    | "REJECTED"
    | "EXPIRED"
    | "CANCELLED"
    | "REFUNDED";
  payment_mode: string;
  utr: string | null;
  rejection_reason: string | null;
  created_at: string;
  expires_at: string;
  paid_at: string | null;
  refund_status?: "REQUESTED" | "REFUNDED" | null;
  refund_amount_inr?: number | null;
  refund_reason?: string | null;
  refund_upi_id?: string | null;
  refund_upi_uri?: string | null;
  refund_utr?: string | null;
  cancelled_at?: string | null;
  refunded_at?: string | null;
}

export interface PassVerifyResult {
  valid: boolean;
  reason?: string | null;
  pass_code?: string | null;
  total_km?: number | null;
  calculated_fare_inr?: number | null;
  category?: string | null;
  passengers?: number | null;
  itinerary_summary?: string | null;
  valid_until?: string | null;
}

export interface ServiceNotification {
  id: number;
  title: string;
  message: string;
  notif_type:
    | "breakdown"
    | "accident"
    | "delay"
    | "diversion"
    | "info"
    | "refund";
  route_id?: number | null;
  active: number;
  created_at: string;
}

export interface PaymentsLedger {
  today_collected_inr: number;
  paid_orders_count: number;
  pending_count: number;
  refund_pending_count?: number;
  refunded_count?: number;
  refunded_inr?: number;
  total_orders_count: number;
  orders: AdminPaymentOrder[];
}

export interface PaymentSettings {
  payment_mode: "demo" | "upi_qr";
  merchant_name: string;
  masked_upi_id: string;
  max_payment_amount: number;
  has_static_qr: boolean;
  static_qr_url: string | null;
}
