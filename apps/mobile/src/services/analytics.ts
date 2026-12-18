/**
 * Product analytics (PostHog, EU cloud). Rules: docs/decisions/0027-posthog-product-analytics.md
 *
 * - Nothing is set up, sent or stored until the person says yes.
 * - We identify people by their Supabase user ID and role only.
 * - No autocapture, no session replay, no surveys.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import PostHog from 'posthog-react-native';
import {
  ANALYTICS_EVENTS,
  pickAllowedProperties,
  scrubAutocaptureElements,
  type AnalyticsEventName,
  type AnalyticsPropertyValue,
  type AnalyticsRole,
} from '@/utils/analytics';

const POSTHOG_KEY = process.env.EXPO_PUBLIC_POSTHOG_KEY;
const POSTHOG_HOST =
  process.env.EXPO_PUBLIC_POSTHOG_HOST || 'https://eu.i.posthog.com';

const CONSENT_STORAGE_KEY = 'analytics_consent';

export type AnalyticsConsent = 'granted' | 'denied';

let client: PostHog | null = null;

/** False when no PostHog key is set (local dev, PR previews without one). */
export const isAnalyticsConfigured = Boolean(POSTHOG_KEY);

function startClient(): PostHog | null {
  if (!POSTHOG_KEY) return null;
  if (client) return client;
  client = new PostHog(POSTHOG_KEY, {
    host: POSTHOG_HOST,
    captureAppLifecycleEvents: true,
    enableSessionReplay: false,
    disableSurveys: true,
    preloadFeatureFlags: false,
    before_send: (event) => {
      if (event?.event === '$autocapture' && event.properties) {
        event.properties.$elements = scrubAutocaptureElements(
          event.properties.$elements
        ) as typeof event.properties.$elements;
      }
      return event;
    },
  });
  // An earlier "no" is stored by the SDK as an opt-out, so opt back in.
  void client.optIn();
  return client;
}

async function stopClient() {
  if (!client) return;
  const current = client;
  client = null;
  try {
    await current.optOut();
    current.reset();
    await current.shutdown();
  } catch {
    // Turning analytics off must never break the app.
  }
}

export function getAnalyticsClient(): PostHog | null {
  return client;
}

let disabledClient: PostHog | null = null;

/**
 * A client that never sends or stores anything, for PostHogProvider to hold
 * before consent. Swapping clients doesn't remount the app.
 */
export function getDisabledAnalyticsClient(): PostHog {
  if (!disabledClient) {
    disabledClient = new PostHog(POSTHOG_KEY || 'disabled', {
      host: POSTHOG_HOST,
      disabled: true,
      persistence: 'memory',
      captureAppLifecycleEvents: false,
      disableSurveys: true,
      preloadFeatureFlags: false,
    });
  }
  return disabledClient;
}

export async function getStoredConsent(): Promise<AnalyticsConsent | null> {
  try {
    const value = await AsyncStorage.getItem(CONSENT_STORAGE_KEY);
    return value === 'granted' || value === 'denied' ? value : null;
  } catch {
    return null;
  }
}

/** Start PostHog if the person already said yes on this device. */
export async function initAnalytics(): Promise<AnalyticsConsent | null> {
  const consent = await getStoredConsent();
  if (consent === 'granted') startClient();
  return consent;
}

export async function setAnalyticsConsent(
  consent: AnalyticsConsent
): Promise<void> {
  try {
    await AsyncStorage.setItem(CONSENT_STORAGE_KEY, consent);
  } catch {
    // If storage fails we still honour the choice for this session.
  }
  if (consent === 'granted') {
    startClient();
  } else {
    await stopClient();
  }
}

/**
 * Forget the choice and stop tracking. Used on sign-out, so the next person
 * to sign in on this device is asked for themselves.
 */
export async function clearAnalyticsConsent(): Promise<void> {
  try {
    await AsyncStorage.removeItem(CONSENT_STORAGE_KEY);
  } catch {
    // Nothing else to do; the client is stopped below either way.
  }
  await stopClient();
}

export function identifyAnalyticsUser(userId: string, role: AnalyticsRole) {
  client?.identify(userId, { role });
}

export function trackScreen(screenName: string) {
  client?.screen(screenName);
}

export function trackEvent<E extends AnalyticsEventName>(
  event: E,
  properties?: Record<string, AnalyticsPropertyValue>
) {
  client?.capture(
    event,
    pickAllowedProperties(ANALYTICS_EVENTS[event], properties)
  );
}
