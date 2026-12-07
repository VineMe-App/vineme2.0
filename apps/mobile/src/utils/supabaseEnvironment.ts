// Production Supabase project refs. Dev-only tools (user impersonation) refuse to run
// when the app points at one of these. The dev-impersonate-user Edge Function has its
// own server-side check (supabase/functions/dev-impersonate-user/guard.ts).
export const PRODUCTION_SUPABASE_REFS = ['knwlfuysipixbwuzvyen'];

export function isProductionSupabaseUrl(
  url: string | undefined | null
): boolean {
  if (!url) return false;
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return false;
  }
  return PRODUCTION_SUPABASE_REFS.some((ref) => host.startsWith(`${ref}.`));
}
