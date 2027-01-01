import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { supabase } from './supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from '../utils/constants';
import type {
  NotificationType,
  Notification,
  NotificationSettings,
} from '../types/database';

// Configure notification behavior
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

// Ensure Android notification channel exists
const ensureAndroidNotificationChannel = async () => {
  if (Platform.OS !== 'android') return;
  try {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'default',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#FF231F7C',
    });
  } catch (e) {
    console.warn(
      '[Notifications] Failed to set Android notification channel',
      e
    );
  }
};

export interface NotificationData {
  type:
    | NotificationType
    | 'friend_request'
    | 'event_reminder'
    | 'group_update'
    | 'group_request'
    | 'join_request'; // Legacy types for backward compatibility
  id: string;
  title: string;
  body: string;
  data?: Record<string, any>;
}

// Enhanced notification creation input
export interface CreateNotificationInput {
  user_id: string;
  type: NotificationType;
  title: string;
  body: string;
  data?: Record<string, any>;
  action_url?: string;
  expires_at?: string;
}

/**
 * Request notification permissions
 */
export const requestNotificationPermissions = async (): Promise<boolean> => {
  if (!Device.isDevice) {
    console.warn('Push notifications only work on physical devices');
    return false;
  }

  await ensureAndroidNotificationChannel();

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;

  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  if (finalStatus !== 'granted') {
    console.warn('Failed to get push token for push notification!');
    return false;
  }

  return true;
};

/**
 * Get the device's push notification token
 */
export const getPushToken = async (): Promise<string | null> => {
  try {
    // Skip web unless properly configured with VAPID; prevents runtime error on web
    if (Platform.OS === 'web') {
      return null;
    }

    const hasPermission = await requestNotificationPermissions();
    if (!hasPermission) return null;

    // On Android, FCM must be configured or Firebase will not initialize
    const googleServicesConfigured = Boolean(
      (Constants as any)?.expoConfig?.android?.googleServicesFile ||
        (Constants as any)?.android?.googleServicesFile
    );

    // Optional env-based override so you can enable only when configured
    const envPushEnabled = process.env.EXPO_PUBLIC_ENABLE_PUSH === 'true';

    if (
      Platform.OS === 'android' &&
      !googleServicesConfigured &&
      !envPushEnabled
    ) {
      console.warn(
        '[Notifications] Android push not configured (no google-services.json). Skipping token fetch.'
      );
      return null;
    }

    // On development builds, projectId must be provided explicitly
    const projectId =
      (Constants?.expoConfig as any)?.extra?.eas?.projectId ||
      (Constants as any)?.easConfig?.projectId;

    const token = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined
    );

    const tokenStr = token.data;
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.PUSH_TOKEN, tokenStr);
    } catch {}
    if (__DEV__) console.log('[Notifications] Expo push token:', tokenStr);
    return tokenStr;
  } catch (error) {
    // Common Android case: FCM not initialized. Provide a clearer hint.
    if (Platform.OS === 'android') {
      console.warn(
        'Error getting push token on Android. Ensure FCM is set up: https://docs.expo.dev/push-notifications/fcm-credentials/'
      );
    }
    // Downgrade to warn to reduce noise during development without FCM
    console.warn('Error getting push token:', error);
    return null;
  }
};

/**
 * Register device for push notifications
 */
export const registerForPushNotifications = async (
  userId: string
): Promise<void> => {
  try {
    const token = await getPushToken();
    if (!token) return;

    // Ensure a users row exists before attempting to upsert FK-dependent token
    const { data: userRow, error: userCheckError } = await supabase
      .from('users')
      .select('id')
      .eq('id', userId)
      .maybeSingle();

    if (userCheckError) {
      console.warn(
        '[Notifications] Skipping push token save: user check failed',
        userCheckError
      );
      return;
    }
    if (!userRow) {
      if (__DEV__)
        console.warn(
          '[Notifications] Skipping push token save: no users row yet'
        );
      return;
    }

    // Store the token in the database
    const { error } = await supabase.from('user_push_tokens').upsert(
      {
        user_id: userId,
        push_token: token,
        platform: Platform.OS,
        updated_at: new Date().toISOString(),
      },
      {
        onConflict: 'user_id,platform',
      }
    );

    if (error) {
      console.error('Error storing push token:', error);
    }
  } catch (error) {
    console.error('Error registering for push notifications:', error);
  }
};

/**
 * Register on app start, unless the user has switched push notifications off in
 * Communication & Security. If the setting can't be read we register anyway:
 * the push-notify Edge Function checks it again before sending.
 */
export const registerForPushNotificationsIfEnabled = async (
  userId: string
): Promise<void> => {
  const settings = await getEnhancedNotificationSettings(userId);
  if (settings?.push_notifications === false) return;
  await registerForPushNotifications(userId);
};

/**
 * Read stored Expo push token if available
 */
