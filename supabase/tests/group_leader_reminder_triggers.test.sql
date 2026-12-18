-- pgTAP tests for public.trigger_group_leader_reminder_notifications() and
-- public.reschedule_group_leader_reminder_notifications().
-- Verifies that EXECUTE is revoked from PUBLIC, anon, and authenticated,
-- granted to postgres, and enforced at runtime.
-- Run via: supabase test db

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions;

SELECT plan(14);

-- 1. Function security attributes
SELECT is(
  (
    SELECT p.prosecdef
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'trigger_group_leader_reminder_notifications'
      AND pg_get_function_identity_arguments(p.oid) = ''
  ),
  true,
  'trigger_group_leader_reminder_notifications is SECURITY DEFINER'
);

SELECT is(
  (
    SELECT p.prosecdef
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'reschedule_group_leader_reminder_notifications'
      AND pg_get_function_identity_arguments(p.oid) = ''
  ),
  true,
  'reschedule_group_leader_reminder_notifications is SECURITY DEFINER'
);

-- 2. Execute privilege restrictions on trigger_group_leader_reminder_notifications()
SELECT is(
  has_function_privilege('public', 'public.trigger_group_leader_reminder_notifications()', 'EXECUTE'),
  false,
  'PUBLIC cannot execute trigger_group_leader_reminder_notifications'
);

SELECT is(
  has_function_privilege('anon', 'public.trigger_group_leader_reminder_notifications()', 'EXECUTE'),
  false,
  'anon cannot execute trigger_group_leader_reminder_notifications'
);

SELECT is(
  has_function_privilege('authenticated', 'public.trigger_group_leader_reminder_notifications()', 'EXECUTE'),
  false,
  'authenticated cannot execute trigger_group_leader_reminder_notifications'
);

SELECT is(
  has_function_privilege('postgres', 'public.trigger_group_leader_reminder_notifications()', 'EXECUTE'),
  true,
  'postgres can execute trigger_group_leader_reminder_notifications'
);

-- 3. Execute privilege restrictions on reschedule_group_leader_reminder_notifications()
SELECT is(
  has_function_privilege('public', 'public.reschedule_group_leader_reminder_notifications()', 'EXECUTE'),
  false,
  'PUBLIC cannot execute reschedule_group_leader_reminder_notifications'
);

SELECT is(
  has_function_privilege('anon', 'public.reschedule_group_leader_reminder_notifications()', 'EXECUTE'),
  false,
  'anon cannot execute reschedule_group_leader_reminder_notifications'
);

SELECT is(
  has_function_privilege('authenticated', 'public.reschedule_group_leader_reminder_notifications()', 'EXECUTE'),
  false,
  'authenticated cannot execute reschedule_group_leader_reminder_notifications'
);

SELECT is(
  has_function_privilege('postgres', 'public.reschedule_group_leader_reminder_notifications()', 'EXECUTE'),
  true,
  'postgres can execute reschedule_group_leader_reminder_notifications'
);

-- 4. Runtime enforcement: anon and authenticated receive insufficient_privilege (42501)
SET LOCAL ROLE anon;

SELECT throws_ok(
  $$SELECT public.trigger_group_leader_reminder_notifications()$$,
  '42501',
  NULL,
  'anon receives SQLSTATE 42501 when calling trigger_group_leader_reminder_notifications'
);

SELECT throws_ok(
  $$SELECT public.reschedule_group_leader_reminder_notifications()$$,
  '42501',
  NULL,
  'anon receives SQLSTATE 42501 when calling reschedule_group_leader_reminder_notifications'
);

RESET ROLE;

SET LOCAL ROLE authenticated;

SELECT throws_ok(
  $$SELECT public.trigger_group_leader_reminder_notifications()$$,
  '42501',
  NULL,
  'authenticated receives SQLSTATE 42501 when calling trigger_group_leader_reminder_notifications'
);

SELECT throws_ok(
  $$SELECT public.reschedule_group_leader_reminder_notifications()$$,
  '42501',
  NULL,
  'authenticated receives SQLSTATE 42501 when calling reschedule_group_leader_reminder_notifications'
);

RESET ROLE;

SELECT * FROM finish();

ROLLBACK;
