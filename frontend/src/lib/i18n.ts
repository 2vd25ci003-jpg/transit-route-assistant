"use client";

import React, { createContext, useContext, useEffect, useState } from "react";

export type Locale = "en" | "kn";

export const DICTIONARY = {
  en: {
    appTitle: "Transit Search",
    liveDispatch: "Simulated Dispatch Active",
    findRoutes: "Find Routes",
    originPlaceholder: "Select origin stop...",
    destPlaceholder: "Select destination stop...",
    nearbyStops: "Nearby Stops",
    savedStops: "Saved Stops",
    favoriteRoutes: "Favorite Routes",
    serviceAlerts: "Service Alerts",
    allNormal: "All corridors running normally (Simulated)",
    bunchingAdvisory: "Minor bunching detected on trunk corridor (Simulated)",
    activeVehicles: "Active Vehicles",
    crowding: "Crowding",
    crowdLow: "Low",
    crowdMedium: "Medium",
    crowdHigh: "High",
    searchNav: "Search",
    routesNav: "Routes",
    mapNav: "3D Map",
    liveNav: "Live",
    adminNav: "Admin",
    howItWorks: "How It Works",
    liveFleetRadar: "Simulated Fleet Radar",
    operatorOps: "Operator Ops",
    minWalk: "min walk",
    away: "away",
    noApproaching: "No active buses approaching right now.",
    retry: "Retry",
    bunched: "Bunched",
    loading: "Loading transit data...",
    comingSoon: "Coming soon",
    cityLabel: "Hubli-Dharwad",
    minUnit: "min",
    kmUnit: "km",
    noStopsNearby: "No stops within 1.5 km.",
    nearestStop: "Nearest stop",
    tapMapHint: "Tap any stop on the map to set:",
    originLabel: "Origin",
    destLabel: "Destination",
    mapExplorerTitle: "3D Transit Explorer",
    mapExplorerSub: "Select any stop to smoothly fly the 3D camera",
    filterStopsPlaceholder: "Filter stops to fly-to...",
    simulatedBuses: "simulated buses",
    liveStopEta: "Simulated Stop ETA",
    noActiveVehicles: "No active vehicles right now.",
    syncLabel: "Simulated • 4s sync",
    smartFarePass: "Smart Fare & Pass",
    payDemoBanner: "Payments in demo mode (set MERCHANT_UPI_ID & PAYMENT_MODE=upi_qr for real UPI)",
    payRealBanner: "Real payment to",
    demoProjectSuffix: "Demo project.",
    selectFareItem: "Select Fare or Pass",
    singleRide: "Single Ride Ticket",
    dayPass: "Day Pass (24h)",
    testAmountOne: "Test amount: Rs 1",
    createOrder: "Generate UPI QR",
    orderIdLabel: "Order ID",
    expiresIn: "Expires in",
    dynamicQrTab: "Dynamic QR",
    staticQrTab: "Can't scan? Use the static QR",
    payWithUpiApp: "Pay with UPI app",
    staticQrInstructions: "Scan the fallback QR below, enter the exact amount, and put the Order ID in the payment note:",
    staticQrMissing: "No static QR uploaded by admin yet.",
    enterUtrLabel: "Enter 12-digit UPI UTR / Reference No.",
    iHavePaid: "I have paid",
    verifyingPayment: "Waiting for operator verification (auto-checks every 3s)...",
    paymentRejected: "Payment rejected",
    retryNewUtr: "Enter a new 12-digit UTR to retry",
    orderExpired: "This order has expired (10 min limit).",
    newOrderBtn: "Create New Order",
    paymentApproved: "Payment Approved — Pass Issued!",
    receiptTitle: "Payment Receipt",
    payeeLabel: "Payee",
    amountLabel: "Amount",
    paidTimeLabel: "Paid At",
    utrLast4Label: "UTR (Last 4)",
    downloadPdfReceipt: "Download PDF Receipt",
    signedPassTitle: "Signed Transit Pass QR",
    validUntilLabel: "Valid Until",
    cheapest: "Cheapest",
    fastest: "Fastest",
    fewestTransfers: "Fewest Transfers",
    leastWalking: "Least Walking",
    fareBreakdown: "Fare Breakdown",
    youPay: "You pay",
    buyTicketPay: "Buy ticket — Pay",
    categoryLabel: "Category (Demo rules)",
    passengersLabel: "Passengers",
    catGeneral: "General (0%)",
    catStudent: "Student (50% off)",
    catSenior: "Senior (25% off)",
    catDifferentlyAbled: "Differently-abled (50% off)",
    demoChargeNotice: "Demo: actual charge",
    insteadOf: "instead of",
    minFareApplied: "Min fare applied",
    roundingLabel: "Rounding",
    discountLabel: "Concession",
    subtotalLabel: "Subtotal",
    totalKmLabel: "Total Distance",
  },
  kn: {
    appTitle: "ಸಾರಿಗೆ ಹುಡುಕಾಟ",
    liveDispatch: "ಸಿಮ್ಯುಲೇಟೆಡ್ ರವಾನೆ ಸಕ್ರಿಯ",
    findRoutes: "ಮಾರ್ಗಗಳನ್ನು ಹುಡುಕಿ",
    originPlaceholder: "ಆರಂಭಿಕ ನಿಲ್ದಾಣ ಆಯ್ಕೆಮಾಡಿ...",
    destPlaceholder: "ಗಮ್ಯಸ್ಥಾನ ನಿಲ್ದಾಣ ಆಯ್ಕೆಮಾಡಿ...",
    nearbyStops: "ಹತ್ತಿರದ ನಿಲ್ದಾಣಗಳು",
    savedStops: "ಉಳಿಸಿದ ನಿಲ್ದಾಣಗಳು",
    favoriteRoutes: "ನೆಚ್ಚಿನ ಮಾರ್ಗಗಳು",
    serviceAlerts: "ಸೇವಾ ಎಚ್ಚರಿಕೆಗಳು",
    allNormal: "ಎಲ್ಲಾ ಮಾರ್ಗಗಳು ಸಾಮಾನ್ಯವಾಗಿ ಚಲಿಸುತ್ತಿವೆ (ಸಿಮ್ಯುಲೇಟೆಡ್)",
    bunchingAdvisory: "ಮುಖ್ಯ ಮಾರ್ಗದಲ್ಲಿ ಬಸ್ ಗುಂಪುಗೂಡುವಿಕೆ ಕಂಡುಬಂದಿದೆ (ಸಿಮ್ಯುಲೇಟೆಡ್)",
    activeVehicles: "ಸಕ್ರಿಯ ಬಸ್ಸುಗಳು",
    crowding: "ಜನಸಂದಣಿ",
    crowdLow: "ಕಡಿಮೆ",
    crowdMedium: "ಮಧ್ಯಮ",
    crowdHigh: "ಹೆಚ್ಚು",
    searchNav: "ಹುಡುಕು",
    routesNav: "ಮಾರ್ಗಗಳು",
    mapNav: "3D ನಕ್ಷೆ",
    liveNav: "ಲೈವ್",
    adminNav: "ನಿರ್ವಾಹಕ",
    howItWorks: "ಹೇಗೆ ಕೆಲಸ ಮಾಡುತ್ತದೆ",
    liveFleetRadar: "ಸಿಮ್ಯುಲೇಟೆಡ್ ಬಸ್ ರಾಡಾರ್",
    operatorOps: "ನಿರ್ವಾಹಕ ಕೇಂದ್ರ",
    minWalk: "ನಿಮಿಷ ನಡಿಗೆ",
    away: "ದೂರದಲ್ಲಿ",
    noApproaching: "ಪ್ರಸ್ತುತ ಯಾವುದೇ ಬಸ್ಸುಗಳು ಬರುತ್ತಿಲ್ಲ.",
    retry: "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ",
    bunched: "ಗುಂಪಾಗಿದೆ",
    loading: "ಸಾರಿಗೆ ಮಾಹಿತಿ ಲೋಡ್ ಆಗುತ್ತಿದೆ...",
    comingSoon: "ಶೀಘ್ರದಲ್ಲೇ ಬರಲಿದೆ",
    cityLabel: "ಹುಬ್ಬಳ್ಳಿ-ಧಾರವಾಡ",
    minUnit: "ನಿಮಿಷ",
    kmUnit: "ಕಿ.ಮೀ",
    noStopsNearby: "1.5 ಕಿ.ಮೀ ವ್ಯಾಪ್ತಿಯಲ್ಲಿ ಯಾವುದೇ ನಿಲ್ದಾಣವಿಲ್ಲ.",
    nearestStop: "ಹತ್ತಿರದ ನಿಲ್ದಾಣ",
    tapMapHint: "ನಕ್ಷೆಯಲ್ಲಿ ನಿಲ್ದಾಣವನ್ನು ಟ್ಯಾಪ್ ಮಾಡಿ:",
    originLabel: "ಆರಂಭ",
    destLabel: "ಗಮ್ಯ",
    mapExplorerTitle: "3D ಸಾರಿಗೆ ನಕ್ಷೆ",
    mapExplorerSub: "3D ಕ್ಯಾಮೆರಾ ಕೊಂಡೊಯ್ಯಲು ನಿಲ್ದಾಣವನ್ನು ಆಯ್ಕೆಮಾಡಿ",
    filterStopsPlaceholder: "ನಿಲ್ದಾಣ ಹುಡುಕಿ...",
    simulatedBuses: "ಸಿಮ್ಯುಲೇಟೆಡ್ ಬಸ್ಸುಗಳು",
    liveStopEta: "ನಿಲ್ದಾಣದ ಬಸ್ ಸಮಯ (ಸಿಮ್ಯುಲೇಟೆಡ್)",
    noActiveVehicles: "ಪ್ರಸ್ತುತ ಯಾವುದೇ ಸಕ್ರಿಯ ಬಸ್ಸುಗಳಿಲ್ಲ.",
    syncLabel: "ಸಿಮ್ಯುಲೇಟೆಡ್ • 4ಸೆ ಸಿಂಕ್",
    smartFarePass: "ಸ್ಮಾರ್ಟ್ ಟಿಕೆಟ್ ಮತ್ತು ಪಾಸ್",
    payDemoBanner: "ಪಾವತಿಗಳು ಡೆಮೊ ಮೋಡ್‌ನಲ್ಲಿವೆ (ನಿಜವಾದ UPI ಗಾಗಿ MERCHANT_UPI_ID ಸೆಟ್ ಮಾಡಿ)",
    payRealBanner: "ನಿಜವಾದ ಪಾವತಿ:",
    demoProjectSuffix: "ಡೆಮೊ ಯೋಜನೆ.",
    selectFareItem: "ಟಿಕೆಟ್ ಅಥವಾ ಪಾಸ್ ಆಯ್ಕೆಮಾಡಿ",
    singleRide: "ಒಂದು ಪ್ರಯಾಣದ ಟಿಕೆಟ್",
    dayPass: "ದಿನದ ಪಾಸ್ (24 ಗಂಟೆ)",
    testAmountOne: "ಪರೀಕ್ಷಾ ಮೊತ್ತ: ₹1",
    createOrder: "UPI QR ರಚಿಸಿ",
    orderIdLabel: "ಆರ್ಡರ್ ಐಡಿ",
    expiresIn: "ಅವಧಿ ಮುಗಿಯುವ ಸಮಯ",
    dynamicQrTab: "ಡೈನಾಮಿಕ್ QR",
    staticQrTab: "ಸ್ಕ್ಯಾನ್ ಆಗುತ್ತಿಲ್ಲವೇ? ಸ್ಥಿರ QR ಬಳಸಿ",
    payWithUpiApp: "UPI ಆ್ಯಪ್ ಮೂಲಕ ಪಾವತಿಸಿ",
    staticQrInstructions: "ಕೆಳಗಿನ QR ಸ್ಕ್ಯಾನ್ ಮಾಡಿ, ನಿಖರವಾದ ಮೊತ್ತವನ್ನು ನಮೂದಿಸಿ ಮತ್ತು ಪಾವತಿ ಟಿಪ್ಪಣಿಯಲ್ಲಿ ಆರ್ಡರ್ ಐಡಿ ಹಾಕಿ:",
    staticQrMissing: "ನಿರ್ವಾಹಕರು ಇನ್ನೂ ಸ್ಥಿರ QR ಅಪ್‌ಲೋಡ್ ಮಾಡಿಲ್ಲ.",
    enterUtrLabel: "12-ಅಂಕಿಯ UPI UTR ಸಂಖ್ಯೆಯನ್ನು ನಮೂದಿಸಿ",
    iHavePaid: "ನಾನು ಪಾವತಿಸಿದ್ದೇನೆ",
    verifyingPayment: "ನಿರ್ವಾಹಕರ ಪರಿಶೀಲನೆಗಾಗಿ ಕಾಯಲಾಗುತ್ತಿದೆ (ಪ್ರತಿ 3ಸೆ ಪರಿಶೀಲನೆ)...",
    paymentRejected: "ಪಾವತಿ ತಿರಸ್ಕರಿಸಲಾಗಿದೆ",
    retryNewUtr: "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಲು ಹೊಸ 12-ಅಂಕಿಯ UTR ನಮೂದಿಸಿ",
    orderExpired: "ಈ ಆರ್ಡರ್ ಅವಧಿ ಮುಗಿದಿದೆ (10 ನಿಮಿಷ ಮಿತಿ).",
    newOrderBtn: "ಹೊಸ ಆರ್ಡರ್ ರಚಿಸಿ",
    paymentApproved: "ಪಾವತಿ ಅನುಮೋದಿಸಲಾಗಿದೆ — ಪಾಸ್ ನೀಡಲಾಗಿದೆ!",
    receiptTitle: "ಪಾವತಿ ರಸೀದಿ",
    payeeLabel: "ಸ್ವೀಕರಿಸುವವರು",
    amountLabel: "ಮೊತ್ತ",
    paidTimeLabel: "ಪಾವತಿಸಿದ ಸಮಯ",
    utrLast4Label: "UTR (ಕೊನೆಯ 4 ಅಂಕೆ)",
    downloadPdfReceipt: "PDF ರಸೀದಿ ಡೌನ್‌ಲೋಡ್ ಮಾಡಿ",
    signedPassTitle: "ಸಹಿ ಮಾಡಿದ ಸಾರಿಗೆ ಪಾಸ್ QR",
    validUntilLabel: "ಮಾನ್ಯತೆ ಅವಧಿ",
    cheapest: "ಅತಿ ಕಡಿಮೆ ದರ",
    fastest: "ಅತಿ ವೇಗದ",
    fewestTransfers: "ಕಡಿಮೆ ಬದಲಾವಣೆ",
    leastWalking: "ಕಡಿಮೆ ನಡಿಗೆ",
    fareBreakdown: "ದರ ವಿವರಣೆ",
    youPay: "ನೀವು ಪಾವತಿಸಬೇಕಾದದ್ದು",
    buyTicketPay: "ಟಿಕೆಟ್ ಖರೀದಿಸಿ — ಪಾವತಿಸಿ",
    categoryLabel: "ವರ್ಗ (ಡೆಮೊ ನಿಯಮ)",
    passengersLabel: "ಪ್ರಯಾಣಿಕರು",
    catGeneral: "ಸಾಮಾನ್ಯ (0%)",
    catStudent: "ವಿದ್ಯಾರ್ಥಿ (50% ರಿಯಾಯಿತಿ)",
    catSenior: "ಹಿರಿಯ ನಾಗರಿಕ (25% ರಿಯಾಯಿತಿ)",
    catDifferentlyAbled: "ವಿಶೇಷ ಚೇತನರು (50% ರಿಯಾಯಿತಿ)",
    demoChargeNotice: "ಡೆಮೊ: ನಿಜವಾದ ಶುಲ್ಕ",
    insteadOf: "ಬದಲಾಗಿ",
    minFareApplied: "ಕನಿಷ್ಠ ದರ ಅನ್ವಯಿಸಲಾಗಿದೆ",
    roundingLabel: "ಪೂರ್ಣಾಂಕ",
    discountLabel: "ರಿಯಾಯಿತಿ",
    subtotalLabel: "ಉಪಮೊತ್ತ",
    totalKmLabel: "ಒಟ್ಟು ದೂರ",
  },
} as const;

