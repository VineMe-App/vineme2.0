// Supabase Edge Function: create-referred-user
// Securely creates an auth user and a public.users profile for referrals using the service role key.

// @ts-ignore - Deno is available in Supabase Edge Functions runtime
declare const Deno: {
  env: {
    get(key: string): string | undefined;
  };
};

// @ts-ignore - Deno imports are resolved at runtime in Supabase Edge Functions
import { serve } from 'https://deno.land/std@0.192.0/http/server.ts';
// @ts-ignore - ESM imports are resolved at runtime in Supabase Edge Functions
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { handleCreateReferredUser } from './handler.ts';

serve((req: Request) =>
  handleCreateReferredUser(req, {
    createClient,
    getEnv: (key: string) => Deno.env.get(key),
  })
);
