import { ConfigContext, ExpoConfig } from 'expo/config';

// Set USE_EXPO_GO=true to run with Expo Go (disables native modules like react-native-maps)
// Set USE_EXPO_GO=false or leave unset to use development build (full native support)
const isExpoGo = process.env.USE_EXPO_GO === 'true';

// APP_VARIANT picks the app identity, so the dev, preview and live apps can
// sit side by side on one phone. Set by the build profiles in eas.json:
// - development: "VineMe (Dev)", com.pilotlight.vineme.dev (dev client)
// - preview:     "VineMe (Preview)", com.pilotlight.vineme.preview
// - unset:       "VineMe", com.pilotlight.vineme (production)
const variant = process.env.APP_VARIANT;
const isDev = variant === 'development';
const isPreview = variant === 'preview';
const appName = isDev
  ? 'VineMe (Dev)'
  : isPreview
    ? 'VineMe (Preview)'
    : 'VineMe';
const appId = isDev
  ? 'com.pilotlight.vineme.dev'
  : isPreview
    ? 'com.pilotlight.vineme.preview'
    : 'com.pilotlight.vineme';

export default ({ config }: ConfigContext): ExpoConfig => {
  const baseConfig: ExpoConfig = {
    ...config,
    name: appName,
    owner: 'tonaeko',
    slug: 'vineme-mobile-app',
    version: '2.0.3',
    // OTA updates (expo-updates). The fingerprint policy changes the runtime
    // version whenever native code or config changes, so an update is only
    // delivered to builds that can run it. See docs/guides/deployment.md (section 4).
    runtimeVersion: { policy: 'fingerprint' },
    updates: {
      url: 'https://u.expo.dev/d4bf96e9-a94f-464d-ad98-a1265703c652',
    },
    orientation: 'portrait',
    icon: './assets/icon.png',
    userInterfaceStyle: 'light',
    splash: {
      image: './assets/icon.png',
      resizeMode: 'contain',
      backgroundColor: '#2A2334',
    },
    assetBundlePatterns: ['**/*', 'assets/fonts/*.ttf'],
    ios: {
      supportsTablet: true,
      // Carried over from the hand-maintained ios/ folder when iOS moved to
      // prebuild (CNG). Keep in step with the SDKs the app ships.
      privacyManifests: {
        NSPrivacyAccessedAPITypes: [
          {
            NSPrivacyAccessedAPIType:
              'NSPrivacyAccessedAPICategoryFileTimestamp',
            NSPrivacyAccessedAPITypeReasons: ['C617.1', '0A2A.1', '3B52.1'],
          },
          {
            NSPrivacyAccessedAPIType:
              'NSPrivacyAccessedAPICategoryUserDefaults',
            NSPrivacyAccessedAPITypeReasons: ['CA92.1'],
          },
          {
            NSPrivacyAccessedAPIType:
              'NSPrivacyAccessedAPICategorySystemBootTime',
            NSPrivacyAccessedAPITypeReasons: ['35F9.1'],
          },
          {
            NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryDiskSpace',
            NSPrivacyAccessedAPITypeReasons: ['E174.1', '85F4.1'],
          },
        ],
        NSPrivacyCollectedDataTypes: [],
        NSPrivacyTracking: false,
      },
      bundleIdentifier: appId,
      ...(isExpoGo
        ? {}
        : {
            associatedDomains: [
              'applinks:vineme.app',
              'applinks:www.vineme.app',
            ],
            config: {
              // Only standard/exempt encryption (HTTPS): skips the TestFlight
              // export-compliance question on every build.
              usesNonExemptEncryption: false,
              // Enables Google Maps on iOS when using react-native-maps
              googleMapsApiKey: process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY,
            },
          }),
    },
    android: {
      permissions: ['com.google.android.gms.permission.AD_ID'],
      versionCode: 53,
      ...(isExpoGo
        ? {}
        : {
            config: {
              // Enables Google Maps on Android when using react-native-maps
              googleMaps: {
                apiKey: process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY,
              },
            },
          }),
      // Configure FCM for Android push notifications (optional)
      // Provide via EAS file env var GOOGLE_SERVICES_JSON when ready
      ...(process.env.GOOGLE_SERVICES_JSON_2
        ? { googleServicesFile: process.env.GOOGLE_SERVICES_JSON_2 }
        : {}),
      adaptiveIcon: {
        foregroundImage: './assets/adaptive-icon.png',
        backgroundColor: '#ffffff',
      },
      package: appId,
      ...(isExpoGo
        ? {}
        : {
            intentFilters: [
              {
                action: 'VIEW',
                data: [
                  {
                    scheme: 'https',
                    host: 'vineme.app',
                    pathPrefix: '/group/',
                  },
                  {
                    scheme: 'https',
                    host: 'www.vineme.app',
                    pathPrefix: '/group/',
                  },
                  {
                    scheme: 'https',
                    host: 'vineme.app',
                    pathPrefix: '/event/',
                  },
                  {
                    scheme: 'https',
                    host: 'www.vineme.app',
                    pathPrefix: '/event/',
                  },
                  {
                    scheme: 'https',
                    host: 'vineme.app',
                    pathPrefix: '/referral/',
                  },
                  {
                    scheme: 'https',
                    host: 'www.vineme.app',
                    pathPrefix: '/referral/',
                  },
                  {
                    scheme: 'https',
                    host: 'vineme.app',
                    pathPrefix: '/notifications',
                  },
                  {
                    scheme: 'https',
                    host: 'www.vineme.app',
                    pathPrefix: '/notifications',
                  },
                  {
                    scheme: 'https',
                    host: 'vineme.app',
                    pathPrefix: '/auth/',
                  },
                  {
                    scheme: 'https',
                    host: 'www.vineme.app',
                    pathPrefix: '/auth/',
                  },
                  {
                    scheme: 'https',
                    host: 'vineme.app',
                    pathPrefix: '/verify-email',
                  },
                  {
                    scheme: 'https',
                    host: 'www.vineme.app',
                    pathPrefix: '/verify-email',
                  },
                ],
                category: ['BROWSABLE', 'DEFAULT'],
                autoVerify: true,
              },
            ],
          }),
    },
    web: {
      favicon: './assets/favicon.png',
    },
    scheme: 'vineme',
    extra: {
      // Keep the Supabase URL and key out of this config. It feeds the
      // fingerprint, so a preview on another database would get a runtime
      // version no installed build has. The app reads the EXPO_PUBLIC_ values.
      isExpoGo, // Pass this flag to runtime code
      eas: {
        projectId: 'd4bf96e9-a94f-464d-ad98-a1265703c652',
      },
    },
    plugins: [
      'expo-router',
      'expo-secure-store',
      'expo-notifications',
      [
        'expo-location',
        {
          locationAlwaysAndWhenInUsePermission:
            'Allow VineMe to use your location to show nearby groups on the map.',
        },
      ],
      // Inject Google Maps API key from environment variable
      './plugins/withGoogleMapsApiKey',
      [
        '@sentry/react-native/expo',
        {
          url: 'https://de.sentry.io/',
          project: 'vineme-mobile',
          organization: 'vineme',
        },
      ],
    ],
    experiments: {
      typedRoutes: true,
    },
  };

  return baseConfig;
};
