"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import QRCode from "qrcode";
import { BottomNav } from "@/components/BottomNav";
import { GlassCard } from "@/components/GlassCard";
import { TopNav } from "@/components/TopNav";
import { api } from "@/lib/api";
import { CONFIG } from "@/lib/config";
import { useI18n } from "@/lib/i18n";
import { downloadPdfReceipt } from "@/lib/pdfReceipt";
import type { PaymentConfig, PaymentOrder } from "@/lib/types";

type ItemChoice = "single_ride" | "day_pass" | "test_1";

function PayContent() {
  const searchParams = useSearchParams();
  const initialAmount = Number(searchParams.get("amount") || "15");
  const { t } = useI18n();

  const [payConfig, setPayConfig] = useState<PaymentConfig | null>(null);
  const [itemType, setItemType] = useState<ItemChoice>(
    initialAmount === 1 ? "test_1" : "single_ride"
  );
  const [amountInr, setAmountInr] = useState<number>(
    Math.min(50, Math.max(1, initialAmount || 15))
  );

  const [order, setOrder] = useState<PaymentOrder | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [qrTab, setQrTab] = useState<"dynamic" | "static">("dynamic");
  const [dynamicQrDataUrl, setDynamicQrDataUrl] = useState<string>("");
  const [passQrDataUrl, setPassQrDataUrl] = useState<string>("");

  const [utrInput, setUtrInput] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const loadConfig = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const cfg = await api.getPaymentConfig();
      setPayConfig(cfg);
      setAmountInr((prev) => Math.min(cfg.max_payment_amount, Math.max(1, prev)));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load payment settings"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadConfig();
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
  }, [loadConfig]);

  // Generate dynamic UPI QR data URL whenever order changes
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

  // 1-second local countdown timer
  useEffect(() => {
    if (!order || !["CREATED", "PENDING_VERIFICATION"].includes(order.status)) {
      return;
    }
    const iv = setInterval(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(iv);
  }, [order]);

  // Poll order status every 3 seconds automatically
  useEffect(() => {
    if (!order || !["CREATED", "PENDING_VERIFICATION"].includes(order.status)) {
      return;
    }
    const poller = setInterval(async () => {
      try {
        const latest = await api.getPaymentOrder(order.order_code);
        setOrder(latest);
        setSecondsLeft(latest.seconds_remaining);
      } catch {
        // ignore transient poll error
      }
    }, 3000);
    return () => clearInterval(poller);
  }, [order]);

  async function handleCreateOrder() {
    try {
      setSubmitting(true);
      setError(null);
      const idemKey = `idem-${itemType}-${amountInr}-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 7)}`;
      const created = await api.createPaymentOrder({
        item_type: itemType,
        amount_inr: amountInr,
        idempotency_key: idemKey,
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
  const maxAmt = payConfig?.max_payment_amount ?? 50;

  return (
    <div className="min-h-screen bg-surface text-on-surface pb-24 md:pb-10">
      <TopNav />

      <main className="max-w-xl mx-auto px-4 pt-6 flex flex-col gap-4">
        <div>
          <span className="text-[11px] uppercase tracking-wider text-secondary font-semibold">
            UPI QR • Hubli-Dharwad
          </span>
          <h1 className="text-2xl font-bold text-on-surface mt-0.5">
            {t("smartFarePass")}
          </h1>
        </div>

        {/* Demo Mode Banner */}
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
          /* Step 1: Choose Ticket/Pass & Amount */
          <GlassCard enableTilt={false} className="p-4 flex flex-col gap-4">
            <h2 className="text-sm font-semibold text-on-surface">
              {t("selectFareItem")}
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  setItemType("single_ride");
                  setAmountInr(Math.min(maxAmt, 15));
                }}
                className={`min-h-[56px] p-3 rounded-xl border text-left transition-colors ${
                  itemType === "single_ride"
                    ? "bg-primary text-on-primary border-primary"
                    : "bg-surface-container border-white/10 text-on-surface"
                }`}
              >
                <div className="text-xs font-bold">{t("singleRide")}</div>
                <div className="text-[11px] opacity-80 font-mono">₹15</div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setItemType("day_pass");
                  setAmountInr(Math.min(maxAmt, 40));
                }}
                className={`min-h-[56px] p-3 rounded-xl border text-left transition-colors ${
                  itemType === "day_pass"
                    ? "bg-primary text-on-primary border-primary"
                    : "bg-surface-container border-white/10 text-on-surface"
                }`}
              >
                <div className="text-xs font-bold">{t("dayPass")}</div>
                <div className="text-[11px] opacity-80 font-mono">₹40</div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setItemType("test_1");
                  setAmountInr(1);
                }}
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

            <div className="flex items-center justify-between bg-surface-container rounded-xl px-3.5 py-2.5 text-xs">
              <span className="text-on-surface-variant">
                {t("amountLabel")} (₹1 – ₹{maxAmt})
              </span>
              <input
                type="number"
                min={1}
                max={maxAmt}
                aria-label="Payment amount in INR"
                value={amountInr}
                onChange={(e) =>
                  setAmountInr(
                    Math.min(maxAmt, Math.max(1, Number(e.target.value) || 1))
                  )
                }
                className="w-20 h-9 px-2 rounded-lg bg-surface-container-lowest text-right font-mono font-bold text-on-surface"
              />
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={handleCreateOrder}
              className="w-full min-h-[44px] rounded-xl bg-primary-container text-on-primary-container font-semibold text-sm hover:opacity-90 disabled:opacity-50"
            >
              {submitting ? "..." : `${t("createOrder")} (₹${amountInr})`}
            </button>
          </GlassCard>
        ) : order.status === "PAID" ? (
          /* Step 3: Approved -> Receipt + PDF + Signed Ticket QR */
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
                <div className="text-[11px] text-on-surface-variant">
                  {order.issued_pass.item_label} • {t("validUntilLabel")}:{" "}
                  {new Date(order.issued_pass.valid_until + "Z").toLocaleString()}
                </div>
              </GlassCard>
            )}

            <button
              type="button"
              onClick={handleResetOrder}
              className="w-full min-h-[44px] rounded-xl bg-surface-container text-xs font-semibold text-on-surface-variant hover:text-on-surface"
            >
              {t("newOrderBtn")}
            </button>
          </div>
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
          /* Step 2: Pay via Dynamic or Static QR + Submit UTR */
          <GlassCard enableTilt={false} className="p-4 flex flex-col gap-4">
            <div className="p-3 rounded-xl bg-surface-container flex items-center justify-between gap-2 text-xs">
              <div>
                <div className="font-bold text-on-surface">
                  {t("payRealBanner")} {order.payee_name}. {t("demoProjectSuffix")}
                </div>
                <div className="text-[11px] text-on-surface-variant font-mono mt-0.5">
                  {t("orderIdLabel")}: {order.order_code} • {order.masked_upi_id}
                </div>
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

                {/* Dynamic vs Static QR Tabs */}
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

                {/* 12-digit UTR Form */}
                <form onSubmit={handleSubmitUtr} className="flex flex-col gap-2.5 pt-2 border-t border-white/10">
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
      </main>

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
