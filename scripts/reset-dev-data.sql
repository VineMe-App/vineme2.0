-- Puts the dummy data on the shared DEV database back to its starting state.
-- Run by the "Reset dev data" workflow (.github/workflows/reset-dev-data.yml), or
-- against a local stack by scripts/test-reset-dev-data.sh. Needs psql, because it
-- includes other files with \ir. See docs/guides/dummy-data.md.
--
-- Everything happens in one transaction: if any step fails, nothing changes.
--
-- Kept: the team's own logins, meaning accounts without the seed flag that have signed
-- in at least once. Their profile keeps its name, photo and roles, and goes back into
-- the same demo church as Alex Admin with sign-up complete. Church admins stay admins.
-- Everything else in the public and focus_festival tables is replaced by supabase/seed.sql.

\set ON_ERROR_STOP on
\set QUIET on
-- The repo is public, so its workflow logs are too. Terse errors leave out the DETAIL
-- line, which can quote a whole row (a real person's name).
\set VERBOSITY terse
\set SHOW_CONTEXT never
\pset footer off

BEGIN;

SET LOCAL client_min_messages = warning;
SET LOCAL lock_timeout = '60s';
SET LOCAL statement_timeout = '5min';
SET LOCAL vineme.seed_target = 'hosted'; -- leave this project's Vault values alone

-- Refuse to run anywhere but the dev project or a local stack. Each database's Vault
-- says which project's Edge Functions it calls, and production's names production.
DO $$
DECLARE
  base_url text;
  team int;
BEGIN
  SELECT decrypted_secret INTO base_url
    FROM vault.decrypted_secrets WHERE name = 'edge_functions_base_url';
  IF base_url IS NULL OR base_url NOT IN (
    'https://iacvrqgbtfnqkfserxmo.supabase.co/functions/v1',
    'http://host.docker.internal:54321/functions/v1'
  ) THEN
    RAISE EXCEPTION 'Stopped: this is not the dev database. Nothing was changed.';
  END IF;

  SELECT count(*) INTO team FROM auth.users
   WHERE raw_app_meta_data->>'seed' IS DISTINCT FROM 'true' AND last_sign_in_at IS NOT NULL;
  IF team > 20 THEN
    RAISE EXCEPTION 'Stopped: % real logins is too many for the dev database. Nothing was changed.', team;
  END IF;
END $$;

CREATE TEMP TABLE team_logins ON COMMIT DROP AS
SELECT id FROM auth.users
 WHERE raw_app_meta_data->>'seed' IS DISTINCT FROM 'true' AND last_sign_in_at IS NOT NULL;

CREATE TEMP TABLE team_profiles ON COMMIT DROP AS
SELECT u.* FROM public.users u JOIN team_logins USING (id);

-- Every table, so a new one is covered without editing this file.
DO $$
DECLARE
  tables text;
BEGIN
  SELECT string_agg(format('%I.%I', schemaname, tablename), ', ') INTO tables
    FROM pg_tables WHERE schemaname IN ('public', 'focus_festival');
  EXECUTE 'TRUNCATE ' || tables;
END $$;

-- Seeded accounts, plus any made while testing that nobody has ever signed in to.
DELETE FROM auth.users WHERE id NOT IN (SELECT id FROM team_logins);

-- Rows that come from a migration rather than the seed. If a new migration adds some,
-- include it here (scripts/test-reset-dev-data.sh fails in CI until you do).
\o /dev/null
\ir ../supabase/migrations/20270101180000_add_requested_church_placeholder.sql
\ir ../supabase/seed.sql
\o

-- Put the team back. Alex Admin's church and service are the default ones.
UPDATE team_profiles SET
  church_id = NULL, service_id = NULL, onboarding_complete = true, churchsuite_id = NULL,
  cannot_find_group = false, cannot_find_group_requested_at = NULL,
  cannot_find_group_contacted_at = NULL, cannot_find_group_resolved_at = NULL;
UPDATE team_profiles t SET church_id = a.church_id, service_id = a.service_id
  FROM public.users a JOIN auth.users au ON au.id = a.id
 WHERE au.phone = '447700900001';

ALTER TABLE public.users DISABLE TRIGGER sync_churchsuite_contact_on_insert;
DO $$
DECLARE
  cols text;
BEGIN
  SELECT string_agg(quote_ident(column_name), ', ') INTO cols
    FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'users' AND is_generated = 'NEVER';
  EXECUTE format('INSERT INTO public.users (%1$s) SELECT %1$s FROM team_profiles', cols);
END $$;
-- A login that never got as far as a profile gets a plain one.
INSERT INTO public.users (id, first_name, last_name, church_id, service_id, onboarding_complete)
SELECT t.id, 'Team', 'Member', a.church_id, a.service_id, true
  FROM team_logins t, public.users a JOIN auth.users au ON au.id = a.id
 WHERE au.phone = '447700900001' AND t.id NOT IN (SELECT id FROM team_profiles);
ALTER TABLE public.users ENABLE TRIGGER sync_churchsuite_contact_on_insert;
-- Church admin access lives in church_admins, and has to match the roles column. The
-- seed adds the dummy admins' rows. Skipped until #538 has added the table.
DO $$
BEGIN
  IF to_regclass('public.church_admins') IS NOT NULL THEN
    INSERT INTO public.church_admins (user_id, church_id, service_id)
    SELECT u.id, u.church_id, u.service_id
      FROM public.users u JOIN team_logins USING (id)
     WHERE 'church_admin' = ANY (u.roles);
  END IF;
END $$;

-- Last check before anything is saved.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.users u JOIN auth.users a USING (id)
     WHERE a.phone = '447700900006' AND u.church_id IS NULL AND NOT u.onboarding_complete
  ) THEN
    RAISE EXCEPTION 'Stopped: Pat Fresh was not reset. Nothing was changed.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM team_logins LEFT JOIN public.users u USING (id)
     WHERE u.church_id IS NULL OR u.service_id IS NULL OR NOT u.onboarding_complete
  ) THEN
    RAISE EXCEPTION 'Stopped: a team login was not put back. Nothing was changed.';
  END IF;
END $$;

-- Counts only, never names.
SELECT (SELECT count(*) FROM public.users) - (SELECT count(*) FROM team_logins) AS "Dummy people",
       (SELECT count(*) FROM public.groups) AS "Groups",
       (SELECT count(*) FROM public.group_memberships) AS "Memberships",
       (SELECT count(*) FROM team_logins) AS "Team logins kept";

COMMIT;
