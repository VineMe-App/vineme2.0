"use client";

import { Analytics } from "@vercel/analytics/next";
import { isInvitationUrl } from "@/lib/analytics/sanitize";

export function SiteAnalytics() {
  return (
    <Analytics
      beforeSend={(event) => (isInvitationUrl(event.url) ? null : event)}
    />
  );
}
