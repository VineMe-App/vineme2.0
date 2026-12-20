import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@/stores/auth';
import { subscribeToUserNotifications } from '@/services/notifications';

export type NotificationRealtimeConnectionState =
  | 'SUBSCRIBED'
  | 'TIMED_OUT'
  | 'CLOSED'
  | 'CHANNEL_ERROR';

export interface NotificationRealtimeContextValue {
  isSubscribed: boolean;
  connectionState: NotificationRealtimeConnectionState;
  userId?: string;
}

const DEFAULT_CONTEXT_VALUE: NotificationRealtimeContextValue = {
  isSubscribed: false,
  connectionState: 'CLOSED',
  userId: undefined,
};

const FALLBACK_COUNT_POLL_INTERVAL_MS = 30000;

const NotificationRealtimeContext =
  createContext<NotificationRealtimeContextValue>(DEFAULT_CONTEXT_VALUE);

export interface NotificationRealtimeProviderProps {
  children: ReactNode;
  userId?: string | null;
}

export function NotificationRealtimeProvider(
  props: NotificationRealtimeProviderProps
) {
  const { children } = props;
  const { user } = useAuthStore();
  const queryClient = useQueryClient();

  const hasUserIdProp = Object.prototype.hasOwnProperty.call(props, 'userId');
  const activeUserId = hasUserIdProp ? (props.userId ?? undefined) : user?.id;

  const [connectionState, setConnectionState] =
    useState<NotificationRealtimeConnectionState>('CLOSED');
  const [appState, setAppState] = useState<AppStateStatus>(
    AppState.currentState || 'active'
  );

  // Track app foreground/background state for fallback polling
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextAppState) => {
      setAppState(nextAppState);
    });

    return () => {
      subscription?.remove();
    };
  }, []);

  // Own the single Supabase Realtime notification channel for the signed-in user
  useEffect(() => {
    if (!activeUserId) {
      setConnectionState('CLOSED');
      return;
    }

    let isActive = true;
    let hasSubscribedOnce = false;
    let shouldReconcileOnSubscribe = false;
    setConnectionState('CLOSED');

    const invalidateNotifications = () => {
      if (!isActive) return;

      queryClient.invalidateQueries({
        queryKey: ['notifications', 'count', activeUserId, { read: false }],
      });
      queryClient.invalidateQueries({
        queryKey: ['notifications', 'list', activeUserId],
      });
      queryClient.invalidateQueries({
        queryKey: ['notifications', 'unread', activeUserId],
      });
    };

    const subscription = subscribeToUserNotifications({
      userId: activeUserId,
      onNotificationReceived: invalidateNotifications,
      onNotificationUpdated: invalidateNotifications,
      onNotificationDeleted: invalidateNotifications,
      onConnectionStateChange: (state) => {
        if (!isActive) return;
        setConnectionState(state);

        if (state === 'SUBSCRIBED') {
          if (shouldReconcileOnSubscribe) {
            shouldReconcileOnSubscribe = false;
            invalidateNotifications();
          }
          hasSubscribedOnce = true;
        } else if (
          hasSubscribedOnce ||
          state === 'TIMED_OUT' ||
          state === 'CHANNEL_ERROR'
        ) {
          shouldReconcileOnSubscribe = true;
        }
      },
    });

    return () => {
      isActive = false;
      subscription.unsubscribe();
      setConnectionState('CLOSED');
    };
  }, [activeUserId, queryClient]);

  // Manage fallback 30s unread-count polling in one place:
  // only run when realtime is NOT SUBSCRIBED and the app is in the foreground.
  useEffect(() => {
    if (
      !activeUserId ||
      connectionState === 'SUBSCRIBED' ||
      appState !== 'active'
    ) {
      return;
    }

    const intervalId = setInterval(() => {
      queryClient.invalidateQueries({
        queryKey: ['notifications', 'count', activeUserId, { read: false }],
      });
    }, FALLBACK_COUNT_POLL_INTERVAL_MS);

    return () => {
      clearInterval(intervalId);
    };
  }, [activeUserId, connectionState, appState, queryClient]);

  const contextValue = useMemo<NotificationRealtimeContextValue>(
    () => ({
      isSubscribed: !!activeUserId && connectionState === 'SUBSCRIBED',
      connectionState,
      userId: activeUserId,
    }),
    [activeUserId, connectionState]
  );

  return (
    <NotificationRealtimeContext.Provider value={contextValue}>
      {children}
    </NotificationRealtimeContext.Provider>
  );
}

export function useNotificationRealtime(): NotificationRealtimeContextValue {
  return useContext(NotificationRealtimeContext);
}
