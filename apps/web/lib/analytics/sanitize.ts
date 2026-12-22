/**
 * Strip query strings and fragments from URLs before an event leaves the
 * browser. Query strings can carry names, emails, reset codes or search
 * text; referrers are cut to their origin. See docs/decisions/0027-posthog-product-analytics.md.
 */

const PAGE_URL_KEYS = ["$current_url", "$initial_current_url"] as const;
const REFERRER_KEYS = ["$referrer", "$initial_referrer"] as const;

export function stripQueryAndHash(value: unknown): unknown {
  if (typeof value !== "string" || value === "") return value;
  try {
    const url = new URL(value);
    return `${url.origin}${url.pathname}`;
  } catch {
    return value.split(/[?#]/)[0];
  }
}

export function referrerOrigin(value: unknown): unknown {
  if (typeof value !== "string" || value === "" || value === "$direct") {
    return value;
  }
  try {
    return new URL(value).origin;
  } catch {
    return "$direct";
  }
}

type PropertyBag = Record<string, unknown>;

export function isInvitationUrl(value: unknown): boolean {
  if (typeof value !== "string") return false;
  try {
    return new URL(value, "https://vineme.app").pathname.startsWith("/events/");
  } catch {
    return false;
  }
}

function sanitizeBag(bag: PropertyBag | undefined): void {
  if (!bag) return;
  for (const key of PAGE_URL_KEYS) {
    if (isInvitationUrl(bag[key])) delete bag[key];
    else if (key in bag) bag[key] = stripQueryAndHash(bag[key]);
  }
  for (const key of REFERRER_KEYS) {
    if (key in bag) bag[key] = referrerOrigin(bag[key]);
  }
}

/** Heatmaps are only kept for public pages, never the Clergy Dashboard. */
export function isDashboardUrl(value: string): boolean {
  try {
    const { pathname } = new URL(value);
    return pathname === "/dashboard" || pathname.startsWith("/dashboard/");
  } catch {
    return value.startsWith("/dashboard");
  }
}

/**
 * `$heatmap_data` is keyed by page URL. Clean each URL and drop dashboard
 * pages. Returns null when nothing is left to send.
 */
export function sanitizeHeatmapData(
  data: Record<string, unknown>,
): Record<string, unknown> | null {
  const result: Record<string, unknown[]> = {};
  for (const [url, points] of Object.entries(data)) {
    if (isInvitationUrl(url) || isDashboardUrl(url) || !Array.isArray(points)) continue;
    const clean = String(stripQueryAndHash(url));
    result[clean] = [...(result[clean] ?? []), ...points];
  }
  return Object.keys(result).length > 0 ? result : null;
}

/** Works on the shape PostHog passes to `before_send`. */
export function sanitizeEvent<
  T extends {
    event?: string;
    properties?: PropertyBag;
    $set?: PropertyBag;
    $set_once?: PropertyBag;
  },
>(event: T): T | null {
  if (isInvitationUrl(event.properties?.$current_url) ||
      isInvitationUrl(event.properties?.$pathname)) return null;
  if (event.event === "$$heatmap" && event.properties) {
    const data = event.properties.$heatmap_data;
    const clean =
      data && typeof data === "object"
        ? sanitizeHeatmapData(data as Record<string, unknown>)
        : null;
    if (!clean) return null;
    event.properties.$heatmap_data = clean;
  }
  sanitizeBag(event.properties);
  sanitizeBag(event.properties?.$set as PropertyBag | undefined);
  sanitizeBag(event.properties?.$set_once as PropertyBag | undefined);
  sanitizeBag(event.$set);
  sanitizeBag(event.$set_once);
  return event;
}
