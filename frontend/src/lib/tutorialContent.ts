import type { Locale } from "./i18n";

export interface LocalizedText {
  en: string;
  kn: string;
}

export function pickText(text: LocalizedText, locale: Locale): string {
  return locale === "kn" ? text.kn : text.en;
}

export interface TourStepDef {
  id: string;
  element: string;
  title: LocalizedText;
  description: LocalizedText;
}

export const PASSENGER_TOUR_STEPS: TourStepDef[] = [
  {
    id: "pick-stops",
    element: '[data-tour="search-inputs"]',
    title: {
      en: "1. Pick Origin & Destination",
      kn: "1. ಆರಂಭ ಮತ್ತು ಗಮ್ಯಸ್ಥಾನ ಆಯ್ಕೆಮಾಡಿ",
    },
    description: {
      en: "Choose your starting stop and destination, or type to autocomplete. Use the swap button to reverse direction.",
      kn: "ನಿಮ್ಮ ಆರಂಭಿಕ ಮತ್ತು ಗಮ್ಯಸ್ಥಾನ ನಿಲ್ದಾಣವನ್ನು ಆಯ್ಕೆಮಾಡಿ ಅಥವಾ ಟೈಪ್ ಮಾಡಿ. ದಿಕ್ಕು ಬದಲಾಯಿಸಲು ಸ್ವ್ಯಾಪ್ ಬಟನ್ ಬಳಸಿ.",
    },
  },
  {
    id: "find-routes",
    element: '[data-tour="find-routes-btn"]',
    title: {
      en: "2. Press Find Routes",
      kn: "2. ಮಾರ್ಗಗಳನ್ನು ಹುಡುಕಿ ಒತ್ತಿರಿ",
    },
    description: {
      en: "Tap Find Routes to search direct and transfer journeys across Hubli-Dharwad corridors.",
      kn: "ಹುಬ್ಬಳ್ಳಿ-ಧಾರವಾಡ ಮಾರ್ಗಗಳಲ್ಲಿ ನೇರ ಮತ್ತು ಬದಲಾವಣೆ ಪ್ರಯಾಣಗಳನ್ನು ಹುಡುಕಲು ಒತ್ತಿರಿ.",
    },
  },
  {
    id: "favorite-stop",
    element: '[data-tour="nearby-star"]',
    title: {
      en: "3. Favorite a Stop",
      kn: "3. ನೆಚ್ಚಿನ ನಿಲ್ದಾಣವನ್ನು ಉಳಿಸಿ",
    },
    description: {
      en: "Tap the star icon on any nearby stop to save it locally for one-tap access on your next visit.",
      kn: "ಮುಂದಿನ ಭೇಟಿಯಲ್ಲಿ ತಕ್ಷಣ ಬಳಸಲು ಯಾವುದೇ ನಿಲ್ದಾಣದ ನಕ್ಷತ್ರ ಐಕಾನ್ ಒತ್ತಿ ಉಳಿಸಿ.",
    },
  },
  {
    id: "map-and-live",
    element: '[data-tour="nav-map-live"]',
    title: {
      en: "4. Open 3D Map & Live Buses",
      kn: "4. 3D ನಕ್ಷೆ ಮತ್ತು ಲೈವ್ ಬಸ್ಸುಗಳನ್ನು ತೆರೆಯಿರಿ",
    },
    description: {
      en: "Explore the 3D Map or Live Fleet Radar to watch simulated buses and stop ETAs update in real time.",
      kn: "ಸಿಮ್ಯುಲೇಟೆಡ್ ಬಸ್ಸುಗಳು ಮತ್ತು ನಿಲ್ದಾಣದ ಸಮಯವನ್ನು ನೋಡಲು 3D ನಕ್ಷೆ ಅಥವಾ ಲೈವ್ ರಾಡಾರ್ ತೆರೆಯಿರಿ.",
    },
  },
  {
    id: "compare-options",
    element: '[data-tour="route-sort-pills"]',
    title: {
      en: "5. Compare Route Options",
      kn: "5. ಮಾರ್ಗ ಆಯ್ಕೆಗಳನ್ನು ಹೋಲಿಸಿ",
    },
    description: {
      en: "Sort by Fastest, Cheapest, Fewest Transfers, or Least Walking to pick the trip that suits you.",
      kn: "ನಿಮಗೆ ಸೂಕ್ತವಾದ ಪ್ರಯಾಣವನ್ನು ಆರಿಸಲು ವೇಗದ, ಅತಿ ಕಡಿಮೆ ದರ, ಕಡಿಮೆ ಬದಲಾವಣೆ ಅಥವಾ ಕಡಿಮೆ ನಡಿಗೆ ಮೂಲಕ ವಿಂಗಡಿಸಿ.",
    },
  },
  {
    id: "read-km-fare",
    element: '[data-tour="route-fare-card"]',
    title: {
      en: "6. Read Distance & Fare",
      kn: "6. ದೂರ ಮತ್ತು ದರವನ್ನು ನೋಡಿ",
    },
    description: {
      en: "Each card shows road distance (km), calculated fare (₹5/km), and an expandable Fare Breakdown.",
      kn: "ಪ್ರತಿ ಕಾರ್ಡ್ ರಸ್ತೆ ದೂರ (ಕಿ.ಮೀ), ದರ (₹5/ಕಿ.ಮೀ) ಮತ್ತು ವಿಸ್ತರಿಸಬಹುದಾದ ದರ ವಿವರಣೆಯನ್ನು ತೋರಿಸುತ್ತದೆ.",
    },
  },
  {
    id: "buy-ticket-upi",
    element: '[data-tour="buy-ticket-btn"]',
    title: {
      en: "7. Buy Ticket & Pay by UPI QR",
      kn: "7. ಟಿಕೆಟ್ ಖರೀದಿಸಿ ಮತ್ತು UPI QR ಪಾವತಿಸಿ",
    },
    description: {
      en: "Click Buy Ticket to open the Pay page, scan the dynamic or static UPI QR, and submit your 12-digit UTR.",
      kn: "ಪಾವತಿ ಪುಟ ತೆರೆಯಲು ಟಿಕೆಟ್ ಖರೀದಿಸಿ ಒತ್ತಿ, UPI QR ಸ್ಕ್ಯಾನ್ ಮಾಡಿ ಮತ್ತು 12-ಅಂಕಿಯ UTR ಸಲ್ಲಿಸಿ.",
    },
  },
  {
    id: "ticket-qr-validity",
    element: '[data-tour="pay-pass-qr"]',
    title: {
      en: "8. View Signed Ticket QR & Validity",
      kn: "8. ಸಹಿ ಮಾಡಿದ ಟಿಕೆಟ್ QR ಮತ್ತು ಮಾನ್ಯತೆ ನೋಡಿ",
    },
    description: {
      en: "Once approved, your HMAC-signed pass QR and PDF receipt appear automatically with validity time.",
      kn: "ಅನುಮೋದನೆಯ ನಂತರ ನಿಮ್ಮ ಸಹಿ ಮಾಡಿದ ಪಾಸ್ QR ಮತ್ತು PDF ರಸೀದಿ ಮಾನ್ಯತೆ ಸಮಯದೊಂದಿಗೆ ಸ್ವಯಂಚಾಲಿತವಾಗಿ ಕಾಣಿಸುತ್ತದೆ.",
    },
  },
];

