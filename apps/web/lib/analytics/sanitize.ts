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

function sanitizeBag(bag: PropertyBag | undefined): void {
  if (!bag) return;
  for (const key of PAGE_URL_KEYS) {
    if (key in bag) bag[key] = stripQueryAndHash(bag[key]);
  }
  for (const key of REFERRER_KEYS) {
    if (key in bag) bag[key] = referrerOrigin(bag[key]);
  }
}

/** Works on the shape PostHog passes to `before_send`. */
export function sanitizeEvent<
  T extends { properties?: PropertyBag; $set?: PropertyBag; $set_once?: PropertyBag },
>(event: T): T {
  sanitizeBag(event.properties);
  sanitizeBag(event.properties?.$set as PropertyBag | undefined);
  sanitizeBag(event.properties?.$set_once as PropertyBag | undefined);
  sanitizeBag(event.$set);
  sanitizeBag(event.$set_once);
  return event;
}
