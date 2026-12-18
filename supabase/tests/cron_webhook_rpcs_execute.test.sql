-- pgTAP tests for internal cron and webhook SECURITY DEFINER RPCs:
--   - public.trigger_sync_all_churchsuite_vulnerable_tags()
--   - public.reschedule_churchsuite_vulnerable_tags_sync()
--   - public.trigger_group_leader_reminder_notifications()
--   - public.reschedule_group_leader_reminder_notifications()
--
-- Verifies that EXECUTE is revoked from PUBLIC, anon, authenticated, and
-- service_role, remains granted to postgres, and that PostgREST roles receive
-- SQLSTATE 42501 (insufficient_privilege) when attempting to invoke them.
-- Run via: supabase test db

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions;

SELECT plan(32);

-- 1. public.trigger_sync_all_churchsuite_vulnerable_tags()
SELECT is(
  has_function_privilege('public', 'public.trigger_sync_all_churchsuite_vulnerable_tags()', 'EXECUTE'),
  false,
  'PUBLIC cannot execute trigger_sync_all_churchsuite_vulnerable_tags'
);

SELECT is(
  has_function_privilege('anon', 'public.trigger_sync_all_churchsuite_vulnerable_tags()', 'EXECUTE'),
  false,
  'anon cannot execute trigger_sync_all_churchsuite_vulnerable_tags'
);

SELECT is(
  has_function_privilege('authenticated', 'public.trigger_sync_all_churchsuite_vulnerable_tags()', 'EXECUTE'),
  false,
  'authenticated cannot execute trigger_sync_all_churchsuite_vulnerable_tags'
);

SELECT is(
  has_function_privilege('service_role', 'public.trigger_sync_all_churchsuite_vulnerable_tags()', 'EXECUTE'),
  false,
  'service_role cannot execute trigger_sync_all_churchsuite_vulnerable_tags'
);

SELECT is(
  has_function_privilege('postgres', 'public.trigger_sync_all_churchsuite_vulnerable_tags()', 'EXECUTE'),
  true,
  'postgres can execute trigger_sync_all_churchsuite_vulnerable_tags'
);

-- 2. public.reschedule_churchsuite_vulnerable_tags_sync()
SELECT is(
  has_function_privilege('public', 'public.reschedule_churchsuite_vulnerable_tags_sync()', 'EXECUTE'),
  false,
  'PUBLIC cannot execute reschedule_churchsuite_vulnerable_tags_sync'
);

SELECT is(
  has_function_privilege('anon', 'public.reschedule_churchsuite_vulnerable_tags_sync()', 'EXECUTE'),
  false,
  'anon cannot execute reschedule_churchsuite_vulnerable_tags_sync'
);

SELECT is(
  has_function_privilege('authenticated', 'public.reschedule_churchsuite_vulnerable_tags_sync()', 'EXECUTE'),
  false,
  'authenticated cannot execute reschedule_churchsuite_vulnerable_tags_sync'
);

SELECT is(
  has_function_privilege('service_role', 'public.reschedule_churchsuite_vulnerable_tags_sync()', 'EXECUTE'),
  false,
  'service_role cannot execute reschedule_churchsuite_vulnerable_tags_sync'
);

SELECT is(
  has_function_privilege('postgres', 'public.reschedule_churchsuite_vulnerable_tags_sync()', 'EXECUTE'),
  true,
  'postgres can execute reschedule_churchsuite_vulnerable_tags_sync'
);

-- 3. public.trigger_group_leader_reminder_notifications()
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
  has_function_privilege('service_role', 'public.trigger_group_leader_reminder_notifications()', 'EXECUTE'),
  false,
  'service_role cannot execute trigger_group_leader_reminder_notifications'
);

SELECT is(
  has_function_privilege('postgres', 'public.trigger_group_leader_reminder_notifications()', 'EXECUTE'),
  true,
  'postgres can execute trigger_group_leader_reminder_notifications'
);

-- 4. public.reschedule_group_leader_reminder_notifications()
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
  has_function_privilege('service_role', 'public.reschedule_group_leader_reminder_notifications()', 'EXECUTE'),
  false,
  'service_role cannot execute reschedule_group_leader_reminder_notifications'
);

SELECT is(
  has_function_privilege('postgres', 'public.reschedule_group_leader_reminder_notifications()', 'EXECUTE'),
  true,
  'postgres can execute reschedule_group_leader_reminder_notifications'
);

-- 5. Runtime enforcement: anon receives insufficient_privilege (42501)
SET LOCAL ROLE anon;

SELECT throws_ok(
  $$SELECT public.trigger_sync_all_churchsuite_vulnerable_tags()$$,
  '42501',
  NULL,
  'anon receives SQLSTATE 42501 when calling trigger_sync_all_churchsuite_vulnerable_tags'
);

SELECT throws_ok(
  $$SELECT public.reschedule_churchsuite_vulnerable_tags_sync()$$,
  '42501',
  NULL,
  'anon receives SQLSTATE 42501 when calling reschedule_churchsuite_vulnerable_tags_sync'
);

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

-- 6. Runtime enforcement: authenticated receives insufficient_privilege (42501)
SET LOCAL ROLE authenticated;

SELECT throws_ok(
  $$SELECT public.trigger_sync_all_churchsuite_vulnerable_tags()$$,
  '42501',
  NULL,
  'authenticated receives SQLSTATE 42501 when calling trigger_sync_all_churchsuite_vulnerable_tags'
);

SELECT throws_ok(
  $$SELECT public.reschedule_churchsuite_vulnerable_tags_sync()$$,
  '42501',
  NULL,
  'authenticated receives SQLSTATE 42501 when calling reschedule_churchsuite_vulnerable_tags_sync'
);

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

-- 7. Runtime enforcement: service_role receives insufficient_privilege (42501)
SET LOCAL ROLE service_role;

SELECT throws_ok(
  $$SELECT public.trigger_sync_all_churchsuite_vulnerable_tags()$$,
  '42501',
  NULL,
  'service_role receives SQLSTATE 42501 when calling trigger_sync_all_churchsuite_vulnerable_tags'
);

SELECT throws_ok(
  $$SELECT public.reschedule_churchsuite_vulnerable_tags_sync()$$,
  '42501',
  NULL,
  'service_role receives SQLSTATE 42501 when calling reschedule_churchsuite_vulnerable_tags_sync'
);

SELECT throws_ok(
  $$SELECT public.trigger_group_leader_reminder_notifications()$$,
  '42501',
  NULL,
  'service_role receives SQLSTATE 42501 when calling trigger_group_leader_reminder_notifications'
);

SELECT throws_ok(
  $$SELECT public.reschedule_group_leader_reminder_notifications()$$,
  '42501',
  NULL,
  'service_role receives SQLSTATE 42501 when calling reschedule_group_leader_reminder_notifications'
);

RESET ROLE;

SELECT * FROM finish();

ROLLBACK;