export const OPERATOR_TOUR_STEPS: TourStepDef[] = [
  {
    id: "op-kpis",
    element: '[data-tour="admin-kpis"]',
    title: {
      en: "1. Fleet KPIs",
      kn: "1. ಬಸ್ ಫ್ಲೀಟ್ KPI ಗಳು",
    },
    description: {
      en: "Monitor average headway, bunching alerts, forecast model status, and active simulated vehicles.",
      kn: "ಸರಾಸರಿ ಹೆಡ್‌ವೇ, ಬಂಚಿಂಗ್ ಎಚ್ಚರಿಕೆಗಳು, ಮುನ್ಸೂಚನೆ ಮಾದರಿ ಮತ್ತು ಸಕ್ರಿಯ ಬಸ್ಸುಗಳನ್ನು ಗಮನಿಸಿ.",
    },
  },
  {
    id: "op-forecast",
    element: '[data-tour="admin-forecast"]',
    title: {
      en: "2. Demand Forecast",
      kn: "2. ಬೇಡಿಕೆ ಮುನ್ಸೂಚನೆ",
    },
    description: {
      en: "Compare actual hourly boardings vs Random Forest predictions on the held-out 10-day test window.",
      kn: "ಕೊನೆಯ 10 ದಿನಗಳ ಪರೀಕ್ಷಾ ಅವಧಿಯಲ್ಲಿ ನಿಜವಾದ ಬೋರ್ಡಿಂಗ್ ಮತ್ತು Random Forest ಮುನ್ಸೂಚನೆ ಹೋಲಿಸಿ.",
    },
  },
  {
    id: "op-optimizer",
    element: '[data-tour="admin-optimizer"]',
    title: {
      en: "3. OR-Tools Fleet Optimizer",
      kn: "3. OR-Tools ಫ್ಲೀಟ್ ಆಪ್ಟಿಮೈಜರ್",
    },
    description: {
      en: "Choose fleet size and run OR-Tools mTSP to compute balanced routes vs the Nearest-Neighbor baseline.",
      kn: "ಫ್ಲೀಟ್ ಗಾತ್ರ ಆಯ್ಕೆಮಾಡಿ ಮತ್ತು ಸಮತೋಲಿತ ಮಾರ್ಗಗಳನ್ನು ಲೆಕ್ಕಹಾಕಲು OR-Tools ಚಾಲನೆ ಮಾಡಿ.",
    },
  },
  {
    id: "op-bunching",
    element: '[data-tour="admin-bunching"]',
    title: {
      en: "4. Bunching Alerts",
      kn: "4. ಬಂಚಿಂಗ್ ಎಚ್ಚರಿಕೆಗಳು",
    },
    description: {
      en: "Routes with headways below 40% of the 10-minute target (< 4.0m) are flagged with holding advice.",
      kn: "10 ನಿಮಿಷದ ಗುರಿಯ 40% ಕ್ಕಿಂತ ಕಡಿಮೆ (< 4.0 ನಿಮಿಷ) ಹೆಡ್‌ವೇ ಇರುವ ಮಾರ್ಗಗಳನ್ನು ಇಲ್ಲಿ ತೋರಿಸಲಾಗುತ್ತದೆ.",
    },
  },
  {
    id: "op-disruption",
    element: '[data-tour="admin-disruption"]',
    title: {
      en: "5. Disruption Simulator",
      kn: "5. ಅಡಚಣೆ ಸಿಮ್ಯುಲೇಟರ್",
    },
    description: {
      en: "Inject a simulated traffic delay or bus breakdown to watch alerts update and re-optimize dispatch.",
      kn: "ಟ್ರಾಫಿಕ್ ವಿಳಂಬ ಅಥವಾ ಬಸ್ ಸ್ಥಗಿತವನ್ನು ಸಿಮ್ಯುಲೇಟ್ ಮಾಡಿ ಮತ್ತು ಎಚ್ಚರಿಕೆಗಳನ್ನು ಪರೀಕ್ಷಿಸಿ.",
    },
  },
  {
    id: "op-payments",
    element: '[data-tour="admin-payments"]',
    title: {
      en: "6. Pending Payments Approval",
      kn: "6. ಬಾಕಿ ಪಾವತಿಗಳ ಅನುಮೋದನೆ",
    },
    description: {
      en: "Verify submitted 12-digit UTRs and click Approve to issue the passenger's signed ticket QR.",
      kn: "ಸಲ್ಲಿಸಿದ 12-ಅಂಕಿಯ UTR ಪರಿಶೀಲಿಸಿ ಮತ್ತು ಪ್ರಯಾಣಿಕರಿಗೆ ಸಹಿ ಮಾಡಿದ ಟಿಕೆಟ್ QR ನೀಡಲು ಅನುಮೋದಿಸಿ.",
    },
  },
  {
    id: "op-validator",
    element: '[data-tour="admin-validator"]',
    title: {
      en: "7. Ticket QR Validator",
      kn: "7. ಟಿಕೆಟ್ QR ಪರಿಶೀಲಕ",
    },
    description: {
      en: "Paste a passenger's signed QR payload to verify its HMAC signature, itinerary, km, and fare.",
      kn: "HMAC ಸಹಿ, ಮಾರ್ಗ, ದೂರ ಮತ್ತು ದರವನ್ನು ಪರಿಶೀಲಿಸಲು ಪ್ರಯಾಣಿಕರ QR ಪೇಲೋಡ್ ಅಂಟಿಸಿ.",
    },
  },
];