export type TranslationKey = keyof (typeof DICTIONARY)["en"];

const STOP_NAMES_KN: Record<string, string> = {
  "Dharwad Bus Stand": "ಧಾರವಾಡ ಬಸ್ ನಿಲ್ದಾಣ",
  "Court Circle": "ಕೋರ್ಟ್ ಸರ್ಕಲ್",
  "Jubilee Circle": "ಜುಬಿಲಿ ಸರ್ಕಲ್",
  Saptapur: "ಸಪ್ತಾಪುರ",
  Kelgeri: "ಕೆಳಗೇರಿ",
  "Haliyal Cross": "ಹಳಿಯಾಳ ಕ್ರಾಸ್",
  Vidyagiri: "ವಿದ್ಯಾಗಿರಿ",
  "Toll Naka": "ಟೋಲ್ ನಾಕಾ",
  Navanagar: "ನವನಗರ",
  "Hubli Old Bus Stand": "ಹುಬ್ಬಳ್ಳಿ ಹಳೆ ಬಸ್ ನಿಲ್ದಾಣ",
  "CBT Hubli": "ಸಿಬಿಟಿ ಹುಬ್ಬಳ್ಳಿ",
  "Deshpande Nagar": "ದೇಶಪಾಂಡೆ ನಗರ",
  Keshwapur: "ಕೇಶ್ವಾಪುರ",
  "Koppikar Road": "ಕೊಪ್ಪಿಕರ್ ರೋಡ್",
  "Gokul Road": "ಗೋಕುಲ್ ರೋಡ್",
};