export const getStoredPushToken = async (): Promise<string | null> => {
  try {
    const v = await AsyncStorage.getItem(STORAGE_KEYS.PUSH_TOKEN);
    return v || null;
  } catch {
    return null;
  }
};

/**
 * Unregister device from push notifications
 */
export const unregisterFromPushNotifications = async (
  userId: string
): Promise<void> => {
  try {
    const { error } = await supabase
      .from('user_push_tokens')
      .delete()
      .eq('user_id', userId)
      .eq('platform', Platform.OS);

    if (error) {
      console.error('Error removing push token:', error);
    }
    await AsyncStorage.removeItem(STORAGE_KEYS.PUSH_TOKEN);
  } catch (error) {
    console.error('Error unregistering from push notifications:', error);
  }
};

/**
 * Schedule a local notification
 */
export const scheduleLocalNotification = async (
  notification: NotificationData,
  trigger?: Notifications.NotificationTriggerInput
): Promise<string> => {
  const notificationId = await Notifications.scheduleNotificationAsync({
    content: {
      title: notification.title,
      body: notification.body,
      data: {
        type: notification.type,
        id: notification.id,
        ...notification.data,
      },
    },
    trigger: trigger || null, // null means show immediately
  });

  return notificationId;
};

/**
 * Cancel a scheduled notification
 */
export const cancelNotification = async (
  notificationId: string
): Promise<void> => {
  await Notifications.cancelScheduledNotificationAsync(notificationId);
};

/**
 * Cancel all notifications
 */
export const cancelAllNotifications = async (): Promise<void> => {
  await Notifications.cancelAllScheduledNotificationsAsync();
};

/**
 * Handle notification response (when user taps notification)
 */
export const handleNotificationResponse = (
  response: Notifications.NotificationResponse,
  router: any
) => {
  const data = response.notification.request.content.data as any;
  const { actionUrl, type, id } = data;

  // this logic is handled when the notification is created
  // the actionUrl holds this data. we just need to route to it
  /* switch (type) {
    case 'friend_request_accepted':
    case 'friend_request_received':
      console.log(actionUrl, type);
      router.replace(actionUrl);
      break;
    case 'event_reminder':
      router.replace(`/event/${id}`);
      break;
    case 'group_update':
      router.replace(`/group/${id}`);
      break;
    case 'group_request':
      // Navigate to admin groups management screen
      router.replace('/(tabs)/profile'); // TODO: Update when admin screens are implemented
      break;
    case 'join_request':
      router.replace(`/group/${id}`);
      break;
    default:
      console.log('notification type: ', type);
      router.replace('/(tabs)');
  } */
  if (actionUrl) {
    router.replace(actionUrl);
    return;
  }

  // Fallback for legacy/local notifications that don't provide actionUrl
  switch (type) {
    case 'friend_request_accepted':
      router.replace(`/user/${data.acceptedByUserId || id}`);
      break;
    case 'friend_request_received':
      router.replace(`/user/${data.fromUserId || id}`);
      break;
    case 'event_reminder':
      router.replace(`/event/${data.eventId || id}`);
      break;
    case 'group_update':
      router.replace(`/group/${data.groupId || id}`);
      break;
    case 'group_request':
      // Navigate to admin groups management screen
      router.replace('/(tabs)/profile'); // TODO: Update when admin screens are implemented
      break;
    case 'join_request':
      router.replace(`/group/${data.groupId || id}`);
      break;
    default:
      router.replace('/(tabs)');
  }
};

/**
/**
 * Send an event reminder notification
 */
export const sendEventReminderNotification = async (
  eventId: string,
  eventTitle: string,
  eventDate: string,
  reminderMinutes: number = 60
): Promise<string | null> => {
  try {
    const eventDateTime = new Date(eventDate);
    const reminderTime = new Date(
      eventDateTime.getTime() - reminderMinutes * 60 * 1000
    );

    // Don't schedule if the reminder time is in the past
    if (reminderTime <= new Date()) {
      return null;
    }

    const notification: NotificationData = {
      type: 'event_reminder',
      id: eventId,
      title: 'Event Reminder',
      body: `${eventTitle} starts in ${reminderMinutes} minutes`,
      data: { eventId, eventTitle },
    };

    const notificationId = await scheduleLocalNotification(
      notification,
      // Cast to satisfy varying NotificationTriggerInput types across SDKs
      reminderTime as unknown as Notifications.NotificationTriggerInput
    );

    return notificationId;
  } catch (error) {
    console.error('Error scheduling event reminder:', error);
    return null;
  }
};

/**
 * Get notification settings for a user
 */
export const getNotificationSettings = async (userId: string) => {
  try {
    const { data, error } = await supabase
      .from('user_notification_settings')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      // Handle errors (including "not found" which is expected if user doesn't exist)
      if (error.code !== 'PGRST116') {
        // Not a "not found" error, log it
        console.error('Error fetching notification settings:', error);
      }
      return null;
    }

    return (
      data || {
        friend_requests: true,
        event_reminders: true,
        group_updates: true,
      }
    );
  } catch (error) {
    console.error('Error getting notification settings:', error);
    return null;
  }
};

