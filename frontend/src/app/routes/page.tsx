"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { BottomNav } from "@/components/BottomNav";
import { DraggableSheet } from "@/components/DraggableSheet";
import { Footer } from "@/components/Footer";
import { GlassCard } from "@/components/GlassCard";
import { HelpPopover } from "@/components/HelpPopover";
import { StopTimeline } from "@/components/StopTimeline";
import { TopNav } from "@/components/TopNav";
import { TransitMap } from "@/components/TransitMap";
import { api } from "@/lib/api";
import { localizeRouteName, localizeStopName, useI18n } from "@/lib/i18n";
import {
  FAVORITE_ROUTES_KEY,
  getSimulatedCrowding,
  readIdList,
  toggleStoredId,
} from "@/lib/storage";
import type {
  EtaItem,
  Route,
  RouteDetail,
  RouteSearchResult,
  Stop,
} from "@/lib/types";

type RouteSortMode = "fastest" | "cheapest" | "fewest_transfers" | "least_walking";

function estimateWalkMin(res: RouteSearchResult): number {
  return 3 + res.num_transfers * 2;
}

function getNextDepartures(
  firstRouteId: number | undefined,
  originEtas: EtaItem[]
): string[] {
  const matching = originEtas
    .filter((e) => firstRouteId == null || e.route_id === firstRouteId)
    .map((e) => Math.max(1, Math.round(e.eta_minutes)));
  const deps = [...matching];
  let base = deps.length > 0 ? deps[deps.length - 1] : 4;
  while (deps.length < 3) {
    base += 10;
    deps.push(base);
  }
  return deps.slice(0, 3).map((m) => `${m}m`);
}

function RoutesContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const fromParam = searchParams.get("from");
  const toParam = searchParams.get("to");
  const { locale, t } = useI18n();

  const [routes, setRoutes] = useState<Route[]>([]);
  const [favoriteRouteIds, setFavoriteRouteIds] = useState<number[]>([]);
  const [selectedDetail, setSelectedDetail] = useState<RouteDetail | null>(
    null
  );
  const [searchResults, setSearchResults] = useState<RouteSearchResult[]>([]);
  const [originEtas, setOriginEtas] = useState<EtaItem[]>([]);
  const [sortMode, setSortMode] = useState<RouteSortMode>("fastest");
  const [category, setCategory] = useState<string>("general");
  const [passengers, setPassengers] = useState<number>(1);
  const [expandedBreakdown, setExpandedBreakdown] = useState<number | null>(null);
  const [stops, setStops] = useState<Stop[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function loadRoutesData() {
    try {
      setLoading(true);
      setError(null);
      const [allRoutes, allStops] = await Promise.all([
        api.getRoutes(),
        api.getStops(),
      ]);
      setRoutes(allRoutes);
      setStops(allStops);

      if (fromParam && toParam) {
        const [found, etas] = await Promise.all([
          api.searchRoutes(
            Number(fromParam),
            Number(toParam),
            category,
            passengers
          ),
          api.getStopEta(Number(fromParam)).catch(() => [] as EtaItem[]),
        ]);
        setSearchResults(found);
        setOriginEtas(etas);
        if (found.length > 0) {
          const firstRouteId =
            found[0].legs?.[0]?.route.id ??
            (found[0].type === "direct"
              ? found[0].route.id
              : found[0].first_route?.id ?? allRoutes[0]?.id);
          if (firstRouteId) {
            const detail = await api.getRouteDetail(firstRouteId);
            setSelectedDetail(detail);
          }
        }
      } else if (allRoutes.length > 0) {
        const detail = await api.getRouteDetail(allRoutes[0].id);
        setSelectedDetail(detail);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load routes");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setFavoriteRouteIds(readIdList(FAVORITE_ROUTES_KEY));
    loadRoutesData();
  }, [fromParam, toParam, category, passengers]);

  async function selectRoute(routeId: number) {
    try {
      const detail = await api.getRouteDetail(routeId);
      setSelectedDetail(detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load route");
    }
  }

  const polylineStops = selectedDetail
    ? selectedDetail.stops.map((rs) => rs.stop)
    : [];

  const sortedResults = [...searchResults].sort((a, b) => {
    if (sortMode === "fastest") {
      return a.estimated_minutes - b.estimated_minutes;
    }
    if (sortMode === "cheapest") {
      return (
        (a.total_fare ?? 0) - (b.total_fare ?? 0) ||
        a.estimated_minutes - b.estimated_minutes
      );
    }
    if (sortMode === "fewest_transfers") {
      return (
        a.num_transfers - b.num_transfers ||
        a.estimated_minutes - b.estimated_minutes
      );
    }
    return (
      estimateWalkMin(a) - estimateWalkMin(b) ||
      a.estimated_minutes - b.estimated_minutes
    );
  });

  const minTime = searchResults.length
    ? Math.min(...searchResults.map((r) => r.estimated_minutes))
    : null;
  const minFare = searchResults.length
    ? Math.min(...searchResults.map((r) => r.total_fare ?? 9999))
    : null;
  const minTransfers = searchResults.length
    ? Math.min(...searchResults.map((r) => r.num_transfers))
    : null;
  const minWalk = searchResults.length
    ? Math.min(...searchResults.map((r) => estimateWalkMin(r)))
    : null;

  function handleBuyTicket(res: RouteSearchResult) {
    if (!fromParam || !toParam) return;
    const legsPayload = res.legs.map((l) => ({
      route_id: l.route.id,
      from_stop_id: l.stops[0].id,
      to_stop_id: l.stops[l.stops.length - 1].id,
    }));
    const qs = new URLSearchParams({
      from: fromParam,
      to: toParam,
      category,
      passengers: String(passengers),
      legs: JSON.stringify(legsPayload),
    });
    router.push(`/pay?${qs.toString()}`);
  }

  const detailsPanel = (
    <div className="flex flex-col gap-4">
      {error && (
        <div className="p-3 rounded-xl bg-error-container text-on-error-container text-xs flex items-center justify-between gap-2">
          <span>{error}</span>
          <button
            type="button"
            onClick={loadRoutesData}
            className="px-3 py-1 rounded-lg bg-on-error-container text-error-container font-semibold shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Search Results Section */}
      {fromParam && toParam && (
        <section className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-on-surface">
              Search Results ({searchResults.length})
            </h2>
            {searchResults.length > 0 && (
              <div
                data-tour="route-sort-pills"
                className="flex flex-wrap items-center gap-1 bg-surface-container rounded-lg p-0.5 text-[11px]"
              >
                {(
                  [
                    ["fastest", t("fastest")],
                    ["cheapest", t("cheapest")],
                    ["fewest_transfers", t("fewestTransfers")],
                    ["least_walking", t("leastWalking")],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setSortMode(mode)}
                    className={`px-2 py-1 rounded-md font-semibold transition-colors ${
                      sortMode === mode
                        ? "bg-primary text-on-primary"
                        : "text-on-surface-variant hover:text-on-surface"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Passenger Category & Count Selector */}
          <div className="grid grid-cols-2 gap-2 text-xs bg-surface-container/80 p-2.5 rounded-xl border border-white/10">
            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-wider text-on-surface-variant font-semibold">
                {t("categoryLabel")}
              </span>
              <select
                aria-label={t("categoryLabel")}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="h-9 px-2 rounded-lg bg-surface-container-lowest text-on-surface text-xs"
              >
                <option value="general">{t("catGeneral")}</option>
                <option value="student">{t("catStudent")}</option>
                <option value="senior">{t("catSenior")}</option>
                <option value="differently_abled">
                  {t("catDifferentlyAbled")}
                </option>
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-wider text-on-surface-variant font-semibold">
                {t("passengersLabel")}
              </span>
              <select
                aria-label={t("passengersLabel")}
                value={passengers}
                onChange={(e) => setPassengers(Number(e.target.value))}
                className="h-9 px-2 rounded-lg bg-surface-container-lowest text-on-surface text-xs"
              >
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {loading ? (
            <div className="flex flex-col gap-2">
              {[1, 2].map((n) => (
                <div
                  key={n}
                  className="h-28 rounded-xl bg-surface-container animate-pulse"
                />
              ))}
            </div>
          ) : searchResults.length === 0 ? (
            <div className="p-4 rounded-xl bg-surface-container text-sm text-on-surface-variant">
              No route found between these stops.
            </div>
          ) : (
            sortedResults.map((res, idx) => {
              const firstRouteId = res.legs[0]?.route.id ?? 1;
              const crowding = getSimulatedCrowding(idx + 1, firstRouteId);
              const crowdClass =
                crowding === "High"
                  ? "bg-tertiary/15 text-tertiary"
                  : crowding === "Medium"
                  ? "bg-secondary/15 text-secondary"
                  : "bg-primary/15 text-primary";
              const totalKm = res.total_km ?? 0;
              const fareInr = res.total_fare ?? 5;
              const bd = res.fare_breakdown;
              const nextDeps = getNextDepartures(firstRouteId, originEtas);
              const isFastest =
                minTime !== null && res.estimated_minutes === minTime;
              const isCheapest = minFare !== null && fareInr === minFare;
              const isFewest =
                minTransfers !== null && res.num_transfers === minTransfers;
              const isLeastWalk =
                minWalk !== null && estimateWalkMin(res) === minWalk;
              const isBdOpen = expandedBreakdown === idx;

              return (
                <GlassCard
                  key={`journey-${idx}`}
                  className="p-3.5 flex flex-col gap-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`px-2.5 py-0.5 rounded text-xs font-bold ${
                          res.num_transfers === 0
                            ? "bg-primary text-on-primary"
                            : "bg-secondary text-on-secondary"
                        }`}
                      >
                        {res.num_transfers === 0
                          ? "Direct"
                          : `${res.num_transfers} Transfer${
                              res.num_transfers > 1 ? "s" : ""
                            }`}
                      </span>
                      {isFastest && (
                        <span className="px-2 py-0.5 rounded bg-primary/15 text-primary text-[10px] font-bold">
                          {t("fastest")}
                        </span>
                      )}
                      {isCheapest && (
                        <span className="px-2 py-0.5 rounded bg-green-500/15 text-green-400 text-[10px] font-bold">
                          {t("cheapest")}
                        </span>
                      )}
                      {isFewest && res.num_transfers === 0 && (
                        <span className="px-2 py-0.5 rounded bg-secondary/15 text-secondary text-[10px] font-bold">
                          {t("fewestTransfers")}
                        </span>
                      )}
                      {isLeastWalk && (
                        <span className="px-2 py-0.5 rounded bg-surface-container-high text-on-surface-variant text-[10px] font-semibold">
                          {t("leastWalking")}
                        </span>
                      )}
                      {res.transfer_stops.length > 0 && (
                        <span className="text-xs text-tertiary font-semibold">
                          via{" "}
                          {res.transfer_stops
                            .map((ts) => localizeStopName(ts.name, locale))
                            .join(" → ")}
                        </span>
                      )}
                    </div>
                    <span className="text-xs font-mono font-bold text-primary shrink-0">
                      ~{Math.round(res.estimated_minutes)} {t("minUnit")}
                    </span>
                  </div>

                  {/* Distance, Fare, Crowding, Next 3 Departures */}
                  <div
                    data-tour={idx === 0 ? "route-fare-card" : undefined}
                    className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-surface-container/70 px-2.5 py-1.5 rounded-lg"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-on-surface">
                        {totalKm.toFixed(1)} {t("kmUnit")} • ₹{fareInr}
                      </span>
                      <span className={`px-1.5 py-0.5 rounded font-semibold ${crowdClass}`}>
                        {crowding}
                      </span>
                    </div>
                    <div className="text-on-surface-variant font-mono">
                      Next: {nextDeps.join(", ")}
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    {res.legs.map((leg, lIdx) => (
                      <button
                        key={`leg-${idx}-${lIdx}-${leg.route.id}`}
                        type="button"
                        onClick={() => selectRoute(leg.route.id)}
                        className="min-h-[44px] flex items-center justify-between p-2.5 rounded-xl bg-surface-container-high/85 hover:bg-surface-bright text-left transition-colors"
                      >
                        <div className="flex flex-col min-w-0">
                          <span className="text-xs font-semibold text-on-surface truncate">
                            Leg {lIdx + 1}: {localizeRouteName(leg.route.name, locale)}
                          </span>
                          <span className="text-[11px] text-on-surface-variant truncate">
                            {leg.stops
                              .map((s) => localizeStopName(s.name, locale))
                              .join(" → ")}
                          </span>
                        </div>
                        <span className="text-[11px] font-mono text-secondary shrink-0 ml-2">
                          {(leg.distance_km ?? 0).toFixed(1)} km • ₹{leg.fare ?? 0} •{" "}
                          {Math.round(leg.estimated_minutes)}m
                        </span>
                      </button>
                    ))}
                  </div>

                  {/* Expandable Fare Breakdown & Buy Ticket CTA */}
                  <div className="flex flex-col gap-2 pt-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedBreakdown(isBdOpen ? null : idx)
                          }
                          className="text-[11px] font-semibold text-secondary hover:underline"
                        >
                          {isBdOpen ? "▾" : "▸"} {t("fareBreakdown")}
                        </button>
                        <HelpPopover topicKey="fareBreakdown" />
                      </div>
                      <button
                        type="button"
                        data-tour={idx === 0 ? "buy-ticket-btn" : undefined}
                        onClick={() => handleBuyTicket(res)}
                        className="min-h-[38px] px-3.5 rounded-xl bg-primary-container text-on-primary-container text-xs font-bold hover:opacity-90"
                      >
                        {t("buyTicketPay")} ₹{fareInr}
                      </button>
                    </div>

                    {isBdOpen && bd && (
                      <div className="p-2.5 rounded-xl bg-surface-container-lowest text-[11px] flex flex-col gap-1 font-mono">
                        {bd.legs.map((bl, bi) => (
                          <div key={bi} className="flex justify-between text-on-surface-variant">
                            <span className="truncate mr-2">
                              {bl.from_stop_name} → {bl.to_stop_name} ({bl.km} km × ₹{bd.rate_per_km}/km)
                            </span>
                            <span>₹{bl.fare}</span>
                          </div>
                        ))}
                        {bd.min_fare_applied && (
                          <div className="flex justify-between text-secondary">
                            <span>{t("minFareApplied")}</span>
                            <span>₹{bd.min_fare}</span>
                          </div>
                        )}
                        <div className="flex justify-between text-on-surface-variant">
                          <span>{t("roundingLabel")}</span>
                          <span>{bd.rounding >= 0 ? `+₹${bd.rounding}` : `-₹${Math.abs(bd.rounding)}`}</span>
                        </div>
                        <div className="flex justify-between text-on-surface-variant">
                          <span>
                            {t("subtotalLabel")} ({bd.passengers} pax)
                          </span>
                          <span>₹{bd.subtotal}</span>
                        </div>
                        {bd.discount > 0 && (
                          <div className="flex justify-between text-green-400">
                            <span>
                              {t("discountLabel")} ({bd.category} {bd.discount_pct}%)
                            </span>
                            <span>-₹{bd.discount}</span>
                          </div>
                        )}
                        <div className="flex justify-between font-bold text-primary border-t border-white/10 pt-1 mt-0.5">
                          <span>{t("youPay")}</span>
                          <span>₹{bd.total_fare}</span>
                        </div>
                      </div>
                    )}
                  </div>
                </GlassCard>
              );
            })
          )}
        </section>
      )}

      {/* All Routes Selector */}
      <section className="flex flex-col gap-2">
        <span className="text-xs uppercase tracking-wider text-on-surface-variant font-semibold">
          All Corridor Lines ({routes.length})
        </span>
        <div className="flex flex-wrap gap-2">
          {routes.map((r) => {
            const isSelected = selectedDetail?.id === r.id;
            const isFav = favoriteRouteIds.includes(r.id);
            return (
              <div
                key={r.id}
                className={`flex items-center rounded-xl border ${
                  isSelected
                    ? "bg-primary text-on-primary border-primary"
                    : "bg-surface-container text-on-surface-variant border-white/10"
                }`}
              >
                <button
                  type="button"
                  onClick={() => selectRoute(r.id)}
                  className="min-h-[44px] px-3 text-xs font-semibold"
                >
                  {r.name}
                </button>
                <button
                  type="button"
                  aria-label={`Favorite ${r.name}`}
                  onClick={() =>
                    setFavoriteRouteIds(
                      toggleStoredId(FAVORITE_ROUTES_KEY, r.id)
                    )
                  }
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center"
                >
                  <span
                    className={`material-symbols-outlined text-[18px] ${
                      isFav ? "text-secondary" : "opacity-60"
                    }`}
                    style={
                      isFav
                        ? { fontVariationSettings: "'FILL' 1" }
                        : undefined
                    }
                  >
                    favorite
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Stop Timeline */}
      {selectedDetail && (
        <StopTimeline
          stops={selectedDetail.stops}
          highlightStopIds={[
            ...(fromParam ? [Number(fromParam)] : []),
            ...(toParam ? [Number(toParam)] : []),
          ]}
        />
      )}

      {/* Smart Fare & Pass UPI QR CTA */}
      <a
        href="/pay"
        className="p-3.5 rounded-xl bg-surface-container border border-primary/25 hover:bg-surface-container-high flex items-center justify-between transition-colors"
      >
        <div className="flex items-center gap-2.5">
          <span className="material-symbols-outlined text-primary text-[20px]">
            qr_code_2
          </span>
          <div className="flex flex-col">
            <span className="text-sm font-semibold text-on-surface">
              Smart Fare &amp; Pass
            </span>
            <span className="text-xs text-on-surface-variant">
              Pay via UPI QR (Demo / Manual Verify)
            </span>
          </div>
        </div>
        <span className="text-xs px-2.5 py-1 rounded-lg bg-primary text-on-primary font-semibold">
          Pay Now
        </span>
      </a>
    </div>
  );

  return (
    <div className="min-h-screen bg-surface text-on-surface pb-24 md:pb-10">
      <TopNav />

      <main className="max-w-7xl mx-auto px-0 md:px-6 md:pt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 px-4 md:px-0 pt-3 md:pt-0 lg:sticky lg:top-20">
          <TransitMap
            stops={polylineStops.length > 0 ? polylineStops : stops}
            polylineStops={polylineStops}
            routeId={selectedDetail?.id ?? null}
            heightClass="h-[320px] lg:h-[600px]"
          />
        </div>

        {/* Mobile draggable sheet */}
        <div className="lg:hidden">
          <DraggableSheet title="Route Journeys & Stop Timeline">
            {detailsPanel}
          </DraggableSheet>
        </div>

        {/* Laptop / Desktop side panel */}
        <div className="hidden lg:block lg:col-span-5">{detailsPanel}</div>
      </main>

      <Footer />
      <BottomNav />
    </div>
  );
}

export default function RoutesPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-surface text-on-surface p-8 text-center">
          Loading routes...
        </div>
      }
    >
      <RoutesContent />
    </Suspense>
  );
}
