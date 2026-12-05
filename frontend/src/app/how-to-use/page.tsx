"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { BottomNav } from "@/components/BottomNav";
import { Footer } from "@/components/Footer";
import { GlassCard } from "@/components/GlassCard";
import { TopNav } from "@/components/TopNav";
import { useI18n } from "@/lib/i18n";
import { dispatchStartTour } from "@/lib/tourSteps";
import {
  FAQ_ITEMS,
  GUIDE_SECTIONS,
  pickText,
} from "@/lib/tutorialContent";

function TutorialMedia({
  mediaBase,
  clipUrl,
  alt,
  stepNum,
}: {
  mediaBase: string;
  clipUrl?: string;
  alt: string;
  stepNum: number;
}) {
  const { locale } = useI18n();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [playing, setPlaying] = useState(true);
  const [imgFailed, setImgFailed] = useState(false);

  const isWebm = Boolean(clipUrl?.endsWith(".webm"));
  const isGif = Boolean(clipUrl?.endsWith(".gif"));

  function togglePlay() {
    if (!videoRef.current) return;
    if (videoRef.current.paused) {
      videoRef.current.play().catch(() => {});
      setPlaying(true);
    } else {
      videoRef.current.pause();
      setPlaying(false);
    }
  }

  if (isWebm && clipUrl) {
    return (
      <div className="relative rounded-xl overflow-hidden border border-white/10 bg-surface-container-lowest">
        <video
          ref={videoRef}
          src={clipUrl}
          muted
          loop
          autoPlay
          playsInline
          preload="none"
          aria-label={alt}
          className="w-full h-auto max-h-64 object-cover"
        />
        <button
          type="button"
          onClick={togglePlay}
          aria-label={
            playing
              ? locale === "kn"
                ? "ವಿಡಿಯೋ ವಿರಾಮಗೊಳಿಸಿ"
                : "Pause demo clip"
              : locale === "kn"
              ? "ವಿಡಿಯೋ ಪ್ಲೇ ಮಾಡಿ"
              : "Play demo clip"
          }
          className="absolute bottom-2 right-2 px-2.5 py-1 rounded-lg bg-surface/85 text-on-surface text-[11px] font-semibold border border-white/15"
        >
          {playing ? "❚❚ Pause" : "▶ Play"}
        </button>
      </div>
    );
  }

  if (isGif && clipUrl) {
    return (
      <div className="rounded-xl overflow-hidden border border-white/10 bg-surface-container-lowest">
        <img
          src={clipUrl}
          alt={alt}
          loading="lazy"
          className="w-full h-auto max-h-64 object-cover"
        />
      </div>
    );
  }

  if (!imgFailed) {
    return (
      <div className="rounded-xl overflow-hidden border border-white/10 bg-surface-container-lowest">
        <img
          src={`${mediaBase}.png`}
          alt={alt}
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="w-full h-auto max-h-64 object-cover"
        />
      </div>
    );
  }

  return (
    <div
      role="img"
      aria-label={alt}
      className="rounded-xl border border-white/10 bg-surface-container-lowest p-6 flex flex-col items-center justify-center gap-2 text-center min-h-[140px]"
    >
      <svg
        width="56"
        height="56"
        viewBox="0 0 56 56"
        fill="none"
        aria-hidden="true"
      >
        <rect
          x="4"
          y="4"
          width="48"
          height="48"
          rx="14"
          fill="#003153"
          fillOpacity="0.25"
          stroke="#003153"
          strokeWidth="2"
        />
        <text
          x="28"
          y="34"
          textAnchor="middle"
          fill="#d64527"
          fontSize="20"
          fontWeight="bold"
        >
          {stepNum}
        </text>
      </svg>
      <span className="text-xs text-on-surface-variant">{alt}</span>
    </div>
  );
}

