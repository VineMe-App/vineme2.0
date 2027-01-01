import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import {
  useQuery,
  useMutation,
  useQueryClient,
  useInfiniteQuery,
  type InfiniteData,
} from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from '@/utils/constants';
import {
  registerForPushNotifications,
  registerForPushNotificationsIfEnabled,
  unregisterFromPushNotifications,
  handleNotificationResponse,
  getNotificationSettings,
  updateNotificationSettings,
  sendEventReminderNotification,
  cancelNotification,
  getUnreadNotificationsWithSettings,
  getUserNotifications,
  markNotificationAsRead,
  markNotificationsAsRead,
  markAllNotificationsAsRead,
  getAdminNotificationCounts,
  // Enhanced notification service methods
  getUserNotificationsPaginatedWithSettings,
  getNotificationCountWithSettings,
  deleteNotification,
  deleteMultipleNotifications,
  getEnhancedNotificationSettings,
  updateEnhancedNotificationSettings,
} from '../services/notifications';
import { useNotificationRealtime } from '../providers/NotificationRealtimeProvider';
import { useAuthStore } from '../stores/auth';
import { supabase } from '../services/supabase';
import { validateActionUrl } from '../utils/notificationFormatting';
import type {
  Notification,
  NotificationQueryOptions,
  NotificationSettings,
} from '../types/notifications';

/**
 * Hook for managing push notifications
 */
export const useNotifications = () => {
  const router = useRouter();
  const { user, userProfile } = useAuthStore();
  const queryClient = useQueryClient();
  const notificationListener = useRef<Notifications.Subscription | undefined>(
    undefined
  );
  const responseListener = useRef<Notifications.Subscription | undefined>(
    undefined
  );
  const [onboardingCompleted, setOnboardingCompleted] = useState<
    boolean | null
  >(null);
  const [hasPushToken, setHasPushToken] = useState<boolean | null>(null);

  // Load onboarding completion flag
  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEYS.ONBOARDING_COMPLETED)
      .then((v) => setOnboardingCompleted(v === 'true'))
      .catch(() => setOnboardingCompleted(false));
    AsyncStorage.getItem(STORAGE_KEYS.PUSH_TOKEN)
      .then((v) => setHasPushToken(!!v))
      .catch(() => setHasPushToken(false));
  }, []);

  // Register for notifications when user is authenticated
  useEffect(() => {
    if (user?.id && (onboardingCompleted || hasPushToken === false)) {
      registerForPushNotificationsIfEnabled(user.id);
    }

    return () => {
      if (user?.id) {
        unregisterFromPushNotifications(user.id);
      }
    };
  }, [user?.id, onboardingCompleted, hasPushToken]);

  // Set up notification listeners
  useEffect(() => {
    // Listen for notifications received while app is running
    notificationListener.current =
      Notifications.addNotificationReceivedListener((notification) => {
        console.log('Notification received:', notification);
        // You can handle the notification here if needed
      });

    // Listen for user interactions with notifications
    responseListener.current =
      Notifications.addNotificationResponseReceivedListener((response) => {
        console.log(
          'Notification response:',
          response.notification.request.content.data
        );
        handleNotificationResponse(response, router);
      });

    return () => {
      notificationListener.current?.remove();
      responseListener.current?.remove();
    };
  }, [router]);

  return {
    registerForPushNotifications: (userId: string) =>
      registerForPushNotifications(userId),
    unregisterFromPushNotifications: (userId: string) =>
      unregisterFromPushNotifications(userId),
  };
};

/**
 * Hook for managing notification settings
 */
export const useLegacyNotificationSettings = (userId?: string) => {
  const queryClient = useQueryClient();

  const {
    data: settings,
    isLoading,
    error,
  } = useQuery({
    queryKey: ['notificationSettings', userId],
    queryFn: () => getNotificationSettings(userId!),
    enabled: !!userId,
  });

  const updateSettingsMutation = useMutation({
    mutationFn: (newSettings: {
      friend_requests?: boolean;
      event_reminders?: boolean;
      group_updates?: boolean;
    }) => updateNotificationSettings(userId!, newSettings),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['notificationSettings', userId],
      });
    },
  });

  return {
    settings,
    isLoading,
    error,
    updateSettings: updateSettingsMutation.mutate,
    isUpdating: updateSettingsMutation.isPending,
  };
};

