import { CONFIG } from "./config";
import type {
  AdminAnalytics,
  AdminPaymentOrder,
  BenchmarkResults,
  EtaItem,
  FareBreakdown,
  FareConfig,
  ForecastResponse,
  NearbyStop,
  OptimizeResponse,
  PassVerifyResult,
  PaymentConfig,
  PaymentOrder,
  PaymentSettings,
  PaymentsLedger,
  Route,
  RouteDetail,
  RouteSearchResult,
  ServiceNotification,
  Stop,
  Vehicle,
} from "./types";

export function getStoredAdminKey(): string {
  if (typeof window === "undefined") return "";
  return window.sessionStorage.getItem("transit_admin_key") ?? "";
}

export function setStoredAdminKey(key: string): void {
  if (typeof window === "undefined") return;
  if (key) {
    window.sessionStorage.setItem("transit_admin_key", key);
  } else {
    window.sessionStorage.removeItem("transit_admin_key");
  }
}

const CACHE_TTL_MS = 5 * 60 * 1000;

function readCache<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { ts: number; data: T };
    if (Date.now() - parsed.ts > CACHE_TTL_MS) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

function writeCache<T>(key: string, data: T): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify({ ts: Date.now(), data }));
  } catch {
    // ignore storage quota errors
  }
}

async function apiFetch<T>(
  path: string,
  init?: RequestInit,
  retries = 2
): Promise<T> {
  const delays = [600, 1500];
  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(`${CONFIG.apiUrl}${path}`, {
        ...init,
        headers: {
          "Content-Type": "application/json",
          ...init?.headers,
        },
        cache: "no-store",
      });
      if (!res.ok) {
        let message = `Request failed (${res.status})`;
        try {
          const errBody = (await res.json()) as { error?: string };
          if (errBody.error) message = errBody.error;
        } catch {
          // ignore non-JSON error
        }
        // Retry on 502/503/504 cold-start gateway errors
        if (attempt < retries && (res.status === 502 || res.status === 503 || res.status === 504)) {
          await new Promise((r) => setTimeout(r, delays[attempt] ?? 1500));
          continue;
        }
        throw new Error(message);
      }
      return (await res.json()) as T;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error("Network error");
      if (attempt < retries && (err instanceof TypeError || lastError.message.includes("fetch"))) {
        await new Promise((r) => setTimeout(r, delays[attempt] ?? 1500));
        continue;
      }
      throw lastError;
    }
  }
  throw lastError ?? new Error("Request failed");
}

