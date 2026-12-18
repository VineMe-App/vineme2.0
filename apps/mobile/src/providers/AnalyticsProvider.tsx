import React, { useEffect, useMemo, useRef } from 'react';
import { Alert, StyleSheet } from 'react-native';
import { PostHogProvider } from 'posthog-react-native';
import { useSegments } from 'expo-router';
import { useAuthStore } from '@/stores/auth';
import { useAnalyticsConsentStore } from '@/stores/analyticsConsent';
import { useUserGroupMemberships } from '@/hooks/useUsers';
import {
  getDisabledAnalyticsClient,
  identifyAnalyticsUser,
  trackScreen,
} from '@/services/analytics';
import {
  TOUCH_PROPS_TO_CAPTURE,
  deriveAnalyticsRole,
  screenNameFromSegments,
} from '@/utils/analytics';

export const ANALYTICS_PROMPT_TITLE = 'Help us improve VineMe?';
export const ANALYTICS_PROMPT_MESSAGE =
  'Can we collect anonymous usage data, such as which screens you open and which buttons you tap? It never includes your name, contact details, church or groups. You can change this any time from your profile, under Communication & Security.';

/**
 * Starts PostHog after consent, asks once after onboarding, identifies the
 * signed-in user by ID and role, and records screen views and taps (component
 * name and testID only, never text).
 */
export function AnalyticsProvider({ children }: { children: React.ReactNode }) {
  const { user, userProfile } = useAuthStore();
  const { consent, isLoaded, isConfigured, load, setConsent, clear, client } =
    useAnalyticsConsentStore();
  const segments: readonly string[] = useSegments();
  const promptShownRef = useRef(false);
  const previousUserIdRef = useRef<string | null>(null);

  const userId = user?.id;
  const tracking = consent === 'granted';
  const { data: memberships } = useUserGroupMemberships(
    tracking ? userId : undefined
  );

  useEffect(() => {
    void load();
  }, [load]);

  // Ask once, after sign-in and onboarding, if they haven't chosen yet.
  const onboardingDone = userProfile?.onboarding_complete === true;
  useEffect(() => {
    if (!isConfigured || !isLoaded || consent !== null) return;
    if (!userId || !onboardingDone || promptShownRef.current) return;
    promptShownRef.current = true;
    Alert.alert(
      ANALYTICS_PROMPT_TITLE,
      ANALYTICS_PROMPT_MESSAGE,
      [
        {
          text: 'No thanks',
          style: 'cancel',
          onPress: () => void setConsent('denied'),
        },
        { text: 'Allow', onPress: () => void setConsent('granted') },
      ],
      { cancelable: false }
    );
  }, [isConfigured, isLoaded, consent, userId, onboardingDone, setConsent]);

  const role = useMemo(
    () =>
      deriveAnalyticsRole(
        userProfile?.roles,
        (memberships ?? []).some(
          (membership: { role?: string }) => membership.role === 'leader'
        )
      ),
    [userProfile?.roles, memberships]
  );

  // On sign-out, stop tracking and forget the choice, so whoever signs in
  // next on this device is asked for themselves.
  useEffect(() => {
    if (userId) {
      previousUserIdRef.current = userId;
    } else if (previousUserIdRef.current) {
      previousUserIdRef.current = null;
      promptShownRef.current = false;
      void clear();
    }
  }, [userId, clear]);

  // Identify by user ID and role only.
  useEffect(() => {
    if (tracking && userId) identifyAnalyticsUser(userId, role);
  }, [tracking, userId, role]);

  const screenName = screenNameFromSegments(segments);
  useEffect(() => {
    if (tracking) trackScreen(screenName);
  }, [tracking, screenName]);

  const autocapture = useMemo(
    () => ({
      captureScreens: false,
      captureTouches: tracking && client !== null,
      propsToCapture: [...TOUCH_PROPS_TO_CAPTURE],
    }),
    [tracking, client]
  );

  // Always rendered, so turning analytics on or off never remounts the app.
  return (
    <PostHogProvider
      client={client ?? getDisabledAnalyticsClient()}
      autocapture={autocapture}
      style={styles.root}
    >
      {children}
    </PostHogProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