/**
 * Hook for managing event reminders
 */
export const useEventReminders = () => {
  const scheduleReminderMutation = useMutation({
    mutationFn: ({
      eventId,
      eventTitle,
      eventDate,
      reminderMinutes = 60,
    }: {
      eventId: string;
      eventTitle: string;
      eventDate: string;
      reminderMinutes?: number;
    }) =>
      sendEventReminderNotification(
        eventId,
        eventTitle,
        eventDate,
        reminderMinutes
      ),
  });

  const cancelReminderMutation = useMutation({
    mutationFn: (notificationId: string) => cancelNotification(notificationId),
  });

  return {
    scheduleReminder: scheduleReminderMutation.mutate,
    cancelReminder: cancelReminderMutation.mutate,
    isScheduling: scheduleReminderMutation.isPending,
    isCancelling: cancelReminderMutation.isPending,
  };
};

/**
 * Hook for handling notification permissions
 */
export const useNotificationPermissions = () => {
  const checkPermissions = async () => {
    const { status } = await Notifications.getPermissionsAsync();
    return status === 'granted';
  };

  const requestPermissions = async () => {
    const { status } = await Notifications.requestPermissionsAsync();
    return status === 'granted';
  };

  return {
    checkPermissions,
    requestPermissions,
  };
};

/**
 * Enhanced hook for managing user notifications with real-time updates
 */
