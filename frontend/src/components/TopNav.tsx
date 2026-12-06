"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useNotifications } from "@/components/NotificationProvider";
import { CONFIG } from "@/lib/config";
import { useI18n, type TranslationKey } from "@/lib/i18n";
import { dispatchStartTour } from "@/lib/tourSteps";

const NAV_ITEMS: ReadonlyArray<{
  href: string;
  labelKey: TranslationKey;
  icon: string;
}> = [
  { href: "/", labelKey: "searchNav", icon: "search" },
  { href: "/routes", labelKey: "routesNav", icon: "alt_route" },
  { href: "/map", labelKey: "mapNav", icon: "3d_rotation" },
  { href: "/live", labelKey: "liveNav", icon: "radar" },
  { href: "/admin", labelKey: "adminNav", icon: "monitoring" },
];

export function TopNav({ rightSlot }: { rightSlot?: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { locale, setLocale, t } = useI18n();
  const { notifications, unreadCount, markAllRead, clearAll } =
    useNotifications();
  const [bellOpen, setBellOpen] = useState(false);
  const bellRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!bellOpen) return;
    const onClick = (e: MouseEvent) => {
      if (bellRef.current && !bellRef.current.contains(e.target as Node)) {
        setBellOpen(false);
      }
    };
    window.addEventListener("mousedown", onClick);
    return () => window.removeEventListener("mousedown", onClick);
  }, [bellOpen]);

  return (
    <header className="sticky top-0 z-40 bg-surface/85 backdrop-blur-2xl border-b border-white/10">
      <div className="max-w-7xl mx-auto h-16 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          {pathname !== "/" && (
            <button
              type="button"
              onClick={() => {
                if (typeof window !== "undefined" && window.history.length > 1) {
                  router.back();
                } else {
                  router.push("/");
                }
              }}
              aria-label={locale === "kn" ? "ಹಿಂದೆ" : "Go back"}
              className="min-h-[36px] px-2 sm:px-2.5 rounded-xl bg-surface-container hover:bg-surface-container-high border border-white/10 text-xs font-semibold text-on-surface flex items-center gap-1 shrink-0 transition-colors"
            >
              <span className="material-symbols-outlined text-[16px]">
                arrow_back
              </span>
              <span className="hidden sm:inline">
                {locale === "kn" ? "ಹಿಂದೆ" : "Back"}
              </span>
            </button>
          )}
          <Link href="/" className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-secondary text-on-secondary flex items-center justify-center shrink-0 shadow-md">
              <span className="material-symbols-outlined text-[18px] sm:text-[20px]">
                directions_bus
              </span>
            </div>
            <div className="flex flex-col min-w-0">
              <span className="hidden sm:block text-[11px] text-on-surface-variant uppercase tracking-wider truncate">
                {CONFIG.cityName}
              </span>
              <span className="text-sm font-bold text-on-surface leading-none truncate">
                TransitAI
              </span>
            </div>
          </Link>
        </div>

        {/* Desktop / Laptop Navigation Links */}
        <nav
          data-tour="nav-map-live"
          className="hidden md:flex items-center gap-1 bg-surface-container/80 p-1 rounded-xl border border-white/10"
        >
          {NAV_ITEMS.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                  active
                    ? "bg-primary text-on-primary shadow-sm"
                    : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high"
                }`}
              >
                <span className="material-symbols-outlined text-[17px]">
                  {item.icon}
                </span>
                <span>{t(item.labelKey)}</span>
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          {rightSlot}
          {/* Notification Bell */}
          <div ref={bellRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setBellOpen((prev) => !prev);
                if (!bellOpen) markAllRead();
              }}
              aria-label={locale === "kn" ? "ಸೂಚನೆಗಳು" : "Notifications"}
              className="relative min-h-[38px] min-w-[38px] sm:min-h-[44px] sm:min-w-[44px] rounded-xl bg-surface-container-high text-on-surface hover:bg-surface-bright flex items-center justify-center transition-colors"
            >
              <span className="material-symbols-outlined text-[19px]">
                notifications
              </span>
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-tertiary text-on-tertiary text-[10px] font-bold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>

            {bellOpen && (
              <div
                role="dialog"
                aria-label={locale === "kn" ? "ಸೂಚನೆಗಳು" : "Notifications"}
                className="fixed sm:absolute right-3 sm:right-0 top-16 sm:top-12 z-[75] w-[calc(100vw-1.5rem)] sm:w-80 max-h-80 overflow-y-auto bg-surface-container-low border border-white/15 rounded-2xl p-3 shadow-2xl flex flex-col gap-2 text-xs"
              >
                <div className="flex items-center justify-between border-b border-white/10 pb-2">
                  <span className="font-bold text-on-surface">
                    {locale === "kn" ? "ಸೂಚನೆಗಳು" : "Notifications"}
                  </span>
                  {notifications.length > 0 && (
                    <button
                      type="button"
                      onClick={clearAll}
                      className="text-[11px] text-secondary hover:underline"
                    >
                      {locale === "kn" ? "ತೆರವುಗೊಳಿಸಿ" : "Clear"}
                    </button>
                  )}
                </div>
                {notifications.length === 0 ? (
                  <p className="text-on-surface-variant py-3 text-center">
                    {locale === "kn"
                      ? "ಇನ್ನೂ ಯಾವುದೇ ಸೂಚನೆಗಳಿಲ್ಲ."
                      : "No notifications yet."}
                  </p>
                ) : (
                  notifications.map((n) => (
                    <div
                      key={n.id}
                      className="p-2.5 rounded-xl bg-surface-container flex flex-col gap-0.5"
                    >
                      <span className="font-bold text-on-surface">{n.title}</span>
                      <span className="text-on-surface-variant leading-snug">
                        {n.message}
                      </span>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() =>
              dispatchStartTour(
                pathname.startsWith("/admin") ? "operator" : "passenger"
              )
            }
            aria-label={locale === "kn" ? "ಮಾರ್ಗದರ್ಶಿ ಪ್ರವಾಸ" : "Start Tutorial"}
            title={locale === "kn" ? "ಮಾರ್ಗದರ್ಶಿ ಪ್ರವಾಸ" : "Tutorial"}
            className="min-h-[38px] min-w-[38px] sm:min-h-[44px] sm:min-w-[44px] px-2 sm:px-2.5 rounded-xl bg-surface-container-high text-xs font-semibold text-primary hover:bg-surface-bright flex items-center justify-center gap-1 transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]">
              school
            </span>
            <span className="hidden lg:inline">
              {locale === "kn" ? "ಪ್ರವಾಸ" : "Tutorial"}
            </span>
          </button>
          <Link
            href="/how-to-use"
            aria-label={locale === "kn" ? "ಬಳಸುವುದು ಹೇಗೆ" : "How to Use"}
            title={locale === "kn" ? "ಬಳಸುವುದು ಹೇಗೆ" : "How to Use"}
            className="min-h-[38px] min-w-[38px] sm:min-h-[44px] sm:min-w-[44px] px-2 sm:px-2.5 rounded-xl bg-surface-container-high text-xs font-semibold text-on-surface-variant hover:text-on-surface flex items-center justify-center gap-1 transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]">
              help
            </span>
            <span className="hidden xl:inline">
              {locale === "kn" ? "ಬಳಸುವುದು ಹೇಗೆ" : "How to Use"}
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setLocale(locale === "en" ? "kn" : "en")}
            aria-label="Switch language between English and Kannada"
            className="min-h-[38px] min-w-[38px] sm:min-h-[44px] sm:min-w-[44px] px-2 sm:px-3 rounded-xl bg-surface-container-high text-xs font-bold text-secondary hover:bg-surface-bright transition-colors"
          >
            {locale === "en" ? "ಕನ್ನಡ" : "EN"}
          </button>
        </div>
      </div>
    </header>
  );
}
