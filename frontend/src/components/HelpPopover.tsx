"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useI18n } from "@/lib/i18n";
import { HELP_TOPICS, pickText } from "@/lib/tutorialContent";

interface HelpPopoverProps {
  topicKey: keyof typeof HELP_TOPICS;
}

export function HelpPopover({ topicKey }: HelpPopoverProps) {
  const { locale } = useI18n();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const topic = HELP_TOPICS[topicKey];

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onClick = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  if (!topic) return null;

  return (
    <div ref={containerRef} className="relative inline-flex items-center">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label={
          locale === "kn"
            ? `${pickText(topic.title, locale)} ಸಹಾಯ`
            : `Help: ${pickText(topic.title, locale)}`
        }
        className="w-6 h-6 rounded-full bg-surface-container-high text-on-surface-variant hover:text-primary hover:bg-surface-bright text-xs font-bold flex items-center justify-center transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
      >
        ?
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={pickText(topic.title, locale)}
          className="absolute left-0 top-8 z-50 w-64 p-3 rounded-xl bg-surface-container-low border border-primary/35 shadow-2xl text-xs flex flex-col gap-1.5"
        >
          <div className="font-bold text-on-surface">
            {pickText(topic.title, locale)}
          </div>
          <p className="text-on-surface-variant leading-relaxed">
            {pickText(topic.body, locale)}
          </p>
          <Link
            href={`/how-to-use#${topic.section}`}
            onClick={() => setOpen(false)}
            className="text-primary font-semibold hover:underline self-start mt-0.5"
          >
            {locale === "kn" ? "ಇನ್ನಷ್ಟು ತಿಳಿಯಿರಿ →" : "Learn more →"}
          </Link>
        </div>
      )}
    </div>
  );
}
