// Run with: node --test supabase/functions/push-notify/handler.test.ts
// Also runs under: deno test --allow-read --allow-env
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handlePushNotify } from './handler.ts';

type Row = Record<string, unknown> | null;

function harness(settings: Row, settingsError: Row = null) {
  const sent: unknown[] = [];
  const supabase = {
    from(table: string) {
      const builder = {
        select: () => builder,
        eq: () => builder,
        maybeSingle: async () => ({ data: settings, error: settingsError }),
        // deno-lint-ignore no-explicit-any
        then: (resolve: any, reject: any) =>
          Promise.resolve({
            data:
              table === 'user_push_tokens'
                ? [{ push_token: 'ExponentPushToken[test]' }]
                : null,
            error: null,
          }).then(resolve, reject),
      };
      return builder;
    },
  };

  const invoke = () =>
    handlePushNotify(
      new Request('https://example.test/push-notify', {
        method: 'POST',
        headers: { 'x-service-role-key': 'service-key' },
        body: JSON.stringify({ userId: 'user-1', title: 'Hi', body: 'There' }),
      }),
      {
        createClient: () => supabase,
        getEnv: (key) =>
          key === 'SUPABASE_SERVICE_ROLE_KEY' ? 'service-key' : 'x',
        fetch: (async (_url: unknown, init?: RequestInit) => {
          sent.push(...JSON.parse(String(init?.body)));
          return new Response('{}', { status: 200 });
        }) as typeof globalThis.fetch,
      }
    );

  return { invoke, sent };
}

test('push_notifications off: nothing is sent, even with a device token saved', async () => {
  const { invoke, sent } = harness({ push_notifications: false });
  const res = await invoke();
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true, sent: 0 });
  assert.equal(sent.length, 0);
});

test('push_notifications on: the push is sent', async () => {
  const { invoke, sent } = harness({ push_notifications: true });
  assert.equal((await invoke()).status, 200);
  assert.equal(sent.length, 1);
});

test('no settings row: the default is on, so the push is sent', async () => {
  const { invoke, sent } = harness(null);
  assert.equal((await invoke()).status, 200);
  assert.equal(sent.length, 1);
});

test('settings cannot be read: fails without sending', async () => {
  const { invoke, sent } = harness(null, { message: 'boom' });
  const res = await invoke();
  assert.equal(res.status, 500);
  assert.equal((await res.text()).includes('boom'), false);
  assert.equal(sent.length, 0);
});
