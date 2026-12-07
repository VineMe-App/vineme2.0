// Run with: node --test supabase/functions/dev-impersonate-user/guard.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkEnvironment, isSeedUser } from './guard.ts';

const PROD = 'https://knwlfuysipixbwuzvyen.supabase.co';
const DEV_REF = 'abcdefghijklmnopqrst';
const DEV = `https://${DEV_REF}.supabase.co`;

test('off unless explicitly enabled', () => {
  assert.equal(
    checkEnvironment({ SUPABASE_URL: 'http://kong:8000' }).allowed,
    false
  );
  assert.equal(
    checkEnvironment({
      ALLOW_DEV_IMPERSONATION: '1',
      SUPABASE_URL: 'http://kong:8000',
    }).allowed,
    false
  );
});

test('allowed on the local stack', () => {
  for (const url of [
    'http://kong:8000',
    'http://127.0.0.1:54321',
    'http://localhost:54321',
  ]) {
    assert.equal(
      checkEnvironment({ ALLOW_DEV_IMPERSONATION: 'true', SUPABASE_URL: url })
        .allowed,
      true,
      url
    );
  }
});

test('never allowed on production, even if allowlisted', () => {
  const r = checkEnvironment({
    ALLOW_DEV_IMPERSONATION: 'true',
    SUPABASE_URL: PROD,
    DEV_IMPERSONATION_PROJECT_REFS: 'knwlfuysipixbwuzvyen',
  });
  assert.equal(r.allowed, false);
});

test('hosted projects need the allowlist', () => {
  assert.equal(
    checkEnvironment({ ALLOW_DEV_IMPERSONATION: 'true', SUPABASE_URL: DEV })
      .allowed,
    false
  );
  assert.equal(
    checkEnvironment({
      ALLOW_DEV_IMPERSONATION: 'true',
      SUPABASE_URL: DEV,
      DEV_IMPERSONATION_PROJECT_REFS: ` ${DEV_REF} ,other`,
    }).allowed,
    true
  );
});

test('missing or invalid URL fails closed', () => {
  assert.equal(
    checkEnvironment({ ALLOW_DEV_IMPERSONATION: 'true' }).allowed,
    false
  );
  assert.equal(
    checkEnvironment({
      ALLOW_DEV_IMPERSONATION: 'true',
      SUPABASE_URL: 'not a url',
    }).allowed,
    false
  );
});

test('only seed users', () => {
  assert.equal(isSeedUser({ app_metadata: { seed: true } }), true);
  assert.equal(isSeedUser({ app_metadata: { seed: 'true' } }), false);
  assert.equal(isSeedUser({ app_metadata: {} }), false);
  assert.equal(isSeedUser(null), false);
});
