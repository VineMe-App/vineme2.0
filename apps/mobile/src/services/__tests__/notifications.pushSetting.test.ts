import { beforeEach, describe, expect, it, jest } from '@jest/globals';

const mockMaybeSingle = jest.fn<(table: string) => Promise<unknown>>();
const mockUpsert = jest.fn<(table: string) => Promise<unknown>>();

jest.mock('../supabase', () => ({
  supabase: {
    from: (table: string) => {
      const builder: any = {
        select: () => builder,
        eq: () => builder,
        maybeSingle: () => mockMaybeSingle(table),
        upsert: () => mockUpsert(table),
      };
      return builder;
    },
  },
}));

jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  getPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  requestPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  getExpoPushTokenAsync: jest.fn(async () => ({
    data: 'ExponentPushToken[test]',
  })),
  setNotificationChannelAsync: jest.fn(),
  AndroidImportance: { MAX: 5 },
}));

jest.mock('expo-device', () => ({ isDevice: true }));

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { extra: {} } },
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(async () => undefined),
  removeItem: jest.fn(),
}));

import { registerForPushNotificationsIfEnabled } from '../notifications';

const withSettings = (settings: unknown, error: unknown = null) =>
  mockMaybeSingle.mockImplementation(async (table) =>
    table === 'user_notification_settings'
      ? { data: settings, error }
      : { data: { id: 'user-1' }, error: null }
  );

describe('registerForPushNotificationsIfEnabled', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUpsert.mockResolvedValue({ error: null });
  });

  it('does not save a push token when push notifications are off', async () => {
    withSettings({ push_notifications: false });
    await registerForPushNotificationsIfEnabled('user-1');
    expect(mockUpsert).not.toHaveBeenCalled();
  });

  it('saves a push token when push notifications are on', async () => {
    withSettings({ push_notifications: true });
    await registerForPushNotificationsIfEnabled('user-1');
    expect(mockUpsert).toHaveBeenCalledWith('user_push_tokens');
  });

  it('saves a push token when there is no settings row yet', async () => {
    withSettings(null);
    await registerForPushNotificationsIfEnabled('user-1');
    expect(mockUpsert).toHaveBeenCalledWith('user_push_tokens');
  });
});
