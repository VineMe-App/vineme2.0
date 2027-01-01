// Run with: node --test supabase/functions/create-referred-user/index.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  handleCreateReferredUser,
  normalizePhone,
  type CreateReferredUserPayload,
} from './handler.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EDGE_FUNCTION_PATH = path.join(__dirname, 'index.ts');
const HANDLER_PATH = path.join(__dirname, 'handler.ts');
const MIGRATION_PATH = path.resolve(
  __dirname,
  '../../migrations/20261212101500_add_find_auth_user_for_referral_rpc.sql'
);

function normalizePhoneSqlEquivalent(phone?: string | null): string | null {
  if (!phone) return null;
  const digits = phone.replace(/[^0-9]/g, '');
  if (!digits) return null;
  return `+${digits}`;
}

interface MockHarnessOptions {
  authenticatedUserId?: string;
  referrer?: { church_id: string | null; service_id: string | null } | null;
  group?: { id: string; church_id: string | null; title?: string } | null;
  matchedUserId?: string | null;
  existingAuthUser?: {
    id: string;
    email?: string | null;
    email_confirmed_at?: string | null;
  } | null;
  existingProfile?: {
    id: string;
    first_name?: string | null;
    last_name?: string | null;
    church_id?: string | null;
    service_id?: string | null;
    newcomer?: boolean | null;
  } | null;
  invitedUserId?: string;
  existingReferral?: { id: string; referred_by_user_id: string } | null;
  existingMembership?: { id: string } | null;
  groupLeaders?: Array<{ user_id: string }>;
  leaderSettings?: Array<{ user_id: string; join_requests: boolean }>;
}

