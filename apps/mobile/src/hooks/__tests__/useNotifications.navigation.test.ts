import { describe, expect, it, jest } from '@jest/globals';

jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  addNotificationReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  addNotificationResponseReceivedListener: jest.fn(() => ({
    remove: jest.fn(),
  })),
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  getExpoPushTokenAsync: jest.fn(),
  setNotificationChannelAsync: jest.fn(),
  AndroidImportance: { MAX: 5 },
}));

jest.mock('expo-device', () => ({
  isDevice: false,
}));

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { extra: {} } },
}));

jest.mock('expo-router', () => ({
  useRouter: jest.fn(() => ({ push: jest.fn() })),
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
}));

jest.mock('../../services/supabase', () => ({
  supabase: {
    from: jest.fn(),
    channel: jest.fn(),
    removeChannel: jest.fn(),
  },
}));

jest.mock('../../stores/auth', () => ({
  useAuthStore: jest.fn(() => ({ user: null, userProfile: null })),
}));

import { resolveNotificationTarget } from '../useNotifications';
import type { Notification } from '../../types/notifications';

const baseNotification = (overrides: Partial<Notification>): Notification => ({
  id: 'notif-1',
  user_id: 'user-1',
  type: 'join_request_approved',
  title: 'Join Request Approved',
  body: 'Approved',
  data: { groupId: '30000000-0000-4000-8000-000000000001' },
  read: false,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
  ...overrides,
});

describe('resolveNotificationTarget', () => {
  it('returns valid internal action_url directly', () => {
    const notification = baseNotification({
      type: 'join_request_received',
      action_url:
        '/group-management/30000000-0000-4000-8000-000000000001?tab=requests',
    });

    expect(resolveNotificationTarget(notification)).toBe(
      '/group-management/30000000-0000-4000-8000-000000000001?tab=requests'
    );
  });

  it('falls back to getDefaultNotificationTarget when action_url is external or invalid', () => {
    const notification = baseNotification({
      type: 'join_request_approved',
      action_url: 'https://evil.example/phish',
      data: { groupId: '30000000-0000-4000-8000-000000000001' },
    });

    expect(resolveNotificationTarget(notification)).toBe(
      '/group/30000000-0000-4000-8000-000000000001'
    );
  });

  it('rewrites legacy /profile/:id friend request URLs and validates them', () => {
    const notification = baseNotification({
      type: 'friend_request_received',
      action_url: '/profile/10000000-0000-4000-8000-000000000001',
      data: { fromUserId: '10000000-0000-4000-8000-000000000001' },
    });

    expect(resolveNotificationTarget(notification)).toBe(
      '/user/10000000-0000-4000-8000-000000000001?fromNotification=1'
    );
  });

  it('rejects malicious friend request action_url and falls back safely', () => {
    const notification = baseNotification({
      type: 'friend_request_received',
      action_url: 'javascript:alert(1)',
      data: { fromUserId: '10000000-0000-4000-8000-000000000001' },
    });

    expect(resolveNotificationTarget(notification)).toBe(
      '/user/10000000-0000-4000-8000-000000000001?fromNotification=1'
    );
  });

  it('falls back to /(tabs) when both action_url and data are invalid', () => {
    const notification = baseNotification({
      type: 'join_request_approved',
      action_url: '//evil.example',
      data: { groupId: '../../evil' },
    });

    expect(resolveNotificationTarget(notification)).toBe('/(tabs)');
  });
});
