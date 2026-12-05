"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { driver, type Driver } from "driver.js";
import "driver.js/dist/driver.css";
import { useI18n } from "@/lib/i18n";
import {
  dismissTourPrompt,
  filterPresentSteps,
  isTourDone,
  isTourPromptDismissed,
  markTourDone,
  TOUR_DONE_OPERATOR_KEY,
  TOUR_DONE_PASSENGER_KEY,
} from "@/lib/tourSteps";
import {
  OPERATOR_TOUR_STEPS,
  PASSENGER_TOUR_STEPS,
  pickText,
} from "@/lib/tutorialContent";

function findVisibleElement(selector: string): Element | undefined {
  if (typeof document === "undefined") return undefined;
  const matches = Array.from(document.querySelectorAll(selector));
  return matches.find((el) => {
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  });
}

export function TourController() {
  const pathname = usePathname();
  const router = useRouter();
  const { locale } = useI18n();
  const driverRef = useRef<Driver | null>(null);
  const [showPrompt, setShowPrompt] = useState(false);

  const startTour = useCallback(
    (mode: "passenger" | "operator") => {
      if (typeof window === "undefined") return;
      const isHome = window.location.pathname === "/";
      const rawSteps =
        mode === "operator" ? OPERATOR_TOUR_STEPS : PASSENGER_TOUR_STEPS;
      const presentSteps = filterPresentSteps(rawSteps, (sel) =>
        Boolean(findVisibleElement(sel))
      );
      if (presentSteps.length === 0) return;

      const reducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;

      driverRef.current?.destroy();
      const drv = driver({
        showProgress: true,
        animate: !reducedMotion,
        allowClose: true,
        allowKeyboardControl: true,
        overlayOpacity: 0.65,
        stagePadding: 6,
        stageRadius: 12,
        nextBtnText: locale === "kn" ? "ಮುಂದೆ →" : "Next →",
        prevBtnText: locale === "kn" ? "← ಹಿಂದೆ" : "← Back",
        doneBtnText:
          mode === "passenger" && isHome
            ? locale === "kn"
              ? "ಮಾರ್ಗಗಳಿಗೆ ಮುಂದುವರಿಸಿ →"
              : "See Routes →"
            : locale === "kn"
            ? "ಮುಗಿದಿದೆ"
            : "Done",
        progressText:
          locale === "kn"
            ? "{{current}} / {{total}}"
            : "{{current}} of {{total}}",
        steps: presentSteps.map((s) => ({
          element: findVisibleElement(s.element) ?? s.element,
          popover: {
            title: pickText(s.title, locale),
            description: pickText(s.description, locale),
            side: "bottom",
            align: "start",
          },
        })),
        onNextClick: (_el, _step, opts) => {
          if (
            mode === "passenger" &&
            isHome &&
            opts.state.activeIndex === presentSteps.length - 1
          ) {
            window.sessionStorage.setItem("transit_tour_resume_routes", "1");
            drv.destroy();
            router.push("/routes?from=1&to=10");
            return;
          }
          drv.moveNext();
        },
        onDestroyed: () => {
          const doneKey =
            mode === "operator"
              ? TOUR_DONE_OPERATOR_KEY
              : TOUR_DONE_PASSENGER_KEY;
          markTourDone(doneKey);
          dismissTourPrompt();
          setShowPrompt(false);
        },
      });
      driverRef.current = drv;
      setShowPrompt(false);
      dismissTourPrompt();
      drv.drive();
    },
    [locale]
  );

  // Resume passenger tour automatically on /routes after Home steps
  useEffect(() => {
    if (pathname === "/routes") {
      const resume = window.sessionStorage.getItem("transit_tour_resume_routes");
      if (resume === "1") {
        window.sessionStorage.removeItem("transit_tour_resume_routes");
        const timer = window.setTimeout(() => startTour("passenger"), 900);
        return () => window.clearTimeout(timer);
      }
    }
  }, [pathname, startTour]);

  // Show first-visit prompt on passenger pages
  useEffect(() => {
    if (pathname.startsWith("/admin") || pathname.startsWith("/how-to-use")) {
      setShowPrompt(false);
      return;
    }
    if (!isTourPromptDismissed() && !isTourDone(TOUR_DONE_PASSENGER_KEY)) {
      const timer = window.setTimeout(() => setShowPrompt(true), 900);
      return () => window.clearTimeout(timer);
    }
  }, [pathname]);

  // Listen for "Tutorial" button clicks
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ mode?: "passenger" | "operator" }>)
        .detail;
      const mode =
        detail?.mode ??
        (pathname.startsWith("/admin") ? "operator" : "passenger");
      startTour(mode);
    };
    window.addEventListener("transit:start-tour", handler);
    return () => {
      window.removeEventListener("transit:start-tour", handler);
      driverRef.current?.destroy();
    };
  }, [pathname, startTour]);

  if (!showPrompt) return null;

  return (
    <aside
      role="dialog"
      aria-label={
        locale === "kn"
          ? "ಹೊಸಬರೇ? 1 ನಿಮಿಷದ ಪ್ರವಾಸ ತೆಗೆದುಕೊಳ್ಳಿ"
          : "New here? Take a 1-minute tour"
      }
      className="fixed bottom-20 md:bottom-6 right-4 z-[70] max-w-xs w-[calc(100%-2rem)] bg-surface-container-low/95 backdrop-blur-xl border border-primary/40 rounded-2xl p-4 shadow-2xl flex flex-col gap-3"
    >
      <div className="flex items-start gap-2.5">
        <span className="material-symbols-outlined text-primary text-[22px] shrink-0">
          school
        </span>
        <div>
          <h2 className="text-sm font-bold text-on-surface">
            {locale === "kn"
              ? "ಹೊಸಬರೇ? 1-ನಿಮಿಷದ ಪ್ರವಾಸ"
              : "New here? Take a 1-minute tour"}
          </h2>
          <p className="text-xs text-on-surface-variant mt-0.5">
            {locale === "kn"
              ? "ಮಾರ್ಗ ಹುಡುಕಾಟ, ದರ ಮತ್ತು UPI ಪಾವತಿಯನ್ನು ತ್ವರಿತವಾಗಿ ನೋಡಿ."
              : "Quickly see route search, distance fares, and UPI QR tickets."}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => {
            dismissTourPrompt();
            setShowPrompt(false);
          }}
          className="min-h-[36px] px-3 rounded-lg bg-surface-container text-xs font-semibold text-on-surface-variant hover:text-on-surface"
        >
          {locale === "kn" ? "ಈಗ ಬೇಡ" : "Not now"}
        </button>
        <button
          type="button"
          onClick={() => startTour("passenger")}
          className="min-h-[36px] px-3.5 rounded-lg bg-primary-container text-on-primary-container text-xs font-bold hover:opacity-90"
        >
          {locale === "kn" ? "ಪ್ರಾರಂಭಿಸಿ" : "Start"}
        </button>
      </div>
    </aside>
  );
}
