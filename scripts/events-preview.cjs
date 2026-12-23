// Build-time only. The dashboard and the phone must use the same test project.
function eventsProject(env) {
  const url = env.EVENTS_SUPABASE_URL;
  const key = env.EVENTS_SUPABASE_PUBLISHABLE_KEY;
  if (!url && !key) return null;

  const project = /^https:\/\/([a-z0-9]{20})\.supabase\.co$/.exec(url ?? '');
  if (
    !project ||
    ['iacvrqgbtfnqkfserxmo', 'knwlfuysipixbwuzvyen'].includes(project[1]) ||
    !/^sb_publishable_[a-zA-Z0-9_-]+$/.test(key ?? '')
  ) {
    throw new Error(
      'Events preview requires an isolated Supabase project URL and its publishable key.'
    );
  }
  return { url, key };
}

function webPreview(env) {
  // Vercel scopes the pair to the Events PR head branch. Exclude custom
  // environments too, since staging can otherwise look like a preview.
  if (env.VERCEL_ENV !== 'preview' || env.VERCEL_TARGET_ENV !== 'preview')
    return {};
  const project = eventsProject(env);
  if (!project) return {};
  return {
    NEXT_PUBLIC_SUPABASE_URL: project.url,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: project.key,
  };
}

function mobilePreview(env) {
  if (env.APP_VARIANT !== 'development' || env.EVENTS_PR !== 'true') return {};
  const project = eventsProject(env);
  if (!project) return { EXPO_PUBLIC_EVENT_BOOKINGS: 'false' };
  return {
    EXPO_PUBLIC_SUPABASE_URL: project.url,
    EXPO_PUBLIC_SUPABASE_ANON_KEY: project.key,
    EXPO_PUBLIC_EVENT_BOOKINGS: 'true',
  };
}

if (require.main === module) {
  const { execFileSync } = require('node:child_process');
  for (const [name, value] of Object.entries(mobilePreview(process.env))) {
    execFileSync('set-env', [name, value], { stdio: 'ignore' });
  }
}

module.exports = { webPreview, mobilePreview };
