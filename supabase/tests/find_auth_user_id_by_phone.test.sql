-- pgTAP tests for public.find_auth_user_id_by_phone(p_phone text)
-- Verifies that EXECUTE is revoked from PUBLIC, anon, and authenticated,
-- and granted only to service_role.
-- Run via: supabase test db

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions;

SELECT plan(10);

-- 1. Function security attributes
SELECT is(
  (
    SELECT p.prosecdef
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'find_auth_user_id_by_phone'
      AND pg_get_function_identity_arguments(p.oid) = 'p_phone text'
  ),
  true,
  'find_auth_user_id_by_phone is SECURITY DEFINER'
);

SELECT ok(
  (
    SELECT p.proconfig @> ARRAY['search_path=public']
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'find_auth_user_id_by_phone'
      AND pg_get_function_identity_arguments(p.oid) = 'p_phone text'
  ),
  'find_auth_user_id_by_phone pins search_path = public'
);

-- 2. Execute privilege restrictions (service_role only; PUBLIC/anon/authenticated revoked)
SELECT is(
  has_function_privilege('public', 'public.find_auth_user_id_by_phone(text)', 'EXECUTE'),
  false,
  'PUBLIC cannot execute find_auth_user_id_by_phone'
);

SELECT is(
  has_function_privilege('anon', 'public.find_auth_user_id_by_phone(text)', 'EXECUTE'),
  false,
  'anon cannot execute find_auth_user_id_by_phone'
);

SELECT is(
  has_function_privilege('authenticated', 'public.find_auth_user_id_by_phone(text)', 'EXECUTE'),
  false,
  'authenticated cannot execute find_auth_user_id_by_phone'
);

SELECT is(
  has_function_privilege('service_role', 'public.find_auth_user_id_by_phone(text)', 'EXECUTE'),
  true,
  'service_role can execute find_auth_user_id_by_phone'
);

-- Seed an isolated test account in auth.users (rolled back at end of test)
INSERT INTO auth.users (
  instance_id, id, aud, role, email, phone, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  phone_change, phone_change_token, email_change_token_current, reauthentication_token,
  is_sso_user, is_anonymous, deleted_at
) VALUES (
  '00000000-0000-0000-0000-000000000000',
  'bbbbbbbb-0000-4000-8000-000000000001',
  'authenticated', 'authenticated',
  'rpc-phone-revoke-test@example.test', '447700988888', '',
  '{}'::jsonb, '{}'::jsonb, now(), now(),
  '', '', '', '', '', '', '', '', false, false, NULL
);

-- 3. Runtime enforcement: anon and authenticated receive insufficient_privilege (42501)
SET LOCAL ROLE anon;

SELECT throws_ok(
  $$SELECT public.find_auth_user_id_by_phone('+447700900000')$$,
  '42501',
  NULL,
  'anon receives SQLSTATE 42501 when calling find_auth_user_id_by_phone'
);

RESET ROLE;

SET LOCAL ROLE authenticated;

SELECT throws_ok(
  $$SELECT public.find_auth_user_id_by_phone('+447700900000')$$,
  '42501',
  NULL,
  'authenticated receives SQLSTATE 42501 when calling find_auth_user_id_by_phone'
);

RESET ROLE;

-- 4. Runtime check: service_role can execute the function and resolve matches/non-matches
SET LOCAL ROLE service_role;

SELECT is(
  public.find_auth_user_id_by_phone('+447700988888'),
  'bbbbbbbb-0000-4000-8000-000000000001'::uuid,
  'service_role can execute find_auth_user_id_by_phone and resolve a matching user'
);

SELECT is(
  public.find_auth_user_id_by_phone('+447700999999'),
  NULL::uuid,
  'service_role receives NULL for an unmatched phone number'
);

RESET ROLE;

SELECT * FROM finish();

ROLLBACK;