/**
 * Update notification settings for a user
 */
export const updateNotificationSettings = async (
  userId: string,
  settings: {
    friend_requests?: boolean;
    event_reminders?: boolean;
    group_updates?: boolean;
  }
) => {
  try {
    const { error } = await supabase.from('user_notification_settings').upsert(
      {
        user_id: userId,
        ...settings,
        updated_at: new Date().toISOString(),
      },
      {
        onConflict: 'user_id',
      }
    );

    if (error) {
      console.error('Error updating notification settings:', error);
      return false;
    }

    return true;
  } catch (error) {
    console.error('Error updating notification settings:', error);
    return false;
  }
};

/**
 * Get unread notifications for a user
 */
export const getUnreadNotifications = async (userId: string) => {
  try {
    const { data, error } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', userId)
      .eq('read', false)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching unread notifications:', error);
      return [];
    }

    return data || [];
  } catch (error) {
    console.error('Error getting unread notifications:', error);
    return [];
  }
};

export const getUnreadNotificationsWithSettings = async (userId: string) => {
  try {
    const types = await getAllowedNotificationTypesForUser(userId);
    const { data, error } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', userId)
      .eq('read', false)
      .in('type', types)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching unread notifications:', error);
      return [];
    }

    return data || [];
  } catch (error) {
    console.error('Error getting unread notifications:', error);
    return [];
  }
};

/**
 * Get all notifications for a user
 */
export const getUserNotifications = async (
  userId: string,
  limit: number = 50
) => {
  try {
    const { data, error } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      console.error('Error fetching user notifications:', error);
      return [];
    }

    return data || [];
  } catch (error) {
    console.error('Error getting user notifications:', error);
    return [];
  }
};

/**
 * Mark notification as read
 */
export const markNotificationAsRead = async (notificationId: string) => {
  try {
    const { error } = await supabase
      .from('notifications')
      .update({ read: true, read_at: new Date().toISOString() })
      .eq('id', notificationId);

    if (error) {
      console.error('Error marking notification as read:', error);
      return false;
    }

    return true;
  } catch (error) {
    console.error('Error marking notification as read:', error);
    return false;
  }
};

/**
 * Mark all notifications as read for a user
 */
export const markAllNotificationsAsRead = async (userId: string) => {
  try {
    const { error } = await supabase
      .from('notifications')
      .update({ read: true, read_at: new Date().toISOString() })
      .eq('user_id', userId)
      .eq('read', false);

    if (error) {
      console.error('Error marking all notifications as read:', error);
      return false;
    }

    return true;
  } catch (error) {
    console.error('Error marking all notifications as read:', error);
    return false;
  }
};

/**
 * Get notification count by type for admin dashboard
 */
export const getAdminNotificationCounts = async (userId: string) => {
  try {
    const { data, error } = await supabase
      .from('notifications')
      .select('type')
      .eq('user_id', userId)
      .eq('read', false);

    if (error) {
      console.error('Error fetching admin notification counts:', error);
      return { group_requests: 0, join_requests: 0, total: 0 };
    }

    const counts = data?.reduce(
      (acc, notification) => {
        if (notification.type === 'group_request') {
          acc.group_requests++;
        } else if (notification.type === 'join_request') {
          acc.join_requests++;
        }
        acc.total++;
        return acc;
      },
      { group_requests: 0, join_requests: 0, total: 0 }
    ) || { group_requests: 0, join_requests: 0, total: 0 };

    return counts;
  } catch (error) {
    console.error('Error getting admin notification counts:', error);
    return { group_requests: 0, join_requests: 0, total: 0 };
  }
};

/**
 * Enhanced notification service methods for hooks
 *
 * Note: Cross-user notification creation is handled server-side by PostgreSQL
 * triggers on domain tables (`friendships`, `groups`, `users`, `group_memberships`)
 * and Edge Functions (`create-referred-user`, `group-leader-reminder-notifications`).
 */

/**
 * Get user notifications with pagination
 */
export const getUserNotificationsPaginated = async (
  options: NotificationQueryOptions
): Promise<{
  notifications: Notification[];
  hasMore: boolean;
  total: number;
}> => {
  try {
    const {
      userId,
      limit = 20,
      offset = 0,
      types,
      read,
      startDate,
      endDate,
      sortBy = 'created_at',
      sortOrder = 'desc',
    } = options;

    let query = supabase
      .from('notifications')
      .select('*', { count: 'exact' })
      .eq('user_id', userId);

    // Apply filters
    if (types && types.length > 0) {
      query = query.in('type', types);
    }

    if (read !== undefined) {
      query = query.eq('read', read);
    }

    if (startDate) {
      query = query.gte('created_at', startDate);
    }

    if (endDate) {
      query = query.lte('created_at', endDate);
    }

    // Apply sorting and pagination
    query = query
      .order(sortBy, { ascending: sortOrder === 'asc' })
      .range(offset, offset + limit - 1);

    const { data, error, count } = await query;

    if (error) {
      console.error('Error fetching paginated notifications:', error);
      return { notifications: [], hasMore: false, total: 0 };
    }

    const notifications = data || [];
    const total = count || 0;
    const hasMore = offset + limit < total;

    return { notifications, hasMore, total };
  } catch (error) {
    console.error('Error fetching paginated notifications:', error);
    return { notifications: [], hasMore: false, total: 0 };
  }
};

