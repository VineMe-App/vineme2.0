-- Revoke EXECUTE privileges on internal cron and webhook SECURITY DEFINER RPCs
-- from PUBLIC, anon, authenticated, and service_role, restricting execution to
-- postgres (the function owner and pg_cron execution role).
--
-- Default privileges in 20260416205121_initial_schema.sql grant ALL ON FUNCTIONS
-- in public to anon, authenticated, and service_role, and PostgreSQL grants
-- EXECUTE to PUBLIC by default. Neither
-- 20260828140000_schedule_churchsuite_vulnerable_tags_sync.sql nor
-- 20261010120000_schedule_group_leader_reminder_notifications.sql revoked
-- EXECUTE on these four internal helper functions, allowing unauthenticated
-- PostgREST callers to invoke them directly.

REVOKE ALL ON FUNCTION public.trigger_sync_all_churchsuite_vulnerable_tags()
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.trigger_sync_all_churchsuite_vulnerable_tags()
  TO postgres;

REVOKE ALL ON FUNCTION public.reschedule_churchsuite_vulnerable_tags_sync()
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.reschedule_churchsuite_vulnerable_tags_sync()
  TO postgres;

REVOKE ALL ON FUNCTION public.trigger_group_leader_reminder_notifications()
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.trigger_group_leader_reminder_notifications()
  TO postgres;

REVOKE ALL ON FUNCTION public.reschedule_group_leader_reminder_notifications()
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.reschedule_group_leader_reminder_notifications()
  TO postgres;
