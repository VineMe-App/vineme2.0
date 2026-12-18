-- Revoke client execute privileges on public.find_auth_user_id_by_phone(text).
--
-- Migration 20260416205121_initial_schema.sql defines find_auth_user_id_by_phone
-- as SECURITY DEFINER querying auth.users without caller authorization checks,
-- and explicitly granted ALL to anon and authenticated. Restrict execution
-- exclusively to service_role so unauthenticated and standard authenticated
-- clients cannot enumerate auth.users IDs by phone number via PostgREST.

REVOKE ALL ON FUNCTION public.find_auth_user_id_by_phone(text)
  FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.find_auth_user_id_by_phone(text)
  TO service_role;
