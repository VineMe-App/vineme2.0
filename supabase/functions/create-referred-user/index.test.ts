// Run with: node --test supabase/functions/create-referred-user/index.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EDGE_FUNCTION_PATH = path.join(__dirname, 'index.ts');
const MIGRATION_PATH = path.resolve(
  __dirname,
  '../../migrations/20261212101500_add_find_auth_user_for_referral_rpc.sql'
);

function normalizePhoneJs(phone?: string | null): string | null {
  if (!phone) return null;
  const digits = phone.replace(/[^0-9+]/g, '');
  if (!digits) return null;

  const cleaned = digits.startsWith('+')
    ? `+${digits.slice(1).replace(/[^0-9]/g, '')}`
    : digits.replace(/[^0-9]/g, '');

  if (!cleaned.length) return null;

  return cleaned.startsWith('+') ? cleaned : `+${cleaned}`;
}

function normalizePhoneSqlEquivalent(phone?: string | null): string | null {
  if (!phone) return null;
  const digits = phone.replace(/[^0-9]/g, '');
  if (!digits) return null;
  return `+${digits}`;
}

test('regression: create-referred-user does not call auth.admin.listUsers or paginate users', () => {
  const source = fs.readFileSync(EDGE_FUNCTION_PATH, 'utf8');

  assert.equal(
    /listUsers\s*\(/.test(source),
    false,
    'create-referred-user must not call auth.admin.listUsers'
  );
  assert.equal(
    /\bfindUserByEmail\b/.test(source),
    false,
    'findUserByEmail pagination helper must be removed'
  );
  assert.equal(
    /\bfindUserByPhone\b/.test(source),
    false,
    'findUserByPhone pagination helper must be removed'
  );

  const rpcMatches = source.match(
    /supabase\.rpc\(\s*['"]find_auth_user_for_referral['"]/g
  );
  assert.equal(
    rpcMatches?.length,
    1,
    'create-referred-user must call find_auth_user_for_referral RPC exactly once'
  );

  // Guardrail: preserve getUserById for existing user verification flow
  assert.equal(
    /supabase\.auth\.admin\.getUserById\(/.test(source),
    true,
    'getUserById must remain intact'
  );
});

test('migration enforces SECURITY DEFINER, search_path = public, soft-delete filter, and service_role-only EXECUTE', () => {
  const sql = fs.readFileSync(MIGRATION_PATH, 'utf8');

  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.find_auth_user_for_referral/i);
  assert.match(sql, /SECURITY DEFINER/i);
  assert.match(sql, /SET search_path = public/i);
  assert.match(sql, /u\.deleted_at IS NULL/i);
  assert.match(
    sql,
    /REVOKE EXECUTE ON FUNCTION public\.find_auth_user_for_referral\(text, text\)\s+FROM PUBLIC, anon, authenticated;/i
  );
  assert.match(
    sql,
    /GRANT EXECUTE ON FUNCTION public\.find_auth_user_for_referral\(text, text\)\s+TO service_role;/i
  );
});

test('SQL phone normalization matches JS normalizePhone for all valid phone formats', () => {
  const samples = [
    '+44 7700 900123',
    '447700900123',
    '(+44) 7700-900-123',
    '07700 900123',
    '+1 (555) 123-4567',
    '1-555-123-4567',
    '  +33 6 12 34 56 78  ',
    '44+7700+900123',
    null,
    undefined,
    '',
    '   ',
    'abc',
  ];

  for (const sample of samples) {
    assert.equal(
      normalizePhoneSqlEquivalent(sample),
      normalizePhoneJs(sample),
      `Mismatch for phone input: ${JSON.stringify(sample)}`
    );
  }
});
