"use client";

import {
  isAnalyticsConfigured,
  openAnalyticsSettings,
} from "@/lib/analytics/client";
import { cn } from "@/lib/utils";

/** Reopens the analytics choice. Hidden when analytics isn't set up. */
export function AnalyticsSettingsLink({
  className,
  withSeparator = false,
}: {
  className?: string;
  withSeparator?: boolean;
}) {
  if (!isAnalyticsConfigured) return null;
  return (
    <>
      {withSeparator && <span aria-hidden="true">·</span>}
      <button
      type="button"
      onClick={openAnalyticsSettings}
      className={cn("cursor-pointer", className)}
    >
      Analytics settings
      </button>
    </>
  );
}
