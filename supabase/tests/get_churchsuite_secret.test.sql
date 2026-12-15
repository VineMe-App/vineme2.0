-- pgTAP tests for public.get_churchsuite_secret(p_church_id uuid)
-- Verifies that EXECUTE is revoked from PUBLIC, anon, and authenticated,
-- granted only to service_role, and that search_path is pinned.
-- Run via: supabase test db

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions;

SELECT plan(9);

-- 1. Function security attributes
SELECT is(
  (
    SELECT p.prosecdef
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'get_churchsuite_secret'
      AND pg_get_function_identity_arguments(p.oid) = 'p_church_id uuid'
  ),
  true,
  'get_churchsuite_secret is SECURITY DEFINER'
);

SELECT ok(
  (
    SELECT p.proconfig @> ARRAY['search_path=public, pg_temp']
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'get_churchsuite_secret'
      AND pg_get_function_identity_arguments(p.oid) = 'p_church_id uuid'
  ),
  'get_churchsuite_secret pins search_path = public, pg_temp'
);

-- 2. Execute privilege restrictions (service_role only; PUBLIC/anon/authenticated revoked)
SELECT is(
  has_function_privilege('public', 'public.get_churchsuite_secret(uuid)', 'EXECUTE'),
  false,
  'PUBLIC cannot execute get_churchsuite_secret'
);

SELECT is(
  has_function_privilege('anon', 'public.get_churchsuite_secret(uuid)', 'EXECUTE'),
  false,
  'anon cannot execute get_churchsuite_secret'
);

SELECT is(
  has_function_privilege('authenticated', 'public.get_churchsuite_secret(uuid)', 'EXECUTE'),
  false,
  'authenticated cannot execute get_churchsuite_secret'
);

SELECT is(
  has_function_privilege('service_role', 'public.get_churchsuite_secret(uuid)', 'EXECUTE'),
  true,
  'service_role can execute get_churchsuite_secret'
);

-- 3. Runtime enforcement: anon and authenticated receive insufficient_privilege (42501)
SET LOCAL ROLE anon;

SELECT throws_ok(
  $$SELECT * FROM public.get_churchsuite_secret('00000000-0000-0000-0000-000000000000'::uuid)$$,
  '42501',
  NULL,
  'anon receives SQLSTATE 42501 when calling get_churchsuite_secret'
);

RESET ROLE;

SET LOCAL ROLE authenticated;

SELECT throws_ok(
  $$SELECT * FROM public.get_churchsuite_secret('00000000-0000-0000-0000-000000000000'::uuid)$$,
  '42501',
  NULL,
  'authenticated receives SQLSTATE 42501 when calling get_churchsuite_secret'
);

RESET ROLE;

-- 4. Runtime check: service_role can execute the function with pinned search_path
SET LOCAL ROLE service_role;

SELECT is(
  (
    SELECT count(*)::integer
    FROM public.get_churchsuite_secret('00000000-0000-0000-0000-000000000000'::uuid)
  ),
  0,
  'service_role can execute get_churchsuite_secret with pinned search_path'
);

RESET ROLE;

SELECT * FROM finish();

ROLLBACK;