export const useEnhancedNotifications = (userId?: string) => {
  const queryClient = useQueryClient();
  const { isSubscribed: isRealtimeSubscribed, userId: realtimeUserId } =
    useNotificationRealtime();

  // Get unread notification count with live updates managed by NotificationRealtimeProvider
  const {
    data: unreadCount,
    isLoading: isLoadingCount,
    error: countError,
    refetch: refetchCount,
  } = useQuery({
    queryKey: ['notifications', 'count', userId, { read: false }],
    queryFn: () => getNotificationCountWithSettings(userId!, { read: false }),
    enabled: !!userId,
  });

  // Get paginated notifications with infinite query
  const {
    data: notificationsData,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading: isLoadingNotifications,
    error: notificationsError,
    refetch: refetchNotifications,
  } = useInfiniteQuery<
    {
      notifications: Notification[];
      hasMore: boolean;
      total: number;
    },
    Error,
    {
      notifications: Notification[];
      hasMore: boolean;
      total: number;
    },
    (string | undefined)[],
    number
  >({
    queryKey: ['notifications', 'list', userId],
    queryFn: ({ pageParam }: { pageParam: number }) =>
      getUserNotificationsPaginatedWithSettings({
        userId: userId!,
        limit: 20,
        offset: pageParam * 20,
      }),
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) => {
      return lastPage.hasMore ? allPages.length : undefined;
    },
    enabled: !!userId,
    refetchOnMount: true,
  });

  // Get unread notifications
  const {
    data: unreadNotifications,
    isLoading: isLoadingUnread,
    error: unreadError,
    refetch: refetchUnreadNotifications,
  } = useQuery({
    queryKey: ['notifications', 'unread', userId],
    queryFn: () => getUnreadNotificationsWithSettings(userId!),
    enabled: !!userId,
  });

  const getUnreadDecrementCount = (
    notificationIds: string[],
    assumeUnreadIfUncached: boolean
  ): number => {
    const uniqueIds = Array.from(new Set(notificationIds));
    const listData = queryClient.getQueryData<
      InfiniteData<{
        notifications: Notification[];
        hasMore: boolean;
        total: number;
      }>
    >(['notifications', 'list', userId]);
    const cachedById = new Map<string, Notification>();

    listData?.pages?.forEach((page) => {
      page.notifications.forEach((notification) => {
        cachedById.set(notification.id, notification);
      });
    });
    unreadNotifications?.forEach((notification) => {
      if (!cachedById.has(notification.id)) {
        cachedById.set(notification.id, notification);
      }
    });

    return uniqueIds.reduce((count, id) => {
      const cached = cachedById.get(id);
      if (!cached) {
        return assumeUnreadIfUncached ? count + 1 : count;
      }
      return cached.read ? count : count + 1;
    }, 0);
  };

  // Mark notification as read mutation
  const markAsReadMutation = useMutation({
    mutationFn: markNotificationAsRead,
    onMutate: async (notificationId: string) => {
      const countQueryKey = ['notifications', 'count', userId, { read: false }];
      await queryClient.cancelQueries({ queryKey: countQueryKey });
      const previousCount = queryClient.getQueryData<number>(countQueryKey);
      const decrementBy = getUnreadDecrementCount([notificationId], true);

      if (decrementBy > 0) {
        queryClient.setQueryData(
          countQueryKey,
          (oldCount: number | undefined) =>
            typeof oldCount === 'number'
              ? Math.max(0, oldCount - decrementBy)
              : oldCount
        );
      }

      return { previousCount };
    },
    onSuccess: (_, notificationId) => {
      // Update the notification in the cache
      queryClient.setQueryData(
        ['notifications', 'list', userId],
        (oldData: any) => {
          if (!oldData) return oldData;

          return {
            ...oldData,
            pages: oldData.pages.map((page: any) => ({
              ...page,
              notifications: page.notifications.map(
                (notification: Notification) =>
                  notification.id === notificationId
                    ? {
                        ...notification,
                        read: true,
                        read_at: new Date().toISOString(),
                      }
                    : notification
              ),
            })),
          };
        }
      );

      // Reconcile unread count and unread notifications with server state
      queryClient.invalidateQueries({
        queryKey: ['notifications', 'count', userId, { read: false }],
      });
      queryClient.invalidateQueries({
        queryKey: ['notifications', 'unread', userId],
      });
    },
    onError: (_error, _notificationId, context) => {
      const countQueryKey = ['notifications', 'count', userId, { read: false }];
      if (context?.previousCount !== undefined) {
        queryClient.setQueryData(countQueryKey, context.previousCount);
      }
      queryClient.invalidateQueries({ queryKey: countQueryKey });
    },
  });

  // Mark multiple notifications as read mutation
  const markMultipleAsReadMutation = useMutation({
    mutationFn: (notificationIds: string[]) =>
      markNotificationsAsRead(notificationIds),
    onMutate: async (notificationIds: string[]) => {
      const countQueryKey = ['notifications', 'count', userId, { read: false }];
      await queryClient.cancelQueries({ queryKey: countQueryKey });
      const previousCount = queryClient.getQueryData<number>(countQueryKey);
      const decrementBy = getUnreadDecrementCount(notificationIds, true);

      if (decrementBy > 0) {
        queryClient.setQueryData(
          countQueryKey,
          (oldCount: number | undefined) =>
            typeof oldCount === 'number'
              ? Math.max(0, oldCount - decrementBy)
              : oldCount
        );
      }

      return { previousCount };
    },
    onSuccess: (_, notificationIds) => {
      // Update notifications in cache
      queryClient.setQueryData(
        ['notifications', 'list', userId],
        (oldData: any) => {
          if (!oldData) return oldData;

          return {
            ...oldData,
            pages: oldData.pages.map((page: any) => ({
              ...page,
              notifications: page.notifications.map(
                (notification: Notification) =>
                  notificationIds.includes(notification.id)
                    ? {
                        ...notification,
                        read: true,
                        read_at: new Date().toISOString(),
                      }
                    : notification
              ),
            })),
          };
        }
      );

      // Reconcile unread count and unread notifications with server state
      queryClient.invalidateQueries({
        queryKey: ['notifications', 'count', userId, { read: false }],
      });
      queryClient.invalidateQueries({
        queryKey: ['notifications', 'unread', userId],
      });
    },
    onError: (_error, _notificationIds, context) => {
      const countQueryKey = ['notifications', 'count', userId, { read: false }];
      if (context?.previousCount !== undefined) {
        queryClient.setQueryData(countQueryKey, context.previousCount);
      }
      queryClient.invalidateQueries({ queryKey: countQueryKey });
    },
  });

  // Mark all notifications as read mutation
  const markAllAsReadMutation = useMutation({
    mutationFn: () => markAllNotificationsAsRead(userId!),
    onMutate: async () => {
      const countQueryKey = ['notifications', 'count', userId, { read: false }];
      await queryClient.cancelQueries({ queryKey: countQueryKey });
      const previousCount = queryClient.getQueryData<number>(countQueryKey);

      queryClient.setQueryData(countQueryKey, 0);

      return { previousCount };
    },
    onSuccess: () => {
      // Update all notifications in cache to read
      queryClient.setQueryData(
        ['notifications', 'list', userId],
        (oldData: any) => {
          if (!oldData) return oldData;

          return {
            ...oldData,
            pages: oldData.pages.map((page: any) => ({
              ...page,
              notifications: page.notifications.map(
                (notification: Notification) => ({
                  ...notification,
                  read: true,
                  read_at: new Date().toISOString(),
                })
              ),
            })),
          };
        }
      );

      // Reconcile unread count and unread notifications with server state
      queryClient.invalidateQueries({
        queryKey: ['notifications', 'count', userId, { read: false }],
      });
      queryClient.invalidateQueries({
        queryKey: ['notifications', 'unread', userId],
      });
    },
    onError: (_error, _variables, context) => {
      const countQueryKey = ['notifications', 'count', userId, { read: false }];
      if (context?.previousCount !== undefined) {
        queryClient.setQueryData(countQueryKey, context.previousCount);
      }
      queryClient.invalidateQueries({ queryKey: countQueryKey });
    },
  });

  // Delete notification mutation
  const deleteNotificationMutation = useMutation({
    mutationFn: deleteNotification,
    onMutate: async (notificationId: string) => {
      const countQueryKey = ['notifications', 'count', userId, { read: false }];
      await queryClient.cancelQueries({ queryKey: countQueryKey });
      const previousCount = queryClient.getQueryData<number>(countQueryKey);
      const decrementBy = getUnreadDecrementCount([notificationId], false);

      if (decrementBy > 0) {
        queryClient.setQueryData(
          countQueryKey,
          (oldCount: number | undefined) =>
            typeof oldCount === 'number'
              ? Math.max(0, oldCount - decrementBy)
              : oldCount
        );
      }

      return { previousCount };
    },
    onSuccess: (_, notificationId) => {
      // Remove notification from cache
      queryClient.setQueryData(
        ['notifications', 'list', userId],
        (oldData: any) => {
          if (!oldData) return oldData;

          return {
            ...oldData,
            pages: oldData.pages.map((page: any) => ({
              ...page,
              notifications: page.notifications.filter(
                (notification: Notification) =>
                  notification.id !== notificationId
              ),
            })),
          };
        }
      );

      // Reconcile unread count and unread notifications with server state
      queryClient.invalidateQueries({
        queryKey: ['notifications', 'count', userId, { read: false }],
      });
      queryClient.invalidateQueries({
        queryKey: ['notifications', 'unread', userId],
      });
    },
    onError: (_error, _notificationId, context) => {
      const countQueryKey = ['notifications', 'count', userId, { read: false }];
      if (context?.previousCount !== undefined) {
        queryClient.setQueryData(countQueryKey, context.previousCount);
      }
      queryClient.invalidateQueries({ queryKey: countQueryKey });
    },
  });

  // Delete multiple notifications mutation
  const deleteMultipleMutation = useMutation({
    mutationFn: (notificationIds: string[]) =>
      deleteMultipleNotifications(notificationIds),
    onMutate: async (notificationIds: string[]) => {
      const countQueryKey = ['notifications', 'count', userId, { read: false }];
      await queryClient.cancelQueries({ queryKey: countQueryKey });
      const previousCount = queryClient.getQueryData<number>(countQueryKey);
      const decrementBy = getUnreadDecrementCount(notificationIds, false);

      if (decrementBy > 0) {
        queryClient.setQueryData(
          countQueryKey,
          (oldCount: number | undefined) =>
            typeof oldCount === 'number'
              ? Math.max(0, oldCount - decrementBy)
              : oldCount
        );
      }

      return { previousCount };
    },
    onSuccess: (_, notificationIds) => {
      // Remove notifications from cache
      queryClient.setQueryData(
        ['notifications', 'list', userId],
        (oldData: any) => {
          if (!oldData) return oldData;

          return {
            ...oldData,
            pages: oldData.pages.map((page: any) => ({
              ...page,
              notifications: page.notifications.filter(
                (notification: Notification) =>
                  !notificationIds.includes(notification.id)
              ),
            })),
          };
        }
      );

      // Reconcile unread count and unread notifications with server state
      queryClient.invalidateQueries({
        queryKey: ['notifications', 'count', userId, { read: false }],
      });
      queryClient.invalidateQueries({
        queryKey: ['notifications', 'unread', userId],
      });
    },
    onError: (_error, _notificationIds, context) => {
      const countQueryKey = ['notifications', 'count', userId, { read: false }];
      if (context?.previousCount !== undefined) {
        queryClient.setQueryData(countQueryKey, context.previousCount);
      }
      queryClient.invalidateQueries({ queryKey: countQueryKey });
    },
  });

  // Flatten paginated notifications
  const allNotifications =
    notificationsData?.pages.flatMap((page) => page.notifications) || [];

  // Refresh all notification data
  const refreshNotifications = useCallback(async () => {
    await Promise.all([
      refetchNotifications(),
      refetchCount(),
      refetchUnreadNotifications(),
    ]);
  }, [refetchNotifications, refetchCount, refetchUnreadNotifications]);

  return {
    // Data
    notifications: allNotifications,
    unreadNotifications: unreadNotifications || [],
    unreadCount: unreadCount || 0,

    // Loading states
    isLoading: isLoadingNotifications || isLoadingCount,
    isLoadingMore: isFetchingNextPage,
    isLoadingUnread,

    // Pagination
    hasNextPage,
    fetchNextPage,

    // Actions
    markAsRead: markAsReadMutation.mutate,
    markMultipleAsRead: markMultipleAsReadMutation.mutate,
    markAllAsRead: markAllAsReadMutation.mutate,
    deleteNotification: deleteNotificationMutation.mutate,
    deleteMultiple: deleteMultipleMutation.mutate,
    refreshNotifications,

    // Action states
    isMarkingAsRead: markAsReadMutation.isPending,
    isMarkingMultipleAsRead: markMultipleAsReadMutation.isPending,
    isMarkingAllAsRead: markAllAsReadMutation.isPending,
    isDeleting: deleteNotificationMutation.isPending,
    isDeletingMultiple: deleteMultipleMutation.isPending,

    // Errors
    error: notificationsError || countError || unreadError,

    // Real-time subscription status
    isSubscribed: !!userId && isRealtimeSubscribed && realtimeUserId === userId,
  };
};

