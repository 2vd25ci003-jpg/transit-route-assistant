"use client";

import { useCallback, useEffect, useState } from "react";
import { BottomNav } from "@/components/BottomNav";
import { DraggableSheet } from "@/components/DraggableSheet";
import { GlassCard } from "@/components/GlassCard";
import { useNotifications } from "@/components/NotificationProvider";
import { TopNav } from "@/components/TopNav";
import { TransitMap } from "@/components/TransitMap";
import { api } from "@/lib/api";
import {
  localizeCrowding,
  localizeRouteName,
  localizeStopName,
  useI18n,
} from "@/lib/i18n";
import { getSimulatedCrowding } from "@/lib/storage";
import type { EtaItem, Stop, Vehicle } from "@/lib/types";

export default function LiveTrackingPage() {
  const { locale, t } = useI18n();
  const { pushNotification } = useNotifications();
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [stops, setStops] = useState<Stop[]>([]);
  const [selectedStopId, setSelectedStopId] = useState<number | "">("");
  const [etas, setEtas] = useState<EtaItem[]>([]);
  const [lastUpdated, setLastUpdated] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  const refreshLive = useCallback(async () => {
    try {
      const [vList, sList] = await Promise.all([
        api.getVehicles(),
        api.getStops(),
      ]);
      setVehicles(vList);
      setStops(sList);
      setLastUpdated(new Date().toLocaleTimeString());
      setError(null);
      const targetStop: number | null =
        selectedStopId !== "" ? selectedStopId : sList[0]?.id ?? null;
      if (sList.length > 0 && selectedStopId === "") {
        setSelectedStopId(sList[0].id);
      }
      if (targetStop !== null) {
        api
          .getStopEta(targetStop)
          .then(setEtas)
          .catch(() => {});
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to fetch live vehicles"
      );
    }
  }, [selectedStopId]);

  useEffect(() => {
    refreshLive();
    const timer = setInterval(refreshLive, 4000);
    return () => clearInterval(timer);
  }, [refreshLive]);

  useEffect(() => {
    if (selectedStopId === "") return;
    api
      .getStopEta(selectedStopId)
      .then(setEtas)
      .catch(() => setEtas([]));
  }, [selectedStopId]);

  useEffect(() => {
    if (selectedStopId === "" || etas.length === 0) return;
    const stopObj = stops.find((s) => s.id === Number(selectedStopId));
    const stopName = stopObj
      ? localizeStopName(stopObj.name, locale)
      : `Stop #${selectedStopId}`;

    for (const eta of etas) {
      const routeLabel = localizeRouteName(eta.route_name, locale);
      if (eta.eta_minutes <= 1.2) {
        pushNotification({
          id: `arrived-${eta.trip_id}-${selectedStopId}`,
          title: locale === "kn" ? "ಬಸ್ ಆಗಮಿಸಿದೆ" : "Bus Arrived",
          message:
            locale === "kn"
              ? `${routeLabel} (ಟ್ರಿಪ್ #${eta.trip_id}) ${stopName} ನಿಲ್ದಾಣಕ್ಕೆ ತಲುಪಿದೆ!`
              : `${routeLabel} (Trip #${eta.trip_id}) has arrived at ${stopName}!`,
          type: "bus_arrived",
        });
      } else if (eta.eta_minutes <= 3.0) {
        pushNotification({
          id: `arriving-${eta.trip_id}-${selectedStopId}`,
          title: locale === "kn" ? "ಬಸ್ ಬರುತ್ತಿದೆ" : "Bus Arriving Soon",
          message:
            locale === "kn"
              ? `${routeLabel} (ಟ್ರಿಪ್ #${eta.trip_id}) ~${Math.round(eta.eta_minutes)} ನಿಮಿಷದಲ್ಲಿ ${stopName} ತಲುಪುತ್ತದೆ.`
              : `${routeLabel} (Trip #${eta.trip_id}) arriving at ${stopName} in ~${Math.round(eta.eta_minutes)} min.`,
          type: "bus_arriving",
        });
      }
    }
  }, [etas, selectedStopId, stops, locale, pushNotification]);

  const focusStop =
    stops.find((s) => s.id === Number(selectedStopId)) ?? null;

  const livePanel = (
    <div className="flex flex-col gap-4">
      {error && (
        <div className="p-3 rounded-xl bg-error-container text-on-error-container text-xs flex items-center justify-between gap-2">
          <span>{error}</span>
          <button
            type="button"
            onClick={refreshLive}
            className="px-3 py-1 rounded-lg bg-on-error-container text-error-container font-semibold shrink-0"
          >
            {t("retry")}
          </button>
        </div>
      )}

      {/* Stop ETA Selector */}
      <GlassCard enableTilt={false} className="p-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs uppercase tracking-wider text-on-surface-variant font-semibold">
            {t("liveStopEta")}
          </span>
          <select
            aria-label="Select stop for ETA"
            value={selectedStopId}
            onChange={(e) =>
              setSelectedStopId(e.target.value ? Number(e.target.value) : "")
            }
            className="min-h-[44px] bg-surface-container-lowest text-on-surface text-xs rounded-xl px-3 focus:outline-none"
          >
            {stops.map((s) => (
              <option key={s.id} value={s.id}>
                {localizeStopName(s.name, locale)}
              </option>
            ))}
          </select>
        </div>

        {etas.length === 0 ? (
          <p className="text-xs text-on-surface-variant">
            {t("noApproaching")}
          </p>
        ) : (
          <div className="flex flex-col gap-2">
            {etas.map((e) => {
              const crowding = getSimulatedCrowding(e.trip_id, e.route_id);
              return (
                <div
                  key={`${e.trip_id}-${e.route_id}`}
                  className="flex items-center justify-between p-3 rounded-xl bg-surface-container-high/85"
                >
                  <div>
                    <div className="text-sm font-semibold text-on-surface">
                      {localizeRouteName(e.route_name, locale)}
                    </div>
                    <div className="text-[11px] text-on-surface-variant flex items-center gap-1.5 flex-wrap">
                      <span>
                        #{e.trip_id} • {t("crowding")}:{" "}
                        <span className="text-secondary font-semibold">
                          {localizeCrowding(crowding, t)}
                        </span>
                      </span>
                      {e.bunched && (
                        <span className="px-1.5 py-0.5 rounded bg-tertiary/20 text-tertiary font-semibold">
                          {t("bunched")}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-col items-end shrink-0">
                    <span className="text-xl font-extrabold text-primary">
                      {Math.round(e.eta_minutes)} {t("minUnit")}
                    </span>
                    {e.eta_uncertainty_min != null && (
                      <span className="text-[10px] text-on-surface-variant font-mono">
                        ±{Math.round(e.eta_uncertainty_min)}m
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </GlassCard>

      {/* Active Vehicles List */}
      <GlassCard enableTilt={false} className="p-4 flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-on-surface">
            {t("activeVehicles")} ({vehicles.length})
          </h2>
          <span className="text-[11px] text-on-surface-variant">
            Simulated • 4s sync
          </span>
        </div>
        {vehicles.length === 0 ? (
          <p className="text-xs text-on-surface-variant">
            No active vehicles right now.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2 max-h-[340px] overflow-y-auto pr-1">
            {vehicles.map((v) => {
              const crowding = getSimulatedCrowding(v.trip_id, v.route_id);
              return (
                <div
                  key={v.trip_id}
                  className="flex items-center justify-between p-3 rounded-xl bg-surface-container-high/85"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-secondary text-on-secondary font-bold text-xs flex items-center justify-center shrink-0">
                      R{v.route_id}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-on-surface truncate">
                        {v.route_name}
                      </div>
                      <div className="text-[11px] text-outline font-mono">
                        #{v.trip_id} • {v.speed_kmh ?? 22} km/h • {crowding}
                      </div>
                    </div>
                  </div>
                  <span className="text-[10px] text-secondary font-mono shrink-0">
                    SIM
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </GlassCard>
    </div>
  );

  return (
    <div className="min-h-screen bg-surface text-on-surface pb-24 md:pb-10">
      <TopNav
        rightSlot={
          <button
            type="button"
            onClick={refreshLive}
            className="min-h-[44px] flex items-center gap-1 px-3 rounded-xl bg-surface-container-high text-xs font-semibold text-primary"
          >
            <span className="material-symbols-outlined text-[16px]">
              refresh
            </span>
            <span className="hidden sm:inline">{lastUpdated || "Sync"}</span>
          </button>
        }
      />

      <main className="max-w-7xl mx-auto px-0 md:px-6 md:pt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 px-4 md:px-0 pt-3 md:pt-0 lg:sticky lg:top-20">
          <TransitMap
            stops={stops}
            vehicles={vehicles}
            focusStop={focusStop}
            heightClass="h-[340px] lg:h-[600px]"
            onSelectStop={(s) => setSelectedStopId(s.id)}
          />
        </div>

        <div className="lg:hidden">
          <DraggableSheet title="Simulated Fleet & Stop ETAs">
            {livePanel}
          </DraggableSheet>
        </div>

        <div className="hidden lg:block lg:col-span-5">{livePanel}</div>
      </main>

      <BottomNav />
    </div>
  );
}
