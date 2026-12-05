"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BottomNav } from "@/components/BottomNav";
import { GlassCard } from "@/components/GlassCard";
import { TopNav } from "@/components/TopNav";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import type { BenchmarkResults } from "@/lib/types";

export default function HowItWorksPage() {
  const { t } = useI18n();
  const [benchmarks, setBenchmarks] = useState<BenchmarkResults | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function loadBenchmarks() {
    try {
      setLoading(true);
      setError(null);
      const data = await api.getPublicBenchmarks();
      setBenchmarks(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load benchmark metrics"
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadBenchmarks();
  }, []);

  const stages = [
    {
      icon: "database",
      title: "1. Synthetic Data & Physics Simulator",
      desc: "60 days of synthetic Hubli-Dharwad boardings (15 stops, 3 routes) plus an in-process bus physics simulator with dwell times, random speed noise, and traffic stalls.",
      tag: "data/generate.py • simulator.py",
    },
    {
      icon: "api",
      title: "2. FastAPI Backend",
      desc: "In-memory route graph for 0/1/2-transfer search, distance/speed/dwell ETAs, rate-limited X-Admin-Key endpoints, and SQLite/PostgreSQL persistence.",
      tag: "FastAPI • SQLAlchemy",
    },
    {
      icon: "psychology",
      title: "3. ML, OR-Tools & Holding Models",
      desc: "Random Forest demand forecast (strict 50d/10d chronological split), OR-Tools balanced mTSP fleet dispatch, and headway-based stop holding to reduce bunching.",
      tag: "scikit-learn • OR-Tools",
    },
    {
      icon: "3d_rotation",
      title: "4. Next.js 3D Frontend",
      desc: "MapLibre GL JS + deck.gl 3D map with precomputed OSRM road polylines, English/Kannada i18n, localStorage favorites, and PWA support.",
      tag: "Next.js 15 • MapLibre • deck.gl",
    },
  ];

  return (
    <div className="min-h-screen bg-surface text-on-surface pb-24 md:pb-10">
      <TopNav />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-[11px] uppercase tracking-wider text-secondary font-semibold">
              {t("howItWorks")} • Synthetic Demo Architecture
            </span>
            <h1 className="text-2xl font-bold text-on-surface mt-0.5">
              How TransitAI Works
            </h1>
            <p className="text-xs text-on-surface-variant mt-1">
              End-to-end architecture and verified synthetic benchmark metrics
              (shared source with the Admin Benchmark card).
            </p>
          </div>
          <Link
            href="/"
            className="min-h-[44px] px-4 rounded-xl bg-surface-container-high text-xs font-semibold text-on-surface flex items-center gap-1.5 hover:bg-surface-bright"
          >
            <span className="material-symbols-outlined text-[16px]">
              arrow_back
            </span>
            <span>{t("searchNav")}</span>
          </Link>
        </div>

        {/* Architecture Flow Diagram */}
        <section className="grid grid-cols-1 md:grid-cols-4 gap-4 items-stretch">
          {stages.map((st, idx) => (
            <div key={st.title} className="flex items-stretch gap-2">
              <GlassCard
                enableTilt={false}
                className="p-4 flex flex-col justify-between gap-3 flex-1"
              >
                <div>
                  <div className="w-10 h-10 rounded-xl bg-primary/15 text-primary flex items-center justify-center mb-3">
                    <span className="material-symbols-outlined text-[22px]">
                      {st.icon}
                    </span>
                  </div>
                  <h2 className="text-sm font-bold text-on-surface">
                    {st.title}
                  </h2>
                  <p className="text-xs text-on-surface-variant mt-1.5 leading-relaxed">
                    {st.desc}
                  </p>
                </div>
                <span className="text-[10px] font-mono text-secondary bg-surface-container-high px-2 py-1 rounded-md self-start">
                  {st.tag}
                </span>
              </GlassCard>
              {idx < stages.length - 1 && (
                <div className="hidden md:flex items-center text-primary">
                  <span className="material-symbols-outlined text-[20px]">
                    arrow_forward
                  </span>
                </div>
              )}
            </div>
          ))}
        </section>

        {/* Benchmark Metrics (Single Source of Truth) */}
        <section className="bg-surface-container-low rounded-2xl p-5 border border-outline-variant/20 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-on-surface">
                  Verified System Benchmarks
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-secondary/15 text-secondary text-[11px] font-semibold">
                  Synthetic &amp; Simulated Data
                </span>
              </div>
              {benchmarks && (
                <p className="text-xs text-on-surface-variant mt-0.5">
                  {benchmarks.synthetic_data_note} (Generated:{" "}
                  {benchmarks.generated_at})
                </p>
              )}
            </div>
            {benchmarks && (
              <span className="text-xs font-mono text-primary">
                /routes/search p95: {benchmarks.route_search_latency.p95_ms} ms
              </span>
            )}
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-error-container text-on-error-container text-xs flex items-center justify-between gap-2">
              <span>{error}</span>
              <button
                type="button"
                onClick={loadBenchmarks}
                className="px-3 py-1 rounded-lg bg-on-error-container text-error-container font-semibold shrink-0"
              >
                Retry
              </button>
            </div>
          )}

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-28 rounded-xl bg-surface-container animate-pulse"
                />
              ))}
            </div>
          ) : (
            benchmarks && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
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
                          {opt.savings_pct}% shorter
                        </span>
                        )
                      </span>
                    </div>
                  ))}
                </div>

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
            )
          )}
        </section>
      </main>

      <BottomNav />
    </div>
  );
}