/**
 * Hook for managing admin notifications (legacy support)
 */
export const useAdminNotifications = (userId?: string) => {
  const queryClient = useQueryClient();

  // Get unread notifications
  const {
    data: unreadNotifications,
    isLoading: isLoadingUnread,
    error: unreadError,
  } = useQuery({
    queryKey: ['notifications', 'unread', userId],
    queryFn: () => getUnreadNotificationsWithSettings(userId!),
    enabled: !!userId,
    refetchInterval: 30000,
  });

  // Get all notifications
  const {
    data: allNotifications,
    isLoading: isLoadingAll,
    error: allError,
  } = useQuery({
    queryKey: ['admin-notifications', 'all', userId],
    queryFn: () => getUserNotifications(userId!),
    enabled: !!userId,
    refetchInterval: 60000, // Refetch every minute
  });

  // Get notification counts
  const {
    data: notificationCounts,
    isLoading: isLoadingCounts,
    error: countsError,
  } = useQuery({
    queryKey: ['admin-notifications', 'counts', userId],
    queryFn: () => getAdminNotificationCounts(userId!),
    enabled: !!userId,
    refetchInterval: 15000, // Refetch every 15 seconds for badge updates
  });

  // Mark notification as read mutation
  const markAsReadMutation = useMutation({
    mutationFn: markNotificationAsRead,
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['admin-notifications', userId],
      });
    },
  });

  // Mark all as read mutation
  const markAllAsReadMutation = useMutation({
    mutationFn: () => markAllNotificationsAsRead(userId!),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['admin-notifications', userId],
      });
    },
  });

  // Refresh notifications
  const refreshNotifications = () => {
    queryClient.invalidateQueries({
      queryKey: ['admin-notifications', userId],
    });
  };

  return {
    unreadNotifications: unreadNotifications || [],
    allNotifications: allNotifications || [],
    notificationCounts: notificationCounts || {
      group_requests: 0,
      join_requests: 0,
      total: 0,
    },
    isLoading: isLoadingUnread || isLoadingAll || isLoadingCounts,
    error: unreadError || allError || countsError,
    markAsRead: markAsReadMutation.mutate,
    markAllAsRead: markAllAsReadMutation.mutate,
    refreshNotifications,
    isMarkingAsRead:
      markAsReadMutation.isPending || markAllAsReadMutation.isPending,
  };
};

