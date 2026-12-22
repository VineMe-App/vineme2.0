import Constants from 'expo-constants';

// A development client can run a bundled preview with __DEV__ turned off.
export const eventDemoEnabled =
  __DEV__ || Constants.expoConfig?.name === 'VineMe (Dev)';