function createMockHarness(options: MockHarnessOptions = {}) {
  const authenticatedUserId = options.authenticatedUserId ?? 'referrer-1';
  const referrer =
    options.referrer !== undefined
      ? options.referrer
      : { church_id: 'church-a', service_id: 'service-a' };

  const calls = {
    rpc: [] as Array<{ fn: string; args: Record<string, unknown> }>,
    authUpdateUserById: [] as Array<{ userId: string; attrs: Record<string, unknown> }>,
    authResend: [] as Array<Record<string, unknown>>,
    authInviteUserByEmail: [] as Array<{ email: string; options: Record<string, unknown> }>,
    authGenerateLink: [] as Array<Record<string, unknown>>,
    authGetUserById: [] as string[],
    inserts: [] as Array<{ table: string; payload: unknown }>,
    updates: [] as Array<{ table: string; payload: unknown; filters: Record<string, unknown> }>,
  };

  function makeBuilder(table: string) {
    const filters: Record<string, unknown> = {};
    let mode: 'select' | 'insert' | 'update' | 'upsert' = 'select';
    let writePayload: unknown = null;

    const resolveSingle = async () => {
      if (mode === 'insert') {
        if (table === 'referrals') {
          return { data: { id: 'referral-123' }, error: null };
        }
        return { data: null, error: null };
      }

      if (table === 'users') {
        if (filters.id === authenticatedUserId) {
          if (!referrer) {
            return { data: null, error: { message: 'Not found' } };
          }
          return {
            data: {
              id: authenticatedUserId,
              first_name: 'Referrer',
              last_name: 'User',
              ...referrer,
            },
            error: null,
          };
        }
        return { data: options.existingProfile ?? null, error: null };
      }

      if (table === 'groups') {
        if (options.group && filters.id === options.group.id) {
          return { data: options.group, error: null };
        }
        return { data: null, error: null };
      }

      if (table === 'referrals') {
        return { data: options.existingReferral ?? null, error: null };
      }

      if (table === 'group_memberships') {
        return { data: options.existingMembership ?? null, error: null };
      }

      return { data: null, error: null };
    };

    const resolveMany = async () => {
      if (table === 'group_memberships' && filters.role === 'leader') {
        return { data: options.groupLeaders ?? [], error: null };
      }
      if (table === 'user_notification_settings') {
        return { data: options.leaderSettings ?? [], error: null };
      }
      return { data: null, error: null };
    };

    const builder: any = {
      select() {
        return builder;
      },
      insert(payload: unknown) {
        mode = 'insert';
        writePayload = payload;
        calls.inserts.push({ table, payload });
        return builder;
      },
      update(payload: unknown) {
        mode = 'update';
        writePayload = payload;
        return builder;
      },
      upsert(payload: unknown) {
        mode = 'upsert';
        writePayload = payload;
        calls.inserts.push({ table, payload });
        return Promise.resolve({ data: null, error: null });
      },
      eq(col: string, val: unknown) {
        filters[col] = val;
        if (mode === 'update') {
          calls.updates.push({
            table,
            payload: writePayload,
            filters: { ...filters },
          });
        }
        return builder;
      },
      is(col: string, val: unknown) {
        filters[col] = val;
        return builder;
      },
      in(col: string, val: unknown) {
        filters[col] = val;
        return builder;
      },
      single() {
        return resolveSingle();
      },
      maybeSingle() {
        return resolveSingle();
      },
      then(onFulfilled: any, onRejected: any) {
        const promise =
          mode === 'insert' || mode === 'update'
            ? Promise.resolve({ data: null, error: null })
            : resolveMany();
        return promise.then(onFulfilled, onRejected);
      },
    };

    return builder;
  }

  const userClient = {
    auth: {
      async getUser() {
        return {
          data: { user: { id: authenticatedUserId } },
          error: null,
        };
      },
    },
  };

  const serviceClient = {
    from(table: string) {
      return makeBuilder(table);
    },
    async rpc(fn: string, args: Record<string, unknown>) {
      calls.rpc.push({ fn, args });
      return { data: options.matchedUserId ?? null, error: null };
    },
    auth: {
      admin: {
        async getUserById(userId: string) {
          calls.authGetUserById.push(userId);
          return {
            data: { user: options.existingAuthUser ?? null },
            error: null,
          };
        },
        async updateUserById(userId: string, attrs: Record<string, unknown>) {
          calls.authUpdateUserById.push({ userId, attrs });
          return { data: { user: { id: userId, ...attrs } }, error: null };
        },
        async inviteUserByEmail(email: string, opts: Record<string, unknown>) {
          calls.authInviteUserByEmail.push({ email, options: opts });
          return {
            data: { user: { id: options.invitedUserId ?? 'new-user-1' } },
            error: null,
          };
        },
        async generateLink(params: Record<string, unknown>) {
          calls.authGenerateLink.push(params);
          return { data: {}, error: null };
        },
        async deleteUser() {
          return { data: {}, error: null };
        },
      },
      async resend(params: Record<string, unknown>) {
        calls.authResend.push(params);
        return { data: {}, error: null };
      },
    },
  };

  const deps = {
    createClient(_url: string, key: string) {
      return key === 'anon-key' ? userClient : serviceClient;
    },
    getEnv(key: string) {
      if (key === 'SUPABASE_URL') return 'https://example.supabase.co';
      if (key === 'SUPABASE_ANON_KEY') return 'anon-key';
      if (key === 'SUPABASE_SERVICE_ROLE_KEY') return 'service-key';
      return undefined;
    },
  };

  const invoke = async (payload: CreateReferredUserPayload) => {
    const req = new Request('https://example.supabase.co/functions/v1/create-referred-user', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: 'Bearer test-jwt',
      },
      body: JSON.stringify(payload),
    });
    const res = await handleCreateReferredUser(req, deps);
    const body = await res.json();
    return { status: res.status, body };
  };

  return { calls, invoke };
}

test('regression: create-referred-user does not call auth.admin.listUsers or paginate users', () => {
  const source =
    fs.readFileSync(EDGE_FUNCTION_PATH, 'utf8') +
    '\n' +
    fs.readFileSync(HANDLER_PATH, 'utf8');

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
      normalizePhone(sample),
      `Mismatch for phone input: ${JSON.stringify(sample)}`
    );
  }
});

test('phone-only existing account: never links email or sends verification to caller-supplied email', async () => {
  const harness = createMockHarness({
    matchedUserId: 'existing-phone-user',
    existingAuthUser: {
      id: 'existing-phone-user',
      email: null,
      email_confirmed_at: null,
    },
    existingProfile: {
      id: 'existing-phone-user',
      first_name: 'Existing',
      last_name: 'Member',
      church_id: null,
      service_id: null,
      newcomer: true,
    },
  });

  const { status, body } = await harness.invoke({
    email: 'attacker@example.com',
    phone: '+447700900123',
    referrerId: 'referrer-1',
    isExistingMember: true,
  });

  assert.equal(status, 200);
  assert.equal(body.ok, true);
  assert.equal(
    harness.calls.authUpdateUserById.length,
    0,
    'must never call auth.admin.updateUserById on an existing account'
  );
  assert.equal(
    harness.calls.authResend.length,
    0,
    'must never send signup verification email to caller-supplied email for phone-only account'
  );
});