/**
 * Specialized hook for notification panel logic
 */
export const useNotificationPanel = (userId?: string) => {
  const [isVisible, setIsVisible] = useState(false);
  const [selectedNotifications, setSelectedNotifications] = useState<string[]>(
    []
  );
  const [filterType, setFilterType] = useState<'all' | 'unread' | 'read'>(
    'all'
  );

  const {
    notifications,
    unreadNotifications,
    unreadCount,
    isLoading,
    isLoadingMore,
    hasNextPage,
    fetchNextPage,
    markAsRead,
    markMultipleAsRead,
    markAllAsRead,
    deleteNotification,
    deleteMultiple,
    refreshNotifications,
    isMarkingAsRead,
    isMarkingMultipleAsRead,
    isMarkingAllAsRead,
    isDeleting,
    isDeletingMultiple,
    error,
  } = useEnhancedNotifications(userId);

  // Filter notifications based on current filter
  const filteredNotifications = useMemo(() => {
    switch (filterType) {
      case 'unread':
        return notifications.filter((n) => !n.read);
      case 'read':
        return notifications.filter((n) => n.read);
      default:
        return notifications;
    }
  }, [notifications, filterType]);

  // Panel actions
  const openPanel = useCallback(() => setIsVisible(true), []);
  const closePanel = useCallback(() => {
    setIsVisible(false);
    setSelectedNotifications([]);
  }, []);

  // Selection actions
  const toggleNotificationSelection = useCallback((notificationId: string) => {
    setSelectedNotifications((prev) =>
      prev.includes(notificationId)
        ? prev.filter((id) => id !== notificationId)
        : [...prev, notificationId]
    );
  }, []);

  const selectAllVisible = useCallback(() => {
    setSelectedNotifications(filteredNotifications.map((n) => n.id));
  }, [filteredNotifications]);

  const clearSelection = useCallback(() => {
    setSelectedNotifications([]);
  }, []);

  // Bulk actions
  const markSelectedAsRead = useCallback(() => {
    if (selectedNotifications.length > 0) {
      markMultipleAsRead(selectedNotifications);
      setSelectedNotifications([]);
    }
  }, [selectedNotifications, markMultipleAsRead]);

  const deleteSelected = useCallback(() => {
    if (selectedNotifications.length > 0) {
      deleteMultiple(selectedNotifications);
      setSelectedNotifications([]);
    }
  }, [selectedNotifications, deleteMultiple]);

  // Filter actions
  const setFilter = useCallback((filter: 'all' | 'unread' | 'read') => {
    setFilterType(filter);
    setSelectedNotifications([]);
  }, []);

  // Pull to refresh
  const onRefresh = useCallback(async () => {
    await refreshNotifications();
  }, [refreshNotifications]);

  // Load more notifications
  const loadMore = useCallback(() => {
    if (hasNextPage && !isLoadingMore) {
      fetchNextPage();
    }
  }, [hasNextPage, isLoadingMore, fetchNextPage]);

  return {
    // Panel state
    isVisible,
    openPanel,
    closePanel,

    // Data
    notifications: filteredNotifications,
    unreadCount,

    // Loading states
    isLoading,
    isLoadingMore,
    hasNextPage,

    // Selection
    selectedNotifications,
    toggleNotificationSelection,
    selectAllVisible,
    clearSelection,
    hasSelection: selectedNotifications.length > 0,

    // Actions
    markAsRead,
    markSelectedAsRead,
    markAllAsRead,
    deleteNotification,
    deleteSelected,
    onRefresh,
    loadMore,

    // Action states
    isMarkingAsRead,
    isMarkingMultipleAsRead,
    isMarkingAllAsRead,
    isDeleting,
    isDeletingMultiple,

    // Filtering
    filterType,
    setFilter,

    // Error
    error,
  };
};

