"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  OPEN_ANALYTICS_SETTINGS_EVENT,
  initAnalytics,
  isAnalyticsConfigured,
  setAnalyticsConsent,
  type AnalyticsConsent as Consent,
} from "@/lib/analytics/client";

/**
 * Asks before any PostHog tracking starts. Shown until the visitor chooses,
 * and again when they open "Analytics settings" in the footer or dashboard.
 * Both choices are equally easy, as the ICO expects.
 */
// Both choices share one style so neither is nudged.
const choiceButtonClass =
  "min-h-11 cursor-pointer rounded-md border border-brand-dark px-5 font-bold text-brand-dark transition-colors hover:bg-brand-beige";

export function AnalyticsConsent() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!isAnalyticsConfigured) return;
    const reopen = () => setOpen(true);
    // localStorage is only readable in the browser, so ask after mount.
    const timer =
      initAnalytics() === null ? window.setTimeout(reopen, 0) : undefined;
    window.addEventListener(OPEN_ANALYTICS_SETTINGS_EVENT, reopen);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(OPEN_ANALYTICS_SETTINGS_EVENT, reopen);
    };
  }, []);

  if (!open) return null;

  const choose = (consent: Consent) => {
    setAnalyticsConsent(consent);
    setOpen(false);
  };

  return (
    <div
      role="region"
      aria-label="Analytics choice"
      className="fixed inset-x-0 bottom-0 z-50 p-4 sm:p-6"
    >
      <div className="mx-auto flex max-w-xl flex-col gap-4 rounded-2xl border border-neutral-200 bg-background p-5 text-foreground shadow-lg">
        <div className="space-y-2">
          <p className="font-bold">Help us improve VineMe?</p>
          <p className="text-sm text-neutral-600">
            We&apos;d like to see which pages people visit and where they click,
            using PostHog (hosted in the EU). It never includes your name, contact details
            or church. Nothing is collected unless you allow it, and you can
            change your mind any time from &quot;Analytics settings&quot;. Read our{" "}
            <Link href="/legal/privacy-policy" className="underline">
              privacy policy
            </Link>
            .
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            className={choiceButtonClass}
            onClick={() => choose("denied")}
          >
            No thanks
          </button>
          <button
            type="button"
            className={choiceButtonClass}
            onClick={() => choose("granted")}
          >
            Allow analytics
          </button>
        </div>
      </div>
    </div>
  );
}