export default function HowToUsePage() {
  const { locale } = useI18n();
  const [clips, setClips] = useState<Record<string, string>>({});

  useEffect(() => {
    fetch("/api/tutorial-clips")
      .then((r) => (r.ok ? r.json() : { clips: {} }))
      .then((d) => setClips((d as { clips?: Record<string, string> }).clips ?? {}))
      .catch(() => {});
  }, []);

  return (
    <div className="min-h-screen bg-surface text-on-surface pb-24 md:pb-10">
      <TopNav />

      <main className="max-w-5xl mx-auto px-4 sm:px-6 pt-6 flex flex-col gap-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-[11px] uppercase tracking-wider text-secondary font-semibold">
              {locale === "kn"
                ? "ಹಂತ-ಹಂತದ ಮಾರ್ಗದರ್ಶಿ"
                : "Step-by-Step Visual Guide"}
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold text-on-surface mt-0.5">
              {locale === "kn"
                ? "TransitAI ಬಳಸುವುದು ಹೇಗೆ"
                : "How to Use TransitAI"}
            </h1>
            <p className="text-xs text-on-surface-variant mt-1">
              {locale === "kn"
                ? "ಪ್ರಯಾಣಿಕರು ಮತ್ತು ನಿರ್ವಾಹಕರಿಗಾಗಿ ಮಾರ್ಗ ಹುಡುಕಾಟ, ದರ, ಲೈವ್ ಟ್ರ್ಯಾಕಿಂಗ್ ಮತ್ತು UPI QR ಟಿಕೆಟ್‌ಗಳ ಸಂಪೂರ್ಣ ಮಾರ್ಗದರ್ಶಿ."
                : "Complete visual guide for passengers and operators: route search, ₹5/km fares, live radar, and UPI QR tickets."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => dispatchStartTour("passenger")}
              className="min-h-[44px] px-4 rounded-xl bg-primary-container text-on-primary-container text-xs font-bold hover:opacity-90 flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[18px]">
                play_circle
              </span>
              <span>
                {locale === "kn" ? "ಪ್ರವಾಸ ಪ್ರಾರಂಭಿಸಿ" : "Start Interactive Tour"}
              </span>
            </button>
            <Link
              href="/how-it-works"
              className="min-h-[44px] px-4 rounded-xl bg-surface-container-high text-xs font-semibold text-on-surface flex items-center gap-1.5 hover:bg-surface-bright"
            >
              <span>
                {locale === "kn" ? "ತಾಂತ್ರಿಕ ವಿನ್ಯಾಸ" : "Architecture & Benchmarks"}
              </span>
            </Link>
          </div>
        </div>

        {/* Table of Contents */}
        <GlassCard enableTilt={false} className="p-4 flex flex-col gap-2.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-secondary">
            {locale === "kn" ? "ವಿಷಯ ಸೂಚಿ" : "Table of Contents"}
          </h2>
          <nav
            aria-label={locale === "kn" ? "ವಿಷಯ ಸೂಚಿ" : "Guide sections"}
            className="flex flex-wrap gap-2 text-xs"
          >
            {GUIDE_SECTIONS.map((sec) => (
              <a
                key={sec.id}
                href={`#${sec.id}`}
                className="px-3 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface font-semibold transition-colors"
              >
                {sec.stepNum}. {pickText(sec.title, locale)}
              </a>
            ))}
            <a
              href="#faq"
              className="px-3 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-primary font-semibold transition-colors"
            >
              {locale === "kn" ? "FAQ ಪ್ರಶ್ನೋತ್ತರ" : "FAQ"}
            </a>
          </nav>
        </GlassCard>

        {/* Numbered Section Cards */}
        <div className="flex flex-col gap-5">
          {GUIDE_SECTIONS.map((sec) => {
            const calloutStyles =
              sec.calloutType === "warning"
                ? "bg-tertiary/15 border-tertiary/35 text-tertiary"
                : sec.calloutType === "tip"
                ? "bg-primary/15 border-primary/35 text-primary"
                : "bg-secondary/15 border-secondary/35 text-secondary";

            return (
              <section
                key={sec.id}
                id={sec.id}
                className="scroll-mt-20 bg-surface-container-low rounded-2xl p-5 border border-white/10 grid grid-cols-1 md:grid-cols-12 gap-5 items-center"
              >
                <div className="md:col-span-7 flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="w-8 h-8 rounded-full bg-primary text-on-primary text-sm font-extrabold flex items-center justify-center shrink-0">
                        {sec.stepNum}
                      </span>
                      <h2 className="text-lg font-bold text-on-surface">
                        {pickText(sec.title, locale)}
                      </h2>
                    </div>
                    <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-surface-container text-on-surface-variant">
                      ⏱ {pickText(sec.estTime, locale)}
                    </span>
                  </div>

                  <p className="text-xs text-on-surface-variant leading-relaxed">
                    {pickText(sec.summary, locale)}
                  </p>

                  <ol className="list-decimal list-inside flex flex-col gap-1.5 text-xs text-on-surface">
                    {sec.steps.map((st, idx) => (
                      <li key={idx} className="leading-relaxed">
                        {pickText(st, locale)}
                      </li>
                    ))}
                  </ol>

                  <div
                    className={`p-2.5 rounded-xl border text-xs font-medium ${calloutStyles}`}
                  >
                    {pickText(sec.callout, locale)}
                  </div>

                  <div>
                    <Link
                      href={sec.tryHref}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl bg-primary-container text-on-primary-container text-xs font-bold hover:opacity-90"
                    >
                      <span>{locale === "kn" ? "ಈಗ ಪ್ರಯತ್ನಿಸಿ" : "Try it"}</span>
                      <span className="material-symbols-outlined text-[16px]">
                        arrow_forward
                      </span>
                    </Link>
                  </div>
                </div>

                <div className="md:col-span-5">
                  <TutorialMedia
                    mediaBase={sec.mediaBase}
                    clipUrl={clips[sec.id]}
                    alt={`${pickText(sec.title, locale)} illustration`}
                    stepNum={sec.stepNum}
                  />
                </div>
              </section>
            );
          })}
        </div>

        {/* FAQ Section */}
        <section
          id="faq"
          className="scroll-mt-20 bg-surface-container-low rounded-2xl p-5 border border-white/10 flex flex-col gap-3"
        >
          <h2 className="text-lg font-bold text-on-surface">
            {locale === "kn"
              ? "ಸಾಮಾನ್ಯ ಪ್ರಶ್ನೆಗಳು (FAQ)"
              : "Frequently Asked Questions"}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {FAQ_ITEMS.map((item) => (
              <div
                key={item.id}
                className="p-3.5 rounded-xl bg-surface-container flex flex-col gap-1.5"
              >
                <h3 className="text-xs font-bold text-on-surface">
                  {pickText(item.question, locale)}
                </h3>
                <p className="text-xs text-on-surface-variant leading-relaxed">
                  {pickText(item.answer, locale)}
                </p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <Footer />
      <BottomNav />
    </div>
  );
}
