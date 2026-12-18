-- Restrict execution of the group-leader reminder cron trigger functions to
-- postgres only.
--
-- Migration 20261010120000_schedule_group_leader_reminder_notifications.sql
-- created public.trigger_group_leader_reminder_notifications() and
-- public.reschedule_group_leader_reminder_notifications() as SECURITY DEFINER
-- without revoking PostgreSQL's default PUBLIC EXECUTE privilege, allowing
-- anon and authenticated roles to invoke them via RPC.

REVOKE ALL ON FUNCTION public.trigger_group_leader_reminder_notifications()
  FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.trigger_group_leader_reminder_notifications()
  TO postgres;

REVOKE ALL ON FUNCTION public.reschedule_group_leader_reminder_notifications()
  FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.reschedule_group_leader_reminder_notifications()
  TO postgres;
