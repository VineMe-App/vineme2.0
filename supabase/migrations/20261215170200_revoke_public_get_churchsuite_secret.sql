-- Revoke inherited PUBLIC execute privileges on public.get_churchsuite_secret(uuid)
-- and pin search_path on the SECURITY DEFINER function.
--
-- Migration 20260821140000_secure_churchsuite_secret_and_link_services.sql revoked
-- EXECUTE from anon and authenticated, but omitted PUBLIC. Because PostgreSQL grants
-- EXECUTE on new functions to PUBLIC by default, anon and authenticated still
-- inherited EXECUTE through PUBLIC. Restrict execution exclusively to service_role
-- (used by supabase/functions/_shared/churchsuite.ts via supabaseAdmin) and pin
-- search_path to prevent search-path shadowing.

REVOKE ALL ON FUNCTION public.get_churchsuite_secret(uuid)
  FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.get_churchsuite_secret(uuid)
  TO service_role;

ALTER FUNCTION public.get_churchsuite_secret(uuid)
  SET search_path = public, pg_temp;