export interface GuideSection {
  id: string;
  stepNum: number;
  estTime: LocalizedText;
  title: LocalizedText;
  summary: LocalizedText;
  steps: LocalizedText[];
  calloutType: "tip" | "note" | "warning";
  callout: LocalizedText;
  tryHref: string;
  mediaBase: string;
}

export const GUIDE_SECTIONS: GuideSection[] = [
  {
    id: "find-route",
    stepNum: 1,
    estTime: { en: "1 min", kn: "1 ನಿಮಿಷ" },
    title: { en: "Find a Route", kn: "ಮಾರ್ಗವನ್ನು ಹುಡುಕಿ" },
    summary: {
      en: "Search direct or transfer routes between any of the 15 Hubli-Dharwad stops.",
      kn: "ಹುಬ್ಬಳ್ಳಿ-ಧಾರವಾಡದ 15 ನಿಲ್ದಾಣಗಳ ನಡುವೆ ನೇರ ಅಥವಾ ಬದಲಾವಣೆ ಮಾರ್ಗಗಳನ್ನು ಹುಡುಕಿ.",
    },
    steps: [
      {
        en: "Open the Search page, pick your Origin and Destination (or type in the autocomplete box).",
        kn: "ಹುಡುಕಾಟ ಪುಟ ತೆರೆಯಿರಿ, ನಿಮ್ಮ ಆರಂಭ ಮತ್ತು ಗಮ್ಯಸ್ಥಾನ ಆಯ್ಕೆಮಾಡಿ (ಅಥವಾ ಟೈಪ್ ಮಾಡಿ).",
      },
      {
        en: "Click Find Routes to compare Fastest, Cheapest, Fewest Transfers, and Least Walking.",
        kn: "ವೇಗದ, ಅತಿ ಕಡಿಮೆ ದರ ಮತ್ತು ಕಡಿಮೆ ಬದಲಾವಣೆ ಆಯ್ಕೆಗಳನ್ನು ಹೋಲಿಸಲು ಮಾರ್ಗಗಳನ್ನು ಹುಡುಕಿ ಒತ್ತಿರಿ.",
      },
    ],
    calloutType: "tip",
    callout: {
      en: "Tip: You can also tap any stop on the 3D map to set Origin or Destination.",
      kn: "ಸಲಹೆ: ಆರಂಭ ಅಥವಾ ಗಮ್ಯಸ್ಥಾನ ಹೊಂದಿಸಲು ನೀವು 3D ನಕ್ಷೆಯಲ್ಲಿನ ನಿಲ್ದಾಣವನ್ನು ಟ್ಯಾಪ್ ಮಾಡಬಹುದು.",
    },
    tryHref: "/",
    mediaBase: "/tutorial/find-route",
  },
  {
    id: "understand-fare",
    stepNum: 2,
    estTime: { en: "1 min", kn: "1 ನಿಮಿಷ" },
    title: { en: "Understand the Fare", kn: "ದರವನ್ನು ಅರ್ಥಮಾಡಿಕೊಳ್ಳಿ" },
    summary: {
      en: "Fares use road-snapped route distance × ₹5/km (minimum ₹5, rounded to nearest ₹1).",
      kn: "ದರಗಳು ರಸ್ತೆ ದೂರ × ₹5/ಕಿ.ಮೀ ಆಧಾರದ ಮೇಲೆ ಲೆಕ್ಕಹಾಕಲ್ಪಡುತ್ತವೆ (ಕನಿಷ್ಠ ₹5).",
    },
    steps: [
      {
        en: "Select Passenger Category (General, Student 50% off, Senior 25% off, Differently-abled 50% off) and passenger count.",
        kn: "ಪ್ರಯಾಣಿಕರ ವರ್ಗ (ಸಾಮಾನ್ಯ, ವಿದ್ಯಾರ್ಥಿ 50%, ಹಿರಿಯ 25%, ವಿಶೇಷ ಚೇತನರು 50%) ಮತ್ತು ಸಂಖ್ಯೆಯನ್ನು ಆಯ್ಕೆಮಾಡಿ.",
      },
      {
        en: "Expand Fare Breakdown on any card to inspect per-leg distance, rounding, and concession.",
        kn: "ಪ್ರತಿ ಲೆಗ್ ದೂರ ಮತ್ತು ರಿಯಾಯಿತಿ ನೋಡಲು ದರ ವಿವರಣೆಯನ್ನು ವಿಸ್ತರಿಸಿ.",
      },
    ],
    calloutType: "note",
    callout: {
      en: "Note: Category concessions are illustrative demo rules configured on the backend.",
      kn: "ಗಮನಿಸಿ: ವರ್ಗ ರಿಯಾಯಿತಿಗಳು ಡೆಮೊ ನಿಯಮಗಳಾಗಿವೆ.",
    },
    tryHref: "/routes?from=1&to=10",
    mediaBase: "/tutorial/understand-fare",
  },
  {
    id: "track-live",
    stepNum: 3,
    estTime: { en: "1 min", kn: "1 ನಿಮಿಷ" },
    title: { en: "Track a Bus Live (Simulated)", kn: "ಬಸ್ಸನ್ನು ಲೈವ್ ಟ್ರ್ಯಾಕ್ ಮಾಡಿ (ಸಿಮ್ಯುಲೇಟೆಡ್)" },
    summary: {
      en: "Watch simulated buses move along road corridors with live stop ETAs and bunching tags.",
      kn: "ಸಿಮ್ಯುಲೇಟೆಡ್ ಬಸ್ಸುಗಳು ಚಲಿಸುವುದನ್ನು ಮತ್ತು ನಿಲ್ದಾಣದ ಸಮಯವನ್ನು ನೇರವಾಗಿ ನೋಡಿ.",
    },
    steps: [
      {
        en: "Open Live Fleet Radar or 3D Map from the top navigation.",
        kn: "ಮೇಲಿನ ನ್ಯಾವಿಗೇಷನ್‌ನಿಂದ ಲೈವ್ ರಾಡಾರ್ ಅಥವಾ 3D ನಕ್ಷೆ ತೆರೆಯಿರಿ.",
      },
      {
        en: "Select any stop to see the next arriving bus per route with ±confidence and crowding.",
        kn: "ಪ್ರತಿ ಮಾರ್ಗದ ಮುಂದಿನ ಬಸ್ ಸಮಯ ಮತ್ತು ಜನಸಂದಣಿ ನೋಡಲು ನಿಲ್ದಾಣ ಆಯ್ಕೆಮಾಡಿ.",
      },
    ],
    calloutType: "note",
    callout: {
      en: "Note: Vehicle positions and ETAs come from the in-process physics simulator, not real GPS.",
      kn: "ಗಮನಿಸಿ: ಬಸ್ ಸ್ಥಾನಗಳು ಸಿಮ್ಯುಲೇಟೆಡ್ ಡೇಟಾವನ್ನು ಬಳಸುತ್ತವೆ, ನಿಜವಾದ GPS ಅಲ್ಲ.",
    },
    tryHref: "/live",
    mediaBase: "/tutorial/track-live",
  },
  {
    id: "save-favorites",
    stepNum: 4,
    estTime: { en: "30 sec", kn: "30 ಸೆಕೆಂಡ್" },
    title: { en: "Save Favorite Stops & Routes", kn: "ನೆಚ್ಚಿನ ನಿಲ್ದಾಣ ಮತ್ತು ಮಾರ್ಗಗಳನ್ನು ಉಳಿಸಿ" },
    summary: {
      en: "Bookmark your daily stops and routes locally in your browser.",
      kn: "ನಿಮ್ಮ ದೈನಂದಿನ ನಿಲ್ದಾಣಗಳು ಮತ್ತು ಮಾರ್ಗಗಳನ್ನು ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಉಳಿಸಿ.",
    },
    steps: [
      {
        en: "Tap the star icon on any Nearby Stop card, or the heart icon on a route in Routes.",
        kn: "ಹತ್ತಿರದ ನಿಲ್ದಾಣದ ನಕ್ಷತ್ರ ಐಕಾನ್ ಅಥವಾ ಮಾರ್ಗದ ಹೃದಯ ಐಕಾನ್ ಒತ್ತಿರಿ.",
      },
      {
        en: "Saved stops and routes appear on the Search page for instant one-tap selection.",
        kn: "ಉಳಿಸಿದ ನಿಲ್ದಾಣಗಳು ಮತ್ತು ಮಾರ್ಗಗಳು ಹುಡುಕಾಟ ಪುಟದಲ್ಲಿ ತಕ್ಷಣ ಕಾಣಿಸುತ್ತವೆ.",
      },
    ],
    calloutType: "tip",
    callout: {
      en: "Tip: Favorites are stored in localStorage—no account or login needed.",
      kn: "ಸಲಹೆ: ನೆಚ್ಚಿನವುಗಳು localStorage ನಲ್ಲಿ ಉಳಿಸಲ್ಪಡುತ್ತವೆ—ಲಾಗಿನ್ ಅಗತ್ಯವಿಲ್ಲ.",
    },
    tryHref: "/",
    mediaBase: "/tutorial/save-favorites",
  },
  {
    id: "buy-ticket",
    stepNum: 5,
    estTime: { en: "2 min", kn: "2 ನಿಮಿಷ" },
    title: { en: "Buy a Ticket or Pass via UPI QR", kn: "UPI QR ಮೂಲಕ ಟಿಕೆಟ್ ಅಥವಾ ಪಾಸ್ ಖರೀದಿಸಿ" },
    summary: {
      en: "Pay using your own UPI app (dynamic or static QR) and submit the 12-digit UTR.",
      kn: "ನಿಮ್ಮ UPI ಆ್ಯಪ್ ಮೂಲಕ ಪಾವತಿಸಿ ಮತ್ತು 12-ಅಂಕಿಯ UTR ಸಲ್ಲಿಸಿ.",
    },
    steps: [
      {
        en: "Click Buy ticket — Pay ₹X on a route card (or open Smart Fare & Pass for Day Pass / ₹1 Test).",
        kn: "ಮಾರ್ಗ ಕಾರ್ಡ್‌ನಲ್ಲಿ ಟಿಕೆಟ್ ಖರೀದಿಸಿ ಒತ್ತಿ (ಅಥವಾ ದಿನದ ಪಾಸ್ / ₹1 ಪರೀಕ್ಷೆಗೆ ಸ್ಮಾರ್ಟ್ ಟಿಕೆಟ್ ತೆರೆಯಿರಿ).",
      },
      {
        en: "Scan the Dynamic QR (or Static fallback QR), complete payment, enter the 12-digit UTR, and tap I have paid.",
        kn: "QR ಸ್ಕ್ಯಾನ್ ಮಾಡಿ, ಪಾವತಿಸಿ, 12-ಅಂಕಿಯ UTR ನಮೂದಿಸಿ ಮತ್ತು ನಾನು ಪಾವತಿಸಿದ್ದೇನೆ ಒತ್ತಿರಿ.",
      },
    ],
    calloutType: "warning",
    callout: {
      en: "Warning: Orders expire in 10 minutes. In Demo Charge mode, only ₹1 is charged instead of the full fare.",
      kn: "ಎಚ್ಚರಿಕೆ: ಆರ್ಡರ್‌ಗಳು 10 ನಿಮಿಷಗಳಲ್ಲಿ ಮುಕ್ತಾಯಗೊಳ್ಳುತ್ತವೆ. ಡೆಮೊ ಶುಲ್ಕ ಮೋಡ್‌ನಲ್ಲಿ ₹1 ಮಾತ್ರ ಶುಲ್ಕ ವಿಧಿಸಲಾಗುತ್ತದೆ.",
    },
    tryHref: "/pay",
    mediaBase: "/tutorial/buy-ticket",
  },
  {
    id: "use-pass",
    stepNum: 6,
    estTime: { en: "30 sec", kn: "30 ಸೆಕೆಂಡ್" },
    title: { en: "Use Your Signed Ticket QR", kn: "ನಿಮ್ಮ ಸಹಿ ಮಾಡಿದ ಟಿಕೆಟ್ QR ಬಳಸಿ" },
    summary: {
      en: "The Pay page polls every 3 seconds and displays your PDF receipt and HMAC-signed pass QR upon approval.",
      kn: "ಪಾವತಿ ಪುಟವು ಪ್ರತಿ 3 ಸೆಕೆಂಡಿಗೆ ಪರಿಶೀಲಿಸುತ್ತದೆ ಮತ್ತು ಅನುಮೋದನೆಯ ನಂತರ PDF ರಸೀದಿ ಮತ್ತು ಸಹಿ ಮಾಡಿದ ಪಾಸ್ QR ತೋರಿಸುತ್ತದೆ.",
    },
    steps: [
      {
        en: "Wait on the Pay page until the operator approves your UTR (auto-updates every 3s).",
        kn: "ನಿರ್ವಾಹಕರು ನಿಮ್ಮ UTR ಅನುಮೋದಿಸುವವರೆಗೆ ಪಾವತಿ ಪುಟದಲ್ಲಿ ಕಾಯಿರಿ.",
      },
      {
        en: "Download your PDF receipt and show the signed pass QR for verification.",
        kn: "ನಿಮ್ಮ PDF ರಸೀದಿ ಡೌನ್‌ಲೋಡ್ ಮಾಡಿ ಮತ್ತು ಪರಿಶೀಲನೆಗಾಗಿ ಸಹಿ ಮಾಡಿದ ಪಾಸ್ QR ತೋರಿಸಿ.",
      },
    ],
    calloutType: "tip",
    callout: {
      en: "Tip: If rejected, check the reason shown and retry with the correct 12-digit UTR.",
      kn: "ಸಲಹೆ: ತಿರಸ್ಕೃತವಾದರೆ, ತೋರಿಸಿದ ಕಾರಣವನ್ನು ನೋಡಿ ಸರಿಯಾದ 12-ಅಂಕಿಯ UTR ನೊಂದಿಗೆ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
    },
    tryHref: "/pay",
    mediaBase: "/tutorial/use-pass",
  },
  {
    id: "operator-guide",
    stepNum: 7,
    estTime: { en: "3 min", kn: "3 ನಿಮಿಷ" },
    title: { en: "Operator Guide (Admin Dashboard)", kn: "ನಿರ್ವಾಹಕ ಮಾರ್ಗದರ್ಶಿ (Admin)" },
    summary: {
      en: "Approve UPI payments, validate ticket QRs, run OR-Tools dispatch, and simulate disruptions.",
      kn: "UPI ಪಾವತಿಗಳನ್ನು ಅನುಮೋದಿಸಿ, ಟಿಕೆಟ್ QR ಪರಿಶೀಲಿಸಿ, OR-Tools ಚಾಲನೆ ಮಾಡಿ ಮತ್ತು ಅಡಚಣೆ ಸಿಮ್ಯುಲೇಟ್ ಮಾಡಿ.",
    },
    steps: [
      {
        en: "Sign in at /admin with your server-configured X-Admin-Key.",
        kn: "/admin ನಲ್ಲಿ ನಿಮ್ಮ ಸರ್ವರ್ X-Admin-Key ನೊಂದಿಗೆ ಸೈನ್ ಇನ್ ಮಾಡಿ.",
      },
      {
        en: "Review Pending Verification orders (Approve/Reject), paste ticket QRs in the Validator, or run OR-Tools and Simulate Disruption.",
        kn: "ಬಾಕಿ ಪಾವತಿಗಳನ್ನು ಅನುಮೋದಿಸಿ, ಟಿಕೆಟ್ QR ಪರಿಶೀಲಿಸಿ ಅಥವಾ OR-Tools ಮತ್ತು ಅಡಚಣೆ ಸಿಮ್ಯುಲೇಟರ್ ಬಳಸಿ.",
      },
    ],
    calloutType: "warning",
    callout: {
      en: "Security: Never share or commit your ADMIN_API_KEY in frontend code or screenshots.",
      kn: "ಭದ್ರತೆ: ನಿಮ್ಮ ADMIN_API_KEY ಅನ್ನು ಎಂದಿಗೂ ಮುಂಭಾಗದ ಕೋಡ್ ಅಥವಾ ಸ್ಕ್ರೀನ್‌ಶಾಟ್‌ಗಳಲ್ಲಿ ಹಂಚಿಕೊಳ್ಳಬೇಡಿ.",
    },
    tryHref: "/admin",
    mediaBase: "/tutorial/operator-guide",
  },
];