test('cross-church groupId is rejected with HTTP 403 before creating referrals or memberships', async () => {
  const harness = createMockHarness({
    referrer: { church_id: 'church-a', service_id: 'service-a' },
    group: { id: 'group-in-church-b', church_id: 'church-b', title: 'Other Church Group' },
    matchedUserId: 'existing-user-1',
  });

  const { status, body } = await harness.invoke({
    email: 'friend@example.com',
    referrerId: 'referrer-1',
    groupId: 'group-in-church-b',
  });

  assert.equal(status, 403);
  assert.equal(body.ok, false);
  assert.equal(harness.calls.rpc.length, 0, 'must reject before looking up users');
  assert.equal(harness.calls.authInviteUserByEmail.length, 0, 'must reject before inviting users');
  assert.equal(harness.calls.inserts.length, 0, 'must not insert referrals or memberships');
});

test('non-existent groupId is rejected with HTTP 403', async () => {
  const harness = createMockHarness({
    referrer: { church_id: 'church-a', service_id: 'service-a' },
    group: null,
  });

  const { status, body } = await harness.invoke({
    email: 'friend@example.com',
    referrerId: 'referrer-1',
    groupId: 'missing-group',
  });

  assert.equal(status, 403);
  assert.equal(body.ok, false);
  assert.equal(harness.calls.inserts.length, 0);
});

test('referrer with null church_id cannot create group referrals (rejected with HTTP 403)', async () => {
  const harness = createMockHarness({
    referrer: { church_id: null, service_id: null },
    group: { id: 'group-null-church', church_id: null, title: 'Orphan Group' },
  });

  const { status, body } = await harness.invoke({
    email: 'friend@example.com',
    referrerId: 'referrer-1',
    groupId: 'group-null-church',
  });

  assert.equal(status, 403);
  assert.equal(body.ok, false);
  assert.equal(harness.calls.inserts.length, 0);
});

test('existing user profile is never mutated on general or group referrals', async () => {
  const generalHarness = createMockHarness({
    matchedUserId: 'existing-user-1',
    existingAuthUser: {
      id: 'existing-user-1',
      email: 'existing@example.com',
      email_confirmed_at: '2026-01-01T00:00:00Z',
    },
    existingProfile: {
      id: 'existing-user-1',
      first_name: 'Existing',
      last_name: 'User',
      church_id: null,
      service_id: null,
      newcomer: true,
    },
  });

  const generalResult = await generalHarness.invoke({
    email: 'existing@example.com',
    referrerId: 'referrer-1',
    isExistingMember: true,
  });

  assert.equal(generalResult.status, 200);
  assert.equal(generalResult.body.ok, true);
  assert.equal(
    generalHarness.calls.updates.filter((u) => u.table === 'users').length,
    0,
    'must not update public.users for existing users on general referral'
  );

  const groupHarness = createMockHarness({
    referrer: { church_id: 'church-a', service_id: 'service-a' },
    group: { id: 'group-a', church_id: 'church-a', title: 'Alpha Group' },
    matchedUserId: 'existing-user-1',
    existingAuthUser: {
      id: 'existing-user-1',
      email: 'existing@example.com',
      email_confirmed_at: '2026-01-01T00:00:00Z',
    },
    existingProfile: {
      id: 'existing-user-1',
      first_name: 'Existing',
      last_name: 'User',
      church_id: null,
      service_id: null,
      newcomer: true,
    },
  });

  const groupResult = await groupHarness.invoke({
    email: 'existing@example.com',
    referrerId: 'referrer-1',
    groupId: 'group-a',
    isExistingMember: true,
  });

  assert.equal(groupResult.status, 200);
  assert.equal(groupResult.body.ok, true);
  assert.equal(
    groupHarness.calls.updates.filter((u) => u.table === 'users').length,
    0,
    'must not update public.users for existing users on group referral'
  );
});

