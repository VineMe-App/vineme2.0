/**
 * Pure helpers for product analytics (PostHog). No SDK imports here, so they
 * can be unit tested. See docs/decisions/0027-posthog-product-analytics.md for the rules.
 *
 * Never add a name, phone number, email, free text, church, service, group
 * or safeguarding field to anything in this file.
 */

export type AnalyticsRole =
  | 'superadmin'
  | 'church_admin'
  | 'group_leader'
  | 'member';

/**
 * Custom events we send, and the only properties each one may carry.
 * Screen views and app lifecycle events are captured separately.
 * To track something new, add it here first.
 */
export const ANALYTICS_EVENTS = {} as const satisfies Record<
  string,
  readonly string[]
>;

export type AnalyticsEventName = keyof typeof ANALYTICS_EVENTS;

export type AnalyticsPropertyValue = string | number | boolean | null;

/** Keep only the properties on the allow-list for this event. */
export function pickAllowedProperties(
  allowed: readonly string[],
  properties: Record<string, AnalyticsPropertyValue> = {}
): Record<string, AnalyticsPropertyValue> {
  const result: Record<string, AnalyticsPropertyValue> = {};
  for (const key of allowed) {
    if (key in properties) {
      result[key] = properties[key];
    }
  }
  return result;
}

/**
 * Pick the user's highest role. Roles come from `users.roles`; group
 * leadership comes from their group memberships.
 */
export function deriveAnalyticsRole(
  roles: readonly string[] | null | undefined,
  isGroupLeader: boolean
): AnalyticsRole {
  if (roles?.includes('superadmin')) return 'superadmin';
  if (roles?.includes('church_admin')) return 'church_admin';
  if (isGroupLeader) return 'group_leader';
  return 'member';
}

/**
 * Turn Expo Router segments into a screen name without IDs. Segments keep
 * the route pattern (`group/[id]`), so no group or user ID gets through.
 * Route groups such as `(tabs)` are dropped.
 */
export function screenNameFromSegments(segments: readonly string[]): string {
  const parts = segments.filter(
    (segment) => !(segment.startsWith('(') && segment.endsWith(')'))
  );
  return parts.length === 0 ? 'home' : parts.join('/');
}

/**
 * Props kept when a tap is autocaptured. Never add `children` or
 * `accessibilityLabel`: they hold on-screen text such as people's names.
 */
export const TOUCH_PROPS_TO_CAPTURE = ['testID', 'ph-label'] as const;

const UUID_PATTERN =
  /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

/**
 * Some testIDs include a record's ID (`notification-item-<uuid>`). Replace
 * IDs in autocaptured elements so taps can't be tied to a record.
 */
export function scrubAutocaptureElements(elements: unknown): unknown {
  if (!Array.isArray(elements)) return elements;
  return elements.map((element) => {
    if (!element || typeof element !== 'object') return element;
    const clean: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(element)) {
      if (key === '$el_text') continue;
      clean[key] =
        typeof value === 'string' ? value.replace(UUID_PATTERN, ':id') : value;
    }
    return clean;
  });
}
