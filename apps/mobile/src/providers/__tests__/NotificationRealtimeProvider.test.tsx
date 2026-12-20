import React from 'react';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import { act, render, waitFor } from '@testing-library/react-native';
import {
  QueryClient,
  QueryClientProvider,
  focusManager,
} from '@tanstack/react-query';
import { AppState, type AppStateStatus } from 'react-native';

type PostgresEvent = 'INSERT' | 'UPDATE' | 'DELETE';
type ChannelStatus = 'SUBSCRIBED' | 'TIMED_OUT' | 'CLOSED' | 'CHANNEL_ERROR';

interface MockChannel {
  name: string;
  state: string;
  handlers: Partial<Record<PostgresEvent, (payload: any) => void>>;
  statusCallback?: (status: ChannelStatus) => void;
  on: jest.Mock<any>;
  subscribe: jest.Mock<any>;
  emitEvent: (event: PostgresEvent, payload?: any) => void;
  emitStatus: (status: ChannelStatus) => void;
}

const mockChannels: MockChannel[] = [];
const mockChannel = jest.fn((name: string) => {
  const channel: MockChannel = {
    name,
    state: 'CLOSED',
    handlers: {},
    on: jest.fn((_type: string, filter: { event: PostgresEvent }, cb: any) => {
      channel.handlers[filter.event] = cb;
      return channel;
    }),
    subscribe: jest.fn((cb?: (status: ChannelStatus) => void) => {
      channel.statusCallback = cb;
      return channel;
    }),
    emitEvent: (event: PostgresEvent, payload: any = {}) => {
      channel.handlers[event]?.(payload);
    },
    emitStatus: (status: ChannelStatus) => {
      channel.state = status;
      channel.statusCallback?.(status);
    },
  };
  mockChannels.push(channel);
  return channel;
});

const mockRemoveChannel = jest.fn(async (_channel: any) => 'ok');

const mockAppStateListeners = new Set<(state: AppStateStatus) => void>();

jest.mock('react-native', () => ({
  Platform: {
    OS: 'ios',
    select: jest.fn((obj: any) => obj.ios || obj.default),
  },
  AppState: {
    currentState: 'active' as AppStateStatus,
    addEventListener: jest.fn(
      (_event: string, listener: (state: AppStateStatus) => void) => {
        mockAppStateListeners.add(listener);
        return {
          remove: jest.fn(() => {
            mockAppStateListeners.delete(listener);
          }),
        };
      }
    ),
  },
}));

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
    channel: (name: string) => mockChannel(name),
    removeChannel: (channel: any) => mockRemoveChannel(channel),
  },
}));

const mockAuthState: { user: { id: string } | null; userProfile: null } = {
  user: null,
  userProfile: null,
};

jest.mock('../../stores/auth', () => ({
  useAuthStore: jest.fn(() => mockAuthState),
}));

const mockGetNotificationCountWithSettings = jest.fn(
  async (_userId: string, _options?: { read?: boolean }) => 3
);
const mockGetUserNotificationsPaginatedWithSettings = jest.fn(
  async (_options: { userId: string; limit: number; offset: number }) => ({
    notifications: [],
    hasMore: false,
    total: 0,
  })
);
const mockGetUnreadNotificationsWithSettings = jest.fn(
  async (_userId: string) => []
);
const mockMarkNotificationAsRead = jest.fn(
  async (_id: string): Promise<void> => {}
);
const mockMarkNotificationsAsRead = jest.fn(
  async (_ids: string[]): Promise<void> => {}
);

jest.mock('../../services/notifications', () => {
  const actual = jest.requireActual(
    '../../services/notifications'
  ) as typeof import('../../services/notifications');
  return {
    ...actual,
    getNotificationCountWithSettings: (
      userId: string,
      options?: { read?: boolean }
    ) => mockGetNotificationCountWithSettings(userId, options),
    getUserNotificationsPaginatedWithSettings: (options: {
      userId: string;
      limit: number;
      offset: number;
    }) => mockGetUserNotificationsPaginatedWithSettings(options),
    getUnreadNotificationsWithSettings: (userId: string) =>
      mockGetUnreadNotificationsWithSettings(userId),
    markNotificationAsRead: (id: string) => mockMarkNotificationAsRead(id),
    markNotificationsAsRead: (ids: string[]) =>
      mockMarkNotificationsAsRead(ids),
  };
});

