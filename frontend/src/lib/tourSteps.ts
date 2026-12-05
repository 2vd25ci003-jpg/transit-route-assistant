/**
 * Tour step filtering and localStorage persistence helpers (tested by Vitest).
 */

import type { TourStepDef } from "./tutorialContent";

export const TOUR_DONE_PASSENGER_KEY = "transit_tour_passenger_done";
export const TOUR_DONE_OPERATOR_KEY = "transit_tour_operator_done";
export const TOUR_PROMPT_DISMISSED_KEY = "transit_tour_prompt_dismissed";

export function isTourDone(key: string): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(key) === "1";
}

export function markTourDone(key: string): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(key, "1");
}

export function clearTourDone(key: string): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(key);
}

export function isTourPromptDismissed(): boolean {
  if (typeof window === "undefined") return true;
  return window.localStorage.getItem(TOUR_PROMPT_DISMISSED_KEY) === "1";
}

export function dismissTourPrompt(): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(TOUR_PROMPT_DISMISSED_KEY, "1");
}

/**
 * Filter tour steps to only those whose target selector currently exists in the DOM.
 * Ensures the tour never throws or blocks when a target element is absent.
 */
export function filterPresentSteps(
  steps: TourStepDef[],
  existsFn: (selector: string) => boolean = (sel) =>
    typeof document !== "undefined" && document.querySelector(sel) !== null
): TourStepDef[] {
  return steps.filter((step) => existsFn(step.element));
}

export function dispatchStartTour(mode: "passenger" | "operator"): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent("transit:start-tour", { detail: { mode } })
  );
}
