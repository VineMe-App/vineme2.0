/**
 * Fingerprint settings for expo-updates (runtimeVersion policy "fingerprint").
 *
 * The Google Maps API keys come from EAS environment variables. They are
 * runtime values, not native code, and EAS can resolve them differently on
 * the workflow runner and the build server, which makes the runtime versions
 * disagree and fails the build ("Runtime version mismatch"). Leave them out
 * of the fingerprint. Rotating a key then needs a manual store build.
 *
 * @type {import('expo/fingerprint').Config}
 */
const config = {
  fileHookTransform: (source, chunk) => {
    if (
      source.type !== 'contents' ||
      source.id !== 'expoConfig' ||
      chunk == null
    ) {
      return chunk;
    }
    const expoConfig = JSON.parse(chunk.toString());
    if (expoConfig.ios?.config) delete expoConfig.ios.config.googleMapsApiKey;
    if (expoConfig.android?.config) delete expoConfig.android.config.googleMaps;
    return JSON.stringify(expoConfig);
  },
};

module.exports = config;
