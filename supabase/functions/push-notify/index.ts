// Supabase Edge Function: push-notify
// Sends Expo push notifications to all device tokens for a given user, unless
// they have switched push notifications off (user_notification_settings).
// Expects JSON: { userId: string, title: string, body: string, data?: object }

import { serve } from 'https://deno.land/std@0.192.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { handlePushNotify } from './handler.ts';

serve((req) =>
  handlePushNotify(req, {
    createClient,
    getEnv: (key) => Deno.env.get(key),
    fetch,
  })
);