/**
 * Specialized hook for notification badge count management
 */
export const useNotificationBadge = (userId?: string) => {
  const {
    data: unreadCount,
    isLoading,
    error,
  } = useQuery({
    queryKey: ['notifications', 'count', userId, { read: false }],
    queryFn: () => getNotificationCountWithSettings(userId!, { read: false }),
    enabled: !!userId,
  });

  // Ensure unreadCount is always a number (default to 0 if undefined or null)
  const count = typeof unreadCount === 'number' ? unreadCount : 0;

  // Format badge count for display (e.g., 99+ for counts over 99)
  const formattedCount = useMemo(() => {
    if (count === 0) return '';
    if (count > 99) return '99+';
    return count.toString();
  }, [count]);

  // Determine if badge should be visible
  const shouldShowBadge = count > 0;

  return {
    count,
    formattedCount,
    shouldShowBadge,
    isLoading,
    error,
  };
};

/**
 * Specialized hook for notification settings management
 */
export const useNotificationSettings = (userId?: string) => {
  const queryClient = useQueryClient();

  // Get enhanced notification settings
  const {
    data: settings,
    isLoading,
    error,
  } = useQuery({
    queryKey: ['notification-settings', 'enhanced', userId],
    queryFn: () => getEnhancedNotificationSettings(userId!),
    enabled: !!userId,
  });

  // Update settings mutation
  const updateSettingsMutation = useMutation({
    mutationFn: async (
      newSettings: Partial<
        Omit<
          NotificationSettings,
          'id' | 'user_id' | 'created_at' | 'updated_at'
        >
      >
    ) => {
      // The service reports failure as false; throw so callers don't tell the
      // user their choice was saved when it wasn't.
      const saved = await updateEnhancedNotificationSettings(
        userId!,
        newSettings
      );
      if (!saved) throw new Error('Failed to save notification settings');
      return saved;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['notification-settings', 'enhanced', userId],
      });
    },
  });

  // Individual setting toggles
  const toggleSetting = useCallback(
    (
      setting: keyof Omit<
        NotificationSettings,
        'id' | 'user_id' | 'created_at' | 'updated_at'
      >
    ) => {
      if (settings) {
        updateSettingsMutation.mutate({
          [setting]: !settings[setting],
        });
      }
    },
    [settings, updateSettingsMutation]
  );

  // Bulk setting updates. Rejects if the save fails.
  const updateSettings = useCallback(
    (
      newSettings: Partial<
        Omit<
          NotificationSettings,
          'id' | 'user_id' | 'created_at' | 'updated_at'
        >
      >
    ) => {
      return updateSettingsMutation.mutateAsync(newSettings);
    },
    [updateSettingsMutation]
  );

  // Enable all notifications
  const enableAll = useCallback(() => {
    updateSettingsMutation.mutate({
      friend_requests: true,
      friend_request_accepted: true,
      group_requests: true,
      group_request_responses: true,
      join_requests: true,
      join_request_responses: true,
      referral_updates: true,
      event_reminders: true,
      push_notifications: true,
    });
  }, [updateSettingsMutation]);

  // Disable all notifications
  const disableAll = useCallback(() => {
    updateSettingsMutation.mutate({
      friend_requests: false,
      friend_request_accepted: false,
      group_requests: false,
      group_request_responses: false,
      join_requests: false,
      join_request_responses: false,
      referral_updates: false,
      event_reminders: false,
      push_notifications: false,
    });
  }, [updateSettingsMutation]);

  return {
    settings,
    isLoading,
    error,
    updateSettings,
    toggleSetting,
    enableAll,
    disableAll,
    isUpdating: updateSettingsMutation.isPending,
    updateError: updateSettingsMutation.error,
  };
};

