import React, { useEffect } from 'react';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, render, waitFor } from '@testing-library/react-native';
import {
  QueryClient,
  QueryClientProvider,
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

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

const activeChannels = new Set<MockChannel>();
const createdChannels: MockChannel[] = [];

const mockChannel = jest.fn((name: string) => {
  const channel: MockChannel = {
    name,
    state: 'SUBSCRIBED',
    handlers: {},
    on: jest.fn((_type: string, filter: { event: PostgresEvent }, cb: any) => {
      channel.handlers[filter.event] = cb;
      return channel;
    }),
    subscribe: jest.fn((cb?: (status: ChannelStatus) => void) => {
      channel.statusCallback = cb;
      cb?.('SUBSCRIBED');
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
  createdChannels.push(channel);
  activeChannels.add(channel);
  return channel;
});

const mockRemoveChannel = jest.fn(async (channel: MockChannel) => {
  activeChannels.delete(channel);
  return 'ok';
});

jest.mock('react-native', () => ({
  Platform: {
    OS: 'ios',
    select: jest.fn((obj: any) => obj.ios || obj.default),
  },
  AppState: {
    currentState: 'active',
    addEventListener: jest.fn(() => ({ remove: jest.fn() })),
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

jest.mock('expo-device', () => ({ isDevice: false }));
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

jest.mock('../../stores/auth', () => ({
  useAuthStore: jest.fn(() => ({ user: null, userProfile: null })),
}));

const mockGetNotificationCountWithSettings = jest.fn(async () => 4);
const mockGetUserNotificationsPaginatedWithSettings = jest.fn(async () => ({
  notifications: [],
  hasMore: false,
  total: 0,
}));
const mockGetUnreadNotificationsWithSettings = jest.fn(async () => []);

jest.mock('../../services/notifications', () => {
  const actual = jest.requireActual(
    '../../services/notifications'
  ) as typeof import('../../services/notifications');
  return {
    ...actual,
    getNotificationCountWithSettings: () =>
      mockGetNotificationCountWithSettings(),
    getUserNotificationsPaginatedWithSettings: () =>
      mockGetUserNotificationsPaginatedWithSettings(),
    getUnreadNotificationsWithSettings: () =>
      mockGetUnreadNotificationsWithSettings(),
  };
});

import { subscribeToUserNotifications } from '../../services/notifications';
import { NotificationRealtimeProvider } from '../NotificationRealtimeProvider';
import {
  useEnhancedNotifications,
  useNotificationBadge,
} from '../../hooks/useNotifications';

interface BenchmarkMetrics {
  homeInitialCountFetches: number;
  homeInitialListFetches: number;
  homeInitialUnreadFetches: number;
  peakChannelsCreated: number;
  activeChannelsOnNotificationsScreen: number;
  removeChannelCallsOnReturnHome: number;
  activeChannelsAfterReturnHome: number;
  insertInvalidationCalls: number;
  insertRefetchQueriesCalls: number;
  insertNetworkFetches: number;
}

function createQueryClient() {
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

function resetCounters() {
  jest.clearAllMocks();
  activeChannels.clear();
  createdChannels.length = 0;
}

/**
 * Legacy pre-refactor behavior reproduced as a baseline for before-and-after benchmarking:
 * - Each mount of useEnhancedNotifications opened a realtime channel and called removeChannel on unmount
 * - INSERT called both invalidateQueries and refetchQueries
 * - useNotificationBadge delegated directly to useEnhancedNotifications
 */
function useLegacyEnhancedNotifications(userId: string) {
  const queryClient = useQueryClient();

  useEffect(() => {
    const subscription = subscribeToUserNotifications({
      userId,
      onNotificationReceived: () => {
        queryClient.invalidateQueries({
          queryKey: ['notifications', 'count', userId, { read: false }],
        });
        queryClient.invalidateQueries({
          queryKey: ['notifications', 'list', userId],
        });
        queryClient.refetchQueries({
          queryKey: ['notifications', 'list', userId],
        });
        queryClient.invalidateQueries({
          queryKey: ['notifications', 'unread', userId],
        });
      },
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [userId, queryClient]);

  useQuery({
    queryKey: ['notifications', 'count', userId, { read: false }],
    queryFn: () => mockGetNotificationCountWithSettings(),
    enabled: !!userId,
  });

  useInfiniteQuery({
    queryKey: ['notifications', 'list', userId],
    queryFn: () => mockGetUserNotificationsPaginatedWithSettings(),
    initialPageParam: 0,
    getNextPageParam: () => undefined,
    enabled: !!userId,
  });

  useQuery({
    queryKey: ['notifications', 'unread', userId],
    queryFn: () => mockGetUnreadNotificationsWithSettings(),
    enabled: !!userId,
  });
}

describe('Notification realtime sync before-and-after benchmark', () => {
  beforeEach(() => {
    resetCounters();
  });

  it('proves reduced channels, zero removeChannel on navigation, zero redundant refetchQueries, and count-only Home fetches', async () => {
    const userId = 'bench-user-1';

    async function runScenario(
      mode: 'before' | 'after'
    ): Promise<BenchmarkMetrics> {
      resetCounters();
      const queryClient = createQueryClient();
      const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');
      const refetchSpy = jest.spyOn(queryClient, 'refetchQueries');

      function LegacyHomeScreen() {
        useLegacyEnhancedNotifications(userId);
        return null;
      }

      function RefactoredHomeScreen() {
        useNotificationBadge(userId);
        return null;
      }

      function LegacyNotificationsScreen() {
        useLegacyEnhancedNotifications(userId);
        return null;
      }

      function RefactoredNotificationsScreen() {
        useEnhancedNotifications(userId);
        return null;
      }

      function AppShell({ onNotifications }: { onNotifications: boolean }) {
        const HomeComponent =
          mode === 'before' ? LegacyHomeScreen : RefactoredHomeScreen;
        const NotificationsComponent =
          mode === 'before'
            ? LegacyNotificationsScreen
            : RefactoredNotificationsScreen;

        const content = (
          <>
            <HomeComponent />
            {onNotifications && <NotificationsComponent />}
          </>
        );

        return (
          <QueryClientProvider client={queryClient}>
            {mode === 'after' ? (
              <NotificationRealtimeProvider userId={userId}>
                {content}
              </NotificationRealtimeProvider>
            ) : (
              content
            )}
          </QueryClientProvider>
        );
      }

      // Step 1: Open Home tab
      const { rerender, unmount } = render(
        <AppShell onNotifications={false} />
      );

      await waitFor(() => {
        expect(mockGetNotificationCountWithSettings).toHaveBeenCalledTimes(1);
      });

      const homeInitialCountFetches =
        mockGetNotificationCountWithSettings.mock.calls.length;
      const homeInitialListFetches =
        mockGetUserNotificationsPaginatedWithSettings.mock.calls.length;
      const homeInitialUnreadFetches =
        mockGetUnreadNotificationsWithSettings.mock.calls.length;

      // Step 2: Navigate Home -> /notifications (Home stays mounted underneath)
      rerender(<AppShell onNotifications />);

      await waitFor(() => {
        expect(
          mockGetUserNotificationsPaginatedWithSettings
        ).toHaveBeenCalled();
      });

      const peakChannelsCreated = mockChannel.mock.calls.length;
      const activeChannelsOnNotificationsScreen = activeChannels.size;

      // Step 3: Receive a live Realtime INSERT while both screens are mounted
      invalidateSpy.mockClear();
      refetchSpy.mockClear();
      mockGetNotificationCountWithSettings.mockClear();
      mockGetUserNotificationsPaginatedWithSettings.mockClear();
      mockGetUnreadNotificationsWithSettings.mockClear();

      act(() => {
        // Broadcast the INSERT event to all currently active channels
        Array.from(activeChannels).forEach((ch) =>
          ch.emitEvent('INSERT', { new: { id: 'n-live', user_id: userId } })
        );
      });

      await waitFor(() => {
        expect(mockGetNotificationCountWithSettings).toHaveBeenCalled();
      });

      const insertInvalidationCalls = invalidateSpy.mock.calls.length;
      const insertRefetchQueriesCalls = refetchSpy.mock.calls.filter(
        ([filters]) => !(filters as { type?: string } | undefined)?.type
      ).length;
      const insertNetworkFetches =
        mockGetNotificationCountWithSettings.mock.calls.length +
        mockGetUserNotificationsPaginatedWithSettings.mock.calls.length +
        mockGetUnreadNotificationsWithSettings.mock.calls.length;

      // Step 4: Navigate /notifications -> Home
      mockRemoveChannel.mockClear();
      rerender(<AppShell onNotifications={false} />);

      const removeChannelCallsOnReturnHome =
        mockRemoveChannel.mock.calls.length;
      const activeChannelsAfterReturnHome = activeChannels.size;

      unmount();

      return {
        homeInitialCountFetches,
        homeInitialListFetches,
        homeInitialUnreadFetches,
        peakChannelsCreated,
        activeChannelsOnNotificationsScreen,
        removeChannelCallsOnReturnHome,
        activeChannelsAfterReturnHome,
        insertInvalidationCalls,
        insertRefetchQueriesCalls,
        insertNetworkFetches,
      };
    }

    const before = await runScenario('before');
    const after = await runScenario('after');

    // Before baseline proves the original problems
    expect(before.homeInitialListFetches).toBe(1);
    expect(before.homeInitialUnreadFetches).toBe(1);
    expect(before.peakChannelsCreated).toBe(2);
    expect(before.activeChannelsOnNotificationsScreen).toBe(2);
    expect(before.removeChannelCallsOnReturnHome).toBe(1);
    expect(before.insertInvalidationCalls).toBe(6);
    expect(before.insertRefetchQueriesCalls).toBe(2);

    // After proves centralized realtime sync & split hooks meet all targets
    expect(after.homeInitialCountFetches).toBe(1);
    expect(after.homeInitialListFetches).toBe(0);
    expect(after.homeInitialUnreadFetches).toBe(0);
    expect(after.peakChannelsCreated).toBe(1);
    expect(after.activeChannelsOnNotificationsScreen).toBe(1);
    expect(after.removeChannelCallsOnReturnHome).toBe(0);
    expect(after.activeChannelsAfterReturnHome).toBe(1);
    expect(after.insertInvalidationCalls).toBe(3);
    expect(after.insertRefetchQueriesCalls).toBe(0);

    // Strict improvement assertions (regression guard)
    expect(after.peakChannelsCreated).toBeLessThan(before.peakChannelsCreated);
    expect(after.removeChannelCallsOnReturnHome).toBeLessThan(
      before.removeChannelCallsOnReturnHome
    );
    expect(after.insertInvalidationCalls).toBeLessThan(
      before.insertInvalidationCalls
    );
    expect(after.insertRefetchQueriesCalls).toBeLessThan(
      before.insertRefetchQueriesCalls
    );
    expect(after.insertNetworkFetches).toBeLessThanOrEqual(
      before.insertNetworkFetches
    );
  });
});