export interface FaqItem {
  id: string;
  question: LocalizedText;
  answer: LocalizedText;
}

export const FAQ_ITEMS: FaqItem[] = [
  {
    id: "real-data",
    question: {
      en: "Is this real transit data?",
      kn: "ಇದು ನಿಜವಾದ ಸಾರಿಗೆ ಡೇಟಾವೇ?",
    },
    answer: {
      en: "No. Stops and road polylines reflect Hubli-Dharwad corridors, while boardings, bus positions, and ETAs are synthetic and simulated for this college demo.",
      kn: "ಇಲ್ಲ. ನಿಲ್ದಾಣಗಳು ಹುಬ್ಬಳ್ಳಿ-ಧಾರವಾಡದವುಗಳಾಗಿವೆ, ಆದರೆ ಬಸ್ ಸ್ಥಾನಗಳು, ಬೇಡಿಕೆ ಮತ್ತು ಸಮಯಗಳು ಕಾಲೇಜು ಡೆಮೊಗಾಗಿ ಸಿಮ್ಯುಲೇಟೆಡ್ ಆಗಿವೆ.",
    },
  },
  {
    id: "real-payment",
    question: {
      en: "Is the UPI payment real?",
      kn: "UPI ಪಾವತಿ ನಿಜವಾದುದೇ?",
    },
    answer: {
      en: "In Demo mode it simulates QR flows. In upi_qr mode it generates a real UPI payment link to the project owner's UPI ID (default ₹1 in Demo Charge mode) with manual operator approval.",
      kn: "ಡೆಮೊ ಮೋಡ್‌ನಲ್ಲಿ ಇದು ಸಿಮ್ಯುಲೇಟ್ ಆಗಿದೆ. upi_qr ಮೋಡ್‌ನಲ್ಲಿ ಮಾಲೀಕರ UPI ಐಡಿಗೆ ನಿಜವಾದ UPI ಲಿಂಕ್ ರಚಿಸುತ್ತದೆ (ಡೆಮೊ ಶುಲ್ಕದಲ್ಲಿ ₹1).",
    },
  },
  {
    id: "pending-payment",
    question: {
      en: "What if my payment is stuck in Pending Verification?",
      kn: "ನನ್ನ ಪಾವತಿ ಪರಿಶೀಲನೆಯಲ್ಲಿ ಬಾಕಿ ಇದ್ದರೆ ಏನು ಮಾಡಬೇಕು?",
    },
    answer: {
      en: "Keep the Pay page open—it checks automatically every 3 seconds. An operator must click Approve in /admin after checking the 12-digit UTR.",
      kn: "ಪಾವತಿ ಪುಟವನ್ನು ತೆರೆದಿಡಿ—ಅದು ಪ್ರತಿ 3 ಸೆಕೆಂಡಿಗೆ ಪರಿಶೀಲಿಸುತ್ತದೆ. ನಿರ್ವಾಹಕರು /admin ನಲ್ಲಿ UTR ಅನುಮೋದಿಸಬೇಕು.",
    },
  },
  {
    id: "where-passes",
    question: {
      en: "Where are my passes and favorites saved?",
      kn: "ನನ್ನ ಪಾಸ್‌ಗಳು ಮತ್ತು ನೆಚ್ಚಿನವುಗಳು ಎಲ್ಲಿ ಉಳಿಸಲ್ಪಡುತ್ತವೆ?",
    },
    answer: {
      en: "Orders and signed passes are stored in the backend database (sessionStorage remembers your active order code). Favorites are saved in your browser's localStorage.",
      kn: "ಆರ್ಡರ್‌ಗಳು ಮತ್ತು ಸಹಿ ಮಾಡಿದ ಪಾಸ್‌ಗಳು ಬ್ಯಾಕೆಂಡ್ ಡೇಟಾಬೇಸ್‌ನಲ್ಲಿ ಉಳಿಸಲ್ಪಡುತ್ತವೆ. ನೆಚ್ಚಿನ ನಿಲ್ದಾಣಗಳು ಬ್ರೌಸರ್ localStorage ನಲ್ಲಿರುತ್ತವೆ.",
    },
  },
];