export const api = {
  getStops: async (): Promise<Stop[]> => {
    const cached = readCache<Stop[]>("transit_cache_stops");
    if (cached && cached.length > 0) return cached;
    const data = await apiFetch<Stop[]>("/stops");
    writeCache("transit_cache_stops", data);
    return data;
  },

  getNearbyStops: (
    lat: number,
    lng: number,
    radiusM = 1500
  ): Promise<NearbyStop[]> =>
    apiFetch<NearbyStop[]>(
      `/stops/nearby?lat=${lat}&lng=${lng}&radius_m=${radiusM}`
    ),

  getStopEta: (stopId: number): Promise<EtaItem[]> =>
    apiFetch<EtaItem[]>(`/stops/${stopId}/eta`),

  getRoutes: async (): Promise<Route[]> => {
    const cached = readCache<Route[]>("transit_cache_routes");
    if (cached && cached.length > 0) return cached;
    const data = await apiFetch<Route[]>("/routes");
    writeCache("transit_cache_routes", data);
    return data;
  },

  getRouteDetail: (routeId: number): Promise<RouteDetail> =>
    apiFetch<RouteDetail>(`/routes/${routeId}`),

  searchRoutes: (
    fromId: number,
    toId: number,
    category = "general",
    passengers = 1
  ): Promise<RouteSearchResult[]> =>
    apiFetch<RouteSearchResult[]>(
      `/routes/search?from=${fromId}&to=${toId}&category=${encodeURIComponent(
        category
      )}&passengers=${passengers}`
    ),

  getFareConfig: (): Promise<FareConfig> =>
    apiFetch<FareConfig>("/fare/config"),

  estimateFare: (
    fromId: number,
    toId: number,
    category = "general",
    passengers = 1
  ): Promise<FareBreakdown> =>
    apiFetch<FareBreakdown>(
      `/fare/estimate?from=${fromId}&to=${toId}&category=${encodeURIComponent(
        category
      )}&passengers=${passengers}`
    ),

  getVehicles: (): Promise<Vehicle[]> => apiFetch<Vehicle[]>("/vehicles"),

  getForecast: (stopId: number, horizon = 6): Promise<ForecastResponse> =>
    apiFetch<ForecastResponse>(`/forecast?stop_id=${stopId}&horizon=${horizon}`),

  optimizeDispatch: (
    stopIds: number[],
    fleetSize: number,
    depotStopId?: number
  ): Promise<OptimizeResponse> =>
    apiFetch<OptimizeResponse>("/optimize", {
      method: "POST",
      body: JSON.stringify({
        stop_ids: stopIds,
        fleet_size: fleetSize,
        depot_stop_id: depotStopId ?? null,
      }),
    }),

  getAdminAnalytics: (adminKey?: string): Promise<AdminAnalytics> =>
    apiFetch<AdminAnalytics>("/admin/analytics", {
      headers: { "X-Admin-Key": adminKey ?? getStoredAdminKey() },
    }),

  getBenchmarkResults: (adminKey?: string): Promise<BenchmarkResults> =>
    apiFetch<BenchmarkResults>("/admin/results", {
      headers: { "X-Admin-Key": adminKey ?? getStoredAdminKey() },
    }),

  getBunchingExperiment: (
    adminKey?: string
  ): Promise<BenchmarkResults["bunching"]> =>
    apiFetch<BenchmarkResults["bunching"]>("/admin/bunching-experiment", {
      headers: { "X-Admin-Key": adminKey ?? getStoredAdminKey() },
    }),

  getPublicBenchmarks: (): Promise<BenchmarkResults> =>
    apiFetch<BenchmarkResults>("/benchmarks"),

  simulateDisruption: (
    routeId: number,
    delayMinutes: number,
    breakdown: boolean,
    adminKey?: string
  ): Promise<{
    simulated: boolean;
    disrupted_trip_id: number;
    route_id: number;
    route_name: string;
    mode: string;
    active_vehicles: number;
    message: string;
  }> =>
    apiFetch(
      `/admin/disruption?route_id=${routeId}&delay_minutes=${delayMinutes}&breakdown=${breakdown}`,
      {
        method: "POST",
        headers: { "X-Admin-Key": adminKey ?? getStoredAdminKey() },
      }
    ),

  resetDisruption: (
    adminKey?: string
  ): Promise<{ simulated: boolean; active_vehicles: number; message: string }> =>
    apiFetch("/admin/disruption/reset", {
      method: "POST",
      headers: { "X-Admin-Key": adminKey ?? getStoredAdminKey() },
    }),

  // --- Smart Fare & Pass UPI Payments ---

  getPaymentConfig: (): Promise<PaymentConfig> =>
    apiFetch<PaymentConfig>("/payments/config"),

  createPaymentOrder: (payload: {
    item_type: "single_ride" | "day_pass" | "test_1";
    amount_inr?: number;
    idempotency_key: string;
    origin_stop_id?: number | null;
    dest_stop_id?: number | null;
    category?: string;
    passengers?: number;
    itinerary_legs?: Array<{
      route_id: number;
      from_stop_id: number;
      to_stop_id: number;
    }>;
  }): Promise<PaymentOrder> =>
    apiFetch<PaymentOrder>("/payments/orders", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  verifyPassToken: (token: string): Promise<PassVerifyResult> =>
    apiFetch<PassVerifyResult>(
      `/payments/passes/verify?token=${encodeURIComponent(token)}`
    ),

  getAdminFareConfig: (adminKey?: string): Promise<FareConfig> =>
    apiFetch<FareConfig>("/admin/fare-config", {
      headers: { "X-Admin-Key": adminKey ?? getStoredAdminKey() },
    }),

  updateAdminFareConfig: (
    payload: {
      rate_per_km?: number;
      demo_charge_enabled?: boolean;
      demo_charge_amount?: number;
      max_payment_amount?: number;
    },
    adminKey?: string
  ): Promise<FareConfig> =>
    apiFetch<FareConfig>("/admin/fare-config", {
      method: "PATCH",
      headers: { "X-Admin-Key": adminKey ?? getStoredAdminKey() },
      body: JSON.stringify(payload),
    }),

  getPaymentOrder: (orderCode: string): Promise<PaymentOrder> =>
    apiFetch<PaymentOrder>(`/payments/orders/${encodeURIComponent(orderCode)}`),

  getPaymentOrderHistory: (codes?: string[]): Promise<PaymentOrder[]> => {
    const qs =
      codes && codes.length > 0
        ? `?codes=${encodeURIComponent(codes.join(","))}`
        : "";
    return apiFetch<PaymentOrder[]>(`/payments/orders${qs}`);
  },

  submitOrderUtr: (orderCode: string, utr: string): Promise<PaymentOrder> =>
    apiFetch<PaymentOrder>(
      `/payments/orders/${encodeURIComponent(orderCode)}/submit-utr`,
      {
        method: "POST",
        body: JSON.stringify({ utr }),
      }
    ),

  getAdminPaymentSettings: (adminKey?: string): Promise<PaymentSettings> =>
    apiFetch<PaymentSettings>("/admin/payment-settings", {
      headers: { "X-Admin-Key": adminKey ?? getStoredAdminKey() },
    }),

  uploadStaticQr: async (
    file: File,
    adminKey?: string
  ): Promise<PaymentSettings> => {
    const form = new FormData();
    form.append("file", file);
    const res = await fetch(`${CONFIG.apiUrl}/admin/payment-settings/static-qr`, {
      method: "POST",
      headers: { "X-Admin-Key": adminKey ?? getStoredAdminKey() },
      body: form,
    });
    if (!res.ok) {
      let msg = `Upload failed (${res.status})`;
      try {
        const body = (await res.json()) as { error?: string };
        if (body.error) msg = body.error;
      } catch {
        // ignore
      }
      throw new Error(msg);
    }
    return (await res.json()) as PaymentSettings;
  },

  getAdminPaymentsLedger: (adminKey?: string): Promise<PaymentsLedger> =>
    apiFetch<PaymentsLedger>("/admin/payments/orders", {
      headers: { "X-Admin-Key": adminKey ?? getStoredAdminKey() },
    }),

  approvePaymentOrder: (
    orderCode: string,
    adminKey?: string
  ): Promise<AdminPaymentOrder> =>
    apiFetch<AdminPaymentOrder>(
      `/admin/payments/orders/${encodeURIComponent(orderCode)}/approve`,
      {
        method: "POST",
        headers: { "X-Admin-Key": adminKey ?? getStoredAdminKey() },
      }
    ),

  rejectPaymentOrder: (
    orderCode: string,
    reason: string,
    adminKey?: string
  ): Promise<AdminPaymentOrder> =>
    apiFetch<AdminPaymentOrder>(
      `/admin/payments/orders/${encodeURIComponent(orderCode)}/reject`,
      {
        method: "POST",
        headers: { "X-Admin-Key": adminKey ?? getStoredAdminKey() },
        body: JSON.stringify({ reason }),
      }
    ),

  getNotifications: (): Promise<ServiceNotification[]> =>
    apiFetch<ServiceNotification[]>("/notifications"),

  createAdminNotification: (
    payload: {
      title: string;
      message: string;
      notif_type?: string;
      route_id?: number | null;
      auto_refund_orders?: boolean;
    },
    adminKey?: string
  ): Promise<ServiceNotification> =>
    apiFetch<ServiceNotification>("/admin/notifications", {
      method: "POST",
      headers: { "X-Admin-Key": adminKey ?? getStoredAdminKey() },
      body: JSON.stringify(payload),
    }),

  cancelPaymentOrder: (
    orderCode: string,
    payload: { reason: string; refund_upi_id?: string }
  ): Promise<PaymentOrder> =>
    apiFetch<PaymentOrder>(
      `/payments/orders/${encodeURIComponent(orderCode)}/cancel`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    ),

  refundPaymentOrder: (
    orderCode: string,
    payload: { refund_utr?: string; refund_amount_inr?: number; reason?: string },
    adminKey?: string
  ): Promise<AdminPaymentOrder> =>
    apiFetch<AdminPaymentOrder>(
      `/admin/payments/orders/${encodeURIComponent(orderCode)}/refund`,
      {
        method: "POST",
        headers: { "X-Admin-Key": adminKey ?? getStoredAdminKey() },
        body: JSON.stringify(payload),
      }
    ),

  resolveAdminNotification: (
    notifId: number,
    adminKey?: string
  ): Promise<{ resolved: boolean; id: number }> =>
    apiFetch<{ resolved: boolean; id: number }>(
      `/admin/notifications/${notifId}`,
      {
        method: "DELETE",
        headers: { "X-Admin-Key": adminKey ?? getStoredAdminKey() },
      }
    ),
};
