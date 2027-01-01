import React from 'react';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Alert } from 'react-native';
import { act, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const mockGetSettings = jest.fn<(...args: any[]) => any>();
const mockUpdateSettings = jest.fn<(...args: any[]) => any>();
const mockRegister = jest.fn<(...args: any[]) => any>();
const mockUnregister = jest.fn<(...args: any[]) => any>();

jest.mock('react-native', () => ({
  Platform: { OS: 'ios', select: (obj: any) => obj.ios || obj.default },
  StyleSheet: { create: (styles: any) => styles },
  View: 'View',
  Text: 'Text',
  TextInput: 'TextInput',
  TouchableOpacity: 'TouchableOpacity',
  ScrollView: 'ScrollView',
  Linking: { openURL: jest.fn() },
  Alert: { alert: jest.fn() },
}));
jest.mock('@/components/ui/Card', () => ({ Card: 'Card' }));
jest.mock('@/components/ui/Button', () => ({ Button: 'Button' }));
jest.mock('@/components/ui/Text', () => ({ Text: 'Text' }));
jest.mock('@/components/ui/CountryCodePicker', () => ({
  CountryCodePicker: 'CountryCodePicker',
}));
jest.mock('@/components/ui/OtpInput', () => ({ OtpInput: 'OtpInput' }));
jest.mock('@/services/notifications', () => ({
  getEnhancedNotificationSettings: (...args: unknown[]) =>
    mockGetSettings(...args),
  updateEnhancedNotificationSettings: (...args: unknown[]) =>
    mockUpdateSettings(...args),
  registerForPushNotifications: (...args: unknown[]) => mockRegister(...args),
  unregisterFromPushNotifications: (...args: unknown[]) =>
    mockUnregister(...args),
}));
jest.mock('expo-notifications', () => ({
  getPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  requestPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
}));
jest.mock('@/providers/NotificationRealtimeProvider', () => ({
  useNotificationRealtime: () => ({ isSubscribed: false, userId: null }),
}));
jest.mock('@/services/supabase', () => ({ supabase: { from: jest.fn() } }));
jest.mock('@/services/auth', () => ({ authService: {} }));
jest.mock('@/stores/auth', () => ({
  useAuthStore: () => ({
    user: { id: 'user-1' },
    userProfile: { id: 'user-1', roles: ['church_admin'] },
  }),
}));
jest.mock('@/stores/analyticsConsent', () => ({
  useAnalyticsConsentStore: () => ({
    consent: 'denied',
    isConfigured: false,
    setConsent: jest.fn(),
  }),
}));
jest.mock('@/hooks/useUsers', () => ({
  useUserProfile: () => ({ data: undefined, refetch: jest.fn() }),
  useUserGroupMemberships: () => ({
    data: [{ role: 'leader', group: { status: 'approved' } }],
  }),
}));
jest.mock('@/theme/provider/useTheme', () => ({
  useTheme: () => ({ theme: mockTheme }),
}));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), setParams: jest.fn() },
  useRouter: () => ({ push: jest.fn() }),
  useNavigation: () => mockNavigation,
  useLocalSearchParams: () => mockParams,
}));
jest.mock('@react-navigation/native', () => ({ useFocusEffect: jest.fn() }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: 'SafeAreaView',
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(),
  removeItem: jest.fn(),
}));
const mockNavigation = {
  setOptions: jest.fn(),
  canGoBack: () => false,
  goBack: jest.fn(),
};
const mockParams = {};
// Any theme colour the screen asks for.
const mockTheme: any = {
  colors: new Proxy({}, { get: () => new Proxy({}, { get: () => '#000' }) }),
};

import CommunicationAndSecurityScreen from '@/app/(tabs)/profile/communication';

const allOn = {
  friend_requests: true,
  friend_request_accepted: true,
  group_requests: true,
  group_request_responses: true,
  join_requests: true,
  join_request_responses: true,
  referral_updates: true,
  event_reminders: true,
  push_notifications: true,
  email_notifications: false,
};

const openScreen = async () => {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { gcTime: Infinity },
    },
  });
  render(
    <QueryClientProvider client={client}>
      <CommunicationAndSecurityScreen />
    </QueryClientProvider>
  );
  await waitFor(() => pressable('Join requests'));
};

// The checkbox row whose label matches.
const pressable = (label: string) => {
  const row = screen
    .UNSAFE_getAllByType('TouchableOpacity' as any)
    .find((node) =>
      node
        .findAllByType('Text' as any)
        .some((text: any) => text.props.children === label)
    );
  if (!row) throw new Error(`No toggle labelled "${label}"`);
  return row;
};

const toggle = (label: string) => act(() => pressable(label).props.onPress());

const save = async () => {
  await act(async () => {
    await screen
      .UNSAFE_getAllByType('Button' as any)
      .find((node) => node.props.title === 'Save Notifications')!
      .props.onPress();
  });
};

describe('Communication & Security notification toggles', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetSettings.mockResolvedValue(allOn);
    mockUpdateSettings.mockResolvedValue(true);
  });

  it('changes nothing just by being opened', async () => {
    await openScreen();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 150));
    });
    expect(mockUpdateSettings).not.toHaveBeenCalled();
  });

  it.each([
    ['Friend request received', 'friend_requests'],
    ['Friend request accepted', 'friend_request_accepted'],
    ['Group creation notifications', 'group_requests'],
    ['Group approved notifications', 'group_request_responses'],
    ['Join requests', 'join_requests'],
    ['Group accepted notifications', 'join_request_responses'],
    ['Enable push notifications', 'push_notifications'],
  ])('saves %s as %s, leaving referrals alone', async (label, key) => {
    await openScreen();
    toggle(label);
    await save();

    await waitFor(() => expect(mockUpdateSettings).toHaveBeenCalledTimes(1));
    const [userId, saved] = mockUpdateSettings.mock.calls[0];
    const { referral_updates: _untouched, ...expected } = allOn;
    expect(userId).toBe('user-1');
    expect(saved).toEqual({ ...expected, [key]: false });
    expect(mockUnregister).toHaveBeenCalledTimes(
      key === 'push_notifications' ? 1 : 0
    );
    expect(Alert.alert).toHaveBeenCalledWith('Saved', expect.any(String));
  });

  it('says so when the save fails', async () => {
    mockUpdateSettings.mockResolvedValue(false);
    await openScreen();
    toggle('Join requests');
    await save();

    await waitFor(() =>
      expect(Alert.alert).toHaveBeenCalledWith('Error', expect.any(String))
    );
    expect(Alert.alert).not.toHaveBeenCalledWith('Saved', expect.any(String));
  });
});
