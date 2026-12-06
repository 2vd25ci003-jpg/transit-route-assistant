"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { HelpPopover } from "@/components/HelpPopover";
import { KpiCard } from "@/components/KpiCard";
import {
  TransitMap,
  type DispatchOverlayRoute,
} from "@/components/TransitMap";
import { api, getStoredAdminKey, setStoredAdminKey } from "@/lib/api";
import { CONFIG } from "@/lib/config";
import {
  dispatchStartTour,
  isTourDone,
  TOUR_DONE_OPERATOR_KEY,
} from "@/lib/tourSteps";
import type {
  AdminAnalytics,
  AdminPaymentOrder,
  BenchmarkResults,
  FareConfig,
  ForecastResponse,
  OptimizeResponse,
  PassVerifyResult,
  PaymentSettings,
  PaymentsLedger,
  ServiceNotification,
  Stop,
  Vehicle,
} from "@/lib/types";

export default function AdminDashboardPage() {
  const router = useRouter();
  const [adminKey, setAdminKey] = useState<string>("");
  const [keyInput, setKeyInput] = useState<string>("");
  const [authenticated, setAuthenticated] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [analytics, setAnalytics] = useState<AdminAnalytics | null>(null);
  const [benchmarks, setBenchmarks] = useState<BenchmarkResults | null>(null);
  const [experiment, setExperiment] = useState<
    BenchmarkResults["bunching"] | null
  >(null);
  const [holdingWhatIf, setHoldingWhatIf] = useState<boolean>(true);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [stops, setStops] = useState<Stop[]>([]);
  const [forecast, setForecast] = useState<ForecastResponse | null>(null);
  const [selectedStopId, setSelectedStopId] = useState<number>(1);
  const [fleetSize, setFleetSize] = useState<number>(2);
  const [optResult, setOptResult] = useState<OptimizeResponse | null>(null);
  const [optLoading, setOptLoading] = useState(false);
  const [selectedHour, setSelectedHour] = useState<number>(9);
  const [disruptRouteId, setDisruptRouteId] = useState<number>(1);
  const [disruptBreakdown, setDisruptBreakdown] = useState<boolean>(false);
  const [disruptLoading, setDisruptLoading] = useState<boolean>(false);
  const [disruptMsg, setDisruptMsg] = useState<string | null>(null);
  const [paymentSettings, setPaymentSettings] =
    useState<PaymentSettings | null>(null);
  const [paymentsLedger, setPaymentsLedger] =
    useState<PaymentsLedger | null>(null);
  const [rejectReason, setRejectReason] = useState<string>(
    "UTR not found in bank statement"
  );
  const [payActionLoading, setPayActionLoading] = useState<string | null>(null);
  const [newPaymentHighlight, setNewPaymentHighlight] =
    useState<boolean>(false);
  const [fareCfg, setFareCfg] = useState<FareConfig | null>(null);
  const [rateInput, setRateInput] = useState<string>("5");
  const [maxPayInput, setMaxPayInput] = useState<string>("50");
  const [demoChargeToggle, setDemoChargeToggle] = useState<boolean>(true);
  const [fareSaveMsg, setFareSaveMsg] = useState<string | null>(null);
  const [qrVerifyInput, setQrVerifyInput] = useState<string>("");
  const [qrVerifyResult, setQrVerifyResult] =
    useState<PassVerifyResult | null>(null);
  const [qrVersion, setQrVersion] = useState<number>(1);
  const [activeNotifs, setActiveNotifs] = useState<ServiceNotification[]>([]);
  const [notifRouteId, setNotifRouteId] = useState<number | "">("");
  const [notifType, setNotifType] = useState<
    "breakdown" | "accident" | "delay" | "diversion" | "info"
  >("breakdown");
  const [notifTitle, setNotifTitle] = useState<string>("");
  const [notifMessage, setNotifMessage] = useState<string>("");
  const [notifAutoRefund, setNotifAutoRefund] = useState<boolean>(true);
  const [notifSending, setNotifSending] = useState<boolean>(false);
  const [notifStatusMsg, setNotifStatusMsg] = useState<string | null>(null);
  const [refundUtrInput, setRefundUtrInput] = useState<string>("");
  const [refundModalOrder, setRefundModalOrder] =
    useState<AdminPaymentOrder | null>(null);
  const [modalUpiInput, setModalUpiInput] = useState<string>("");
  const [modalUtrInput, setModalUtrInput] = useState<string>("");
  const [refundQrDataUrl, setRefundQrDataUrl] = useState<string>("");
  const [txFilter, setTxFilter] = useState<
    "ALL" | "PENDING_VERIFICATION" | "PAID" | "CANCELLED" | "REFUNDED"
  >("ALL");
  const [txSearch, setTxSearch] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  const activeRefundUpiUri = (() => {
    if (!refundModalOrder) return "";
    const upi = modalUpiInput.trim();
    if (!upi || !upi.includes("@")) return "";
    const amt = refundModalOrder.refund_amount_inr ?? refundModalOrder.amount_inr;
    const pa = encodeURIComponent(upi);
    const pn = encodeURIComponent("TransitAI Passenger Refund");
    const tn = encodeURIComponent(`REFUND-${refundModalOrder.order_code}`);
    const tr = encodeURIComponent(`RFND-${refundModalOrder.order_code}`);
    return `upi://pay?pa=${pa}&pn=${pn}&am=${amt}&cu=INR&tn=${tn}&tr=${tr}`;
  })();

  useEffect(() => {
    if (!activeRefundUpiUri) {
      setRefundQrDataUrl("");
      return;
    }
    QRCode.toDataURL(activeRefundUpiUri, { width: 220, margin: 2 })
      .then(setRefundQrDataUrl)
      .catch(() => setRefundQrDataUrl(""));
  }, [activeRefundUpiUri]);

  async function loadDashboard(keyOverride?: string) {
    const activeKey = keyOverride ?? adminKey;
    if (!activeKey) return;
    try {
      const [
        aData,
        vData,
        bData,
        eData,
        sData,
        psData,
        plData,
        fcData,
        nData,
      ] = await Promise.all([
        api.getAdminAnalytics(activeKey),
        api.getVehicles(),
        api.getBenchmarkResults(activeKey).catch(() => null),
        api.getBunchingExperiment(activeKey).catch(() => null),
        api.getStops().catch(() => []),
        api.getAdminPaymentSettings(activeKey).catch(() => null),
        api.getAdminPaymentsLedger(activeKey).catch(() => null),
        api.getAdminFareConfig(activeKey).catch(() => null),
        api.getNotifications().catch(() => []),
      ]);
      setAnalytics(aData);
      setVehicles(vData);
      setBenchmarks(bData);
      setExperiment(eData);
      setStops(sData);
      setPaymentSettings(psData);
      setPaymentsLedger(plData);
      setFareCfg(fcData);
      setActiveNotifs(nData);
      if (fcData) {
        setRateInput(String(fcData.rate_per_km));
        setMaxPayInput(String(fcData.max_payment_amount));
        setDemoChargeToggle(fcData.demo_charge_enabled);
      }
      if (aData.stop_demands.length > 0) {
        const firstId = aData.stop_demands[0].stop_id;
        setSelectedStopId((prev) => prev || firstId);
      }
      setAuthenticated(true);
      setAuthError(null);
      setError(null);
      if (!isTourDone(TOUR_DONE_OPERATOR_KEY)) {
        window.setTimeout(() => dispatchStartTour("operator"), 700);
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to load admin analytics";
      if (
        msg.toLowerCase().includes("admin") ||
        msg.toLowerCase().includes("key") ||
        msg.includes("401") ||
        msg.includes("403")
      ) {
        setAuthenticated(false);
        setStoredAdminKey("");
        setAuthError(msg);
      } else {
        setError(msg);
      }
    }
  }

  useEffect(() => {
    const saved = getStoredAdminKey();
    if (saved) {
      setAdminKey(saved);
      loadDashboard(saved);
    }
  }, []);

  function handleAdminLogin(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = keyInput.trim();
    if (!trimmed) {
      setAuthError("Please enter the Admin API key.");
      return;
    }
    setStoredAdminKey(trimmed);
    setAdminKey(trimmed);
    loadDashboard(trimmed);
  }

  function handleAdminLogout() {
    setStoredAdminKey("");
    setAdminKey("");
    setKeyInput("");
    setAuthenticated(false);
    setAnalytics(null);
    setBenchmarks(null);
  }

  useEffect(() => {
    if (!selectedStopId) return;
    api
      .getForecast(selectedStopId, 6)
      .then(setForecast)
      .catch(() => setForecast(null));
  }, [selectedStopId]);

  // Auto-refresh pending payments every 4 seconds with chime/highlight on new arrivals
  useEffect(() => {
    if (!authenticated || !adminKey) return;
    const timer = setInterval(async () => {
      try {
        const nextLedger = await api.getAdminPaymentsLedger(adminKey);
        setPaymentsLedger((prev) => {
          if (prev && nextLedger.pending_count > prev.pending_count) {
            setNewPaymentHighlight(true);
            setTimeout(() => setNewPaymentHighlight(false), 5000);
            try {
              const ctx = new AudioContext();
              const osc = ctx.createOscillator();
              osc.frequency.value = 880;
              osc.connect(ctx.destination);
              osc.start();
              osc.stop(ctx.currentTime + 0.12);
            } catch {
              // ignore audio policy errors
            }
          }
          return nextLedger;
        });
      } catch {
        // ignore transient poll errors
      }
    }, 4000);
    return () => clearInterval(timer);
  }, [authenticated, adminKey]);

  async function handleApprovePayment(orderCode: string) {
    try {
      setPayActionLoading(orderCode);
      await api.approvePaymentOrder(orderCode, adminKey);
      const nextLedger = await api.getAdminPaymentsLedger(adminKey);
      setPaymentsLedger(nextLedger);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to approve payment"
      );
    } finally {
      setPayActionLoading(null);
    }
  }

  async function handleRejectPayment(orderCode: string) {
    try {
      setPayActionLoading(orderCode);
      await api.rejectPaymentOrder(
        orderCode,
        rejectReason.trim() || "UTR not found in bank statement",
        adminKey
      );
      const nextLedger = await api.getAdminPaymentsLedger(adminKey);
      setPaymentsLedger(nextLedger);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to reject payment"
      );
    } finally {
      setPayActionLoading(null);
    }
  }

  async function handleStaticQrUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const updated = await api.uploadStaticQr(file, adminKey);
      setPaymentSettings(updated);
      setQrVersion((v) => v + 1);
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to upload static QR"
      );
    }
  }

  function handleExportPaymentsCsv() {
    if (!paymentsLedger) return;
    const rows = [
      [
        "order_code",
        "item_label",
        "itinerary",
        "total_km",
        "calculated_fare_inr",
        "charged_amount_inr",
        "category",
        "passengers",
        "status",
        "utr",
        "created_at",
        "paid_at",
      ],
      ...paymentsLedger.orders.map((o) => [
        o.order_code,
        `"${o.item_label.replace(/"/g, '""')}"`,
        `"${(o.itinerary_summary ?? "").replace(/"/g, '""')}"`,
        String(o.total_km ?? 0),
        String(o.calculated_fare_inr ?? o.amount_inr),
        String(o.amount_inr),
        o.category ?? "general",
        String(o.passengers ?? 1),
        o.status,
        o.utr ?? "",
        o.created_at,
        o.paid_at ?? "",
      ]),
    ];
    const csv = rows.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "transit-payments-ledger.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleSaveFareConfig(e: React.FormEvent) {
    e.preventDefault();
    try {
      const updated = await api.updateAdminFareConfig(
        {
          rate_per_km: Number(rateInput) || 5,
          demo_charge_enabled: demoChargeToggle,
          max_payment_amount: Number(maxPayInput) || 50,
        },
        adminKey
      );
      setFareCfg(updated);
      setFareSaveMsg("Fare config saved.");
      setTimeout(() => setFareSaveMsg(null), 3000);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update fare config"
      );
    }
  }

  async function handleVerifyPass(e: React.FormEvent) {
    e.preventDefault();
    if (!qrVerifyInput.trim()) return;
    try {
      const res = await api.verifyPassToken(qrVerifyInput.trim());
      setQrVerifyResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to verify pass");
    }
  }

  async function handleOptimize() {
    if (!analytics || analytics.stop_demands.length < 2) return;
    try {
      setOptLoading(true);
      const stopIds = analytics.stop_demands.map((s) => s.stop_id);
      const res = await api.optimizeDispatch(stopIds, fleetSize, stopIds[0]);
      setOptResult(res);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Optimization request failed"
      );
    } finally {
      setOptLoading(false);
    }
  }

  async function handleSimulateDisruption() {
    try {
      setDisruptLoading(true);
      const res = await api.simulateDisruption(
        disruptRouteId,
        8,
        disruptBreakdown,
        adminKey
      );
      setDisruptMsg(res.message);
      await Promise.all([loadDashboard(), handleOptimize()]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to simulate disruption"
      );
    } finally {
      setDisruptLoading(false);
    }
  }

  async function handleResetDisruption() {
    try {
      setDisruptLoading(true);
      const res = await api.resetDisruption(adminKey);
      setDisruptMsg(res.message);
      await loadDashboard();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to reset simulation"
      );
    } finally {
      setDisruptLoading(false);
    }
  }

  function applyNotifPreset(
    preset: "breakdown" | "accident" | "delay" | "diversion"
  ) {
    setNotifType(preset);
    if (preset === "breakdown") {
      setNotifTitle("Bus Breakdown Reported");
      setNotifMessage(
        "A bus on this corridor experienced a mechanical breakdown. Affected orders are delayed/cancelled and your amount will be refunded."
      );
      setNotifAutoRefund(true);
    } else if (preset === "accident") {
      setNotifTitle("Bus Accident / Emergency Incident");
      setNotifMessage(
        "Service suspended due to a bus accident on this route. Your order has been cancelled and your full amount will be refunded."
      );
      setNotifAutoRefund(true);
    } else if (preset === "delay") {
      setNotifTitle("Heavy Traffic Delay");
      setNotifMessage(
        "Buses are running 8-12 minutes behind schedule due to road congestion."
      );
      setNotifAutoRefund(false);
    } else {
      setNotifTitle("Temporary Route Diversion");
      setNotifMessage(
        "Bus route temporarily diverted via alternate arterial road due to civic works."
      );
      setNotifAutoRefund(false);
    }
  }

  async function handleSendNotification() {
    if (!notifTitle.trim() || !notifMessage.trim()) {
      setNotifStatusMsg("Please enter both a title and a message.");
      return;
    }
    try {
      setNotifSending(true);
      setNotifStatusMsg(null);
      await api.createAdminNotification(
        {
          title: notifTitle.trim(),
          message: notifMessage.trim(),
          notif_type: notifType,
          route_id: notifRouteId === "" ? null : Number(notifRouteId),
          auto_refund_orders:
            notifAutoRefund &&
            (notifType === "breakdown" || notifType === "accident"),
        },
        adminKey
      );
      setNotifTitle("");
      setNotifMessage("");
      setNotifStatusMsg("Notification broadcasted to all passengers.");
      await loadDashboard();
    } catch (err) {
      setNotifStatusMsg(
        err instanceof Error ? err.message : "Failed to send notification"
      );
    } finally {
      setNotifSending(false);
    }
  }

  function openRefundModal(order: AdminPaymentOrder) {
    setRefundModalOrder(order);
    setModalUpiInput(order.refund_upi_id ?? "");
    setModalUtrInput(refundUtrInput);
  }

  async function handleRefundOrder(orderCode: string, customUtr?: string) {
    try {
      setPayActionLoading(orderCode);
      const utrToSend = (customUtr ?? refundUtrInput).trim() || undefined;
      await api.refundPaymentOrder(
        orderCode,
        {
          refund_utr: utrToSend,
        },
        adminKey
      );
      setRefundUtrInput("");
      setModalUtrInput("");
      setRefundModalOrder(null);
      await loadDashboard();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to process refund"
      );
    } finally {
      setPayActionLoading(null);
    }
  }

  async function handleResolveNotification(notifId: number) {
    try {
      await api.resolveAdminNotification(notifId, adminKey);
      setActiveNotifs((prev) => prev.filter((n) => n.id !== notifId));
    } catch (err) {
      setNotifStatusMsg(
        err instanceof Error ? err.message : "Failed to resolve notification"
      );
    }
  }

  function handleExportCsv() {
    if (!analytics) return;
    const rows = [
      ["type", "stop_id", "stop_name", "avg_hourly_or_predicted", "peak_hour_or_ts", "baseline_or_total"],
      ...analytics.stop_demands.map((s) => [
        "demand_summary",
        String(s.stop_id),
        `"${s.stop_name.replace(/"/g, '""')}"`,
        String(s.avg_hourly_boardings),
        `${s.peak_hour}:00`,
        String(s.total_boardings),
      ]),
      ...(forecast?.predictions ?? []).map((p) => [
        "forecast",
        String(forecast?.stop_id ?? ""),
        `"${(forecast?.stop_name ?? "").replace(/"/g, '""')}"`,
        String(p.predicted_count),
        p.ts,
        String(p.baseline_count),
      ]),
    ];
    const csv = rows.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "transit-demand-forecast.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  const dispatchOverlayRoutes: DispatchOverlayRoute[] =
    optResult && stops.length > 0
      ? optResult.routes.map((r) => ({
          vehicle_id: r.vehicle_id,
          stops: r.stop_ids
            .map((sid) => stops.find((s) => s.id === sid))
            .filter((s): s is Stop => s !== undefined),
        }))
      : [];

  const maxHourlyVal = analytics
    ? Math.max(
        1,
        ...analytics.hourly_demand_series.flatMap((p) => [
          p.actual_avg,
          p.forecast_avg,
        ])
      )
    : 50;

  if (!authenticated) {
    return (
      <div className="min-h-screen bg-surface text-on-surface flex items-center justify-center p-6">
        <form
          onSubmit={handleAdminLogin}
          className="w-full max-w-md bg-surface-container-low border border-outline-variant/30 rounded-2xl p-6 shadow-2xl flex flex-col gap-4"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary-container text-on-primary-container flex items-center justify-center">
              <span className="material-symbols-outlined text-[22px]">
                lock
              </span>
            </div>
            <div>
              <h1 className="text-lg font-bold text-on-surface">
                Operator Admin Login
              </h1>
              <p className="text-xs text-on-surface-variant">
                Enter your <code>X-Admin-Key</code> to access fleet telemetry
              </p>
            </div>
          </div>

          {authError && (
            <div className="p-3 rounded-xl bg-error-container text-on-error-container text-xs">
              {authError}
            </div>
          )}

          <label className="flex flex-col gap-1.5 text-xs">
            <span className="text-on-surface-variant font-semibold">
              Admin API Key
            </span>
            <input
              type="password"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder="Enter operator admin key"
              className="h-11 px-3 rounded-xl bg-surface-container-lowest border border-outline-variant/40 text-on-surface focus:outline-none focus:border-primary"
            />
          </label>

          <div className="flex items-center justify-between gap-3 pt-1">
            <Link
              href="/"
              className="text-xs text-on-surface-variant hover:text-on-surface"
            >
              ← Back to Passenger View
            </Link>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-primary-container text-on-primary-container text-sm font-semibold hover:opacity-90"
            >
              Sign In
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-surface text-on-surface flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex fixed left-0 top-0 h-full w-64 bg-surface-container-low border-r border-outline-variant/20 flex-col justify-between py-5 px-4 z-40">
        <div>
          <div className="flex items-center gap-3 mb-8 px-2">
            <div className="w-9 h-9 rounded-lg bg-primary-container text-on-primary-container flex items-center justify-center">
              <span className="material-symbols-outlined text-[20px]">
                departure_board
              </span>
            </div>
            <div>
              <div className="text-sm font-bold text-on-surface">
                METRO OPS
              </div>
              <div className="text-[11px] text-on-surface-variant uppercase tracking-wider">
                {CONFIG.cityName}
              </div>
            </div>
          </div>

          <nav className="flex flex-col gap-1.5">
            <Link
              href="/admin"
              className="flex items-center gap-3 px-3 py-2.5 rounded-lg bg-primary-container text-on-primary-container text-sm font-semibold"
            >
              <span className="material-symbols-outlined text-[20px]">
                dashboard
              </span>
              <span>Overview</span>
            </Link>
            <Link
              href="/live"
              className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface text-sm font-medium"
            >
              <span className="material-symbols-outlined text-[20px]">
                radar
              </span>
              <span>Live Fleet Map</span>
            </Link>
            <Link
              href="/routes"
              className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface text-sm font-medium"
            >
              <span className="material-symbols-outlined text-[20px]">
                alt_route
              </span>
              <span>Routes & Stops</span>
            </Link>
            <Link
              href="/"
              className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface text-sm font-medium"
            >
              <span className="material-symbols-outlined text-[20px]">
                search
              </span>
              <span>Passenger View</span>
            </Link>
              <Link
              href="/how-it-works"
              className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface text-sm font-medium"
            >
              <span className="material-symbols-outlined text-[20px]">
                architecture
              </span>
              <span>How It Works</span>
            </Link>
          </nav>
        </div>

        <div className="bg-surface-container rounded-lg p-3">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] text-on-surface-variant uppercase">
              Backend API
            </span>
            <span className="h-2 w-2 rounded-full bg-primary animate-pulse" />
          </div>
          <div className="text-xs text-on-surface font-mono truncate">
            {CONFIG.apiUrl}
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 lg:pl-64 overflow-x-hidden">
        <header className="sticky top-0 z-30 min-h-16 py-2 bg-surface/85 backdrop-blur-xl border-b border-outline-variant/20 px-4 sm:px-6 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (typeof window !== "undefined" && window.history.length > 1) {
                  router.back();
                } else {
                  router.push("/");
                }
              }}
              aria-label="Go back"
              className="min-h-[36px] px-2.5 rounded-xl bg-surface-container hover:bg-surface-container-high border border-white/10 text-xs font-semibold text-on-surface flex items-center gap-1 shrink-0 transition-colors"
            >
              <span className="material-symbols-outlined text-[16px]">
                arrow_back
              </span>
              <span className="hidden sm:inline">Back</span>
            </button>
            <h1 className="text-lg font-bold text-on-surface">
              {CONFIG.cityName} Fleet Operations
            </h1>
            <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-container text-xs font-semibold text-primary">
              <span className="h-2 w-2 rounded-full bg-primary animate-ping" />
              Simulated Telemetry
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => dispatchStartTour("operator")}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-surface-container text-primary hover:bg-surface-container-high text-xs font-semibold"
            >
              <span className="material-symbols-outlined text-[16px]">
                school
              </span>
              <span>Tutorial</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-surface-container text-on-surface hover:bg-surface-container-high text-xs font-semibold"
            >
              <span className="material-symbols-outlined text-[16px]">
                download
              </span>
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={() => loadDashboard()}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary-container text-on-primary-container text-sm font-semibold hover:opacity-90"
            >
              <span className="material-symbols-outlined text-[18px]">
                autorenew
              </span>
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={handleAdminLogout}
              className="px-3 py-2 rounded-lg bg-surface-container text-on-surface-variant hover:text-on-surface text-xs font-semibold"
            >
              Sign Out
            </button>
          </div>
        </header>

        <main className="p-3 sm:p-6 flex flex-col gap-4 sm:gap-6 max-w-7xl mx-auto">
          {error && (
            <div className="p-4 rounded-xl bg-error-container text-on-error-container text-sm">
              {error}
            </div>
          )}

          {/* KPI Grid */}
          <section
            data-tour="admin-kpis"
            className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
          >
            <KpiCard
              label="Average Headway"
              value={analytics ? analytics.avg_headway_min : "—"}
              unit="min"
              subtitle="Target: 10.0 min scheduled"
              icon="timer"
              accent="primary"
            />
            <KpiCard
              label="Bunching Alerts"
              value={analytics ? analytics.bunching_alerts : "—"}
              unit="events"
              subtitle="Headway < 4.0 min threshold"
              icon="merge_type"
              accent="tertiary"
            />
            <KpiCard
              label="Forecast Model"
              value="RF"
              unit={forecast?.model_type === "random_forest" ? "Live" : "Mean"}
              subtitle="Random Forest vs Prev-Week"
              icon="analytics"
              accent="secondary"
            />
            <KpiCard
              label="Active Vehicles"
              value={analytics ? analytics.active_vehicles : "—"}
              unit={`/ ${analytics?.total_routes ?? 0} routes`}
              subtitle={`${analytics?.total_stops ?? 0} total stops`}
              icon="directions_bus"
              accent="primary"
            />
          </section>

          {/* Map + Headway Variance */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-surface-container-low rounded-xl p-5 flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-on-surface">
                    3D Corridor Demand &amp; Live Fleet
                  </h2>
                  <p className="text-xs text-on-surface-variant">
                    3D column height reflects stop demand at {selectedHour}:00
                  </p>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-on-surface-variant font-mono">
                    {selectedHour}:00
                  </span>
                  <input
                    type="range"
                    min={6}
                    max={21}
                    value={selectedHour}
                    onChange={(e) => setSelectedHour(Number(e.target.value))}
                    aria-label="Time of day slider"
                    className="accent-primary cursor-pointer"
                  />
                </div>
              </div>

              <TransitMap
                stopDemands={analytics?.stop_demands ?? []}
                vehicles={vehicles}
                dispatchRoutes={dispatchOverlayRoutes}
                selectedHour={selectedHour}
                heightClass="h-[380px]"
              />
            </div>

            <div className="lg:col-span-5 bg-surface-container-low rounded-xl p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-1.5">
                    <h2 className="text-base font-semibold text-on-surface">
                      Headway Variance by Route
                    </h2>
                    <span
                      title="Rule: A route is flagged as Bunching if any trip headway drops below 40% of the scheduled 10.0 min target (< 4.0 min)."
                      className="material-symbols-outlined text-[16px] text-on-surface-variant cursor-help"
                    >
                      info
                    </span>
                  </div>
                  <p className="text-xs text-on-surface-variant">
                    Measured from recent simulated &amp; historical trips (Bunching &lt; 4.0m)
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-3">
                {(analytics?.route_headways ?? []).map((rh) => {
                  const isBunching = rh.status === "bunching";
                  const pct = Math.min(
                    100,
                    Math.round((rh.avg_headway_min / 15) * 100)
                  );
                  return (
                    <div
                      key={rh.route_id}
                      className="bg-surface-container p-3.5 rounded-xl flex flex-col gap-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-on-surface truncate">
                          {rh.route_name}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${
                            isBunching
                              ? "bg-tertiary/20 text-tertiary"
                              : "bg-primary/20 text-primary"
                          }`}
                        >
                          {isBunching
                            ? `${rh.bunching_events} Bunching`
                            : "Nominal"}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-xs font-mono text-on-surface-variant">
                        <span>Avg: {rh.avg_headway_min}m</span>
                        <span>StdDev: {rh.headway_std_min}m</span>
                        <span>Target: {rh.target_headway_min}m</span>
                      </div>

                      <div className="w-full h-2 rounded-full bg-surface-container-highest overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            isBunching ? "bg-tertiary" : "bg-primary"
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Bottom Grid: Forecast vs Actual + OR-Tools Optimizer */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Forecast vs Actual */}
            <div
              data-tour="admin-forecast"
              className="bg-surface-container-low rounded-xl p-5 flex flex-col gap-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5">
                    <h2 className="text-base font-semibold text-on-surface">
                      Hourly Demand: Actual vs RF Forecast
                    </h2>
                    <HelpPopover topicKey="demandForecast" />
                  </div>
                  <p className="text-xs text-on-surface-variant">
                    Held-out last 10 days (strict 50d/10d chronological split, no target leakage)
                  </p>
                  {benchmarks && (
                    <p className="text-[11px] text-primary font-mono mt-0.5">
                      Test MAE {benchmarks.forecast.rf_mae} / RMSE {benchmarks.forecast.rf_rmse} vs Prev-Week {benchmarks.forecast.baseline_mae} / {benchmarks.forecast.baseline_rmse}
                    </p>
                  )}
                </div>
                <select
                  aria-label="Select stop for 6h forecast"
                  value={selectedStopId}
                  onChange={(e) => setSelectedStopId(Number(e.target.value))}
                  className="bg-surface-container text-on-surface text-xs rounded-lg px-3 py-1.5"
                >
                  {(analytics?.stop_demands ?? []).map((s) => (
                    <option key={s.stop_id} value={s.stop_id}>
                      {s.stop_name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Bar comparison chart */}
              <div className="bg-surface-container-lowest rounded-xl p-4 flex items-end gap-1.5 h-52 overflow-x-auto">
                {(analytics?.hourly_demand_series ?? []).map((pt) => {
                  const actualH = Math.max(
                    6,
                    Math.round((pt.actual_avg / maxHourlyVal) * 140)
                  );
                  const predH = Math.max(
                    6,
                    Math.round((pt.forecast_avg / maxHourlyVal) * 140)
                  );
                  return (
                    <div
                      key={pt.hour}
                      className="flex-1 min-w-[24px] flex flex-col items-center gap-1"
                    >
                      <div className="flex items-end gap-0.5 h-36">
                        <div
                          title={`Actual ${pt.label}: ${pt.actual_avg}`}
                          className="w-2.5 bg-primary rounded-t"
                          style={{ height: `${actualH}px` }}
                        />
                        <div
                          title={`Forecast ${pt.label}: ${pt.forecast_avg}`}
                          className="w-2.5 bg-secondary/75 rounded-t"
                          style={{ height: `${predH}px` }}
                        />
                      </div>
                      <span className="text-[10px] text-outline font-mono">
                        {pt.hour}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center gap-4 text-xs text-on-surface-variant">
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-2 rounded bg-primary" /> Actual Avg
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-2 rounded bg-secondary/75" /> RF
                  Forecast
                </span>
              </div>

              {forecast && (
                <div className="bg-surface-container rounded-lg p-3 text-xs">
                  <div className="font-semibold text-on-surface mb-1.5">
                    Next {forecast.horizon_hours}h Forecast for{" "}
                    {forecast.stop_name} ({forecast.model_type})
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {forecast.predictions.slice(0, 6).map((p, idx) => (
                      <div
                        key={`${p.ts}-${idx}`}
                        className="bg-surface-container-high p-2 rounded flex flex-col"
                      >
                        <span className="text-outline font-mono">
                          {new Date(p.ts).getHours()}:00
                        </span>
                        <span className="text-primary font-bold">
                          {p.predicted_count} pax
                        </span>
                        <span className="text-[10px] text-on-surface-variant">
                          Base: {p.baseline_count}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Fleet Dispatch Optimizer */}
            <div
              data-tour="admin-optimizer"
              className="bg-surface-container-low rounded-xl p-5 flex flex-col gap-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5">
                    <h2 className="text-base font-semibold text-on-surface">
                      Fleet Dispatch Optimizer (OR-Tools)
                    </h2>
                    <HelpPopover topicKey="optimizer" />
                  </div>
                  <p className="text-xs text-on-surface-variant">
                    Compares OR-Tools mTSP against Nearest-Neighbor baseline
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  <label className="text-xs text-on-surface-variant">
                    Fleet:
                  </label>
                  <select
                    aria-label="Fleet size"
                    value={fleetSize}
                    onChange={(e) => setFleetSize(Number(e.target.value))}
                    className="bg-surface-container text-on-surface text-xs rounded-lg px-2.5 py-1.5"
                  >
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        {n} {n === 1 ? "Bus" : "Buses"}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleOptimize}
                    disabled={optLoading}
                    className="px-3.5 py-1.5 rounded-lg bg-primary-container text-on-primary-container text-xs font-semibold hover:opacity-90 disabled:opacity-50"
                  >
                    {optLoading ? "Solving..." : "Run Optimizer"}
                  </button>
                </div>
              </div>

              {!optResult ? (
                <div className="bg-surface-container rounded-xl p-6 text-center text-xs text-on-surface-variant">
                  Click <strong>Run Optimizer</strong> to compute balanced
                  dispatch routes across all {analytics?.total_stops ?? 15}{" "}
                  stops.
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  <div className="grid grid-cols-3 gap-2">
                    <div className="bg-surface-container p-3 rounded-lg">
                      <div className="text-[11px] text-on-surface-variant">
                        OR-Tools Total
                      </div>
                      <div className="text-lg font-bold text-primary">
                        {optResult.total_distance_km} km
                      </div>
                    </div>
                    <div className="bg-surface-container p-3 rounded-lg">
                      <div className="text-[11px] text-on-surface-variant">
                        NN Baseline
                      </div>
                      <div className="text-lg font-bold text-on-surface">
                        {optResult.baseline_distance_km} km
                      </div>
                    </div>
                    <div className="bg-surface-container p-3 rounded-lg">
                      <div className="text-[11px] text-on-surface-variant">
                        Distance Saved
                      </div>
                      <div className="text-lg font-bold text-green-400">
                        {optResult.savings_pct >= 0
                          ? `${optResult.savings_pct}% shorter`
                          : `${Math.abs(optResult.savings_pct)}% longer`}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2 max-h-56 overflow-y-auto">
                    {optResult.routes.map((r) => (
                      <div
                        key={r.vehicle_id}
                        className="bg-surface-container p-3 rounded-lg text-xs"
                      >
                        <div className="flex items-center justify-between font-semibold text-on-surface mb-1">
                          <span>Bus #{r.vehicle_id}</span>
                          <span className="text-primary font-mono">
                            {r.distance_km} km ({r.stop_ids.length} stops)
                          </span>
                        </div>
                        <div className="text-on-surface-variant leading-relaxed">
                          {r.stop_names.join(" → ")}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Holding What-If Toggle & Bunching Alert Feed */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Before / After Holding Headway Chart */}
            <div className="bg-surface-container-low rounded-xl p-5 flex flex-col gap-4 border border-white/5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5">
                    <h2 className="text-base font-semibold text-on-surface">
                      Holding Strategy What-If (Simulated)
                    </h2>
                    <HelpPopover topicKey="holdingStrategy" />
                  </div>
                  <p className="text-xs text-on-surface-variant">
                    5-seed headway sample series before vs after holding
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setHoldingWhatIf((prev) => !prev)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    holdingWhatIf
                      ? "bg-primary text-on-primary"
                      : "bg-tertiary text-on-tertiary"
                  }`}
                >
                  Holding: {holdingWhatIf ? "ON" : "OFF"}
                </button>
              </div>

              {experiment ? (
                <>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="bg-surface-container p-3 rounded-lg">
                      <div className="text-on-surface-variant">
                        Without Holding (StdDev / Bunching)
                      </div>
                      <div className="text-base font-bold text-tertiary font-mono mt-1">
                        {experiment.without_holding.headway_std_min}m /{" "}
                        {experiment.without_holding.bunching_count}
                      </div>
                    </div>
                    <div className="bg-surface-container p-3 rounded-lg">
                      <div className="text-on-surface-variant">
                        With Holding (StdDev / Bunching)
                      </div>
                      <div className="text-base font-bold text-primary font-mono mt-1">
                        {experiment.with_holding.headway_std_min}m /{" "}
                        {experiment.with_holding.bunching_count}
                      </div>
                    </div>
                  </div>

                  <div className="bg-surface-container-lowest rounded-xl p-4 flex items-end gap-1.5 h-36 overflow-x-auto">
                    {(holdingWhatIf
                      ? experiment.with_holding.sample_series
                      : experiment.without_holding.sample_series
                    ).map((val, idx) => {
                      const h = Math.max(
                        6,
                        Math.min(110, Math.round((Math.max(0, val) / 20) * 110))
                      );
                      const isBunched = val < 4;
                      return (
                        <div
                          key={`hw-${idx}`}
                          title={`Sample #${idx + 1}: ${val} min`}
                          className={`flex-1 min-w-[8px] rounded-t ${
                            isBunched ? "bg-tertiary" : "bg-primary"
                          }`}
                          style={{ height: `${h}px` }}
                        />
                      );
                    })}
                  </div>
                </>
              ) : (
                <p className="text-xs text-on-surface-variant">
                  Loading holding simulation data...
                </p>
              )}
            </div>

            {/* Bunching Alert Feed */}
            <div
              data-tour="admin-bunching"
              className="bg-surface-container-low rounded-xl p-5 flex flex-col gap-3 border border-white/5"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <h2 className="text-base font-semibold text-on-surface">
                    Bunching Alert Feed
                  </h2>
                  <HelpPopover topicKey="bunchingAlerts" />
                </div>
                <span className="text-xs font-mono text-tertiary">
                  {analytics?.bunching_alerts ?? 0} total events
                </span>
              </div>

              <div className="flex flex-col gap-2.5 max-h-60 overflow-y-auto">
                {(analytics?.route_headways ?? [])
                  .filter((rh) => rh.bunching_events > 0)
                  .map((rh) => (
                    <div
                      key={`alert-${rh.route_id}`}
                      className="p-3 rounded-xl bg-surface-container border border-tertiary/25 flex items-start justify-between gap-3 text-xs"
                    >
                      <div className="flex flex-col gap-1">
                        <span className="font-semibold text-on-surface">
                          {rh.route_name}
                        </span>
                        <span className="text-on-surface-variant">
                          {rh.bunching_events} bunching events (&lt;4m gap) •
                          StdDev {rh.headway_std_min}m
                        </span>
                        <span className="text-primary font-semibold">
                          Recommendation: Enable 90s–120s stop holding
                        </span>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-tertiary/20 text-tertiary font-bold shrink-0">
                        Alert
                      </span>
                    </div>
                  ))}
                {(analytics?.route_headways ?? []).every(
                  (rh) => rh.bunching_events === 0
                ) && (
                  <div className="p-4 rounded-xl bg-surface-container text-xs text-on-surface-variant">
                    No active bunching alerts across monitored routes.
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Demand-Driven Dispatch Suggestions & Simulate Disruption Demo */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Demand-Driven Dispatch Suggestions */}
            <div className="bg-surface-container-low rounded-xl p-5 flex flex-col gap-3 border border-white/5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-on-surface">
                    Demand-Driven Dispatch Suggestions
                  </h2>
                  <p className="text-xs text-on-surface-variant">
                    Bus capacity: 50 pax • Recommendations from hourly RF forecast
                  </p>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-primary/15 text-primary text-[11px] font-semibold">
                  Cap: 50 pax
                </span>
              </div>

              <div className="flex flex-col gap-2">
                {(analytics?.hourly_demand_series ?? [])
                  .filter((pt) => pt.forecast_avg * 2.2 > 50)
                  .slice(0, 4)
                  .map((pt) => {
                    const corridorPax = Math.round(pt.forecast_avg * 2.2);
                    const baseBuses = 3;
                    const extraBuses = Math.max(
                      1,
                      Math.ceil(corridorPax / 50) - 1
                    );
                    const beforeHw = 10.0;
                    const afterHw = Number(
                      ((beforeHw * baseBuses) / (baseBuses + extraBuses)).toFixed(1)
                    );
                    return (
                      <div
                        key={`sug-${pt.hour}`}
                        className="p-3 rounded-xl bg-surface-container flex flex-col gap-1 text-xs"
                      >
                        <div className="flex items-center justify-between font-semibold text-on-surface">
                          <span>
                            {pt.label} forecast ~{corridorPax} pax on R1: add{" "}
                            {extraBuses} {extraBuses === 1 ? "bus" : "buses"}
                          </span>
                          <span className="text-green-400 font-mono">
                            {beforeHw}m → {afterHw}m hw
                          </span>
                        </div>
                        <div className="text-[11px] text-on-surface-variant">
                          Avg passenger wait drops from ~{(beforeHw / 2).toFixed(1)}m to ~
                          {(afterHw / 2).toFixed(1)}m
                        </div>
                      </div>
                    );
                  })}
                {(analytics?.hourly_demand_series ?? []).every(
                  (pt) => pt.forecast_avg * 2.2 <= 50
                ) && (
                  <div className="p-3 rounded-xl bg-surface-container text-xs text-on-surface-variant">
                    Current 3-bus/route schedule covers forecasted demand (&le;50 pax/bus).
                  </div>
                )}
              </div>
            </div>

            {/* Simulate Disruption Demo */}
            <div
              data-tour="admin-disruption"
              className="bg-surface-container-low rounded-xl p-5 flex flex-col gap-3 border border-white/5"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-on-surface">
                    Simulate Disruption (Demo)
                  </h2>
                  <p className="text-xs text-on-surface-variant">
                    Inject a simulated breakdown or traffic delay, then re-optimize
                  </p>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-tertiary/15 text-tertiary text-[11px] font-semibold">
                  Simulated
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  aria-label="Select route to disrupt"
                  value={disruptRouteId}
                  onChange={(e) => setDisruptRouteId(Number(e.target.value))}
                  className="bg-surface-container text-on-surface rounded-lg px-2.5 py-2"
                >
                  {(analytics?.route_headways ?? []).map((rh) => (
                    <option key={rh.route_id} value={rh.route_id}>
                      {rh.route_name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Disruption type"
                  value={disruptBreakdown ? "breakdown" : "delay"}
                  onChange={(e) =>
                    setDisruptBreakdown(e.target.value === "breakdown")
                  }
                  className="bg-surface-container text-on-surface rounded-lg px-2.5 py-2"
                >
                  <option value="delay">8m Traffic Delay</option>
                  <option value="breakdown">Bus Breakdown</option>
                </select>
                <button
                  type="button"
                  onClick={handleSimulateDisruption}
                  disabled={disruptLoading}
                  className="px-3.5 py-2 rounded-lg bg-tertiary text-on-tertiary font-semibold hover:opacity-90 disabled:opacity-50"
                >
                  {disruptLoading ? "Simulating..." : "Simulate Disruption"}
                </button>
                <button
                  type="button"
                  onClick={handleResetDisruption}
                  disabled={disruptLoading}
                  className="px-3 py-2 rounded-lg bg-surface-container text-on-surface-variant hover:text-on-surface font-semibold"
                >
                  Reset
                </button>
              </div>

              {disruptMsg && (
                <div className="p-3 rounded-xl bg-tertiary/15 border border-tertiary/30 text-xs text-on-surface">
                  <div className="font-semibold text-tertiary">
                    Disruption Active (Simulated)
                  </div>
                  <div className="mt-0.5">{disruptMsg}</div>
                </div>
              )}
            </div>
          </section>

          {/* Passenger Notifications & Incident Broadcast */}
          <section className="bg-surface-container-low rounded-xl p-5 flex flex-col gap-4 border border-white/5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-on-surface">
                  Passenger Notifications &amp; Incident Broadcast
                </h2>
                <p className="text-xs text-on-surface-variant">
                  Send real-time bus breakdown, delay, or diversion alerts directly to passenger screens
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => applyNotifPreset("breakdown")}
                  className="px-2.5 py-1 rounded-full bg-error/15 text-error font-semibold hover:opacity-85"
                >
                  Preset: Breakdown
                </button>
                <button
                  type="button"
                  onClick={() => applyNotifPreset("accident")}
                  className="px-2.5 py-1 rounded-full bg-error/25 text-error font-semibold hover:opacity-85"
                >
                  Preset: Accident
                </button>
                <button
                  type="button"
                  onClick={() => applyNotifPreset("delay")}
                  className="px-2.5 py-1 rounded-full bg-tertiary/15 text-tertiary font-semibold hover:opacity-85"
                >
                  Preset: Delay
                </button>
                <button
                  type="button"
                  onClick={() => applyNotifPreset("diversion")}
                  className="px-2.5 py-1 rounded-full bg-primary/15 text-primary font-semibold hover:opacity-85"
                >
                  Preset: Diversion
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-6 flex flex-col gap-2.5 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    aria-label="Notification route"
                    value={notifRouteId}
                    onChange={(e) =>
                      setNotifRouteId(
                        e.target.value === "" ? "" : Number(e.target.value)
                      )
                    }
                    className="bg-surface-container text-on-surface rounded-lg px-2.5 py-2"
                  >
                    <option value="">All Routes</option>
                    {(analytics?.route_headways ?? []).map((rh) => (
                      <option key={rh.route_id} value={rh.route_id}>
                        {rh.route_name}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Notification type"
                    value={notifType}
                    onChange={(e) =>
                      setNotifType(
                        e.target.value as
                          | "breakdown"
                          | "accident"
                          | "delay"
                          | "diversion"
                          | "info"
                      )
                    }
                    className="bg-surface-container text-on-surface rounded-lg px-2.5 py-2"
                  >
                    <option value="breakdown">Bus Breakdown</option>
                    <option value="accident">Bus Accident</option>
                    <option value="delay">Traffic Delay</option>
                    <option value="diversion">Route Diversion</option>
                    <option value="info">Service Info</option>
                  </select>
                </div>
                <input
                  type="text"
                  value={notifTitle}
                  onChange={(e) => setNotifTitle(e.target.value)}
                  placeholder="Alert title (e.g., Bus KA-25-F-104 Breakdown)"
                  className="bg-surface-container text-on-surface rounded-lg px-3 py-2"
                />
                <textarea
                  rows={2}
                  value={notifMessage}
                  onChange={(e) => setNotifMessage(e.target.value)}
                  placeholder="Describe what happened to the bus and alternative advice for passengers..."
                  className="bg-surface-container text-on-surface rounded-lg px-3 py-2 resize-none"
                />
                {(notifType === "breakdown" || notifType === "accident") && (
                  <label className="flex items-center gap-2 text-on-surface-variant cursor-pointer">
                    <input
                      type="checkbox"
                      checked={notifAutoRefund}
                      onChange={(e) => setNotifAutoRefund(e.target.checked)}
                      className="rounded"
                    />
                    <span>
                      Auto-cancel active paid orders &amp; initiate passenger refund
                    </span>
                  </label>
                )}
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={handleSendNotification}
                    disabled={notifSending}
                    className="px-4 py-2 rounded-lg bg-primary text-on-primary font-semibold hover:opacity-90 disabled:opacity-50"
                  >
                    {notifSending ? "Broadcasting..." : "Broadcast Alert"}
                  </button>
                  {notifStatusMsg && (
                    <span className="text-on-surface-variant">
                      {notifStatusMsg}
                    </span>
                  )}
                </div>
              </div>

              <div className="lg:col-span-6 flex flex-col gap-2">
                <div className="text-xs font-semibold text-on-surface-variant">
                  Active Passenger Alerts ({activeNotifs.length})
                </div>
                {activeNotifs.length === 0 ? (
                  <div className="p-4 rounded-lg bg-surface-container text-xs text-on-surface-variant">
                    No active incident notifications. Use the form or Simulate Disruption to broadcast an alert.
                  </div>
                ) : (
                  <div className="flex flex-col gap-2 max-h-48 overflow-y-auto pr-1">
                    {activeNotifs.map((n) => (
                      <div
                        key={n.id}
                        className="p-3 rounded-lg bg-surface-container flex items-start justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                                n.notif_type === "breakdown"
                                  ? "bg-error/15 text-error"
                                  : n.notif_type === "delay"
                                    ? "bg-tertiary/15 text-tertiary"
                                    : "bg-primary/15 text-primary"
                              }`}
                            >
                              {n.notif_type}
                            </span>
                            <span className="font-semibold text-on-surface truncate">
                              {n.title}
                            </span>
                          </div>
                          <p className="text-on-surface-variant mt-1 break-words">
                            {n.message}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleResolveNotification(n.id)}
                          className="shrink-0 px-2.5 py-1 rounded bg-surface-container-high text-on-surface hover:bg-primary/15 hover:text-primary font-semibold"
                        >
                          Resolve
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* UPI Payments Verification, Ledger & Settings */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Pending Payments & Ledger */}
            <div
              data-tour="admin-payments"
              className={`lg:col-span-8 bg-surface-container-low rounded-xl p-5 flex flex-col gap-4 border ${
                newPaymentHighlight
                  ? "border-secondary shadow-lg"
                  : "border-white/5"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-on-surface">
                    UPI Payments Verification &amp; Ledger
                  </h2>
                  <p className="text-xs text-on-surface-variant">
                    Auto-refreshes every 4s • Manual UTR approval issues signed pass QR
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExportPaymentsCsv}
                  className="px-3 py-1.5 rounded-lg bg-surface-container text-xs font-semibold text-on-surface hover:bg-surface-container-high"
                >
                  Export Payments CSV
                </button>
              </div>

              {paymentsLedger && (
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                  <div className="bg-surface-container p-3 rounded-lg">
                    <div className="text-on-surface-variant">Today Collected</div>
                    <div className="text-lg font-bold text-primary font-mono">
                      ₹{paymentsLedger.today_collected_inr}
                    </div>
                  </div>
                  <div className="bg-surface-container p-3 rounded-lg">
                    <div className="text-on-surface-variant">Paid Orders</div>
                    <div className="text-lg font-bold text-on-surface font-mono">
                      {paymentsLedger.paid_orders_count}
                    </div>
                  </div>
                  <div className="bg-surface-container p-3 rounded-lg">
                    <div className="text-on-surface-variant">Pending Verify</div>
                    <div className="text-lg font-bold text-secondary font-mono">
                      {paymentsLedger.pending_count}
                    </div>
                  </div>
                  <div className="bg-surface-container p-3 rounded-lg">
                    <div className="text-on-surface-variant">Refund Pending</div>
                    <div className="text-lg font-bold text-tertiary font-mono">
                      {paymentsLedger.refund_pending_count ?? 0}
                    </div>
                  </div>
                  <div className="bg-surface-container p-3 rounded-lg">
                    <div className="text-on-surface-variant">Refunded</div>
                    <div className="text-lg font-bold text-error font-mono">
                      ₹{paymentsLedger.refunded_inr ?? 0} (
                      {paymentsLedger.refunded_count ?? 0})
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="text-on-surface-variant shrink-0">
                    Reject reason:
                  </span>
                  <input
                    type="text"
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    className="flex-1 h-9 px-2.5 rounded-lg bg-surface-container-lowest border border-white/10 text-on-surface"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-on-surface-variant shrink-0">
                    Refund UTR/Ref:
                  </span>
                  <input
                    type="text"
                    value={refundUtrInput}
                    onChange={(e) => setRefundUtrInput(e.target.value)}
                    placeholder="Optional (auto-generates if blank)"
                    className="flex-1 h-9 px-2.5 rounded-lg bg-surface-container-lowest border border-white/10 text-on-surface"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      ["ALL", "All"],
                      ["PENDING_VERIFICATION", "Pending Verify"],
                      ["PAID", "Paid"],
                      ["CANCELLED", "Refund Pending"],
                      ["REFUNDED", "Refunded"],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setTxFilter(val)}
                      className={`px-2.5 py-1 rounded-full font-semibold transition-colors ${
                        txFilter === val
                          ? "bg-primary text-on-primary"
                          : "bg-surface-container text-on-surface-variant hover:text-on-surface"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={txSearch}
                  onChange={(e) => setTxSearch(e.target.value)}
                  placeholder="Search Order ID, UTR, Refund UTR, Route..."
                  className="h-8 px-3 rounded-lg bg-surface-container-lowest border border-white/10 text-on-surface w-full sm:w-64"
                />
              </div>

              <div className="flex flex-col gap-2 max-h-96 overflow-y-auto pr-1">
                {(() => {
                  const q = txSearch.trim().toLowerCase();
                  const filtered = (paymentsLedger?.orders ?? []).filter((o) => {
                    if (txFilter !== "ALL" && o.status !== txFilter) return false;
                    if (!q) return true;
                    return (
                      o.order_code.toLowerCase().includes(q) ||
                      (o.utr ?? "").toLowerCase().includes(q) ||
                      (o.refund_utr ?? "").toLowerCase().includes(q) ||
                      (o.refund_upi_id ?? "").toLowerCase().includes(q) ||
                      o.item_label.toLowerCase().includes(q) ||
                      (o.itinerary_summary ?? "").toLowerCase().includes(q)
                    );
                  });
                  if (filtered.length === 0) {
                    return (
                      <div className="p-4 rounded-xl bg-surface-container text-xs text-on-surface-variant">
                        No matching transactions found.
                      </div>
                    );
                  }
                  return filtered.map((o) => (
                    <div
                      key={o.order_code}
                      className="p-3 rounded-xl bg-surface-container flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex flex-col gap-0.5 min-w-0">
                        <div className="font-semibold text-on-surface flex items-center gap-2">
                          <span className="font-mono">{o.order_code}</span>
                          <span className="text-primary font-mono font-bold">
                            ₹{o.amount_inr}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              o.status === "PAID"
                                ? "bg-primary/20 text-primary"
                                : o.status === "PENDING_VERIFICATION"
                                ? "bg-secondary/20 text-secondary"
                                : "bg-tertiary/20 text-tertiary"
                            }`}
                          >
                            {o.status}
                          </span>
                        </div>
                        <div className="text-[11px] text-on-surface-variant font-mono">
                          {o.item_label} •{" "}
                          {(o.total_km ?? 0) > 0
                            ? `${o.total_km} km • Fare ₹${o.calculated_fare_inr ?? o.amount_inr} • Charged ₹${o.amount_inr}`
                            : `Charged ₹${o.amount_inr}`}{" "}
                          • UTR: {o.utr ?? "—"} •{" "}
                          {new Date(o.created_at + "Z").toLocaleTimeString()}
                        </div>
                        {o.itinerary_summary && (
                          <div className="text-[11px] text-on-surface-variant truncate max-w-md">
                            {o.itinerary_summary} ({o.category ?? "general"},{" "}
                            {o.passengers ?? 1} pax)
                          </div>
                        )}
                        {(o.status === "CANCELLED" || o.status === "REFUNDED") && (
                          <div className="text-[11px] text-tertiary font-mono">
                            Refund: ₹{o.refund_amount_inr ?? o.amount_inr} •{" "}
                            {o.refund_reason ?? "Cancelled"}
                            {o.refund_upi_id ? ` • UPI: ${o.refund_upi_id}` : ""}
                            {o.refund_utr ? ` • Ref: ${o.refund_utr}` : ""}
                          </div>
                        )}
                      </div>

                      {o.status === "PENDING_VERIFICATION" && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={payActionLoading === o.order_code}
                            onClick={() => handleApprovePayment(o.order_code)}
                            className="px-3 py-1.5 rounded-lg bg-primary text-on-primary font-semibold hover:opacity-90 disabled:opacity-50"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            disabled={payActionLoading === o.order_code}
                            onClick={() => handleRejectPayment(o.order_code)}
                            className="px-3 py-1.5 rounded-lg bg-tertiary text-on-tertiary font-semibold hover:opacity-90 disabled:opacity-50"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                      {(o.status === "PAID" || o.status === "CANCELLED") && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={payActionLoading === o.order_code}
                            onClick={() => openRefundModal(o)}
                            className="px-3 py-1.5 rounded-lg bg-error text-on-error font-semibold hover:opacity-90 disabled:opacity-50"
                          >
                            {o.status === "CANCELLED"
                              ? "Pay & Refund (UPI)"
                              : "Issue Refund"}
                          </button>
                        </div>
                      )}
                    </div>
                  ));
                })()}
              </div>
            </div>

            {/* UPI Payment Settings & Static QR Upload */}
            <div className="lg:col-span-4 bg-surface-container-low rounded-xl p-5 flex flex-col gap-3 border border-white/5 text-xs">
              <div>
                <h2 className="text-base font-semibold text-on-surface">
                  UPI Payment Settings
                </h2>
                <p className="text-xs text-on-surface-variant">
                  Payee info is masked for security
                </p>
              </div>

              {paymentSettings && (
                <div className="bg-surface-container rounded-xl p-3 flex flex-col gap-1.5">
                  <div className="flex justify-between">
                    <span className="text-on-surface-variant">Mode:</span>
                    <span className="font-mono font-bold text-secondary">
                      {paymentSettings.payment_mode}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-on-surface-variant">Payee Name:</span>
                    <span className="font-semibold text-on-surface">
                      {paymentSettings.merchant_name}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-on-surface-variant">Masked UPI:</span>
                    <span className="font-mono text-on-surface">
                      {paymentSettings.masked_upi_id}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-on-surface-variant">Max Amount:</span>
                    <span className="font-mono text-on-surface">
                      ₹{paymentSettings.max_payment_amount}
                    </span>
                  </div>
                </div>
              )}

              <label className="flex flex-col gap-1.5">
                <span className="font-semibold text-on-surface-variant">
                  Upload Fallback Static QR (PNG/JPG &lt; 1 MB)
                </span>
                <input
                  type="file"
                  accept="image/png,image/jpeg"
                  onChange={handleStaticQrUpload}
                  className="text-xs text-on-surface-variant file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-primary-container file:text-on-primary-container file:font-semibold"
                />
              </label>

              {paymentSettings?.has_static_qr && paymentSettings.static_qr_url && (
                <div className="flex flex-col items-center gap-1 bg-surface-container p-2 rounded-xl">
                  <img
                    src={`${CONFIG.apiUrl}${paymentSettings.static_qr_url}?v=${qrVersion}`}
                    alt="Uploaded Static QR"
                    className="w-28 h-28 object-contain bg-white rounded p-1"
                  />
                  <span className="text-[10px] text-primary">
                    Static QR active
                  </span>
                </div>
              )}
            </div>
          </section>

          {/* Fare Config Editor & Ticket QR Validator */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Fare Config Editor */}
            <form
              onSubmit={handleSaveFareConfig}
              className="bg-surface-container-low rounded-xl p-5 flex flex-col gap-3 border border-white/5 text-xs"
            >
              <div>
                <h2 className="text-base font-semibold text-on-surface">
                  Fare &amp; Demo Charge Config
                </h2>
                <p className="text-xs text-on-surface-variant">
                  Single source of truth for Routes, Pay page, Passes &amp; Ledger
                </p>
              </div>

              {fareCfg && (
                <div className="bg-surface-container rounded-xl p-3 grid grid-cols-2 gap-1.5 text-[11px]">
                  <span className="text-on-surface-variant">Min / Max Fare:</span>
                  <span className="font-mono text-right">
                    ₹{fareCfg.min_fare} / ₹{fareCfg.max_fare}
                  </span>
                  <span className="text-on-surface-variant">Day Pass Fare:</span>
                  <span className="font-mono text-right">
                    ₹{fareCfg.day_pass_fare}
                  </span>
                  <span className="text-on-surface-variant">Demo Discounts:</span>
                  <span className="font-mono text-right">
                    Std 0% • Stu 50% • Sen 25% • DA 50%
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="text-on-surface-variant font-semibold">
                    RATE_PER_KM (₹)
                  </span>
                  <input
                    type="number"
                    step="0.5"
                    min="1"
                    max="50"
                    value={rateInput}
                    onChange={(e) => setRateInput(e.target.value)}
                    className="h-9 px-2.5 rounded-lg bg-surface-container-lowest border border-white/10 font-mono text-on-surface"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-on-surface-variant font-semibold">
                    MAX_PAYMENT_AMOUNT (₹)
                  </span>
                  <input
                    type="number"
                    min="1"
                    max="5000"
                    value={maxPayInput}
                    onChange={(e) => setMaxPayInput(e.target.value)}
                    className="h-9 px-2.5 rounded-lg bg-surface-container-lowest border border-white/10 font-mono text-on-surface"
                  />
                </label>
              </div>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={demoChargeToggle}
                  onChange={(e) => setDemoChargeToggle(e.target.checked)}
                  className="accent-primary"
                />
                <span className="font-semibold text-on-surface">
                  Demo Charge ON (charge ₹{fareCfg?.demo_charge_amount ?? 1} instead of real fare)
                </span>
              </label>

              <div className="flex items-center justify-between">
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-primary-container text-on-primary-container font-semibold hover:opacity-90"
                >
                  Save Fare Config
                </button>
                {fareSaveMsg && (
                  <span className="text-green-400 font-semibold">{fareSaveMsg}</span>
                )}
              </div>
            </form>

            {/* Ticket / Pass QR Validator */}
            <form
              data-tour="admin-validator"
              onSubmit={handleVerifyPass}
              className="bg-surface-container-low rounded-xl p-5 flex flex-col gap-3 border border-white/5 text-xs"
            >
              <div>
                <h2 className="text-base font-semibold text-on-surface">
                  Ticket &amp; Pass QR Validator
                </h2>
                <p className="text-xs text-on-surface-variant">
                  Paste signed pass QR payload to verify HMAC signature, itinerary &amp; fare
                </p>
              </div>

              <textarea
                rows={3}
                value={qrVerifyInput}
                onChange={(e) => setQrVerifyInput(e.target.value)}
                placeholder="Enter Pass Code (e.g. PASS-F5DF50B2) or paste signed QR JSON"
                className="p-2.5 rounded-lg bg-surface-container-lowest border border-white/10 font-mono text-[11px] text-on-surface"
              />

              <button
                type="submit"
                className="self-start px-4 py-2 rounded-lg bg-secondary text-on-secondary font-semibold hover:opacity-90"
              >
                Verify Ticket QR
              </button>

              {qrVerifyResult && (
                <div
                  className={`p-3 rounded-xl border ${
                    qrVerifyResult.valid
                      ? "bg-primary/15 border-primary/40 text-on-surface"
                      : "bg-error-container border-tertiary/40 text-on-error-container"
                  }`}
                >
                  <div className="font-bold">
                    {qrVerifyResult.valid
                      ? `✓ VALID PASS (${qrVerifyResult.pass_code})`
                      : `✕ INVALID (${qrVerifyResult.reason})`}
                  </div>
                  {qrVerifyResult.itinerary_summary && (
                    <div className="mt-1 text-[11px]">
                      {qrVerifyResult.itinerary_summary}
                    </div>
                  )}
                  {qrVerifyResult.valid && (
                    <div className="mt-1 font-mono text-[11px]">
                      {qrVerifyResult.total_km ?? 0} km • Fare ₹
                      {qrVerifyResult.calculated_fare_inr ?? 0} •{" "}
                      {qrVerifyResult.category ?? "general"} (
                      {qrVerifyResult.passengers ?? 1} pax)
                    </div>
                  )}
                </div>
              )}
            </form>
          </section>

          {/* Benchmark Results Card */}
          {benchmarks && (
            <section className="bg-surface-container-low rounded-xl p-5 flex flex-col gap-4 border border-outline-variant/20">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                    <h2 className="text-base font-semibold text-on-surface">
                      System Benchmark Results
                    </h2>
                    <span className="px-2 py-0.5 rounded-full bg-secondary/15 text-secondary text-[11px] font-semibold">
                      Synthetic &amp; Simulated Data
                    </span>
                  </div>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    {benchmarks.synthetic_data_note} (Generated:{" "}
                    {benchmarks.generated_at})
                  </p>
                </div>
                <span className="text-xs font-mono text-primary">
                  /routes/search p95: {benchmarks.route_search_latency.p95_ms}{" "}
                  ms
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                {/* Forecast */}
                <div className="bg-surface-container rounded-xl p-4 flex flex-col gap-2">
                  <div className="font-semibold text-on-surface flex items-center justify-between">
                    <span>Demand Forecast (Test)</span>
                    <span className="text-primary font-mono">
                      +{benchmarks.forecast.mae_improvement_pct}% MAE
                    </span>
                  </div>
                  <div className="flex justify-between text-on-surface-variant">
                    <span>Random Forest MAE / RMSE</span>
                    <span className="font-mono text-on-surface font-semibold">
                      {benchmarks.forecast.rf_mae} /{" "}
                      {benchmarks.forecast.rf_rmse}
                    </span>
                  </div>
                  <div className="flex justify-between text-on-surface-variant">
                    <span>Prev-Week Baseline</span>
                    <span className="font-mono">
                      {benchmarks.forecast.baseline_mae} /{" "}
                      {benchmarks.forecast.baseline_rmse}
                    </span>
                  </div>
                </div>

                {/* Optimizer */}
                <div className="bg-surface-container rounded-xl p-4 flex flex-col gap-2">
                  <div className="font-semibold text-on-surface">
                    Optimizer (OR-Tools vs NN)
                  </div>
                  {benchmarks.optimizer.map((opt) => (
                    <div
                      key={opt.fleet_size}
                      className="flex justify-between text-on-surface-variant"
                    >
                      <span>{opt.fleet_size} buses:</span>
                      <span className="font-mono text-on-surface">
                        {opt.ortools_km} km vs {opt.baseline_km} km (
                        <span className="text-green-400 font-semibold">
                          {opt.savings_pct >= 0
                            ? `${opt.savings_pct}% shorter`
                            : `${Math.abs(opt.savings_pct)}% longer`}
                        </span>
                        )
                      </span>
                    </div>
                  ))}
                </div>

                {/* Bunching Experiment */}
                <div className="bg-surface-container rounded-xl p-4 flex flex-col gap-2">
                  <div className="font-semibold text-on-surface flex items-center justify-between">
                    <span>Holding Strategy (Simulated)</span>
                    <span className="text-tertiary font-mono">
                      {benchmarks.bunching.std_reduction_pct}% StdDev
                    </span>
                  </div>
                  <div className="flex justify-between text-on-surface-variant">
                    <span>Without Holding (StdDev / Bunching)</span>
                    <span className="font-mono text-on-surface">
                      {benchmarks.bunching.without_holding.headway_std_min}m /{" "}
                      {benchmarks.bunching.without_holding.bunching_count}
                    </span>
                  </div>
                  <div className="flex justify-between text-on-surface-variant">
                    <span>With Holding (StdDev / Bunching)</span>
                    <span className="font-mono text-primary font-semibold">
                      {benchmarks.bunching.with_holding.headway_std_min}m /{" "}
                      {benchmarks.bunching.with_holding.bunching_count}
                    </span>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Real UPI Refund Modal */}
          {refundModalOrder && (
            <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="w-full max-w-md bg-surface-container-low border border-white/10 rounded-2xl p-5 flex flex-col gap-4 shadow-2xl text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-on-surface">
                      Real UPI Refund — {refundModalOrder.order_code}
                    </h3>
                    <p className="text-on-surface-variant mt-0.5">
                      Scan or open in your UPI app to transfer{" "}
                      <span className="font-mono font-bold text-primary">
                        ₹
                        {refundModalOrder.refund_amount_inr ??
                          refundModalOrder.amount_inr}
                      </span>{" "}
                      to the passenger, then enter the Refund UTR.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRefundModalOrder(null)}
                    className="px-2 py-1 rounded-lg bg-surface-container text-on-surface-variant hover:text-on-surface"
                  >
                    ✕
                  </button>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="font-semibold text-on-surface-variant">
                    Passenger UPI ID
                  </label>
                  <input
                    type="text"
                    value={modalUpiInput}
                    onChange={(e) => setModalUpiInput(e.target.value)}
                    placeholder="Enter passenger UPI ID (e.g. name@okaxis)"
                    className="h-9 px-3 rounded-lg bg-surface-container border border-white/10 text-on-surface font-mono"
                  />
                </div>

                {activeRefundUpiUri ? (
                  <div className="flex flex-col items-center gap-3 p-4 rounded-xl bg-surface-container">
                    {refundQrDataUrl && (
                      <img
                        src={refundQrDataUrl}
                        alt="Passenger UPI Refund QR"
                        className="w-44 h-44 rounded-xl bg-white p-2"
                      />
                    )}
                    <a
                      href={activeRefundUpiUri}
                      className="w-full min-h-[40px] rounded-xl bg-primary text-on-primary font-semibold flex items-center justify-center gap-2 hover:opacity-90"
                    >
                      Open UPI App to Pay ₹
                      {refundModalOrder.refund_amount_inr ??
                        refundModalOrder.amount_inr}
                    </a>
                  </div>
                ) : (
                  <div className="p-3 rounded-xl bg-tertiary/15 border border-tertiary/30 text-tertiary">
                    Enter a valid passenger UPI ID above to generate the scannable UPI Refund QR &amp; deep link.
                  </div>
                )}

                <div className="flex flex-col gap-1.5">
                  <label className="font-semibold text-on-surface-variant">
                    Refund UTR / Bank Reference (after paying in UPI app)
                  </label>
                  <input
                    type="text"
                    value={modalUtrInput}
                    onChange={(e) => setModalUtrInput(e.target.value)}
                    placeholder="12-digit UTR (or leave blank for demo ref)"
                    className="h-9 px-3 rounded-lg bg-surface-container border border-white/10 text-on-surface font-mono"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={payActionLoading === refundModalOrder.order_code}
                    onClick={() =>
                      handleRefundOrder(
                        refundModalOrder.order_code,
                        modalUtrInput
                      )
                    }
                    className="flex-1 min-h-[40px] rounded-xl bg-error text-on-error font-semibold hover:opacity-90 disabled:opacity-50"
                  >
                    {payActionLoading === refundModalOrder.order_code
                      ? "Processing..."
                      : "Confirm Refund Completed"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setRefundModalOrder(null)}
                    className="px-4 min-h-[40px] rounded-xl bg-surface-container text-on-surface-variant font-semibold"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
