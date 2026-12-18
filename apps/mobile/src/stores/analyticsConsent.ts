import { create } from 'zustand';
import {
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
  load: () => Promise<void>;
  setConsent: (consent: AnalyticsConsent) => Promise<void>;
  clear: () => Promise<void>;
}

export const useAnalyticsConsentStore = create<AnalyticsConsentState>(
  (set) => ({
    consent: null,
    isLoaded: false,
    isConfigured: isAnalyticsConfigured,
    load: async () => {
      const consent = await initAnalytics();
      set({ consent, isLoaded: true });
    },
    setConsent: async (consent) => {
      set({ consent });
      await setAnalyticsConsent(consent);
    },
    clear: async () => {
      set({ consent: null });
      await clearAnalyticsConsent();
    },
  })
);