import { NotificationRealtimeProvider } from '../NotificationRealtimeProvider';
import {
  useEnhancedNotifications,
  useNotificationBadge,
} from '../../hooks/useNotifications';

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: Infinity,
        refetchOnWindowFocus: false,
      },
    },
  });
}

function emitAppStateChange(nextState: AppStateStatus) {
  (AppState as any).currentState = nextState;
  mockAppStateListeners.forEach((listener) => listener(nextState));
}

describe('NotificationRealtimeProvider and split notification hooks', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockChannels.length = 0;
    mockAppStateListeners.clear();
    (AppState as any).currentState = 'active';
    mockAuthState.user = null;
    mockGetNotificationCountWithSettings.mockResolvedValue(3);
    mockGetUserNotificationsPaginatedWithSettings.mockResolvedValue({
      notifications: [],
      hasMore: false,
      total: 0,
    });
    mockGetUnreadNotificationsWithSettings.mockResolvedValue([]);
    mockMarkNotificationAsRead.mockResolvedValue(undefined);
    mockMarkNotificationsAsRead.mockResolvedValue(undefined);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('opens supabase.channel exactly once when mounting useNotificationBadge and two useEnhancedNotifications consumers, and calls removeChannel 0 times on screen unmount', async () => {
    const queryClient = createTestQueryClient();
    const userId = 'user-1';
    let latestIsSubscribedA = false;
    let latestIsSubscribedB = false;

    function HomeBadgeConsumer() {
      useNotificationBadge(userId);
      return null;
    }

    function NotificationsScreenConsumer() {
      const { isSubscribed } = useEnhancedNotifications(userId);
      latestIsSubscribedA = isSubscribed;
      return null;
    }

    function AdminDashboardConsumer() {
      const { isSubscribed } = useEnhancedNotifications(userId);
      latestIsSubscribedB = isSubscribed;
      return null;
    }

    function TestHarness({
      showNotificationsScreen,
      showAdminScreen,
    }: {
      showNotificationsScreen: boolean;
      showAdminScreen: boolean;
    }) {
      return (
        <QueryClientProvider client={queryClient}>
          <NotificationRealtimeProvider userId={userId}>
            <HomeBadgeConsumer />
            {showNotificationsScreen && <NotificationsScreenConsumer />}
            {showAdminScreen && <AdminDashboardConsumer />}
          </NotificationRealtimeProvider>
        </QueryClientProvider>
      );
    }

    const { rerender, unmount } = render(
      <TestHarness showNotificationsScreen showAdminScreen />
    );

    expect(mockChannel).toHaveBeenCalledTimes(1);
    expect(mockChannel).toHaveBeenCalledWith(`notifications:${userId}`);
    expect(mockRemoveChannel).toHaveBeenCalledTimes(0);

    // Channel transitions to SUBSCRIBED and consumers observe it via context
    act(() => {
      mockChannels[0].emitStatus('SUBSCRIBED');
    });

    await waitFor(() => {
      expect(latestIsSubscribedA).toBe(true);
      expect(latestIsSubscribedB).toBe(true);
    });

    // Unmount /notifications screen
    rerender(<TestHarness showNotificationsScreen={false} showAdminScreen />);
    expect(mockRemoveChannel).toHaveBeenCalledTimes(0);
    expect(mockChannel).toHaveBeenCalledTimes(1);

    // Unmount /admin screen as well
    rerender(
      <TestHarness showNotificationsScreen={false} showAdminScreen={false} />
    );
    expect(mockRemoveChannel).toHaveBeenCalledTimes(0);
    expect(mockChannel).toHaveBeenCalledTimes(1);

    // Clean unmount of root provider removes the channel once
    unmount();
    expect(mockRemoveChannel).toHaveBeenCalledTimes(1);
    expect(mockRemoveChannel).toHaveBeenCalledWith(mockChannels[0]);
  });

  it('tears down previous channel on sign-out and opens one channel for a new userId on account switch', () => {
    const queryClient = createTestQueryClient();

    function TestHarness({ userId }: { userId?: string }) {
      return (
        <QueryClientProvider client={queryClient}>
          <NotificationRealtimeProvider userId={userId}>
            <React.Fragment />
          </NotificationRealtimeProvider>
        </QueryClientProvider>
      );
    }

    const { rerender, unmount } = render(<TestHarness userId="user-1" />);
    expect(mockChannel).toHaveBeenCalledTimes(1);
    expect(mockChannel).toHaveBeenNthCalledWith(1, 'notifications:user-1');
    expect(mockRemoveChannel).toHaveBeenCalledTimes(0);

    // Sign out (userId -> undefined)
    rerender(<TestHarness userId={undefined} />);
    expect(mockRemoveChannel).toHaveBeenCalledTimes(1);
    expect(mockRemoveChannel).toHaveBeenNthCalledWith(1, mockChannels[0]);
    expect(mockChannel).toHaveBeenCalledTimes(1);

    // Sign in as a different user (userId -> 'user-2')
    rerender(<TestHarness userId="user-2" />);
    expect(mockChannel).toHaveBeenCalledTimes(2);
    expect(mockChannel).toHaveBeenNthCalledWith(2, 'notifications:user-2');
    expect(mockRemoveChannel).toHaveBeenCalledTimes(1);

    // Switch directly from user-2 -> user-3
    rerender(<TestHarness userId="user-3" />);
    expect(mockRemoveChannel).toHaveBeenCalledTimes(2);
    expect(mockRemoveChannel).toHaveBeenNthCalledWith(2, mockChannels[1]);
    expect(mockChannel).toHaveBeenCalledTimes(3);
    expect(mockChannel).toHaveBeenNthCalledWith(3, 'notifications:user-3');

    unmount();
    expect(mockRemoveChannel).toHaveBeenCalledTimes(3);
  });

  it('invalidates count, list, and unread once per Realtime INSERT, UPDATE, and DELETE with 0 refetchQueries calls regardless of mounted screens', () => {
    const queryClient = createTestQueryClient();
    const invalidateSpy = jest
      .spyOn(queryClient, 'invalidateQueries')
      .mockResolvedValue(undefined);
    const refetchSpy = jest.spyOn(queryClient, 'refetchQueries');
    const userId = 'user-1';

    function MultiScreenHarness() {
      useNotificationBadge(userId);
      useEnhancedNotifications(userId);
      useEnhancedNotifications(userId);
      return null;
    }

    const { unmount } = render(
      <QueryClientProvider client={queryClient}>
        <NotificationRealtimeProvider userId={userId}>
          <MultiScreenHarness />
        </NotificationRealtimeProvider>
      </QueryClientProvider>
    );

    const events: PostgresEvent[] = ['INSERT', 'UPDATE', 'DELETE'];

    for (const event of events) {
      invalidateSpy.mockClear();
      refetchSpy.mockClear();

      act(() => {
        mockChannels[0].emitEvent(event, {
          new: { id: 'notif-1', user_id: userId },
          old: { id: 'notif-1' },
        });
      });

      expect(invalidateSpy).toHaveBeenCalledTimes(3);
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: ['notifications', 'count', userId, { read: false }],
      });
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: ['notifications', 'list', userId],
      });
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: ['notifications', 'unread', userId],
      });
      expect(refetchSpy).toHaveBeenCalledTimes(0);
    }

    unmount();
  });

  it('useNotificationBadge fetches only unread count and triggers 0 paginated or unread list queries while preserving return shape', async () => {
    const queryClient = createTestQueryClient();
    const userId = 'user-1';
    mockGetNotificationCountWithSettings.mockResolvedValue(120);

    let badgeResult: ReturnType<typeof useNotificationBadge> | undefined;

    function BadgeConsumer() {
      badgeResult = useNotificationBadge(userId);
      return null;
    }

    const { unmount } = render(
      <QueryClientProvider client={queryClient}>
        <NotificationRealtimeProvider userId={userId}>
          <BadgeConsumer />
        </NotificationRealtimeProvider>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(badgeResult?.isLoading).toBe(false);
      expect(badgeResult?.count).toBe(120);
    });

    expect(badgeResult).toEqual({
      count: 120,
      formattedCount: '99+',
      shouldShowBadge: true,
      isLoading: false,
      error: null,
    });

    expect(mockGetNotificationCountWithSettings).toHaveBeenCalledTimes(1);
    expect(mockGetNotificationCountWithSettings).toHaveBeenCalledWith(userId, {
      read: false,
    });
    expect(mockGetUserNotificationsPaginatedWithSettings).toHaveBeenCalledTimes(
      0
    );
    expect(mockGetUnreadNotificationsWithSettings).toHaveBeenCalledTimes(0);

    unmount();
  });

  it('runs fallback 30s unread-count polling only when realtime is not SUBSCRIBED and app is in foreground', async () => {
    jest.useFakeTimers();
    const queryClient = createTestQueryClient();
    const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');
    const userId = 'user-1';

    const { unmount } = render(
      <QueryClientProvider client={queryClient}>
        <NotificationRealtimeProvider userId={userId}>
          <React.Fragment />
        </NotificationRealtimeProvider>
      </QueryClientProvider>
    );

    // Initially CLOSED & active -> fallback polling fires after 30s
    await act(async () => {
      await jest.advanceTimersByTimeAsync(30000);
    });
    expect(invalidateSpy).toHaveBeenCalledTimes(1);
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ['notifications', 'count', userId, { read: false }],
    });

    // Transition to SUBSCRIBED -> fallback polling stops
    invalidateSpy.mockClear();
    act(() => {
      mockChannels[0].emitStatus('SUBSCRIBED');
    });
    await act(async () => {
      await jest.advanceTimersByTimeAsync(60000);
    });
    expect(invalidateSpy).toHaveBeenCalledTimes(0);

    // Drop to CHANNEL_ERROR while app is backgrounded -> polling stays paused
    act(() => {
      emitAppStateChange('background');
      mockChannels[0].emitStatus('CHANNEL_ERROR');
    });
    await act(async () => {
      await jest.advanceTimersByTimeAsync(60000);
    });
    expect(invalidateSpy).toHaveBeenCalledTimes(0);

    // Return to foreground while still disconnected -> fallback polling resumes
    act(() => {
      emitAppStateChange('active');
    });
    await act(async () => {
      await jest.advanceTimersByTimeAsync(30000);
    });
    expect(invalidateSpy).toHaveBeenCalledTimes(1);
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ['notifications', 'count', userId, { read: false }],
    });

    unmount();
  });

  it('does not force list refetches on app foreground focus when respecting global refetchOnWindowFocus: false', async () => {
    const queryClient = createTestQueryClient();
    const userId = 'user-1';

    function NotificationsScreenConsumer() {
      useEnhancedNotifications(userId);
      return null;
    }

    const { unmount } = render(
      <QueryClientProvider client={queryClient}>
        <NotificationRealtimeProvider userId={userId}>
          <NotificationsScreenConsumer />
        </NotificationRealtimeProvider>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(
        mockGetUserNotificationsPaginatedWithSettings
      ).toHaveBeenCalledTimes(1);
    });

    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });

    // Flush microtasks to confirm no window-focus refetch is triggered
    await act(async () => {
      await Promise.resolve();
    });

    expect(mockGetUserNotificationsPaginatedWithSettings).toHaveBeenCalledTimes(
      1
    );

    unmount();
  });

  it('reconciles notification queries when the realtime channel reconnects after a disconnect, without redundant invalidation on initial connect', () => {
    const queryClient = createTestQueryClient();
    const invalidateSpy = jest
      .spyOn(queryClient, 'invalidateQueries')
      .mockResolvedValue(undefined);
    const userId = 'user-1';

    const { unmount } = render(
      <QueryClientProvider client={queryClient}>
        <NotificationRealtimeProvider userId={userId}>
          <React.Fragment />
        </NotificationRealtimeProvider>
      </QueryClientProvider>
    );

    // Clean initial connect -> no redundant invalidation
    act(() => {
      mockChannels[0].emitStatus('SUBSCRIBED');
    });
    expect(invalidateSpy).toHaveBeenCalledTimes(0);

    // Duplicate SUBSCRIBED without a disconnect -> still no invalidation
    act(() => {
      mockChannels[0].emitStatus('SUBSCRIBED');
    });
    expect(invalidateSpy).toHaveBeenCalledTimes(0);

    // Disconnect and reconnect -> invalidates count, list, and unread once
    act(() => {
      mockChannels[0].emitStatus('CLOSED');
    });
    expect(invalidateSpy).toHaveBeenCalledTimes(0);

    act(() => {
      mockChannels[0].emitStatus('SUBSCRIBED');
    });
    expect(invalidateSpy).toHaveBeenCalledTimes(3);
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ['notifications', 'count', userId, { read: false }],
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ['notifications', 'list', userId],
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ['notifications', 'unread', userId],
    });

    // Another transient error then reconnect -> reconciles again
    invalidateSpy.mockClear();
    act(() => {
      mockChannels[0].emitStatus('TIMED_OUT');
      mockChannels[0].emitStatus('SUBSCRIBED');
    });
    expect(invalidateSpy).toHaveBeenCalledTimes(3);

    unmount();
  });

  it('does not double-decrement unread count when a Realtime UPDATE refetches count before markAsRead or markMultipleAsRead HTTP completes', async () => {
    const queryClient = createTestQueryClient();
    const userId = 'user-1';
    let serverUnreadCount = 3;

    mockGetNotificationCountWithSettings.mockImplementation(
      async () => serverUnreadCount
    );

    let resolveMarkAsRead: (() => void) | undefined;
    mockMarkNotificationAsRead.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolveMarkAsRead = resolve;
        })
    );

    let resolveMarkMultiple: (() => void) | undefined;
    mockMarkNotificationsAsRead.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolveMarkMultiple = resolve;
        })
    );

    let latestBadgeCount = 0;
    let hookResult: ReturnType<typeof useEnhancedNotifications> | undefined;

    function TestConsumer() {
      const badge = useNotificationBadge(userId);
      hookResult = useEnhancedNotifications(userId);
      latestBadgeCount = badge.count;
      return null;
    }

    const { unmount } = render(
      <QueryClientProvider client={queryClient}>
        <NotificationRealtimeProvider userId={userId}>
          <TestConsumer />
        </NotificationRealtimeProvider>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(latestBadgeCount).toBe(3);
    });

    act(() => {
      mockChannels[0].emitStatus('SUBSCRIBED');
    });

    // 1. Single markAsRead race: Realtime UPDATE refetches server count (2) BEFORE HTTP resolves
    act(() => {
      hookResult!.markAsRead('notif-1');
    });

    await waitFor(() => {
      expect(latestBadgeCount).toBe(2);
    });

    serverUnreadCount = 2;
    act(() => {
      mockChannels[0].emitEvent('UPDATE', {
        new: { id: 'notif-1', user_id: userId, read: true },
      });
    });

    await waitFor(() => {
      expect(latestBadgeCount).toBe(2);
    });

    await act(async () => {
      resolveMarkAsRead?.();
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(hookResult?.isMarkingAsRead).toBe(false);
    });

    // Must stay at 2 (not double-decremented to 1)
    expect(latestBadgeCount).toBe(2);

    // 2. Bulk markMultipleAsRead race: Realtime UPDATE refetches server count (0) BEFORE HTTP resolves
    act(() => {
      hookResult!.markMultipleAsRead(['notif-2', 'notif-3']);
    });

    await waitFor(() => {
      expect(latestBadgeCount).toBe(0);
    });

    serverUnreadCount = 0;
    act(() => {
      mockChannels[0].emitEvent('UPDATE', {
        new: { id: 'notif-2', user_id: userId, read: true },
      });
    });

    await act(async () => {
      resolveMarkMultiple?.();
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(hookResult?.isMarkingMultipleAsRead).toBe(false);
    });

    expect(latestBadgeCount).toBe(0);

    unmount();
  });
});
