import Constants from 'expo-constants';

// A development client can run a bundled preview with __DEV__ turned off.
export const eventDemoEnabled =
  __DEV__ || Constants.expoConfig?.name === 'VineMe (Dev)';

// Opt in only when connected to a backend with the Events migrations.
// Release builds stay on the existing navigation regardless of this setting.
export const eventBookingsEnabled =
  eventDemoEnabled && process.env.EXPO_PUBLIC_EVENT_BOOKINGS === 'true';
