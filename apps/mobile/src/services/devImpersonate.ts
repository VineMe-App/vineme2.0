import { supabase } from './supabase';
import { useAuthStore } from '../stores/auth';
import { permissionService } from './permissions';
import { queryClient } from '../providers/QueryProvider';
import { isProductionSupabaseUrl } from '../utils/supabaseEnvironment';

const PRODUCTION_BLOCKED =
  'Dev user impersonation is disabled when the app points at the production database.';

function assertNotProduction() {
  if (isProductionSupabaseUrl(process.env.EXPO_PUBLIC_SUPABASE_URL)) {
    throw new Error(PRODUCTION_BLOCKED);
  }
}

export interface DevUserItem {
  id: string;
  first_name: string | null;
  last_name: string | null;
  name: string | null;
  roles: string[];
  church_id: string | null;
  service_id: string | null;
  avatar_url: string | null;
  newcomer: boolean;
  created_at: string;
  email: string | null;
  phone: string | null;
  church?: { id: string; name: string } | null;
  service?: { id: string; name: string } | null;
}

// Lists seeded dummy users only. The Edge Function filters to auth users with
// app_metadata.seed = true; there is deliberately no fallback to querying
// public.users, which would list real people.
export async function fetchDevUsers(search?: string): Promise<DevUserItem[]> {
  assertNotProduction();

  const { data, error } = await supabase.functions.invoke<{
    ok: boolean;
    users?: DevUserItem[];
    error?: string;
  }>('dev-impersonate-user', {
    body: { action: 'list', search },
  });

  if (!error && data?.ok && Array.isArray(data.users)) {
    return data.users;
  }

  let message = data?.error;
  if (!message && error && 'context' in (error as any)) {
    try {
      const parsed = await (error as any).context?.json?.();
      message = parsed?.error || parsed?.message;
    } catch {
      // ignore parse errors
    }
  }
  throw new Error(message || error?.message || 'Failed to load dev users');
}

export async function impersonateUser(userId: string): Promise<{
  success: boolean;
  error?: string;
  user?: any;
  profile?: any;
}> {
  try {
    assertNotProduction();
    const trimmedId = userId.trim();
    if (!trimmedId) {
      return { success: false, error: 'User ID cannot be empty' };
    }

    const { data, error } = await supabase.functions.invoke<{
      ok: boolean;
      session?: {
        access_token: string;
        refresh_token: string;
      };
      user?: any;
      profile?: any;
      error?: string;
    }>('dev-impersonate-user', {
      body: { action: 'login', userId: trimmedId },
    });

    if (error || !data?.ok || !data?.session) {
      let detailedMsg = data?.error;
      if (!detailedMsg && error) {
        if ('context' in (error as any)) {
          try {
            const ctx = (error as any).context;
            if (ctx && typeof ctx.json === 'function') {
              const parsed = await ctx.json();
              detailedMsg =
                parsed.error || parsed.message || JSON.stringify(parsed);
            } else if (ctx && typeof ctx.text === 'function') {
              detailedMsg = await ctx.text();
            }
          } catch {
            // ignore JSON parse errors
          }
        }
        if (!detailedMsg) {
          detailedMsg = error.message;
        }
      }
      const msg = detailedMsg || 'Failed to impersonate user';
      return { success: false, error: msg };
    }

    // Set the live session in the Supabase client
    const { error: sessionError } = await supabase.auth.setSession({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
    });

    if (sessionError) {
      return { success: false, error: sessionError.message };
    }

    // Invalidate client-side caches and reload state
    permissionService.clearUserCache();
    queryClient.clear();
    await useAuthStore.getState().loadUserProfile();

    return {
      success: true,
      user: data.user,
      profile: data.profile,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Unexpected error while impersonating user',
    };
  }
}
