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
  if (!project || project.url !== eventsUrl) {
    throw new Error(
      'Configure the isolated VineMe Events project for this PR.'
    );
  }
  return {
    EXPO_PUBLIC_SUPABASE_URL: project.url,
    EXPO_PUBLIC_SUPABASE_ANON_KEY: project.key,
    EXPO_PUBLIC_EVENT_BOOKINGS: 'true',
  };
}

const eventsUrl = 'https://blcdwyxczkirobopldif.supabase.co';
// Public key metadata only. Never request a list of revealed project keys.
const publishableId = '6f160705-2aa4-40dd-965d-177c733cce32';

async function resolveMobilePreview(env, request = fetch) {
  if (env.EVENTS_PR !== 'true') return {};
  if (env.APP_VARIANT !== 'development') {
    throw new Error('Events PR updates require the development client.');
  }
  if (env.EVENTS_SUPABASE_URL || env.EVENTS_SUPABASE_PUBLISHABLE_KEY) {
    return mobilePreview(env);
  }

  const failed = new Error(
    'Cannot load the Events publishable key. Set EVENTS_SUPABASE_URL and EVENTS_SUPABASE_PUBLISHABLE_KEY in EAS development.'
  );
  if (!env.SUPABASE_ACCESS_TOKEN) throw failed;
  const response = await request(
    `https://api.supabase.com/v1/projects/blcdwyxczkirobopldif/api-keys/${publishableId}?reveal=true`,
    {
      headers: { Authorization: `Bearer ${env.SUPABASE_ACCESS_TOKEN}` },
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    }
  );
  if (!response.ok) {
    console.error(
      `Events publishable key lookup returned HTTP ${response.status}.`
    );
    throw failed;
  }
  const key = await response.json();
  if (key.id !== publishableId || key.type !== 'publishable' || key.disabled) {
    throw failed;
  }
  return mobilePreview({
    APP_VARIANT: env.APP_VARIANT,
    EVENTS_PR: env.EVENTS_PR,
    EVENTS_SUPABASE_URL: eventsUrl,
    EVENTS_SUPABASE_PUBLISHABLE_KEY: key.api_key,
  });
}

function verifyBundles(env, dir = 'dist') {
  if (env.EVENTS_PR !== 'true') return;
  const { readFileSync } = require('node:fs');
  const { join } = require('node:path');
  const { fileMetadata } = JSON.parse(
    readFileSync(join(dir, 'metadata.json'), 'utf8')
  );
  for (const platform of ['ios', 'android']) {
    const bundle = readFileSync(join(dir, fileMetadata[platform].bundle));
    if (
      env.EXPO_PUBLIC_EVENT_BOOKINGS !== 'true' ||
      env.EXPO_PUBLIC_SUPABASE_URL !== eventsUrl ||
      !bundle.includes(eventsUrl) ||
      !bundle.includes(env.EXPO_PUBLIC_SUPABASE_ANON_KEY) ||
      !bundle.includes('my_church_event_calendar')
    ) {
      throw new Error(`Check the Events connection in the ${platform} update.`);
    }
    console.log(
      `Verified the VineMe Events calendar and project in the ${platform} bundle.`
    );
  }
}

async function run() {
  if (process.argv[2] === '--verify') return verifyBundles(process.env);
  const { execFileSync } = require('node:child_process');
  const overrides = await resolveMobilePreview(process.env);
  for (const [name, value] of Object.entries(overrides)) {
    execFileSync('set-env', [name, value], { stdio: 'ignore' });
  }
}

if (require.main === module) {
  run().catch(() => {
    console.error(
      'Events preview configuration failed. Check EAS development settings and the Events bundle before sharing a QR code.'
    );
    process.exitCode = 1;
  });
}

module.exports = {
  webPreview,
  mobilePreview,
  resolveMobilePreview,
  verifyBundles,
};
