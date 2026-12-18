import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listFunctions, changedFunctions } from './changed-edge-functions.mjs';

const toml = `
[functions.create-referred-user]
enabled = true
entrypoint = "./functions/create-referred-user/index.ts"

[functions.push-notify-2]
enabled = true
entrypoint = "./functions/push-notify/index.ts"

[functions.dev-impersonate-user]
enabled = true
entrypoint = "./functions/dev-impersonate-user/index.ts"

[functions.old-thing]
enabled = false

[analytics]
enabled = true
`;
const folders = [
  '_shared',
  'create-referred-user',
  'push-notify',
  'dev-impersonate-user',
  'export-groups-csv',
];
const fns = listFunctions(toml, folders);

test('uses config names, adds unconfigured folders, skips disabled and _shared', () => {
  assert.deepEqual(fns.map((f) => f.name).sort(), [
    'create-referred-user',
    'export-groups-csv',
    'push-notify-2',
  ]);
});

test('never lists dev-impersonate-user', () => {
  const out = changedFunctions(
    fns,
    ['supabase/functions/dev-impersonate-user/index.ts'],
    { all: true }
  );
  assert.ok(!out.includes('dev-impersonate-user'));
});

test('push-notify folder deploys as push-notify-2', () => {
  assert.deepEqual(
    changedFunctions(fns, ['supabase/functions/push-notify/index.ts']),
    ['push-notify-2']
  );
});

test('a _shared change counts for every function', () => {
  assert.deepEqual(
    changedFunctions(fns, ['supabase/functions/_shared/cors.ts']),
    ['create-referred-user', 'export-groups-csv', 'push-notify-2']
  );
});

test('unrelated changes list nothing', () => {
  assert.deepEqual(
    changedFunctions(fns, [
      'apps/web/page.tsx',
      'supabase/migrations/x.sql',
      '',
    ]),
    []
  );
});

test('a config.toml change counts for every function', () => {
  assert.deepEqual(changedFunctions(fns, ['supabase/config.toml']), [
    'create-referred-user',
    'export-groups-csv',
    'push-notify-2',
  ]);
});
