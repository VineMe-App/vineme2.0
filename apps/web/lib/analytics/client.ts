"use client";

/**
 * Product analytics (PostHog, EU cloud) for the website and Clergy Dashboard.
 * Rules: docs/decisions/0027-posthog-product-analytics.md
 *
 * - PostHog isn't loaded, and stores nothing, until the visitor says yes.
 * - Dashboard users are identified by their Supabase user ID and role only.
 * - No autocapture, session replay or surveys. Heatmaps (click and scroll
 *   positions only) on public pages; never on the dashboard.
 */
import type { PostHog } from "posthog-js";
import { sanitizeEvent } from "./sanitize";

const POSTHOG_KEY = process.env.NEXT_PUBLIC_POSTHOG_KEY;
const POSTHOG_HOST =
  process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://eu.i.posthog.com";

const CONSENT_STORAGE_KEY = "vineme-analytics-consent";
export const OPEN_ANALYTICS_SETTINGS_EVENT = "vineme:open-analytics-settings";

export type AnalyticsConsent = "granted" | "denied";
export type AnalyticsRole = "superadmin" | "church_admin";

export const isAnalyticsConfigured = Boolean(POSTHOG_KEY);

let client: PostHog | null = null;
let loading: Promise<PostHog | null> | null = null;
let pendingIdentity: { userId: string; role: AnalyticsRole } | null = null;

export function readConsent(): AnalyticsConsent | null {
  try {
    const value = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    return value === "granted" || value === "denied" ? value : null;
  } catch {
    return null;
  }
}

function writeConsent(consent: AnalyticsConsent) {
  try {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, consent);
  } catch {
    // Storage can be blocked; the choice still applies to this visit.
  }
}

async function startClient(): Promise<PostHog | null> {
  if (!POSTHOG_KEY) return null;
  if (client) return client;
  if (loading) return loading;
  loading = import("posthog-js").then(({ default: posthog }) => {
    // The visitor may have said no while the SDK was loading.
    if (readConsent() !== "granted") {
      loading = null;
      return null;
    }
    posthog.init(POSTHOG_KEY, {
      api_host: POSTHOG_HOST,
      person_profiles: "identified_only",
      autocapture: false,
      capture_pageview: "history_change",
      capture_pageleave: true,
      disable_session_recording: true,
      disable_surveys: true,
      disable_product_tours: true,
      capture_heatmaps: true,
      capture_dead_clicks: false,
      capture_exceptions: false,
      capture_performance: false,
      rageclick: false,
      mask_all_text: true,
      mask_all_element_attributes: true,
      disable_external_dependency_loading: true,
      advanced_disable_flags: true,
      before_send: (event) => (event ? sanitizeEvent(event) : null),
    });
    posthog.opt_in_capturing();
    client = posthog;
    if (pendingIdentity) {
      posthog.identify(pendingIdentity.userId, { role: pendingIdentity.role });
    }
    return posthog;
  });
  return loading;
}

/** Start PostHog if this browser already said yes. */
export function initAnalytics(): AnalyticsConsent | null {
  const consent = readConsent();
  if (consent === "granted") void startClient();
  return consent;
}

export function setAnalyticsConsent(consent: AnalyticsConsent) {
  writeConsent(consent);
  if (consent === "granted") {
    if (client) {
      client.set_config({ disable_persistence: false });
      client.opt_in_capturing();
    } else {
      void startClient();
    }
    return;
  }
  if (client) {
    client.opt_out_capturing();
    client.reset();
    // Removes PostHog's own cookie and localStorage entry.
    client.set_config({ disable_persistence: true });
  }
}

/** Dashboard only: identify a signed-in admin by user ID and role. */
export function identifyAnalyticsUser(userId: string, role: AnalyticsRole) {
  pendingIdentity = { userId, role };
  client?.identify(userId, { role });
}

/** Call on sign-out so the next person in this browser isn't merged in. */
export function resetAnalyticsUser() {
  pendingIdentity = null;
  client?.reset();
}

export function openAnalyticsSettings() {
  window.dispatchEvent(new Event(OPEN_ANALYTICS_SETTINGS_EVENT));
}
