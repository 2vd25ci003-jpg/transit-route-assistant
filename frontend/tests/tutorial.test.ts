import { describe, expect, it, vi, beforeEach } from "vitest";
import {
  clearTourDone,
  dismissTourPrompt,
  filterPresentSteps,
  isTourDone,
  isTourPromptDismissed,
  markTourDone,
  TOUR_DONE_OPERATOR_KEY,
  TOUR_DONE_PASSENGER_KEY,
} from "../src/lib/tourSteps";
import {
  FAQ_ITEMS,
  GUIDE_SECTIONS,
  HELP_TOPICS,
  OPERATOR_TOUR_STEPS,
  PASSENGER_TOUR_STEPS,
  PAY_PROGRESS_LABELS,
  pickText,
} from "../src/lib/tutorialContent";

describe("Guided tour step filtering & localStorage persistence", () => {
  const store: Record<string, string> = {};

  beforeEach(() => {
    for (const k of Object.keys(store)) delete store[k];
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (k: string) => store[k] ?? null,
        setItem: (k: string, v: string) => {
          store[k] = v;
        },
        removeItem: (k: string) => {
          delete store[k];
        },
      },
    });
  });

  it("skips steps whose target elements are missing without throwing", () => {
    const present = filterPresentSteps(
      PASSENGER_TOUR_STEPS,
      (sel) => sel === '[data-tour="search-inputs"]' || sel === '[data-tour="find-routes-btn"]'
    );
    expect(present.map((s) => s.id)).toEqual(["pick-stops", "find-routes"]);
  });

  it("persists passenger and operator tour completion independently in localStorage", () => {
    expect(isTourDone(TOUR_DONE_PASSENGER_KEY)).toBe(false);
    expect(isTourDone(TOUR_DONE_OPERATOR_KEY)).toBe(false);

    markTourDone(TOUR_DONE_PASSENGER_KEY);
    expect(isTourDone(TOUR_DONE_PASSENGER_KEY)).toBe(true);
    expect(isTourDone(TOUR_DONE_OPERATOR_KEY)).toBe(false);

    clearTourDone(TOUR_DONE_PASSENGER_KEY);
    expect(isTourDone(TOUR_DONE_PASSENGER_KEY)).toBe(false);

    expect(isTourPromptDismissed()).toBe(false);
    dismissTourPrompt();
    expect(isTourPromptDismissed()).toBe(true);
  });
});

describe("Bilingual (English & Kannada) tutorial content & How to Use links", () => {
  it("provides non-empty English and Kannada text for all tour steps, sections, FAQs, and help topics", () => {
    for (const step of [...PASSENGER_TOUR_STEPS, ...OPERATOR_TOUR_STEPS]) {
      expect(pickText(step.title, "en").length).toBeGreaterThan(0);
      expect(pickText(step.title, "kn").length).toBeGreaterThan(0);
      expect(pickText(step.description, "en").length).toBeGreaterThan(0);
      expect(pickText(step.description, "kn").length).toBeGreaterThan(0);
    }

    for (const sec of GUIDE_SECTIONS) {
      expect(pickText(sec.title, "en").length).toBeGreaterThan(0);
      expect(pickText(sec.title, "kn").length).toBeGreaterThan(0);
      expect(sec.tryHref.startsWith("/")).toBe(true);
      expect(sec.mediaBase.startsWith("/tutorial/")).toBe(true);
      expect(sec.steps.length).toBeGreaterThanOrEqual(2);
    }

    for (const faq of FAQ_ITEMS) {
      expect(pickText(faq.question, "en").length).toBeGreaterThan(0);
      expect(pickText(faq.question, "kn").length).toBeGreaterThan(0);
      expect(pickText(faq.answer, "en").length).toBeGreaterThan(0);
      expect(pickText(faq.answer, "kn").length).toBeGreaterThan(0);
    }

    for (const topic of Object.values(HELP_TOPICS)) {
      expect(pickText(topic.title, "en").length).toBeGreaterThan(0);
      expect(pickText(topic.title, "kn").length).toBeGreaterThan(0);
      expect(pickText(topic.body, "en").length).toBeGreaterThan(0);
      expect(pickText(topic.body, "kn").length).toBeGreaterThan(0);
    }

    expect(PAY_PROGRESS_LABELS.steps).toHaveLength(3);
  });
});