/**
 * Specialized hook for handling notification navigation
 */
const resolveFriendRequestActionUrl = (
  actionUrl: string,
  fallbackUserId?: string
) => {
  if (!actionUrl) return undefined;

  // Extract path and query string separately
  const [path, queryString] = actionUrl.split('?');
  const query = queryString ? `?${queryString}` : '?fromNotification=1';

  // Older notifications used /profile/:id which no longer exists.
  const legacyProfileMatch = path.match(/^\/profile\/(.+)$/);
  if (legacyProfileMatch) {
    // Preserve query string from original actionUrl, or add fromNotification=1 if missing
    return `/user/${legacyProfileMatch[1]}${query}`;
  }

  // Some notifications pointed to the profile tab (/ (tabs)/profile) to open the modal.
  if (path === '/(tabs)/profile' && fallbackUserId) {
    // Preserve query string from original actionUrl, or add fromNotification=1 if missing
    return `/user/${fallbackUserId}${query}`;
  }

  // If no transformation needed, preserve original actionUrl (which should already have query string)
  // But ensure fromNotification=1 is present if query string exists
  if (queryString) {
    // Query string exists, preserve it (should already have fromNotification=1 from service)
    return actionUrl;
  }
  // No query string, add fromNotification=1
  return `${actionUrl}?fromNotification=1`;
};

