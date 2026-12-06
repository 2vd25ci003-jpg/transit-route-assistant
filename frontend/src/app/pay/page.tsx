"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import QRCode from "qrcode";
import { BottomNav } from "@/components/BottomNav";
import { Footer } from "@/components/Footer";
import { GlassCard } from "@/components/GlassCard";
import { HelpPopover } from "@/components/HelpPopover";
import { useNotifications } from "@/components/NotificationProvider";
import { TopNav } from "@/components/TopNav";
import { api } from "@/lib/api";
import { CONFIG } from "@/lib/config";
import { useI18n } from "@/lib/i18n";
import { downloadPdfReceipt } from "@/lib/pdfReceipt";
import { PAY_PROGRESS_LABELS, pickText } from "@/lib/tutorialContent";
import type {
  FareBreakdown,
  FareConfig,
  PaymentConfig,
  PaymentOrder,
} from "@/lib/types";

type ItemChoice = "single_ride" | "day_pass" | "test_1";

function PayContent() {
  const searchParams = useSearchParams();
  const fromParam = searchParams.get("from");
  const toParam = searchParams.get("to");
  const legsParam = searchParams.get("legs");
  const catParam = searchParams.get("category") || "general";
  const paxParam = Math.max(1, Number(searchParams.get("passengers") || "1"));
  const { locale, t } = useI18n();
  const { pushNotification } = useNotifications();

  const parsedLegs = useMemo(() => {
    if (!legsParam) return undefined;
    try {
      const arr = JSON.parse(legsParam);
      return Array.isArray(arr) ? arr : undefined;
    } catch {
      return undefined;
    }
  }, [legsParam]);

  const hasItinerary = Boolean(fromParam && toParam);

  const [payConfig, setPayConfig] = useState<PaymentConfig | null>(null);
  const [fareConfig, setFareConfig] = useState<FareConfig | null>(null);
  const [fareBreakdown, setFareBreakdown] = useState<FareBreakdown | null>(null);
  const [itemType, setItemType] = useState<ItemChoice>(
    hasItinerary ? "single_ride" : "day_pass"
  );

  const [order, setOrder] = useState<PaymentOrder | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [qrTab, setQrTab] = useState<"dynamic" | "static">("dynamic");
  const [dynamicQrDataUrl, setDynamicQrDataUrl] = useState<string>("");
  const [passQrDataUrl, setPassQrDataUrl] = useState<string>("");

  const [utrInput, setUtrInput] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [showCancelBox, setShowCancelBox] = useState<boolean>(false);
  const [cancelReason, setCancelReason] = useState<string>(
    "Change of travel plans"
  );
  const [cancelUpi, setCancelUpi] = useState<string>("");
  const [cancelBusy, setCancelBusy] = useState<boolean>(false);
  const [orderHistory, setOrderHistory] = useState<PaymentOrder[]>([]);
  const [historyLoading, setHistoryLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const loadHistory = useCallback(async (extraCode?: string) => {
    try {
      setHistoryLoading(true);
      let saved: string[] = [];
      try {
        const raw = window.localStorage.getItem("transit_order_history");
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) saved = parsed.map(String);
        }
      } catch {
        // ignore storage errors
      }
      if (extraCode && !saved.includes(extraCode)) {
        saved = [extraCode, ...saved].slice(0, 30);
        try {
          window.localStorage.setItem(
            "transit_order_history",
            JSON.stringify(saved)
          );
        } catch {
          // ignore
        }
      }
      const list = await api.getPaymentOrderHistory(
        saved.length > 0 ? saved : undefined
      );
      setOrderHistory(list);
    } catch {
      // ignore transient history errors
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  const loadConfig = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [cfg, fCfg] = await Promise.all([
        api.getPaymentConfig(),
        api.getFareConfig(),
      ]);
      setPayConfig(cfg);
      setFareConfig(fCfg);

      if (fromParam && toParam) {
        const bd = await api.estimateFare(
          Number(fromParam),
          Number(toParam),
          catParam,
          paxParam
        );
        setFareBreakdown(bd);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load payment settings"
      );
    } finally {
      setLoading(false);
    }
  }, [fromParam, toParam, catParam, paxParam]);

  useEffect(() => {
    loadConfig();
    loadHistory();
    if (!hasItinerary) {
      const savedCode = window.sessionStorage.getItem("transit_active_order");
      if (savedCode) {
        api
          .getPaymentOrder(savedCode)
          .then((o) => {
            setOrder(o);
            setSecondsLeft(o.seconds_remaining);
          })
          .catch(() => window.sessionStorage.removeItem("transit_active_order"));
      }
    }
  }, [loadConfig, loadHistory, hasItinerary]);

  useEffect(() => {
    if (order?.order_code) {
      loadHistory(order.order_code);
    }
  }, [order?.order_code, order?.status, loadHistory]);

  useEffect(() => {
    if (!order) {
      setDynamicQrDataUrl("");
      setPassQrDataUrl("");
      return;
    }
    const qrText =
      order.upi_uri ??
      `DEMO_UPI|order=${order.order_code}|amount=INR${order.amount_inr}|payee=${order.payee_name}`;
    QRCode.toDataURL(qrText, { width: 220, margin: 2 })
      .then(setDynamicQrDataUrl)
      .catch(() => setDynamicQrDataUrl(""));

    if (order.status === "PAID" && order.issued_pass?.qr_payload) {
      QRCode.toDataURL(order.issued_pass.qr_payload, { width: 220, margin: 2 })
        .then(setPassQrDataUrl)
        .catch(() => setPassQrDataUrl(""));
    }
  }, [order]);

  useEffect(() => {
    if (!order || !["CREATED", "PENDING_VERIFICATION"].includes(order.status)) {
      return;
    }
    const iv = setInterval(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(iv);
  }, [order]);

  useEffect(() => {
    if (
      !order ||
      !["CREATED", "PENDING_VERIFICATION", "PAID", "CANCELLED"].includes(
        order.status
      )
    ) {
      return;
    }
    const intervalMs =
      order.status === "PAID" || order.status === "CANCELLED" ? 5000 : 3000;
    const poller = setInterval(async () => {
      try {
        const latest = await api.getPaymentOrder(order.order_code);
        setOrder(latest);
        setSecondsLeft(latest.seconds_remaining);
        if (latest.status === "PAID") {
          pushNotification({
            id: `order-paid-${latest.order_code}`,
            title: locale === "kn" ? "ಆರ್ಡರ್ ದೃಢೀಕರಿಸಲಾಗಿದೆ" : "Order Confirmed",
            message:
              locale === "kn"
                ? `ಪಾವತಿ ₹${latest.amount_inr} (${latest.order_code}) ಯಶಸ್ವಿಯಾಗಿದೆ. ನಿಮ್ಮ ಡಿಜಿಟಲ್ ಪಾಸ್ ಸಿದ್ಧವಾಗಿದೆ!`
                : `Payment ₹${latest.amount_inr} (${latest.order_code}) approved. Your digital transit pass is ready!`,
            type: "order_confirmed",
          });
        } else if (latest.status === "CANCELLED") {
          pushNotification({
            id: `order-cancelled-${latest.order_code}`,
            title:
              locale === "kn"
                ? "ಬುಕಿಂಗ್ ರದ್ದಾಗಿದೆ — ಮರುಪಾವತಿ ಪ್ರಾರಂಭಿಸಲಾಗಿದೆ"
                : "Order Cancelled — Refund Initiated",
            message:
              locale === "kn"
                ? `${latest.order_code}: ${latest.refund_reason ?? "ಘಟನೆಯ ಕಾರಣದಿಂದ ರದ್ದುಗೊಳಿಸಲಾಗಿದೆ"}. ನಿಮ್ಮ ₹${latest.refund_amount_inr ?? latest.amount_inr} ಮೊತ್ತವನ್ನು ಮರುಪಾವತಿಸಲಾಗುತ್ತದೆ.`
                : `${latest.order_code}: ${latest.refund_reason ?? "Cancelled due to incident"}. Your ₹${latest.refund_amount_inr ?? latest.amount_inr} amount will be refunded.`,
            type: "breakdown",
          });
        } else if (latest.status === "REFUNDED") {
          pushNotification({
            id: `order-refunded-${latest.order_code}`,
            title: locale === "kn" ? "ಮರುಪಾವತಿ ಪೂರ್ಣಗೊಂಡಿದೆ" : "Refund Completed",
            message:
              locale === "kn"
                ? `₹${latest.refund_amount_inr ?? latest.amount_inr} ಮರುಪಾವತಿ ಯಶಸ್ವಿಯಾಗಿದೆ (Ref: ${latest.refund_utr ?? "—"}).`
                : `₹${latest.refund_amount_inr ?? latest.amount_inr} has been refunded (Ref: ${latest.refund_utr ?? "—"}).`,
            type: "refund",
          });
        }
      } catch {
        // ignore transient poll error
      }
    }, intervalMs);
    return () => clearInterval(poller);
  }, [order, locale, pushNotification]);

  async function handleCancelBooking() {
    if (!order) return;
    const trimmedUpi = cancelUpi.trim();
    if (!trimmedUpi || !trimmedUpi.includes("@")) {
      setError(
        locale === "kn"
          ? "ಮರುಪಾವತಿ ಪಡೆಯಲು ದಯವಿಟ್ಟು ಮಾನ್ಯವಾದ UPI ID (ಉದಾ: name@okaxis) ನಮೂದಿಸಿ."
          : "Please enter a valid UPI ID (e.g. name@okaxis) so the operator can send your real UPI refund."
      );
      return;
    }
    try {
      setCancelBusy(true);
      setError(null);
      const updated = await api.cancelPaymentOrder(order.order_code, {
        reason: cancelReason.trim() || "Passenger requested cancellation",
        refund_upi_id: trimmedUpi,
      });
      setOrder(updated);
      setShowCancelBox(false);
      pushNotification({
        id: `order-cancelled-${updated.order_code}`,
        title:
          locale === "kn"
            ? "ಬುಕಿಂಗ್ ರದ್ದಾಗಿದೆ — ಮರುಪಾವತಿ ವಿನಂತಿಸಲಾಗಿದೆ"
            : "Booking Cancelled — Refund Requested",
        message:
          locale === "kn"
            ? `${updated.order_code} ರದ್ದಾಗಿದೆ. ₹${updated.refund_amount_inr ?? updated.amount_inr} ಮರುಪಾವತಿ ಪ್ರಕ್ರಿಯೆಯಲ್ಲಿದೆ.`
            : `${updated.order_code} cancelled. ₹${updated.refund_amount_inr ?? updated.amount_inr} refund has been requested.`,
        type: "refund",
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to cancel booking"
      );
    } finally {
      setCancelBusy(false);
    }
  }

  const realFareInr =
    itemType === "test_1"
      ? 1
      : itemType === "day_pass"
      ? fareConfig?.day_pass_fare ?? 40
      : fareBreakdown?.total_fare ?? fareConfig?.min_fare ?? 5;

  const demoChargeOn = Boolean(fareConfig?.demo_charge_enabled);
  const demoAmt = fareConfig?.demo_charge_amount ?? 1;
  const actualChargeInr =
    itemType === "test_1" ? 1 : demoChargeOn ? demoAmt : realFareInr;
  const maxPayAmt = payConfig?.max_payment_amount ?? 50;
  const exceedsMaxPay = actualChargeInr > maxPayAmt;

  async function handleCreateOrder() {
    if (exceedsMaxPay) {
      setError(
        `Charged amount ₹${actualChargeInr} exceeds MAX_PAYMENT_AMOUNT (₹${maxPayAmt}). Enable Demo Charge in Admin or raise MAX_PAYMENT_AMOUNT.`
      );
      return;
    }
    try {
      setSubmitting(true);
      setError(null);
      const idemKey = `idem-${itemType}-${fromParam ?? 0}-${toParam ?? 0}-${catParam}-${paxParam}-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 7)}`;
      const created = await api.createPaymentOrder({
        item_type: itemType,
        idempotency_key: idemKey,
        origin_stop_id: fromParam ? Number(fromParam) : null,
        dest_stop_id: toParam ? Number(toParam) : null,
        category: catParam,
        passengers: paxParam,
        itinerary_legs: itemType === "single_ride" ? parsedLegs : undefined,
      });
      setOrder(created);
      setSecondsLeft(created.seconds_remaining);
      setUtrInput("");
      window.sessionStorage.setItem("transit_active_order", created.order_code);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not create payment order"
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmitUtr(e: React.FormEvent) {
    e.preventDefault();
    if (!order) return;
    const clean = utrInput.trim();
    if (!/^[0-9]{12}$/.test(clean)) {
      setError("UTR must be exactly 12 numeric digits.");
      return;
    }
    try {
      setSubmitting(true);
      setError(null);
      const updated = await api.submitOrderUtr(order.order_code, clean);
      setOrder(updated);
      setSecondsLeft(updated.seconds_remaining);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit UTR");
    } finally {
      setSubmitting(false);
    }
  }

  function handleResetOrder() {
    window.sessionStorage.removeItem("transit_active_order");
    setOrder(null);
    setUtrInput("");
    setError(null);
  }

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");

  return (
    <div className="min-h-screen bg-surface text-on-surface pb-24 md:pb-10">
      <TopNav />

      <main className="max-w-2xl mx-auto px-3 sm:px-4 pt-5 sm:pt-6 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <span className="text-[11px] uppercase tracking-wider text-secondary font-semibold">
              UPI QR • Hubli-Dharwad
            </span>
            <h1 className="text-2xl font-bold text-on-surface mt-0.5">
              {t("smartFarePass")}
            </h1>
          </div>
          <HelpPopover topicKey="paymentStatus" />
        </div>

        {/* 3-Step Payment Progress Indicator */}
        {(() => {
          const activeStep = !order
            ? 0
            : order.status === "CREATED" || order.status === "REJECTED"
            ? 1
            : 2;
          return (
            <div className="grid grid-cols-3 gap-1.5 text-[11px]">
              {PAY_PROGRESS_LABELS.steps.map((st, idx) => (
                <div
                  key={idx}
                  className={`px-2 py-2 rounded-xl text-center font-semibold border ${
                    idx <= activeStep
                      ? "bg-primary/15 border-primary/40 text-primary"
                      : "bg-surface-container border-white/5 text-on-surface-variant"
                  }`}
                >
                  {pickText(st, locale)}
                </div>
              ))}
            </div>
          );
        })()}

        {/* What happens next banner when order is active */}
        {order && (
          <div className="p-2.5 rounded-xl bg-surface-container border border-white/10 text-xs text-on-surface-variant">
            {pickText(
              PAY_PROGRESS_LABELS.whatNext[
                order.status as keyof typeof PAY_PROGRESS_LABELS.whatNext
              ] ?? PAY_PROGRESS_LABELS.whatNext.CREATED,
              locale
            )}
          </div>
        )}

        {payConfig?.payment_mode === "demo" && (
          <div className="p-3 rounded-xl bg-secondary/15 border border-secondary/35 text-xs text-secondary font-semibold">
            {t("payDemoBanner")}
          </div>
        )}

        {error && (
          <div className="p-3 rounded-xl bg-error-container text-on-error-container text-xs flex items-center justify-between gap-2">
            <span>{error}</span>
            <button
              type="button"
              onClick={loadConfig}
              className="px-2.5 py-1 rounded-lg bg-on-error-container text-error-container font-semibold shrink-0"
            >
              {t("retry")}
            </button>
          </div>
        )}

        {loading ? (
          <div className="h-56 rounded-2xl bg-surface-container animate-pulse" />
        ) : !order ? (
          <GlassCard enableTilt={false} className="p-4 flex flex-col gap-4">
            <h2 className="text-sm font-semibold text-on-surface">
              {t("selectFareItem")}
            </h2>

            {/* Item Selector */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {hasItinerary && (
                <button
                  type="button"
                  onClick={() => setItemType("single_ride")}
                  className={`min-h-[56px] p-3 rounded-xl border text-left transition-colors ${
                    itemType === "single_ride"
                      ? "bg-primary text-on-primary border-primary"
                      : "bg-surface-container border-white/10 text-on-surface"
                  }`}
                >
                  <div className="text-xs font-bold">{t("singleRide")}</div>
                  <div className="text-[11px] opacity-80 font-mono">
                    ₹{fareBreakdown?.total_fare ?? 5} ({fareBreakdown?.total_km ?? 0} km)
                  </div>
                </button>
              )}

              <button
                type="button"
                onClick={() => setItemType("day_pass")}
                className={`min-h-[56px] p-3 rounded-xl border text-left transition-colors ${
                  itemType === "day_pass"
                    ? "bg-primary text-on-primary border-primary"
                    : "bg-surface-container border-white/10 text-on-surface"
                }`}
              >
                <div className="text-xs font-bold">{t("dayPass")}</div>
                <div className="text-[11px] opacity-80 font-mono">
                  ₹{fareConfig?.day_pass_fare ?? 40}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setItemType("test_1")}
                className={`min-h-[56px] p-3 rounded-xl border text-left transition-colors ${
                  itemType === "test_1"
                    ? "bg-secondary text-on-secondary border-secondary"
                    : "bg-surface-container border-white/10 text-on-surface"
                }`}
              >
                <div className="text-xs font-bold">{t("testAmountOne")}</div>
                <div className="text-[11px] opacity-80 font-mono">₹1</div>
              </button>
            </div>

            {/* Itinerary & Read-Only Fare Breakdown */}
            {itemType === "single_ride" && fareBreakdown && (
              <div className="p-3 rounded-xl bg-surface-container flex flex-col gap-1.5 text-xs">
                <div className="font-semibold text-on-surface">
                  {t("fareBreakdown")} ({fareBreakdown.total_km} {t("kmUnit")} •{" "}
                  {fareBreakdown.category} • {fareBreakdown.passengers} pax)
                </div>
                {fareBreakdown.legs.map((bl, idx) => (
                  <div
                    key={idx}
                    className="flex justify-between text-[11px] text-on-surface-variant font-mono"
                  >
                    <span className="truncate mr-2">
                      {bl.route_name}: {bl.from_stop_name} → {bl.to_stop_name} (
                      {bl.km} km × ₹{fareBreakdown.rate_per_km}/km)
                    </span>
                    <span>₹{bl.fare}</span>
                  </div>
                ))}
                {fareBreakdown.discount > 0 && (
                  <div className="flex justify-between text-[11px] text-green-400 font-mono">
                    <span>
                      {t("discountLabel")} ({fareBreakdown.discount_pct}%)
                    </span>
                    <span>-₹{fareBreakdown.discount}</span>
                  </div>
                )}
              </div>
            )}

            {/* Read-Only You Pay Summary */}
            <div className="p-3.5 rounded-xl bg-surface-container-lowest border border-white/10 flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-on-surface-variant">
                  {t("youPay")}
                </span>
                <span className="text-2xl font-extrabold text-primary font-mono">
                  ₹{actualChargeInr}
                </span>
              </div>
              {demoChargeOn && itemType !== "test_1" && realFareInr !== actualChargeInr && (
                <div className="text-[11px] text-secondary font-semibold">
                  {t("demoChargeNotice")} ₹{actualChargeInr} {t("insteadOf")} ₹
                  {realFareInr}
                </div>
              )}
              {exceedsMaxPay && (
                <div className="text-[11px] text-tertiary font-semibold">
                  Exceeds MAX_PAYMENT_AMOUNT (₹{maxPayAmt}). Enable Demo Charge in
                  Admin or raise MAX_PAYMENT_AMOUNT.
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={submitting || exceedsMaxPay}
              onClick={handleCreateOrder}
              className="w-full min-h-[44px] rounded-xl bg-primary-container text-on-primary-container font-semibold text-sm hover:opacity-90 disabled:opacity-50"
            >
              {submitting ? "..." : `${t("createOrder")} (₹${actualChargeInr})`}
            </button>
          </GlassCard>
        ) : order.status === "PAID" ? (
          <div className="flex flex-col gap-4">
            <div className="p-3.5 rounded-xl bg-primary/15 border border-primary/40 text-xs font-bold text-primary">
              ✓ {t("paymentApproved")}
            </div>

            <GlassCard enableTilt={false} className="p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-on-surface">
                  {t("receiptTitle")}
                </h2>
                <span className="text-xs font-mono text-primary font-bold">
                  ₹{order.amount_inr}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs bg-surface-container p-3 rounded-xl">
                <span className="text-on-surface-variant">{t("orderIdLabel")}</span>
                <span className="font-mono text-right">{order.order_code}</span>
                {order.itinerary_summary && (
                  <>
                    <span className="text-on-surface-variant">Route</span>
                    <span className="text-right text-[11px]">
                      {order.itinerary_summary}
                    </span>
                  </>
                )}
                {(order.total_km ?? 0) > 0 && (
                  <>
                    <span className="text-on-surface-variant">{t("totalKmLabel")}</span>
                    <span className="font-mono text-right">{order.total_km} km</span>
                  </>
                )}
                <span className="text-on-surface-variant">Calculated Fare</span>
                <span className="font-mono text-right">
                  ₹{order.calculated_fare_inr ?? order.amount_inr} ({order.category ?? "general"},{" "}
                  {order.passengers ?? 1} pax)
                </span>
                <span className="text-on-surface-variant">Charged</span>
                <span className="font-mono text-right font-bold text-primary">
                  ₹{order.amount_inr}
                </span>
                <span className="text-on-surface-variant">{t("payeeLabel")}</span>
                <span className="text-right font-semibold">{order.payee_name}</span>
                <span className="text-on-surface-variant">{t("utrLast4Label")}</span>
                <span className="font-mono text-right">
                  ****{order.utr_last4 ?? "0000"}
                </span>
                <span className="text-on-surface-variant">{t("paidTimeLabel")}</span>
                <span className="font-mono text-right">
                  {order.paid_at
                    ? new Date(order.paid_at + "Z").toLocaleTimeString()
                    : "—"}
                </span>
              </div>

              <button
                type="button"
                onClick={() =>
                  downloadPdfReceipt({
                    orderCode: order.order_code,
                    itemLabel: order.item_label,
                    amountInr: order.amount_inr,
                    calculatedFareInr: order.calculated_fare_inr,
                    totalKm: order.total_km,
                    category: order.category,
                    passengers: order.passengers,
                    itinerarySummary: order.itinerary_summary,
                    paidAt: order.paid_at ?? new Date().toISOString(),
                    utrLast4: order.utr_last4 ?? "0000",
                    payeeName: order.payee_name,
                    passCode: order.issued_pass?.pass_code,
                  })
                }
                className="w-full min-h-[44px] rounded-xl bg-surface-container-high hover:bg-surface-bright text-xs font-semibold text-on-surface flex items-center justify-center gap-2"
              >
                <span className="material-symbols-outlined text-[18px]">
                  picture_as_pdf
                </span>
                <span>{t("downloadPdfReceipt")}</span>
              </button>
            </GlassCard>

            {order.issued_pass && (
              <GlassCard
                enableTilt={false}
                className="p-4 flex flex-col items-center gap-3 text-center"
              >
                <div data-tour="pay-pass-qr" className="flex flex-col items-center gap-3">
                <h2 className="text-sm font-bold text-on-surface">
                  {t("signedPassTitle")}
                </h2>
                {passQrDataUrl && (
                  <img
                    src={passQrDataUrl}
                    alt="Signed transit pass QR"
                    className="w-48 h-48 rounded-xl bg-white p-2"
                  />
                )}
                <div className="text-xs font-mono font-bold text-primary">
                  {order.issued_pass.pass_code}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(order.issued_pass!.qr_payload);
                  }}
                  className="px-3 py-1 rounded-lg bg-surface-container-high hover:bg-surface-bright text-[11px] font-semibold text-on-surface"
                >
                  {locale === "kn" ? "QR ಟೋಕನ್ ನಕಲಿಸಿ" : "Copy QR Token"}
                </button>
                {order.issued_pass.itinerary_summary && (
                  <div className="text-[11px] text-on-surface">
                    {order.issued_pass.itinerary_summary}
                  </div>
                )}
                <div className="text-[11px] text-on-surface-variant">
                  {order.issued_pass.item_label} • {t("validUntilLabel")}:{" "}
                  {new Date(order.issued_pass.valid_until + "Z").toLocaleString()}
                </div>
                </div>
              </GlassCard>
            )}

            {/* Cancel Booking & Request Refund */}
            <GlassCard enableTilt={false} className="p-4 flex flex-col gap-3">
              {!showCancelBox ? (
                <button
                  type="button"
                  onClick={() => setShowCancelBox(true)}
                  className="w-full min-h-[42px] rounded-xl bg-error/10 border border-error/25 text-xs font-semibold text-error hover:bg-error/15"
                >
                  {locale === "kn"
                    ? "ಬುಕಿಂಗ್ ರದ್ದುಗೊಳಿಸಿ ಮತ್ತು ಮರುಪಾವತಿ ಪಡೆಯಿರಿ"
                    : "Cancel Booking & Request Refund"}
                </button>
              ) : (
                <div className="flex flex-col gap-2.5 text-xs">
                  <div className="font-bold text-on-surface">
                    {locale === "kn"
                      ? "ಬುಕಿಂಗ್ ರದ್ದತಿ ಮತ್ತು ಮರುಪಾವತಿ"
                      : "Cancel Booking & Request Refund"}
                  </div>
                  <select
                    aria-label="Cancellation reason"
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    className="bg-surface-container text-on-surface rounded-lg px-3 py-2"
                  >
                    <option value="Change of travel plans">
                      Change of travel plans
                    </option>
                    <option value="Bus delayed / did not arrive">
                      Bus delayed / did not arrive
                    </option>
                    <option value="Bus breakdown or incident">
                      Bus breakdown or incident
                    </option>
                    <option value="Booked wrong route by mistake">
                      Booked wrong route by mistake
                    </option>
                  </select>
                  <input
                    type="text"
                    value={cancelUpi}
                    onChange={(e) => setCancelUpi(e.target.value)}
                    placeholder={
                      locale === "kn"
                        ? "ನಿಮ್ಮ UPI ID (ಉದಾ: name@okaxis) *"
                        : "Your UPI ID for real refund (e.g. name@okaxis) *"
                    }
                    className="bg-surface-container text-on-surface rounded-lg px-3 py-2 border border-white/10"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCancelBooking}
                      disabled={cancelBusy}
                      className="flex-1 min-h-[40px] rounded-xl bg-error text-on-error font-semibold hover:opacity-90 disabled:opacity-50"
                    >
                      {cancelBusy
                        ? "Cancelling..."
                        : `Confirm Cancel (Refund ₹${order.amount_inr})`}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowCancelBox(false)}
                      className="px-3 min-h-[40px] rounded-xl bg-surface-container text-on-surface-variant font-semibold"
                    >
                      Keep Ticket
                    </button>
                  </div>
                </div>
              )}
            </GlassCard>

            <button
              type="button"
              onClick={handleResetOrder}
              className="w-full min-h-[44px] rounded-xl bg-surface-container text-xs font-semibold text-on-surface-variant hover:text-on-surface"
            >
              {t("newOrderBtn")}
            </button>
          </div>
        ) : order.status === "CANCELLED" ? (
          <GlassCard enableTilt={false} className="p-5 flex flex-col gap-3">
            <div className="p-3 rounded-xl bg-tertiary/15 border border-tertiary/30 text-xs">
              <div className="font-bold text-tertiary text-sm">
                {locale === "kn"
                  ? "ಬುಕಿಂಗ್ ರದ್ದಾಗಿದೆ — ಮರುಪಾವತಿ ಪ್ರಕ್ರಿಯೆಯಲ್ಲಿದೆ"
                  : "Booking Cancelled — Refund Pending"}
              </div>
              <div className="text-on-surface mt-1">
                Order <span className="font-mono font-bold">{order.order_code}</span> has been cancelled. Your refund of{" "}
                <span className="font-mono font-bold">
                  ₹{order.refund_amount_inr ?? order.amount_inr}
                </span>{" "}
                is queued for operator processing.
              </div>
              {order.refund_reason && (
                <div className="text-on-surface-variant mt-1">
                  Reason: {order.refund_reason}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={handleResetOrder}
              className="min-h-[44px] px-4 rounded-xl bg-primary-container text-on-primary-container text-xs font-semibold"
            >
              {t("newOrderBtn")}
            </button>
          </GlassCard>
        ) : order.status === "REFUNDED" ? (
          <GlassCard enableTilt={false} className="p-5 flex flex-col gap-3">
            <div className="p-3 rounded-xl bg-primary/15 border border-primary/30 text-xs">
              <div className="font-bold text-primary text-sm">
                {locale === "kn"
                  ? "✓ ಮರುಪಾವತಿ ಪೂರ್ಣಗೊಂಡಿದೆ"
                  : "✓ Refund Processed"}
              </div>
              <div className="text-on-surface mt-1">
                <span className="font-mono font-bold">
                  ₹{order.refund_amount_inr ?? order.amount_inr}
                </span>{" "}
                has been refunded for order{" "}
                <span className="font-mono font-bold">{order.order_code}</span>.
              </div>
              <div className="grid grid-cols-2 gap-1.5 mt-2 text-[11px] bg-surface-container p-2.5 rounded-lg">
                <span className="text-on-surface-variant">Refund Ref / UTR</span>
                <span className="font-mono font-bold text-right">
                  {order.refund_utr ?? "—"}
                </span>
                <span className="text-on-surface-variant">Reason</span>
                <span className="text-right">{order.refund_reason ?? "—"}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={handleResetOrder}
              className="min-h-[44px] px-4 rounded-xl bg-primary-container text-on-primary-container text-xs font-semibold"
            >
              {t("newOrderBtn")}
            </button>
          </GlassCard>
        ) : order.status === "EXPIRED" ? (
          <GlassCard enableTilt={false} className="p-5 flex flex-col gap-3 text-center">
            <div className="text-sm font-bold text-tertiary">
              {t("orderExpired")}
            </div>
            <button
              type="button"
              onClick={handleResetOrder}
              className="min-h-[44px] px-4 rounded-xl bg-primary-container text-on-primary-container text-xs font-semibold"
            >
              {t("newOrderBtn")}
            </button>
          </GlassCard>
        ) : (
          <GlassCard enableTilt={false} className="p-4 flex flex-col gap-4">
            <div data-tour="pay-qr-panel" className="p-3 rounded-xl bg-surface-container flex items-center justify-between gap-2 text-xs">
              <div>
                <div className="font-bold text-on-surface">
                  {t("payRealBanner")} {order.payee_name}. {t("demoProjectSuffix")}
                </div>
                <div className="text-[11px] text-on-surface-variant font-mono mt-0.5">
                  {t("orderIdLabel")}: {order.order_code} • {order.masked_upi_id}
                </div>
                {order.demo_charge_applied && (
                  <div className="text-[11px] text-secondary font-semibold mt-0.5">
                    {t("demoChargeNotice")} ₹{order.amount_inr} {t("insteadOf")} ₹
                    {order.calculated_fare_inr}
                  </div>
                )}
              </div>
              <div className="text-right shrink-0">
                <div className="text-lg font-extrabold text-primary font-mono">
                  ₹{order.amount_inr}
                </div>
                <div className="text-[11px] text-tertiary font-mono">
                  {t("expiresIn")} {mm}:{ss}
                </div>
              </div>
            </div>

            {order.status === "PENDING_VERIFICATION" ? (
              <div className="p-4 rounded-xl bg-secondary/15 border border-secondary/35 text-xs text-secondary font-semibold text-center">
                ⏳ {t("verifyingPayment")}
              </div>
            ) : (
              <>
                {order.status === "REJECTED" && (
                  <div className="p-3 rounded-xl bg-error-container text-on-error-container text-xs">
                    <div className="font-bold">
                      {t("paymentRejected")}: {order.rejection_reason}
                    </div>
                    <div className="mt-0.5">{t("retryNewUtr")}</div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-1.5 bg-surface-container p-1 rounded-xl text-xs">
                  <button
                    type="button"
                    onClick={() => setQrTab("dynamic")}
                    className={`min-h-[40px] px-2 rounded-lg font-semibold transition-colors ${
                      qrTab === "dynamic"
                        ? "bg-primary text-on-primary"
                        : "text-on-surface-variant"
                    }`}
                  >
                    {t("dynamicQrTab")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setQrTab("static")}
                    className={`min-h-[40px] px-2 rounded-lg font-semibold transition-colors ${
                      qrTab === "static"
                        ? "bg-primary text-on-primary"
                        : "text-on-surface-variant"
                    }`}
                  >
                    {t("staticQrTab")}
                  </button>
                </div>

                {qrTab === "dynamic" ? (
                  <div className="flex flex-col items-center gap-3">
                    {dynamicQrDataUrl && (
                      <img
                        src={dynamicQrDataUrl}
                        alt="Dynamic UPI Payment QR"
                        className="w-52 h-52 rounded-xl bg-white p-2"
                      />
                    )}
                    {order.upi_uri && (
                      <a
                        href={order.upi_uri}
                        className="md:hidden w-full min-h-[44px] rounded-xl bg-secondary text-on-secondary text-xs font-bold flex items-center justify-center gap-2"
                      >
                        <span className="material-symbols-outlined text-[18px]">
                          open_in_new
                        </span>
                        <span>{t("payWithUpiApp")}</span>
                      </a>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-3 text-center">
                    <p className="text-xs text-on-surface-variant">
                      {t("staticQrInstructions")}{" "}
                      <strong className="font-mono text-on-surface">
                        ₹{order.amount_inr} / {order.order_code}
                      </strong>
                    </p>
                    {order.has_static_qr && order.static_qr_url ? (
                      <img
                        src={`${CONFIG.apiUrl}${order.static_qr_url}`}
                        alt="Fallback Static UPI QR"
                        className="w-52 h-52 object-contain rounded-xl bg-white p-2"
                      />
                    ) : (
                      <div className="p-4 rounded-xl bg-surface-container text-xs text-on-surface-variant">
                        {t("staticQrMissing")}
                      </div>
                    )}
                  </div>
                )}

                <form
                  onSubmit={handleSubmitUtr}
                  className="flex flex-col gap-2.5 pt-2 border-t border-white/10"
                >
                  <label className="text-xs font-semibold text-on-surface-variant">
                    {t("enterUtrLabel")}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={12}
                    pattern="[0-9]{12}"
                    value={utrInput}
                    onChange={(e) =>
                      setUtrInput(e.target.value.replace(/\D/g, "").slice(0, 12))
                    }
                    placeholder="e.g. 432109876543"
                    aria-label={t("enterUtrLabel")}
                    className="h-11 px-3 rounded-xl bg-surface-container-lowest border border-white/10 font-mono text-sm text-on-surface focus:outline-none focus:border-primary"
                  />
                  <button
                    type="submit"
                    disabled={submitting || utrInput.length !== 12}
                    className="w-full min-h-[44px] rounded-xl bg-primary-container text-on-primary-container text-sm font-bold disabled:opacity-40"
                  >
                    {submitting ? "..." : t("iHavePaid")}
                  </button>
                </form>
              </>
            )}

            <button
              type="button"
              onClick={handleResetOrder}
              className="text-xs text-on-surface-variant hover:text-on-surface self-center"
            >
              {t("newOrderBtn")}
            </button>
          </GlassCard>
        )}

        {/* Customer Transaction & Order History */}
        <GlassCard enableTilt={false} className="p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-on-surface">
                {locale === "kn"
                  ? "ವಹಿವಾಟು ಮತ್ತು ಆರ್ಡರ್ ಇತಿಹಾಸ"
                  : "Transaction & Order History"}
              </h2>
              <p className="text-[11px] text-on-surface-variant">
                {locale === "kn"
                  ? "ನಿಮ್ಮ ಎಲ್ಲಾ ಟಿಕೆಟ್ ಪಾವತಿಗಳು ಮತ್ತು ಮರುಪಾವತಿ ವಿವರಗಳು"
                  : "All your ticket payments, UTRs, pass codes & refund details"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => loadHistory()}
              className="px-2.5 py-1 rounded-lg bg-surface-container text-[11px] font-semibold text-on-surface-variant hover:text-on-surface"
            >
              {historyLoading ? "..." : "Refresh"}
            </button>
          </div>

          {orderHistory.length === 0 ? (
            <div className="p-3 rounded-xl bg-surface-container text-xs text-on-surface-variant">
              {locale === "kn"
                ? "ಇನ್ನೂ ಯಾವುದೇ ವಹಿವಾಟುಗಳಿಲ್ಲ."
                : "No transactions yet."}
            </div>
          ) : (
            <div className="flex flex-col gap-2 max-h-96 overflow-y-auto pr-1">
              {orderHistory.map((item) => (
                <div
                  key={item.order_code}
                  className="p-3 rounded-xl bg-surface-container flex flex-col gap-1.5 text-xs border border-white/5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-on-surface">
                        {item.order_code}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          item.status === "PAID"
                            ? "bg-primary/20 text-primary"
                            : item.status === "REFUNDED"
                            ? "bg-primary/15 text-primary"
                            : item.status === "CANCELLED"
                            ? "bg-error/15 text-error"
                            : item.status === "PENDING_VERIFICATION"
                            ? "bg-secondary/20 text-secondary"
                            : "bg-tertiary/20 text-tertiary"
                        }`}
                      >
                        {item.status}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-primary">
                        ₹{item.amount_inr}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setOrder(item);
                          setSecondsLeft(item.seconds_remaining);
                          setShowCancelBox(false);
                          setError(null);
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        }}
                        className="px-2.5 py-1 rounded-lg bg-surface-container-high text-[11px] font-semibold text-on-surface hover:bg-surface-bright"
                      >
                        View
                      </button>
                    </div>
                  </div>

                  <div className="text-[11px] text-on-surface">
                    {item.item_label}
                    {item.itinerary_summary ? ` • ${item.itinerary_summary}` : ""}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-0.5 text-[11px] text-on-surface-variant font-mono">
                    <span>
                      Fare: ₹{item.calculated_fare_inr} ({item.category},{" "}
                      {item.passengers} pax)
                    </span>
                    <span>
                      UTR: {item.utr_last4 ? `****${item.utr_last4}` : "—"}
                    </span>
                    <span>
                      Created:{" "}
                      {new Date(item.created_at + "Z").toLocaleString()}
                    </span>
                    {item.paid_at && (
                      <span>
                        Paid: {new Date(item.paid_at + "Z").toLocaleTimeString()}
                      </span>
                    )}
                    {item.issued_pass && (
                      <span className="text-primary">
                        Pass: {item.issued_pass.pass_code}
                      </span>
                    )}
                  </div>

                  {(item.status === "CANCELLED" || item.status === "REFUNDED") && (
                    <div className="text-[11px] text-tertiary font-mono bg-tertiary/10 px-2.5 py-1.5 rounded-lg">
                      Refund: ₹{item.refund_amount_inr ?? item.amount_inr} •{" "}
                      {item.refund_reason ?? "Cancelled"}
                      {item.refund_utr ? ` • Ref: ${item.refund_utr}` : ""}
                      {item.refunded_at
                        ? ` • Refunded at ${new Date(
                            item.refunded_at + "Z"
                          ).toLocaleTimeString()}`
                        : ""}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </GlassCard>
      </main>

      <Footer />
      <BottomNav />
    </div>
  );
}

export default function PayPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-surface text-on-surface p-8 text-center text-sm">
          Loading...
        </div>
      }
    >
      <PayContent />
    </Suspense>
  );
}
