import { create } from 'zustand';
import type PostHog from 'posthog-react-native';
import {
  getAnalyticsClient,
  clearAnalyticsConsent,
  initAnalytics,
  isAnalyticsConfigured,
  setAnalyticsConsent,
  type AnalyticsConsent,
} from '@/services/analytics';

interface AnalyticsConsentState {
  /** null until loaded, or while the person hasn't chosen yet. */
  consent: AnalyticsConsent | null;
  isLoaded: boolean;
  isConfigured: boolean;
  /** The live PostHog client, or null while tracking is off. */
  client: PostHog | null;
  load: () => Promise<void>;
  setConsent: (consent: AnalyticsConsent) => Promise<void>;
  clear: () => Promise<void>;
}

export const useAnalyticsConsentStore = create<AnalyticsConsentState>(
  (set) => ({
    consent: null,
    isLoaded: false,
    isConfigured: isAnalyticsConfigured,
    client: null,
    load: async () => {
      const consent = await initAnalytics();
      set({ consent, isLoaded: true, client: getAnalyticsClient() });
    },
    setConsent: async (consent) => {
      if (consent === 'granted') {
        // Start the client first, so effects that react to "granted" can
        // identify the user and record the current screen.
        await setAnalyticsConsent(consent);
        set({ consent, client: getAnalyticsClient() });
      } else {
        set({ consent, client: null });
        await setAnalyticsConsent(consent);
      }
    },
    clear: async () => {
      set({ consent: null, client: null });
      await clearAnalyticsConsent();
    },
  })
);
