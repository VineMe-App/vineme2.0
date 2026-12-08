import Constants from 'expo-constants';

const DEV_APP_ID = 'com.pilotlight.vineme.dev';

/**
 * True in the "VineMe (Dev)" app (APP_VARIANT=development), whose bundle ID /
 * package ends in `.dev`. PR updates opened by QR code are release-mode
 * bundles (`__DEV__` is false), so this is how DevTools stays available there.
 * Never true in the preview or live apps.
 */
export function isDevApp(): boolean {
  const config = Constants.expoConfig;
  return (
    config?.ios?.bundleIdentifier === DEV_APP_ID ||
    config?.android?.package === DEV_APP_ID
  );
}

/** Show the DevTools overlay: local dev (Metro) or the VineMe (Dev) app. */
export function devToolsEnabled(): boolean {
  return __DEV__ || isDevApp();
}