const getDefaultNotificationTarget = (notification: Notification): string => {
  switch (notification.type) {
    case 'friend_request_received':
      return `/user/${notification.data.fromUserId}?fromNotification=1`;
    case 'friend_request_accepted':
      return `/user/${notification.data.acceptedByUserId}?fromNotification=1`;
    case 'group_request_submitted':
    case 'group_request_approved':
    case 'group_request_denied':
      return `/group/${notification.data.groupId}`;
    case 'join_request_received':
      return `/group/${notification.data.groupId}`;
    case 'join_request_approved':
    case 'join_request_denied':
    case 'group_member_added':
      return `/group/${notification.data.groupId}`;
    case 'referral_accepted':
      return `/user/${notification.data.referredUserId}`;
    case 'referral_joined_group':
      return `/group/${notification.data.groupId}`;
    case 'event_reminder':
      return `/event/${notification.data.eventId}`;
    default:
      return '/(tabs)';
  }
};

export const resolveNotificationTarget = (
  notification: Notification
): string => {
  if (notification.action_url) {
    let candidate = notification.action_url;
    if (
      notification.type === 'friend_request_received' ||
      notification.type === 'friend_request_accepted'
    ) {
      const resolved = resolveFriendRequestActionUrl(
        notification.action_url,
        notification.type === 'friend_request_received'
          ? notification.data.fromUserId
          : notification.data.acceptedByUserId
      );
      if (resolved) {
        candidate = resolved;
      }
    }

    if (validateActionUrl(candidate).isValid) {
      return candidate;
    }
  }

  const fallback = getDefaultNotificationTarget(notification);
  return validateActionUrl(fallback).isValid ? fallback : '/(tabs)';
};

export const useNotificationNavigation = () => {
  const router = useRouter();
  const { user, userProfile } = useAuthStore();

  // Handle notification press/tap
  const handleNotificationPress = useCallback(
    (notification: Notification) => {
      // Mark as read if not already read
      if (!notification.read) {
        markNotificationAsRead(notification.id);
      }

      const target = resolveNotificationTarget(notification);
      // Type assertion to satisfy router.push typings
      router.push(target as any);
    },
    [router]
  );

  // Validate navigation permissions
  const validateNavigationPermissions = useCallback(
    (notification: Notification): boolean => {
      if (!user || !userProfile) return false;

      // Basic validation - user should only navigate to their own notifications
      if (notification.user_id !== user.id) return false;

      // Additional validation based on notification type
      switch (notification.type) {
        case 'group_request_submitted':
          // Only church admins should see these
          return userProfile.roles?.includes('church_admin') || false;
        case 'join_request_received':
          // Only group leaders should see these
          // This would need additional group membership validation
          return true; // Simplified for now
        default:
          return true;
      }
    },
    [user, userProfile]
  );

  // Get navigation target without navigating
  const getNavigationTarget = useCallback(resolveNotificationTarget, []);

  return {
    handleNotificationPress,
    validateNavigationPermissions,
    getNavigationTarget,
  };
};
