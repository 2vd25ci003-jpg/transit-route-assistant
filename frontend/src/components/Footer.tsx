"use client";

import Link from "next/link";
import { useI18n } from "@/lib/i18n";

export function Footer() {
  const { locale } = useI18n();

  return (
    <footer className="max-w-7xl mx-auto px-4 sm:px-6 py-6 mt-6 border-t border-white/10 text-xs text-on-surface-variant flex flex-wrap items-center justify-between gap-3">
      <span>
        TransitAI •{" "}
        {locale === "kn"
          ? "ಹುಬ್ಬಳ್ಳಿ-ಧಾರವಾಡ ಸಿಮ್ಯುಲೇಟೆಡ್ ಕಾಲೇಜು ಡೆಮೊ"
          : "Hubli-Dharwad Simulated College Demo"}
      </span>
      <nav
        aria-label="Footer links"
        className="flex flex-wrap items-center gap-4 font-semibold"
      >
        <Link href="/how-to-use" className="hover:text-primary">
          {locale === "kn" ? "ಬಳಸುವುದು ಹೇಗೆ" : "How to Use"}
        </Link>
        <Link href="/how-it-works" className="hover:text-primary">
          {locale === "kn" ? "ಹೇಗೆ ಕೆಲಸ ಮಾಡುತ್ತದೆ" : "How It Works"}
        </Link>
        <Link href="/pay" className="hover:text-primary">
          {locale === "kn" ? "ಸ್ಮಾರ್ಟ್ ಟಿಕೆಟ್" : "Smart Fare & Pass"}
        </Link>
        <Link href="/admin" className="hover:text-primary">
          {locale === "kn" ? "ನಿರ್ವಾಹಕ" : "Admin"}
        </Link>
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event("transit:replay-intro"))}
          className="hover:text-primary font-semibold"
        >
          {locale === "kn" ? "ಪರಿಚಯ ಮರುಪ್ಲೇ" : "Replay Intro"}
        </button>
      </nav>
    </footer>
  );
}