/**
 * Map notification settings to allowed notification types
 */
export const getAllowedNotificationTypesForUser = async (
  userId: string
): Promise<NotificationType[]> => {
  const settings = await getEnhancedNotificationSettings(userId);
  const allowed: NotificationType[] = [];
  if (!settings) {
    // Default: allow all known types when settings missing
    return [
      'friend_request_received',
      'friend_request_accepted',
      'group_request_submitted',
      'group_request_approved',
      'group_request_denied',
      'group_member_added',
      'join_request_received',
      'join_request_approved',
      'join_request_denied',
      'cannot_find_group_reported',
      'referral_received',
      'referral_accepted',
      'referral_joined_group',
      'event_reminder',
    ];
  }

  if (settings.friend_requests) allowed.push('friend_request_received');
  if (settings.friend_request_accepted) allowed.push('friend_request_accepted');
  if (settings.group_requests) allowed.push('group_request_submitted');
  if (settings.group_request_responses) {
    allowed.push('group_request_approved', 'group_request_denied');
  }
  // Always allow group member additions until a dedicated setting is introduced
  allowed.push('group_member_added');
  if (settings.join_requests) {
    allowed.push('join_request_received', 'referral_received');
  }
  if (settings.join_request_responses) {
    allowed.push('join_request_approved', 'join_request_denied');
  }
  if (settings.group_requests) {
    allowed.push('cannot_find_group_reported');
  }
  if (settings.referral_updates) {
    allowed.push('referral_accepted', 'referral_joined_group');
  }
  if (settings.event_reminders) allowed.push('event_reminder');
  return allowed;
};

/**
 * Settings-aware notifications pagination
 */
export const getUserNotificationsPaginatedWithSettings = async (
  options: NotificationQueryOptions
): Promise<{
  notifications: Notification[];
  hasMore: boolean;
  total: number;
}> => {
  const types = await getAllowedNotificationTypesForUser(options.userId);
  return getUserNotificationsPaginated({ ...options, types });
};

/**
 * Settings-aware notification count
 */
export const getNotificationCountWithSettings = async (
  userId: string,
  options?: { read?: boolean }
): Promise<number> => {
  const types = await getAllowedNotificationTypesForUser(userId);
  return getNotificationCount(userId, { types, read: options?.read });
};

/**
 * Get notification count for a user
 */
export const getNotificationCount = async (
  userId: string,
  options?: { types?: NotificationType[]; read?: boolean }
): Promise<number> => {
  try {
    let query = supabase
      .from('notifications')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId);

    if (options?.types && options.types.length > 0) {
      query = query.in('type', options.types);
    }

    if (options?.read !== undefined) {
      query = query.eq('read', options.read);
    }

    const { count, error } = await query;

    if (error) {
      console.error('Error getting notification count:', error);
      return 0;
    }

    return count || 0;
  } catch (error) {
    console.error('Error getting notification count:', error);
    return 0;
  }
};

/**
 * Mark multiple notifications as read
 */