const ROUTE_NAMES_KN: Record<string, string> = {
  "Route 1 – Dharwad-Hubli Trunk": "ಮಾರ್ಗ 1 – ಧಾರವಾಡ-ಹುಬ್ಬಳ್ಳಿ ಮುಖ್ಯ ಮಾರ್ಗ",
  "Route 2 – Hubli City Circular": "ಮಾರ್ಗ 2 – ಹುಬ್ಬಳ್ಳಿ ನಗರ ವೃತ್ತಾಕಾರ",
  "Route 3 – Dharwad Local": "ಮಾರ್ಗ 3 – ಧಾರವಾಡ ಸ್ಥಳೀಯ",
};

export function localizeStopName(name: string, locale: Locale): string {
  if (locale !== "kn") return name;
  return STOP_NAMES_KN[name] ?? name;
}

export function localizeRouteName(name: string, locale: Locale): string {
  if (locale !== "kn") return name;
  return ROUTE_NAMES_KN[name] ?? name;
}

export function localizeCrowding(
  level: "Low" | "Medium" | "High",
  t: (k: TranslationKey) => string
): string {
  if (level === "Low") return t("crowdLow");
  if (level === "Medium") return t("crowdMedium");
  return t("crowdHigh");
}

interface I18nContextValue {
  locale: Locale;
  setLocale: (l: Locale) => void;
  t: (key: TranslationKey) => string;
}

const I18nContext = createContext<I18nContextValue>({
  locale: "en",
  setLocale: () => {},
  t: (key) => DICTIONARY.en[key],
});

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("en");

  useEffect(() => {
    const saved = window.localStorage.getItem("transit_locale");
    if (saved === "en" || saved === "kn") {
      setLocaleState(saved);
    }
  }, []);

  function setLocale(next: Locale) {
    setLocaleState(next);
    window.localStorage.setItem("transit_locale", next);
  }

  function t(key: TranslationKey): string {
    return DICTIONARY[locale][key] ?? DICTIONARY.en[key];
  }

  return React.createElement(
    I18nContext.Provider,
    { value: { locale, setLocale, t } },
    children
  );
}

export function useI18n() {
  return useContext(I18nContext);
}
