"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BottomNav } from "@/components/BottomNav";
import { Footer } from "@/components/Footer";
import { GlassCard } from "@/components/GlassCard";
import { NearbyStopCard } from "@/components/NearbyStopCard";
import { SearchCard } from "@/components/SearchCard";
import { TopNav } from "@/components/TopNav";
import { TransitMap } from "@/components/TransitMap";
import { api } from "@/lib/api";
import { CONFIG } from "@/lib/config";
import {
  localizeRouteName,
  localizeStopName,
  useI18n,
} from "@/lib/i18n";
import {
  FAVORITE_ROUTES_KEY,
  readIdList,
  SAVED_STOPS_KEY,
  toggleStoredId,
} from "@/lib/storage";
import type { EtaItem, NearbyStop, Route, Stop, Vehicle } from "@/lib/types";

export default function HomePage() {
  const router = useRouter();
  const { locale, t } = useI18n();

  const [stops, setStops] = useState<Stop[]>([]);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [nearby, setNearby] = useState<NearbyStop[]>([]);
  const [nearestFallback, setNearestFallback] = useState<NearbyStop | null>(null);
  const [etasByStop, setEtasByStop] = useState<Record<number, EtaItem[]>>({});
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [savedStopIds, setSavedStopIds] = useState<number[]>([]);
  const [favoriteRouteIds, setFavoriteRouteIds] = useState<number[]>([]);
  const [fromId, setFromId] = useState<number | "">("");
  const [toId, setToId] = useState<number | "">("");
  const [mapSelectMode, setMapSelectMode] = useState<"from" | "to">("from");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function loadHomeData() {
    try {
      setLoading(true);
      setError(null);
      const [allStops, allRoutes, nearbyStops, activeVehicles] =
        await Promise.all([
          api.getStops(),
          api.getRoutes(),
          api.getNearbyStops(
            CONFIG.mapCenter.lat,
            CONFIG.mapCenter.lng,
            1500
          ),
          api.getVehicles(),
        ]);

      setStops(allStops);
      setRoutes(allRoutes);
      setVehicles(activeVehicles);

      if (allStops.length >= 2) {
        setFromId((prev) => (prev === "" ? allStops[0].id : prev));
        setToId((prev) =>
          prev === "" ? allStops[allStops.length - 1].id : prev
        );
      }

      let targetStops = nearbyStops.slice(0, 6);
      if (targetStops.length === 0) {
        const wider = await api.getNearbyStops(
          CONFIG.mapCenter.lat,
          CONFIG.mapCenter.lng,
          20000
        );
        setNearestFallback(wider[0] ?? null);
        setNearby([]);
        if (wider[0]) {
          targetStops = [wider[0]];
        }
      } else {
        setNearestFallback(null);
        setNearby(targetStops);
      }

      const etaEntries = await Promise.all(
        targetStops.map(async (s) => {
          try {
            const list = await api.getStopEta(s.id);
            return [s.id, list] as const;
          } catch {
            return [s.id, [] as EtaItem[]] as const;
          }
        })
      );
      setEtasByStop(Object.fromEntries(etaEntries));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load transit data"
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setSavedStopIds(readIdList(SAVED_STOPS_KEY));
    setFavoriteRouteIds(readIdList(FAVORITE_ROUTES_KEY));
    loadHomeData();
  }, []);

  function handleSwap() {
    setFromId(toId);
    setToId(fromId);
  }

  function handleSearch() {
    if (fromId === "" || toId === "") return;
    router.push(`/routes?from=${fromId}&to=${toId}`);
  }

  const slowVehicles = vehicles.filter(
    (v) => v.speed_kmh !== undefined && v.speed_kmh !== null && v.speed_kmh < 15
  );
  const savedStops = stops.filter((s) => savedStopIds.includes(s.id));
  const favoriteRoutes = routes.filter((r) => favoriteRouteIds.includes(r.id));
  const focusStop = stops.find((s) => s.id === Number(fromId)) ?? null;

  return (
    <div className="min-h-screen bg-surface text-on-surface pb-24 md:pb-10">
      <TopNav />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Search, Alerts, Shortcuts, Saved */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-[11px] uppercase tracking-wider text-secondary font-semibold">
                {t("liveDispatch")}
              </span>
              <h1 className="text-2xl sm:text-3xl font-bold text-on-surface mt-0.5">
                {CONFIG.cityName} Transit
              </h1>
            </div>
            <div className="w-11 h-11 rounded-full bg-surface-container-high flex items-center justify-center text-secondary">
              <span
                className="material-symbols-outlined text-[22px]"
                style={{ fontVariationSettings: "'FILL' 1" }}
              >
                directions_bus
              </span>
            </div>
          </div>

          {/* Service Alerts Banner */}
          <GlassCard
            enableTilt={false}
            className={`p-3.5 flex items-center gap-3 ${
              slowVehicles.length > 0
                ? "border-secondary/50 bg-secondary/10"
                : "border-white/15"
            }`}
          >
            <span
              className={`material-symbols-outlined text-[20px] shrink-0 ${
                slowVehicles.length > 0 ? "text-secondary" : "text-primary"
              }`}
            >
              {slowVehicles.length > 0 ? "warning" : "check_circle"}
            </span>
            <div className="flex flex-col min-w-0 flex-1">
              <span className="text-xs font-semibold text-on-surface">
                {t("serviceAlerts")}
              </span>
              <span className="text-[11px] text-on-surface-variant">
                {slowVehicles.length > 0
                  ? t("bunchingAdvisory")
                  : t("allNormal")}
              </span>
            </div>
            <span className="text-xs font-mono font-bold text-secondary shrink-0">
              {vehicles.length} {t("activeVehicles")}
            </span>
          </GlassCard>

          <SearchCard
            stops={stops}
            fromId={fromId}
            toId={toId}
            onChangeFrom={setFromId}
            onChangeTo={setToId}
            onSwap={handleSwap}
            onSearch={handleSearch}
          />

          {/* Quick Shortcuts */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <button
              type="button"
              data-tour="smart-fare-btn"
              onClick={() => router.push("/pay")}
              className="flex flex-col items-center justify-center min-h-[64px] p-2 bg-surface-container/80 backdrop-blur-md border border-white/10 rounded-xl hover:bg-surface-container-high transition-colors text-center"
            >
              <span className="material-symbols-outlined text-[20px] text-primary mb-1">
                qr_code_2
              </span>
              <span className="text-[11px] text-on-surface leading-tight">
                {t("smartFarePass")}
              </span>
            </button>

            <button
              type="button"
              onClick={() => router.push("/routes")}
              className="flex flex-col items-center justify-center min-h-[64px] p-2 bg-surface-container/80 backdrop-blur-md border border-white/10 rounded-xl hover:bg-surface-container-high transition-colors text-center"
            >
              <span className="material-symbols-outlined text-[20px] text-primary mb-1">
                alt_route
              </span>
              <span className="text-[11px] text-on-surface leading-tight">
                {t("routesNav")}
              </span>
            </button>

            <button
              type="button"
              onClick={() => router.push("/map")}
              className="flex flex-col items-center justify-center min-h-[64px] p-2 bg-surface-container/80 backdrop-blur-md border border-white/10 rounded-xl hover:bg-surface-container-high transition-colors text-center"
            >
              <span className="material-symbols-outlined text-[20px] text-secondary mb-1">
                3d_rotation
              </span>
              <span className="text-[11px] text-on-surface leading-tight">
                {t("mapNav")}
              </span>
            </button>

            <button
              type="button"
              onClick={() => router.push("/live")}
              className="flex flex-col items-center justify-center min-h-[64px] p-2 bg-surface-container/80 backdrop-blur-md border border-white/10 rounded-xl hover:bg-surface-container-high transition-colors text-center"
            >
              <span className="material-symbols-outlined text-[20px] text-secondary mb-1">
                radar
              </span>
              <span className="text-[11px] text-on-surface leading-tight">
                {t("liveNav")}
              </span>
            </button>
          </div>

          {(savedStops.length > 0 || favoriteRoutes.length > 0) && (
            <GlassCard enableTilt={false} className="p-3.5 flex flex-col gap-2.5">
              {savedStops.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-secondary">
                    {t("savedStops")}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {savedStops.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setFromId(s.id)}
                        className="min-h-[44px] px-3 rounded-xl bg-surface-container-high text-xs font-semibold text-on-surface hover:text-secondary"
                      >
                        ★ {localizeStopName(s.name, locale)}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {favoriteRoutes.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                    {t("favoriteRoutes")}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {favoriteRoutes.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => router.push("/routes")}
                        className="min-h-[44px] px-3 rounded-xl bg-surface-container-high text-xs font-semibold text-on-surface hover:text-secondary"
                      >
                        ♥ {localizeRouteName(r.name, locale)}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </GlassCard>
          )}
        </div>

        {/* Right Column: Live 3D Map + Nearby Stops Grid */}
        <div className="lg:col-span-7 flex flex-col gap-5">
          {error && (
            <div className="p-3.5 rounded-xl bg-error-container text-on-error-container text-xs flex items-center justify-between gap-3">
              <span>
                {error} — Backend API: <code>{CONFIG.apiUrl}</code>
              </span>
              <button
                type="button"
                onClick={loadHomeData}
                className="px-3 py-1.5 rounded-lg bg-on-error-container text-error-container font-semibold shrink-0"
              >
                Retry
              </button>
            </div>
          )}

          <div className="hidden lg:flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-on-surface-variant">
                {t("tapMapHint")}
              </span>
              <div className="inline-flex rounded-lg bg-surface-container p-0.5 border border-white/10">
                <button
                  type="button"
                  onClick={() => setMapSelectMode("from")}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                    mapSelectMode === "from"
                      ? "bg-primary text-on-primary"
                      : "text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  {t("originLabel")}
                </button>
                <button
                  type="button"
                  onClick={() => setMapSelectMode("to")}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                    mapSelectMode === "to"
                      ? "bg-tertiary text-on-tertiary"
                      : "text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  {t("destLabel")}
                </button>
              </div>
            </div>
            <TransitMap
              stops={stops}
              vehicles={vehicles}
              focusStop={focusStop}
              heightClass="h-[340px]"
              onSelectStop={(s) =>
                mapSelectMode === "from" ? setFromId(s.id) : setToId(s.id)
              }
            />
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-secondary text-[20px]">
                explore
              </span>
              <h2 className="text-lg font-semibold text-on-surface">
                {t("nearbyStops")}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => router.push("/map")}
              className="min-h-[44px] px-2 flex items-center gap-1 text-xs font-semibold text-secondary hover:underline"
            >
              <span>{t("mapNav")}</span>
              <span className="material-symbols-outlined text-[16px]">
                3d_rotation
              </span>
            </button>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-36 rounded-2xl bg-surface-container/70 animate-pulse border border-white/5"
                />
              ))}
            </div>
          ) : nearby.length === 0 ? (
            <div className="flex flex-col gap-3">
              <GlassCard enableTilt={false} className="p-4 flex flex-col gap-2">
                <div className="text-sm font-semibold text-on-surface">
                  {nearestFallback
                    ? `${t("noStopsNearby")} — ${t("nearestStop")}: ${localizeStopName(
                        nearestFallback.name,
                        locale
                      )} (${(nearestFallback.distance_m / 1000).toFixed(1)} ${t(
                        "kmUnit"
                      )} ${t("away")})`
                    : t("noStopsNearby")}
                </div>
                <p className="text-xs text-on-surface-variant">
                  Select a stop in the search box or tap a stop on the map to
                  view live simulated ETAs.
                </p>
              </GlassCard>
              {nearestFallback && (
                <NearbyStopCard
                  stop={nearestFallback}
                  etas={etasByStop[nearestFallback.id] ?? []}
                  saved={savedStopIds.includes(nearestFallback.id)}
                  onToggleSave={(id) =>
                    setSavedStopIds(toggleStoredId(SAVED_STOPS_KEY, id))
                  }
                  onSelectStop={(id) => setFromId(id)}
                />
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {nearby.map((stop) => (
                <NearbyStopCard
                  key={stop.id}
                  stop={stop}
                  etas={etasByStop[stop.id] ?? []}
                  saved={savedStopIds.includes(stop.id)}
                  onToggleSave={(id) =>
                    setSavedStopIds(toggleStoredId(SAVED_STOPS_KEY, id))
                  }
                  onSelectStop={(id) => setFromId(id)}
                />
              ))}
            </div>
          )}
        </div>
      </main>

      <Footer />
      <BottomNav />
    </div>
  );
}
