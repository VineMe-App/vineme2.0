// Run with: node --test supabase/functions/group-leader-reminder-notifications/recipients.test.ts
// Also runs under: deno test --allow-read --allow-env
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fetchMutedLeaderIds } from './recipients.ts';

function client(
  rows: { user_id: string; join_requests: boolean }[],
  error: { message: string } | null = null
) {
  const calls: string[] = [];
  return {
    calls,
    from(table: string) {
      calls.push(table);
      let result = rows;
      const builder = {
        select: () => builder,
        eq: (_column: string, value: boolean) => {
          result = result.filter((row) => row.join_requests === value);
          return builder;
        },
        in: async (_column: string, ids: string[]) => ({
          data: error ? null : result.filter((row) => ids.includes(row.user_id)),
          error,
        }),
      };
      return builder;
    },
  };
}

test('only leaders with "Join requests" off are muted', async () => {
  const { mutedLeaderIds, error } = await fetchMutedLeaderIds(
    client([
      { user_id: 'muted', join_requests: false },
      { user_id: 'on', join_requests: true },
      { user_id: 'other-muted', join_requests: false },
    ]),
    ['muted', 'on', 'no-settings-row']
  );
  assert.equal(error, null);
  assert.deepEqual([...mutedLeaderIds], ['muted']);
});

test('no leaders: does not query settings', async () => {
  const supabase = client([]);
  const { mutedLeaderIds } = await fetchMutedLeaderIds(supabase, []);
  assert.equal(mutedLeaderIds.size, 0);
  assert.deepEqual(supabase.calls, []);
});

test('a failed settings read is reported, not ignored', async () => {
  const { error } = await fetchMutedLeaderIds(client([], { message: 'boom' }), [
    'leader',
  ]);
  assert.deepEqual(error, { message: 'boom' });
});

test('the reminder job skips muted leaders', () => {
  const source = fs.readFileSync(new URL('./index.ts', import.meta.url), 'utf8');
  assert.match(
    source,
    /if \(mutedLeaderIds\.has\(leader\.user_id\)\) continue;/
  );
});