export const HELP_TOPICS: Record<
  string,
  { title: LocalizedText; body: LocalizedText; section: string }
> = {
  fareBreakdown: {
    title: { en: "How Fare Is Calculated", kn: "ದರವನ್ನು ಹೇಗೆ ಲೆಕ್ಕಹಾಕಲಾಗುತ್ತದೆ" },
    body: {
      en: "Road distance along the route × ₹5/km, minimum ₹5, rounded to nearest ₹1, then category concession and passenger count.",
      kn: "ಮಾರ್ಗದ ರಸ್ತೆ ದೂರ × ₹5/ಕಿ.ಮೀ, ಕನಿಷ್ಠ ₹5, ಹತ್ತಿರದ ₹1 ಕ್ಕೆ ಪೂರ್ಣಾಂಕ ಮತ್ತು ವರ್ಗ ರಿಯಾಯಿತಿ.",
    },
    section: "understand-fare",
  },
  paymentStatus: {
    title: { en: "UPI Payment Verification", kn: "UPI ಪಾವತಿ ಪರಿಶೀಲನೆ" },
    body: {
      en: "After paying via UPI QR and submitting your 12-digit UTR, the operator verifies and approves it in /admin. Your pass appears automatically.",
      kn: "UPI QR ಪಾವತಿಸಿ 12-ಅಂಕಿಯ UTR ಸಲ್ಲಿಸಿದ ನಂತರ, ನಿರ್ವಾಹಕರು /admin ನಲ್ಲಿ ಅನುಮೋದಿಸುತ್ತಾರೆ.",
    },
    section: "buy-ticket",
  },
  demandForecast: {
    title: { en: "Random Forest Demand Forecast", kn: "Random Forest ಬೇಡಿಕೆ ಮುನ್ಸೂಚನೆ" },
    body: {
      en: "Trained chronologically on the first 50 days and evaluated on the held-out last 10 days using stop, hour, weekday, and 7-day lag features.",
      kn: "ಮೊದಲ 50 ದಿನಗಳ ಡೇಟಾದಲ್ಲಿ ತರಬೇತಿ ನೀಡಿ ಕೊನೆಯ 10 ದಿನಗಳ ಮೇಲೆ ಪರೀಕ್ಷಿಸಲಾಗಿದೆ.",
    },
    section: "operator-guide",
  },
  optimizer: {
    title: { en: "OR-Tools Fleet Optimizer", kn: "OR-Tools ಫ್ಲೀಟ್ ಆಪ್ಟಿಮೈಜರ್" },
    body: {
      en: "Solves a balanced multi-vehicle routing problem across all stops and compares total km against a fair Nearest-Neighbor baseline.",
      kn: "ಎಲ್ಲಾ ನಿಲ್ದಾಣಗಳಲ್ಲಿ ಸಮತೋಲಿತ ಮಾರ್ಗಗಳನ್ನು ಲೆಕ್ಕಹಾಕಿ Nearest-Neighbor ಬೇಸ್‌ಲೈನ್‌ನೊಂದಿಗೆ ಹೋಲಿಸುತ್ತದೆ.",
    },
    section: "operator-guide",
  },
  bunchingAlerts: {
    title: { en: "Bus Bunching Rule", kn: "ಬಸ್ ಬಂಚಿಂಗ್ ನಿಯಮ" },
    body: {
      en: "Triggered whenever a route's trip headway drops below 40% of the scheduled 10-minute target (< 4.0 min).",
      kn: "ಯಾವುದೇ ಮಾರ್ಗದ ಹೆಡ್‌ವೇ 10 ನಿಮಿಷದ ಗುರಿಯ 40% ಕ್ಕಿಂತ ಕಡಿಮೆಯಾದಾಗ (< 4.0 ನಿಮಿಷ) ಎಚ್ಚರಿಕೆ ನೀಡಲಾಗುತ್ತದೆ.",
    },
    section: "operator-guide",
  },
  holdingStrategy: {
    title: { en: "Stop Holding Strategy", kn: "ನಿಲ್ದಾಣ ಹೋಲ್ಡಿಂಗ್ ತಂತ್ರ" },
    body: {
      en: "Holds a trailing bus briefly at a stop when it gets too close to the bus ahead, reducing headway variance across 5 simulated seeds.",
      kn: "ಮುಂದಿನ ಬಸ್ಸಿಗೆ ತುಂಬಾ ಹತ್ತಿರವಾದಾಗ ಹಿಂದಿನ ಬಸ್ಸನ್ನು ಸ್ವಲ್ಪ ಹೊತ್ತು ನಿಲ್ಲಿಸಿ ಸಮಯದ ಅಂತರವನ್ನು ಸಮತೋಲನಗೊಳಿಸುತ್ತದೆ.",
    },
    section: "operator-guide",
  },
};