export const markNotificationsAsRead = async (
  notificationIds: string[]
): Promise<boolean> => {
  try {
    const { error } = await supabase
      .from('notifications')
      .update({
        read: true,
        read_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .in('id', notificationIds);

    if (error) {
      console.error('Error marking notifications as read:', error);
      return false;
    }

    return true;
  } catch (error) {
    console.error('Error marking notifications as read:', error);
    return false;
  }
};

/**
 * Delete a single notification
 */
export const deleteNotification = async (
  notificationId: string
): Promise<boolean> => {
  try {
    const { error } = await supabase
      .from('notifications')
      .delete()
      .eq('id', notificationId);

    if (error) {
      console.error('Error deleting notification:', error);
      return false;
    }

    return true;
  } catch (error) {
    console.error('Error deleting notification:', error);
    return false;
  }
};

/**
 * Delete multiple notifications
 */
export const deleteMultipleNotifications = async (
  notificationIds: string[]
): Promise<boolean> => {
  try {
    const { error } = await supabase
      .from('notifications')
      .delete()
      .in('id', notificationIds);

    if (error) {
      console.error('Error deleting notifications:', error);
      return false;
    }

    return true;
  } catch (error) {
    console.error('Error deleting notifications:', error);
    return false;
  }
};

/**
 * Subscribe to real-time notification updates for a user
 */
// Legacy simple subscriber removed; use enhanced subscriber below.

/**
 * Get enhanced notification settings for a user
 */
export const getEnhancedNotificationSettings = async (
  userId: string
): Promise<NotificationSettings | null> => {
  try {
    const { data, error } = await supabase
      .from('user_notification_settings')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      // Handle errors (including "not found" which is expected if user doesn't exist)
      if (error.code !== 'PGRST116') {
        // Not a "not found" error, log it
        console.error('Error fetching enhanced notification settings:', error);
      }
      return null;
    }

    // Return default settings if none exist
    return (
      data || {
        id: '',
        user_id: userId,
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
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }
    );
  } catch (error) {
    console.error('Error getting enhanced notification settings:', error);
    return null;
  }
};

/**
 * Update enhanced notification settings for a user
 */
export const updateEnhancedNotificationSettings = async (
  userId: string,
  settings: Partial<
    Omit<NotificationSettings, 'id' | 'user_id' | 'created_at' | 'updated_at'>
  >
): Promise<boolean> => {
  try {
    const { error } = await supabase.from('user_notification_settings').upsert(
      {
        user_id: userId,
        ...settings,
        updated_at: new Date().toISOString(),
      },
      {
        onConflict: 'user_id',
      }
    );

    if (error) {
      console.error('Error updating enhanced notification settings:', error);
      return false;
    }

    return true;
  } catch (error) {
    console.error('Error updating enhanced notification settings:', error);
    return false;
  }
};

/**
 * Get unread notification count
 */
export const getUnreadNotificationCount = async (
  userId: string
): Promise<number> => {
  try {
    const { count, error } = await supabase
      .from('notifications')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('read', false);

    if (error) {
      console.error('Error getting unread count:', error);
      return 0;
    }

    return count || 0;
  } catch (error) {
    console.error('Error getting unread count:', error);
    return 0;
  }
};

// (duplicate implementations of enhanced settings removed below — see the earlier
// definitions at getEnhancedNotificationSettings/updateEnhancedNotificationSettings.)

/**
 * Enhanced Real-time Notification Subscriptions
 */

export interface NotificationSubscriptionOptions {
  userId: string;
  onNotificationReceived?: (notification: Notification) => void;
  onNotificationUpdated?: (notification: Notification) => void;
  onNotificationDeleted?: (notificationId: string) => void;
  onConnectionStateChange?: (
    state: 'SUBSCRIBED' | 'TIMED_OUT' | 'CLOSED' | 'CHANNEL_ERROR'
  ) => void;
  onError?: (error: Error) => void;
  autoReconnect?: boolean;
  reconnectDelay?: number;
  maxReconnectAttempts?: number;
}

export interface NotificationSubscription {
  unsubscribe: () => void;
  reconnect: () => Promise<void>;
  getConnectionState: () => string;
  isConnected: () => boolean;
}

/**
 * Subscribe to real-time notifications with enhanced features
 */
export const subscribeToUserNotifications = (
  options: NotificationSubscriptionOptions
): NotificationSubscription => {
  const {
    userId,
    onNotificationReceived,
    onNotificationUpdated,
    onNotificationDeleted,
    onConnectionStateChange,
    onError,
    autoReconnect = true,
    reconnectDelay = 5000,
    maxReconnectAttempts = 5,
  } = options;

  let subscription: any = null;
  let reconnectAttempts = 0;
  let reconnectTimer: NodeJS.Timeout | null = null;
  let isManuallyDisconnected = false;

  const createSubscription = () => {
    try {
      subscription = supabase
        .channel(`notifications:${userId}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'notifications',
            filter: `user_id=eq.${userId}`,
          },
          (payload) => {
            try {
              onNotificationReceived?.(payload.new as Notification);
            } catch (error) {
              console.error('Error in notification received callback:', error);
              onError?.(error as Error);
            }
          }
        )
        .on(
          'postgres_changes',
          {
            event: 'UPDATE',
            schema: 'public',
            table: 'notifications',
            filter: `user_id=eq.${userId}`,
          },
          (payload) => {
            try {
              onNotificationUpdated?.(payload.new as Notification);
            } catch (error) {
              console.error('Error in notification updated callback:', error);
              onError?.(error as Error);
            }
          }
        )
        .on(
          'postgres_changes',
          {
            event: 'DELETE',
            schema: 'public',
            table: 'notifications',
            filter: `user_id=eq.${userId}`,
          },
          (payload) => {
            try {
              onNotificationDeleted?.(payload.old?.id);
            } catch (error) {
              console.error('Error in notification deleted callback:', error);
              onError?.(error as Error);
            }
          }
        )
        .subscribe((status) => {
          onConnectionStateChange?.(status);

          if (status === 'SUBSCRIBED') {
            reconnectAttempts = 0; // Reset on successful connection
            if (reconnectTimer) {
              clearTimeout(reconnectTimer);
              reconnectTimer = null;
            }
          } else if (status === 'TIMED_OUT' || status === 'CHANNEL_ERROR') {
            if (
              autoReconnect &&
              !isManuallyDisconnected &&
              reconnectAttempts < maxReconnectAttempts
            ) {
              scheduleReconnect();
            }
          }
        });

      return subscription;
    } catch (error) {
      console.error('Error creating notification subscription:', error);
      onError?.(error as Error);
      return null;
    }
  };

  const scheduleReconnect = () => {
    if (reconnectTimer || isManuallyDisconnected) return;

    reconnectAttempts++;
    const delay =
      reconnectDelay * Math.pow(2, Math.min(reconnectAttempts - 1, 4)); // Exponential backoff

    console.log(
      `Scheduling notification subscription reconnect attempt ${reconnectAttempts}/${maxReconnectAttempts} in ${delay}ms`
    );

    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      if (!isManuallyDisconnected) {
        reconnect();
      }
    }, delay);
  };

  const reconnect = async (): Promise<void> => {
    try {
      if (subscription) {
        await supabase.removeChannel(subscription);
      }
      subscription = createSubscription();
    } catch (error) {
      console.error('Error reconnecting notification subscription:', error);
      onError?.(error as Error);

      if (autoReconnect && reconnectAttempts < maxReconnectAttempts) {
        scheduleReconnect();
      }
    }
  };

  const unsubscribe = () => {
    isManuallyDisconnected = true;

    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }

    if (subscription) {
      supabase.removeChannel(subscription);
      subscription = null;
    }
  };

  const getConnectionState = (): string => {
    return subscription?.state || 'CLOSED';
  };

  const isConnected = (): boolean => {
    return subscription?.state === 'SUBSCRIBED';
  };

  // Create initial subscription
  subscription = createSubscription();

  return {
    unsubscribe,
    reconnect,
    getConnectionState,
    isConnected,
  };
};

/**
 * Subscribe to notification count changes for a user
 */
export const subscribeToNotificationCount = (
  userId: string,
  callback: (count: number) => void
): (() => void) => {
  let currentCount = 0;

  const updateCount = async () => {
    try {
      const count = await getUnreadNotificationCount(userId);
      if (count !== currentCount) {
        currentCount = count;
        callback(count);
      }
    } catch (error) {
      console.error('Error updating notification count:', error);
    }
  };

  // Initial count
  updateCount();

  // Subscribe to changes
  const subscription = subscribeToUserNotifications({
    userId,
    onNotificationReceived: () => updateCount(),
    onNotificationUpdated: () => updateCount(),
    onNotificationDeleted: () => updateCount(),
    onError: (error) =>
      console.error('Notification count subscription error:', error),
  });

  return () => {
    subscription.unsubscribe();
  };
};

/**
 * Subscription manager for handling multiple notification subscriptions
 */
export class NotificationSubscriptionManager {
  private subscriptions: Map<string, NotificationSubscription> = new Map();
  private countSubscriptions: Map<string, () => void> = new Map();

  /**
   * Subscribe to notifications for a user
   */
  subscribe(
    userId: string,
    options: Omit<NotificationSubscriptionOptions, 'userId'>
  ): string {
    const subscriptionId = `notifications_${userId}_${Date.now()}`;

    const subscription = subscribeToUserNotifications({
      userId,
      ...options,
    });

    this.subscriptions.set(subscriptionId, subscription);
    return subscriptionId;
  }

  /**
   * Subscribe to notification count for a user
   */
  subscribeToCount(userId: string, callback: (count: number) => void): string {
    const subscriptionId = `count_${userId}_${Date.now()}`;

    const unsubscribe = subscribeToNotificationCount(userId, callback);
    this.countSubscriptions.set(subscriptionId, unsubscribe);

    return subscriptionId;
  }

  /**
   * Unsubscribe from a specific subscription
   */
  unsubscribe(subscriptionId: string): boolean {
    const subscription = this.subscriptions.get(subscriptionId);
    if (subscription) {
      subscription.unsubscribe();
      this.subscriptions.delete(subscriptionId);
      return true;
    }

    const countSubscription = this.countSubscriptions.get(subscriptionId);
    if (countSubscription) {
      countSubscription();
      this.countSubscriptions.delete(subscriptionId);
      return true;
    }

    return false;
  }

  /**
   * Unsubscribe from all subscriptions for a user
   */
  unsubscribeUser(userId: string): number {
    let unsubscribed = 0;

    // Unsubscribe notification subscriptions
    Array.from(this.subscriptions.entries()).forEach(([id, subscription]) => {
      if (id.includes(`_${userId}_`)) {
        subscription.unsubscribe();
        this.subscriptions.delete(id);
        unsubscribed++;
      }
    });

    // Unsubscribe count subscriptions
    Array.from(this.countSubscriptions.entries()).forEach(
      ([id, unsubscribe]) => {
        if (id.includes(`_${userId}_`)) {
          unsubscribe();
          this.countSubscriptions.delete(id);
          unsubscribed++;
        }
      }
    );

    return unsubscribed;
  }

  /**
   * Unsubscribe from all subscriptions
   */
  unsubscribeAll(): number {
    let unsubscribed = 0;

    // Unsubscribe all notification subscriptions
    Array.from(this.subscriptions.values()).forEach((subscription) => {
      subscription.unsubscribe();
      unsubscribed++;
    });
    this.subscriptions.clear();

    // Unsubscribe all count subscriptions
    Array.from(this.countSubscriptions.values()).forEach((unsubscribe) => {
      unsubscribe();
      unsubscribed++;
    });
    this.countSubscriptions.clear();

    return unsubscribed;
  }

  /**
   * Get connection status for all subscriptions
   */
  getConnectionStatus(): Record<string, string> {
    const status: Record<string, string> = {};

    Array.from(this.subscriptions.entries()).forEach(([id, subscription]) => {
      status[id] = subscription.getConnectionState();
    });

    return status;
  }

  /**
   * Reconnect all subscriptions
   */
  async reconnectAll(): Promise<void> {
    const reconnectPromises = Array.from(this.subscriptions.values()).map(
      (subscription) => subscription.reconnect()
    );

    await Promise.allSettled(reconnectPromises);
  }

  /**
   * Get subscription count
   */
  getSubscriptionCount(): {
    notifications: number;
    counts: number;
    total: number;
  } {
    return {
      notifications: this.subscriptions.size,
      counts: this.countSubscriptions.size,
      total: this.subscriptions.size + this.countSubscriptions.size,
    };
  }
}

// Global subscription manager instance
export const notificationSubscriptionManager =
  new NotificationSubscriptionManager();

/**
 * Cleanup function for component unmount
 */
export const cleanupNotificationSubscriptions = (userId?: string): number => {
  if (userId) {
    return notificationSubscriptionManager.unsubscribeUser(userId);
  } else {
    return notificationSubscriptionManager.unsubscribeAll();
  }
};

/**
 * Clean up expired notifications
 */
export const cleanupExpiredNotifications = async (): Promise<number> => {
  try {
    const { data, error } = await supabase
      .from('notifications')
      .delete()
      .lt('expires_at', new Date().toISOString())
      .select('id');

    if (error) {
      console.error('Error cleaning up expired notifications:', error);
      return 0;
    }

    return data?.length || 0;
  } catch (error) {
    console.error('Error cleaning up expired notifications:', error);
    return 0;
  }
};

/**
 * Enhanced CRUD Operations for Notifications
 */

/**
 * Mark multiple notifications as read with retry logic
 */
export const markNotificationsAsReadBatch = async (
  notificationIds: string[],
  maxRetries: number = 3
): Promise<{ success: string[]; failed: string[] }> => {
  const success: string[] = [];
  const failed: string[] = [];

  try {
    // Process in batches to avoid query size limits
    const batchSize = 100;
    for (let i = 0; i < notificationIds.length; i += batchSize) {
      const batch = notificationIds.slice(i, i + batchSize);
      let retries = 0;
      let batchSuccess = false;

      while (retries < maxRetries && !batchSuccess) {
        try {
          const { error } = await supabase
            .from('notifications')
            .update({
              read: true,
              read_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            })
            .in('id', batch);

          if (error) {
            throw error;
          }

          success.push(...batch);
          batchSuccess = true;
        } catch (error) {
          retries++;
          if (retries >= maxRetries) {
            console.error(
              `Failed to mark notifications as read after ${maxRetries} retries:`,
              error
            );
            failed.push(...batch);
          } else {
            // Wait before retrying (exponential backoff)
            await new Promise((resolve) =>
              setTimeout(resolve, Math.pow(2, retries) * 1000)
            );
          }
        }
      }
    }

    return { success, failed };
  } catch (error) {
    console.error('Error in batch mark as read operation:', error);
    return { success, failed: notificationIds };
  }
};

/**
 * Delete multiple notifications with soft delete option
 */
export const deleteNotificationsBatch = async (
  notificationIds: string[],
  softDelete: boolean = false
): Promise<{ success: string[]; failed: string[] }> => {
  const success: string[] = [];
  const failed: string[] = [];

  try {
    // Process in batches to avoid query size limits
    const batchSize = 100;
    for (let i = 0; i < notificationIds.length; i += batchSize) {
      const batch = notificationIds.slice(i, i + batchSize);

      try {
        if (softDelete) {
          // Soft delete by setting expires_at to current time
          const { error } = await supabase
            .from('notifications')
            .update({
              expires_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            })
            .in('id', batch);

          if (error) {
            throw error;
          }
        } else {
          // Hard delete
          const { error } = await supabase
            .from('notifications')
            .delete()
            .in('id', batch);

          if (error) {
            throw error;
          }
        }

        success.push(...batch);
      } catch (error) {
        console.error('Error deleting notification batch:', error);
        failed.push(...batch);
      }
    }

    return { success, failed };
  } catch (error) {
    console.error('Error in batch delete operation:', error);
    return { success, failed: notificationIds };
  }
};

/**
 * Advanced notification query with filtering and pagination
 */
export interface NotificationQueryOptions {
  userId: string;
  limit?: number;
  offset?: number;
  unreadOnly?: boolean;
  types?: NotificationType[];
  startDate?: string;
  endDate?: string;
  searchTerm?: string;
  sortBy?: 'created_at' | 'updated_at' | 'read_at';
  sortOrder?: 'asc' | 'desc';
}

export const queryNotifications = async (
  options: NotificationQueryOptions
): Promise<{
  notifications: Notification[];
  totalCount: number;
  hasMore: boolean;
}> => {
  try {
    const {
      userId,
      limit = 20,
      offset = 0,
      unreadOnly = false,
      types,
      startDate,
      endDate,
      searchTerm,
      sortBy = 'created_at',
      sortOrder = 'desc',
    } = options;

    let query = supabase
      .from('notifications')
      .select('*', { count: 'exact' })
      .eq('user_id', userId);

    // Apply filters
    if (unreadOnly) {
      query = query.eq('read', false);
    }

    if (types && types.length > 0) {
      query = query.in('type', types);
    }

    if (startDate) {
      query = query.gte('created_at', startDate);
    }

    if (endDate) {
      query = query.lte('created_at', endDate);
    }

    if (searchTerm) {
      query = query.or(
        `title.ilike.%${searchTerm}%,body.ilike.%${searchTerm}%`
      );
    }

    // Apply sorting and pagination
    query = query
      .order(sortBy, { ascending: sortOrder === 'asc' })
      .range(offset, offset + limit - 1);

    const { data, error, count } = await query;

    if (error) {
      console.error('Error querying notifications:', error);
      return { notifications: [], totalCount: 0, hasMore: false };
    }

    const totalCount = count || 0;
    const hasMore = offset + limit < totalCount;

    return {
      notifications: data || [],
      totalCount,
      hasMore,
    };
  } catch (error) {
    console.error('Error in notification query:', error);
    return { notifications: [], totalCount: 0, hasMore: false };
  }
};

/**
 * Get notification statistics for a user
 */
export interface NotificationStats {
  totalNotifications: number;
  unreadCount: number;
  readCount: number;
  countsByType: Record<NotificationType, number>;
  recentActivity: {
    today: number;
    thisWeek: number;
    thisMonth: number;
  };
}

export const getNotificationStats = async (
  userId: string
): Promise<NotificationStats> => {
  try {
    // Get all notifications for the user
    const { data: allNotifications, error } = await supabase
      .from('notifications')
      .select('type, read, created_at')
      .eq('user_id', userId);

    if (error) {
      console.error('Error fetching notification stats:', error);
      return {
        totalNotifications: 0,
        unreadCount: 0,
        readCount: 0,
        countsByType: {} as Record<NotificationType, number>,
        recentActivity: { today: 0, thisWeek: 0, thisMonth: 0 },
      };
    }

    const notifications = allNotifications || [];
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const thisWeek = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const thisMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    // Calculate statistics
    const stats: NotificationStats = {
      totalNotifications: notifications.length,
      unreadCount: notifications.filter((n) => !n.read).length,
      readCount: notifications.filter((n) => n.read).length,
      countsByType: {} as Record<NotificationType, number>,
      recentActivity: {
        today: 0,
        thisWeek: 0,
        thisMonth: 0,
      },
    };

    // Count by type and recent activity
    notifications.forEach((notification) => {
      // Count by type
      stats.countsByType[notification.type] =
        (stats.countsByType[notification.type] || 0) + 1;

      // Count recent activity
      const createdAt = new Date(notification.created_at);
      if (createdAt >= today) {
        stats.recentActivity.today++;
      }
      if (createdAt >= thisWeek) {
        stats.recentActivity.thisWeek++;
      }
      if (createdAt >= thisMonth) {
        stats.recentActivity.thisMonth++;
      }
    });

    return stats;
  } catch (error) {
    console.error('Error calculating notification stats:', error);
    return {
      totalNotifications: 0,
      unreadCount: 0,
      readCount: 0,
      countsByType: {} as Record<NotificationType, number>,
      recentActivity: { today: 0, thisWeek: 0, thisMonth: 0 },
    };
  }
};

/**
 * Archive old notifications (move to archive table or mark as archived)
 */
export const archiveOldNotifications = async (
  userId: string,
  olderThanDays: number = 30
): Promise<{ archived: number; errors: number }> => {
  try {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - olderThanDays);

    // For now, we'll use soft delete by setting expires_at
    // In a production system, you might move to an archive table
    const { data, error } = await supabase
      .from('notifications')
      .update({
        expires_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', userId)
      .lt('created_at', cutoffDate.toISOString())
      .eq('read', true) // Only archive read notifications
      .select('id');

    if (error) {
      console.error('Error archiving old notifications:', error);
      return { archived: 0, errors: 1 };
    }

    return { archived: data?.length || 0, errors: 0 };
  } catch (error) {
    console.error('Error in archive operation:', error);
    return { archived: 0, errors: 1 };
  }
};
