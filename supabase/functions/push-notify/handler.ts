// Request handler for push-notify, kept apart from index.ts so it can be tested.

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

export interface PushNotifyDeps {
  // deno-lint-ignore no-explicit-any
  createClient: (...args: any[]) => any;
  getEnv: (key: string) => string | undefined;
  fetch: typeof globalThis.fetch;
}

export async function handlePushNotify(
  req: Request,
  { createClient, getEnv, fetch }: PushNotifyDeps,
): Promise<Response> {
  try {
    if (req.method !== 'POST') {
      return new Response('Method Not Allowed', { status: 405 });
    }

    // Allow authenticated users to send to themselves OR privileged service callers
    const serviceRoleKey = getEnv('SUPABASE_SERVICE_ROLE_KEY')!;
    const serviceHeader = req.headers.get('x-service-role-key');
    const isServiceRequest = Boolean(
      serviceHeader && serviceHeader.trim() === serviceRoleKey,
    );

    let authenticatedUserId: string | null = null;

    if (!isServiceRequest) {
      // Authenticate BEFORE parsing request body to prevent unauthenticated processing
      const authHeader = req.headers.get('Authorization') ?? '';
      const token = authHeader.replace('Bearer ', '').trim();
      if (!token) {
        return new Response('Unauthorized', { status: 401 });
      }

      const supabaseAuth = createClient(
        getEnv('SUPABASE_URL')!,
        getEnv('SUPABASE_ANON_KEY')!,
        {
          global: {
            headers: { Authorization: `Bearer ${token}` },
          },
        },
      );

      // Verify authentication BEFORE parsing body
      const {
        data: { user },
        error: authError,
      } = await supabaseAuth.auth.getUser();

      if (authError || !user) {
        console.error('Auth error validating caller', authError);
        return new Response('Unauthorized', { status: 401 });
      }

      authenticatedUserId = user.id;
    } else if (serviceHeader?.trim() !== serviceRoleKey) {
      return new Response('Forbidden', { status: 403 });
    }

    // Now safe to parse and validate request body
    const { userId, title, body, data } = await req.json();
    if (!userId || !title || !body) {
      return new Response('Missing required fields', { status: 400 });
    }

    // Verify the authenticated user matches the userId in the request unless
    // the caller is an authorized service request
    if (!isServiceRequest && authenticatedUserId !== userId) {
      return new Response('Forbidden', { status: 403 });
    }

    const supabase = createClient(
      getEnv('SUPABASE_URL')!,
      getEnv('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    // "Enable push notifications" in Communication & Security. No row means the
    // default, which is on.
    const { data: settings, error: settingsError } = await supabase
      .from('user_notification_settings')
      .select('push_notifications')
      .eq('user_id', userId)
      .maybeSingle();

    if (settingsError) {
      console.error('Error fetching notification settings:', settingsError);
      return new Response(
        JSON.stringify({ ok: false, error: 'Internal server error' }),
        { status: 500 },
      );
    }

    if (settings?.push_notifications === false) {
      return new Response(JSON.stringify({ ok: true, sent: 0 }), {
        status: 200,
      });
    }

    // Fetch all device tokens for the user
    const { data: tokens, error } = await supabase
      .from('user_push_tokens')
      .select('push_token')
      .eq('user_id', userId);

    if (error) {
      console.error('Error fetching push tokens:', error);
      return new Response(
        JSON.stringify({ ok: false, error: 'Internal server error' }),
        { status: 500 },
      );
    }

    const pushTokens = (tokens || [])
      .map((t: { push_token: string }) => t.push_token)
      .filter(Boolean);
    if (pushTokens.length === 0) {
      return new Response(JSON.stringify({ ok: true, sent: 0 }), {
        status: 200,
      });
    }

    // Build Expo messages (batching up to 100 per request if needed)
    const messages = pushTokens.map((to: string) => ({
      to,
      sound: 'default',
      title,
      body,
      data,
    }));

    // Send in a single batch (opt: split into chunks of 100)
    const resp = await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(messages),
    });

    const result = await resp.json();
    if (!resp.ok) {
      console.error('Expo push error:', result);
      return new Response(JSON.stringify({ ok: false, result }), {
        status: 502,
      });
    }

    return new Response(JSON.stringify({ ok: true, result }), { status: 200 });
  } catch (e) {
    console.error('push-notify error:', e);
    // Logged above; the caller gets no internals.
    return new Response(
      JSON.stringify({ ok: false, error: 'Internal server error' }),
      { status: 500 },
    );
  }
}