export const PAY_PROGRESS_LABELS = {
  steps: [
    { en: "1. Choose", kn: "1. ಆಯ್ಕೆ" },
    { en: "2. Pay by UPI QR", kn: "2. UPI QR ಪಾವತಿ" },
    { en: "3. Wait for approval", kn: "3. ಅನುಮೋದನೆಗೆ ಕಾಯಿರಿ" },
  ],
  whatNext: {
    CREATED: {
      en: "What happens next: Scan the UPI QR, pay the exact amount, and enter your 12-digit UTR below.",
      kn: "ಮುಂದೇನಾಗುತ್ತದೆ: UPI QR ಸ್ಕ್ಯಾನ್ ಮಾಡಿ, ಪಾವತಿಸಿ ಮತ್ತು ಕೆಳಗೆ 12-ಅಂಕಿಯ UTR ನಮೂದಿಸಿ.",
    },
    PENDING_VERIFICATION: {
      en: "What happens next: Stay on this page—the operator is verifying your UTR and your pass will appear automatically.",
      kn: "ಮುಂದೇನಾಗುತ್ತದೆ: ಈ ಪುಟದಲ್ಲಿಯೇ ಇರಿ—ನಿರ್ವಾಹಕರು ನಿಮ್ಮ UTR ಪರಿಶೀಲಿಸುತ್ತಿದ್ದಾರೆ ಮತ್ತು ಪಾಸ್ ಸ್ವಯಂಚಾಲಿತವಾಗಿ ಕಾಣಿಸುತ್ತದೆ.",
    },
    PAID: {
      en: "Approved! Download your PDF receipt and present your signed pass QR when boarding.",
      kn: "ಅನುಮೋದಿಸಲಾಗಿದೆ! ನಿಮ್ಮ PDF ರಸೀದಿ ಡೌನ್‌ಲೋಡ್ ಮಾಡಿ ಮತ್ತು ಬಸ್ ಹತ್ತುವಾಗ ಸಹಿ ಮಾಡಿದ ಪಾಸ್ QR ತೋರಿಸಿ.",
    },
    REJECTED: {
      en: "What happens next: Check the rejection reason above and submit a corrected 12-digit UTR.",
      kn: "ಮುಂದೇನಾಗುತ್ತದೆ: ಮೇಲಿನ ತಿರಸ್ಕರಣೆಯ ಕಾರಣವನ್ನು ಪರಿಶೀಲಿಸಿ ಸರಿಯಾದ 12-ಅಂಕಿಯ UTR ಸಲ್ಲಿಸಿ.",
    },
    EXPIRED: {
      en: "What happens next: This 10-minute order expired. Click Create New Order to start a fresh payment.",
      kn: "ಮುಂದೇನಾಗುತ್ತದೆ: ಈ 10-ನಿಮಿಷದ ಆರ್ಡರ್ ಮುಕ್ತಾಯಗೊಂಡಿದೆ. ಹೊಸ ಪಾವತಿಗಾಗಿ ಹೊಸ ಆರ್ಡರ್ ರಚಿಸಿ ಒತ್ತಿರಿ.",
    },
  },
};
