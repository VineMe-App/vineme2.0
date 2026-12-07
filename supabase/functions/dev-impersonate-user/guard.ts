// Decides whether dev-impersonate-user may run. Kept free of Deno APIs so it can be
// unit tested with plain Node (see guard.test.ts).
//
// The function must fail closed. It runs only when ALL of these hold:
//   1. ALLOW_DEV_IMPERSONATION is exactly "true" (unset means off).
//   2. SUPABASE_URL is the local stack, or a hosted project whose ref is listed in
//      DEV_IMPERSONATION_PROJECT_REFS.
//   3. SUPABASE_URL is not the production project, whatever the other settings say.
// Separately, it only ever lists or signs in auth users flagged as seed data
// (app_metadata.seed === true): see isSeedUser.

export const PRODUCTION_PROJECT_REFS = ['knwlfuysipixbwuzvyen'];

const LOCAL_HOSTS = new Set([
  'localhost',
  '127.0.0.1',
  'kong', // SUPABASE_URL inside the local edge runtime container
  'host.docker.internal',
]);

export interface GuardEnv {
  ALLOW_DEV_IMPERSONATION?: string;
  DEV_IMPERSONATION_PROJECT_REFS?: string;
  SUPABASE_URL?: string;
}

export type GuardResult =
  | { allowed: true }
  | { allowed: false; reason: string };

function projectRefFromHost(host: string): string | null {
  const match = host.match(/^([a-z0-9]{20})\.supabase\.(co|in)$/);
  return match ? match[1] : null;
}

export function checkEnvironment(env: GuardEnv): GuardResult {
  if (env.ALLOW_DEV_IMPERSONATION !== 'true') {
    return { allowed: false, reason: 'Dev impersonation is not enabled here.' };
  }

  let host: string;
  try {
    host = new URL(env.SUPABASE_URL ?? '').hostname.toLowerCase();
  } catch {
    return { allowed: false, reason: 'SUPABASE_URL is missing or invalid.' };
  }

  const ref = projectRefFromHost(host);
  if (ref && PRODUCTION_PROJECT_REFS.includes(ref)) {
    return {
      allowed: false,
      reason: 'Dev impersonation never runs on production.',
    };
  }
  if (PRODUCTION_PROJECT_REFS.some((p) => host.includes(p))) {
    return {
      allowed: false,
      reason: 'Dev impersonation never runs on production.',
    };
  }

  if (LOCAL_HOSTS.has(host)) {
    return { allowed: true };
  }

  const allowedRefs = (env.DEV_IMPERSONATION_PROJECT_REFS ?? '')
    .split(',')
    .map((r) => r.trim().toLowerCase())
    .filter(Boolean);
  if (ref && allowedRefs.includes(ref)) {
    return { allowed: true };
  }

  return {
    allowed: false,
    reason: 'This project is not on the dev impersonation allowlist.',
  };
}

export function isSeedUser(
  user: { app_metadata?: Record<string, unknown> | null } | null | undefined
): boolean {
  return user?.app_metadata?.seed === true;
}
