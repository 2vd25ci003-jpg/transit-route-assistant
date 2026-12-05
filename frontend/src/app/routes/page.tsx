"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { BottomNav } from "@/components/BottomNav";
import { DraggableSheet } from "@/components/DraggableSheet";
import { GlassCard } from "@/components/GlassCard";
import { StopTimeline } from "@/components/StopTimeline";
import { TopNav } from "@/components/TopNav";
import { TransitMap } from "@/components/TransitMap";
import { api } from "@/lib/api";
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

type RouteSortMode = "fastest" | "fewest_transfers" | "least_walking";

function estimateFareInr(res: RouteSearchResult): number {
  const totalStops = res.legs.reduce((acc, l) => acc + l.stops.length, 0);
  return Math.min(35, 10 + Math.max(0, totalStops - 2) * 3);
}

function estimateWalkMin(res: RouteSearchResult): number {
  // 2 min walk per transfer platform change + 3 min access walk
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
  const searchParams = useSearchParams();
  const fromParam = searchParams.get("from");
  const toParam = searchParams.get("to");

  const [routes, setRoutes] = useState<Route[]>([]);
  const [favoriteRouteIds, setFavoriteRouteIds] = useState<number[]>([]);
  const [selectedDetail, setSelectedDetail] = useState<RouteDetail | null>(
    null
  );
  const [searchResults, setSearchResults] = useState<RouteSearchResult[]>([]);
  const [originEtas, setOriginEtas] = useState<EtaItem[]>([]);
  const [sortMode, setSortMode] = useState<RouteSortMode>("fastest");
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
          api.searchRoutes(Number(fromParam), Number(toParam)),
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
  }, [fromParam, toParam]);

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
  const minTransfers = searchResults.length
    ? Math.min(...searchResults.map((r) => r.num_transfers))
    : null;
  const minWalk = searchResults.length
    ? Math.min(...searchResults.map((r) => estimateWalkMin(r)))
    : null;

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
              <div className="flex items-center gap-1 bg-surface-container rounded-lg p-0.5 text-[11px]">
                {(
                  [
                    ["fastest", "Fastest"],
                    ["fewest_transfers", "Fewest Transfers"],
                    ["least_walking", "Least Walking"],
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
              const fareInr = estimateFareInr(res);
              const nextDeps = getNextDepartures(firstRouteId, originEtas);
              const isFastest =
                minTime !== null && res.estimated_minutes === minTime;
              const isFewest =
                minTransfers !== null && res.num_transfers === minTransfers;
              const isLeastWalk =
                minWalk !== null && estimateWalkMin(res) === minWalk;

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
                          Fastest
                        </span>
                      )}
                      {isFewest && res.num_transfers === 0 && (
                        <span className="px-2 py-0.5 rounded bg-secondary/15 text-secondary text-[10px] font-bold">
                          Fewest Transfers
                        </span>
                      )}
                      {isLeastWalk && (
                        <span className="px-2 py-0.5 rounded bg-surface-container-high text-on-surface-variant text-[10px] font-semibold">
                          Least Walking
                        </span>
                      )}
                      {res.transfer_stops.length > 0 && (
                        <span className="text-xs text-tertiary font-semibold">
                          via{" "}
                          {res.transfer_stops.map((ts) => ts.name).join(" → ")}
                        </span>
                      )}
                    </div>
                    <span className="text-xs font-mono font-bold text-primary shrink-0">
                      ~{Math.round(res.estimated_minutes)} min
                    </span>
                  </div>

                  {/* Fare, Crowding, Next 3 Departures */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-surface-container/70 px-2.5 py-1.5 rounded-lg">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-on-surface">
                        Est. ₹{fareInr}
                      </span>
                      <span className={`px-1.5 py-0.5 rounded font-semibold ${crowdClass}`}>
                        {crowding} crowding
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
                            Leg {lIdx + 1}: {leg.route.name}
                          </span>
                          <span className="text-[11px] text-on-surface-variant truncate">
                            {leg.stops.map((s) => s.name).join(" → ")}
                          </span>
                        </div>
                        <span className="text-[11px] font-mono text-secondary shrink-0 ml-2">
                          {Math.round(leg.estimated_minutes)}m
                        </span>
                      </button>
                    ))}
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