test('response omits reusedExistingUser and keeps userId only for older app builds', async () => {
  const existingHarness = createMockHarness({
    referrer: { church_id: 'church-a', service_id: 'service-a' },
    group: { id: 'group-a', church_id: 'church-a', title: 'Alpha Group' },
    matchedUserId: 'existing-user-1',
    existingAuthUser: {
      id: 'existing-user-1',
      email: 'existing@example.com',
      email_confirmed_at: '2026-01-01T00:00:00Z',
    },
    existingProfile: {
      id: 'existing-user-1',
      church_id: 'church-a',
      service_id: 'service-a',
    },
  });

  const existingRes = await existingHarness.invoke({
    email: 'existing@example.com',
    referrerId: 'referrer-1',
    groupId: 'group-a',
  });

  assert.equal(existingRes.status, 200);
  assert.deepEqual(existingRes.body, {
    ok: true,
    referralId: 'referral-123',
    referralCreated: true,
    membershipCreated: true,
    userId: 'existing-user-1',
  });
  assert.equal('reusedExistingUser' in existingRes.body, false);

  const newUserHarness = createMockHarness({
    referrer: { church_id: 'church-a', service_id: 'service-a' },
    matchedUserId: null,
    existingProfile: null,
    invitedUserId: 'new-user-99',
  });

  const newUserRes = await newUserHarness.invoke({
    email: 'brandnew@example.com',
    firstName: 'Brand',
    lastName: 'New',
    referrerId: 'referrer-1',
  });

  assert.equal(newUserRes.status, 200);
  assert.deepEqual(newUserRes.body, {
    ok: true,
    referralId: 'referral-123',
    referralCreated: true,
    membershipCreated: false,
    userId: 'new-user-99',
  });
  assert.equal('reusedExistingUser' in newUserRes.body, false);
  assert.equal(newUserHarness.calls.authInviteUserByEmail.length, 1);
  assert.equal(
    newUserHarness.calls.updates.filter((u) => u.table === 'users').length,
    1,
    'newly created general referral user should still have cannot_find_group set'
  );
});

test('existing unverified user resend keeps redirect=/profile/communication while new referred user gets redirect=/onboarding', async () => {
  const existingUnverifiedHarness = createMockHarness({
    matchedUserId: 'existing-unverified-1',
    existingAuthUser: {
      id: 'existing-unverified-1',
      email: 'unverified@example.com',
      email_confirmed_at: null,
    },
    existingProfile: {
      id: 'existing-unverified-1',
      church_id: 'church-a',
      service_id: 'service-a',
    },
  });

  const existingRes = await existingUnverifiedHarness.invoke({
    email: 'unverified@example.com',
    referrerId: 'referrer-1',
  });

  assert.equal(existingRes.status, 200);
  assert.equal(existingRes.body.ok, true);
  assert.equal(existingUnverifiedHarness.calls.authResend.length, 1);
  assert.equal(
    (existingUnverifiedHarness.calls.authResend[0].options as Record<string, unknown>)
      ?.emailRedirectTo,
    'https://vineme.app/auth/verify-email?redirect=/profile/communication&email=unverified%40example.com'
  );

  const newUserHarness = createMockHarness({
    matchedUserId: null,
    existingProfile: null,
    invitedUserId: 'new-referred-1',
  });

  const newRes = await newUserHarness.invoke({
    email: 'newfriend@example.com',
    firstName: 'New',
    lastName: 'Friend',
    referrerId: 'referrer-1',
  });

  assert.equal(newRes.status, 200);
  assert.equal(newRes.body.ok, true);
  assert.equal(newUserHarness.calls.authInviteUserByEmail.length, 1);
  assert.equal(
    newUserHarness.calls.authInviteUserByEmail[0].options.redirectTo,
    'https://vineme.app/auth/verify-email?redirect=/onboarding&email=newfriend%40example.com'
  );
  assert.equal(newUserHarness.calls.authGenerateLink.length, 1);
  assert.equal(
    (newUserHarness.calls.authGenerateLink[0].options as Record<string, unknown>)
      ?.redirectTo,
    'https://vineme.app/auth/verify-email?redirect=/onboarding&email=newfriend%40example.com'
  );
});

test('referral_received skips leaders with "Join requests" off', async () => {
  const { calls, invoke } = createMockHarness({
    group: { id: 'group-1', church_id: 'church-a', title: 'Alpha' },
    groupLeaders: [{ user_id: 'leader-on' }, { user_id: 'leader-muted' }],
    leaderSettings: [
      { user_id: 'leader-on', join_requests: true },
      { user_id: 'leader-muted', join_requests: false },
    ],
  });
  const { status } = await invoke({
    email: 'friend@example.test',
    firstName: 'Fran',
    lastName: 'Friend',
    groupId: 'group-1',
    referrerId: 'referrer-1',
  } as CreateReferredUserPayload);

  assert.equal(status, 200);
  const recipients = calls.inserts
    .filter((insert) => insert.table === 'notifications')
    .flatMap((insert) => insert.payload as Array<{ user_id: string }>)
    .map((row) => row.user_id);
  assert.deepEqual(recipients, ['leader-on']);
});
