-- pgTAP tests for public.find_auth_user_for_referral(p_email text, p_phone text)
-- Run via: supabase test db

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions;

SELECT plan(13);

-- 1. Function security attributes
SELECT is(
  (
    SELECT p.prosecdef
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'find_auth_user_for_referral'
  ),
  true,
  'find_auth_user_for_referral is SECURITY DEFINER'
);

SELECT ok(
  (
    SELECT p.proconfig @> ARRAY['search_path=public']
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'find_auth_user_for_referral'
  ),
  'find_auth_user_for_referral pins search_path = public'
);

-- 2. Execute privilege restrictions (service_role only)
SELECT is(
  has_function_privilege('anon', 'public.find_auth_user_for_referral(text, text)', 'EXECUTE'),
  false,
  'anon cannot execute find_auth_user_for_referral'
);

SELECT is(
  has_function_privilege('authenticated', 'public.find_auth_user_for_referral(text, text)', 'EXECUTE'),
  false,
  'authenticated cannot execute find_auth_user_for_referral'
);

SELECT is(
  has_function_privilege('service_role', 'public.find_auth_user_for_referral(text, text)', 'EXECUTE'),
  true,
  'service_role can execute find_auth_user_for_referral'
);

-- Seed isolated test accounts in auth.users
INSERT INTO auth.users (
  instance_id, id, aud, role, email, phone, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  phone_change, phone_change_token, email_change_token_current, reauthentication_token,
  is_sso_user, is_anonymous, deleted_at
) VALUES
  (
    '00000000-0000-0000-0000-000000000000',
    'aaaaaaaa-0000-4000-8000-000000000001',
    'authenticated', 'authenticated',
    'rpc-email-user@example.test', '447700911111', '',
    '{}'::jsonb, '{}'::jsonb, now(), now(),
    '', '', '', '', '', '', '', '', false, false, NULL
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    'aaaaaaaa-0000-4000-8000-000000000002',
    'authenticated', 'authenticated',
    'rpc-phone-user@example.test', '447700922222', '',
    '{}'::jsonb, '{}'::jsonb, now(), now(),
    '', '', '', '', '', '', '', '', false, false, NULL
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    'aaaaaaaa-0000-4000-8000-000000000003',
    'authenticated', 'authenticated',
    'rpc-meta-phone-user@example.test', NULL, '',
    '{}'::jsonb, '{"phone": "+44 (7700) 933-333"}'::jsonb, now(), now(),
    '', '', '', '', '', '', '', '', false, false, NULL
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    'aaaaaaaa-0000-4000-8000-000000000004',
    'authenticated', 'authenticated',
    'rpc-deleted-user@example.test', '447700944444', '',
    '{}'::jsonb, '{"phone": "+44 7700 944444"}'::jsonb, now(), now(),
    '', '', '', '', '', '', '', '', false, false, now()
  );

-- 3. Email match returns matching user ID
SELECT is(
  public.find_auth_user_for_referral('rpc-email-user@example.test', NULL),
  'aaaaaaaa-0000-4000-8000-000000000001'::uuid,
  'matches user by email'
);

-- 4. Email takes precedence over phone when two different accounts match
SELECT is(
  public.find_auth_user_for_referral('rpc-email-user@example.test', '+44 7700 922222'),
  'aaaaaaaa-0000-4000-8000-000000000001'::uuid,
  'email match takes precedence over phone match'
);

-- 5. Phone lookup matches formatted input against auth.users.phone (stored without +)
SELECT is(
  public.find_auth_user_for_referral('no-match@example.test', '+44 (7700) 922-222'),
  'aaaaaaaa-0000-4000-8000-000000000002'::uuid,
  'matches formatted phone against auth.users.phone'
);

-- 6. Phone lookup matches unprefixed digits against auth.users.raw_user_meta_data->>phone
SELECT is(
  public.find_auth_user_for_referral('no-match@example.test', '44 7700 933 333'),
  'aaaaaaaa-0000-4000-8000-000000000003'::uuid,
  'matches normalized phone against raw_user_meta_data->>phone'
);

-- 7. Soft-deleted accounts are excluded for email lookup
SELECT is(
  public.find_auth_user_for_referral('rpc-deleted-user@example.test', NULL),
  NULL::uuid,
  'excludes soft-deleted account on email lookup'
);

-- 8. Soft-deleted accounts are excluded for phone lookup
SELECT is(
  public.find_auth_user_for_referral('no-match@example.test', '+44 7700 944444'),
  NULL::uuid,
  'excludes soft-deleted account on phone lookup'
);

-- 9. Unmatched email and phone returns NULL
SELECT is(
  public.find_auth_user_for_referral('unknown@example.test', '+44 7700 999999'),
  NULL::uuid,
  'returns NULL when neither email nor phone matches'
);

-- 10. Non-digit phone input returns NULL without false matches
SELECT is(
  public.find_auth_user_for_referral('unknown@example.test', '+++ --- ()'),
  NULL::uuid,
  'returns NULL for non-digit phone input'
);

SELECT * FROM finish();

ROLLBACK;
