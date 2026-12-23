const { getSentryExpoConfig } = require('@sentry/react-native/metro');
const path = require('path');

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, '../..');

const config = getSentryExpoConfig(projectRoot);

// Metro inlines public values into the export. Keep connected transforms
// separate from cached demo builds, including after a client key rotation.
if (process.env.EXPO_PUBLIC_EVENT_BOOKINGS === 'true') {
  const { createHash } = require('node:crypto');
  const project = createHash('sha256')
    .update(process.env.EXPO_PUBLIC_SUPABASE_URL ?? '')
    .update(process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '')
    .digest('hex');
  config.cacheVersion += '-events-' + project;
}

config.watchFolders = [monorepoRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(monorepoRoot, 'node_modules'),
];

module.exports = config;
