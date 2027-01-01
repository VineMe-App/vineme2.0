-- pgTAP tests verifying:
-- 1. Legacy tenant-unscoped RPCs public.approve_group(uuid) and
--    public.deny_group(uuid) have been dropped.
-- 2. Cross-church church_admin cannot approve or decline another church's
--    pending groups via approve_group_atomic / decline_group_atomic, while
--    the owning church's church_admin succeeds.
-- 3. Cross-church church_admin, null-church admin, and non-admin users fail
--    RLS when inserting into public.churchsuite_connections for another church,
--    while the owning church's admin succeeds via create_churchsuite_connection
--    and same-church direct INSERT.
--
-- Run via: supabase test db

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions;

SELECT plan(17);

-- ---------------------------------------------------------------------------
-- 1. Legacy RPCs are dropped from pg_proc
-- ---------------------------------------------------------------------------
SELECT is(
  (
    SELECT count(*)::integer
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'approve_group'
      AND pg_get_function_identity_arguments(p.oid) = 'p_group_id uuid'
  ),
  0,
  'public.approve_group(uuid) no longer exists'
);

SELECT is(
  (
    SELECT count(*)::integer
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'deny_group'
      AND pg_get_function_identity_arguments(p.oid) = 'p_group_id uuid'
  ),
  0,
  'public.deny_group(uuid) no longer exists'
);

-- ---------------------------------------------------------------------------
-- Fixtures: two churches (A & B), two services, admins for A, B, and NULL
-- church, a regular member in Church B, and two pending groups in Church B.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_church_a   uuid := 'aaaa1111-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
  v_church_b   uuid := 'bbbb2222-bbbb-4bbb-8bbb-bbbbbbbbbbb2';
  v_service_a  uuid := 'aaaa1111-aaaa-4aaa-8aaa-aaaaaaaaaa11';
  v_service_b  uuid := 'bbbb2222-bbbb-4bbb-8bbb-bbbbbbbbbb22';
  v_admin_a    uuid := '1111aaaa-1111-4111-8111-111111111111';
  v_admin_b    uuid := '2222bbbb-2222-4222-8222-222222222222';
  v_admin_null uuid := '3333cccc-3333-4333-8333-333333333333';
  v_member_b   uuid := '4444dddd-4444-4444-8444-444444444444';
  v_group_b_1  uuid := '5555eeee-5555-4555-8555-555555555551';
  v_group_b_2  uuid := '5555eeee-5555-4555-8555-555555555552';
BEGIN
  ALTER TABLE public.users DISABLE TRIGGER sync_churchsuite_contact_on_insert;
  ALTER TABLE public.users DISABLE TRIGGER sync_churchsuite_contact_on_church_set;
  ALTER TABLE public.groups DISABLE TRIGGER trg_set_group_service_id;
  ALTER TABLE public.groups DISABLE TRIGGER trg_groups_creator_leader;

  INSERT INTO public.churches (id, name, location)
  VALUES
    (v_church_a, 'Auth Test Church A', '{"text": "1 Alpha Way"}'::jsonb),
    (v_church_b, 'Auth Test Church B', '{"text": "2 Beta Way"}'::jsonb);

  INSERT INTO public.services (id, church_id, name, day_of_week, start_time, location)
  VALUES
    (v_service_a, v_church_a, 'Auth Test Service A', 'Sunday', '10:00', '{"text": "1 Alpha Way"}'::jsonb),
    (v_service_b, v_church_b, 'Auth Test Service B', 'Sunday', '11:00', '{"text": "2 Beta Way"}'::jsonb);

  INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  VALUES
    (v_admin_a, 'authenticated', 'authenticated', 'auth-test-admin-a@example.test', '{}', '{}', now(), now()),
    (v_admin_b, 'authenticated', 'authenticated', 'auth-test-admin-b@example.test', '{}', '{}', now(), now()),
    (v_admin_null, 'authenticated', 'authenticated', 'auth-test-admin-null@example.test', '{}', '{}', now(), now()),
    (v_member_b, 'authenticated', 'authenticated', 'auth-test-member-b@example.test', '{}', '{}', now(), now());

  INSERT INTO public.users (id, first_name, last_name, church_id, service_id, roles)
  VALUES
    (v_admin_a, 'Admin', 'Alpha', v_church_a, v_service_a, ARRAY['user', 'church_admin']::text[]),
    (v_admin_b, 'Admin', 'Beta', v_church_b, v_service_b, ARRAY['user', 'church_admin']::text[]),
    (v_admin_null, 'Admin', 'Unassigned', NULL, NULL, ARRAY['user', 'church_admin']::text[]),
    (v_member_b, 'Member', 'Beta', v_church_b, v_service_b, ARRAY['user']::text[]);

  INSERT INTO public.church_admins (user_id, church_id, service_id)
  VALUES
    (v_admin_a, v_church_a, v_service_a),
    (v_admin_b, v_church_b, v_service_b);

  INSERT INTO public.groups (
    id, title, description, meeting_day, meeting_time, location,
    service_id, church_id, status, created_by
  )
  VALUES
    (
      v_group_b_1, 'Church B Pending Group 1', 'Pending approval test',
      'Wednesday', '19:00', '{"address": "2 Beta Way"}'::jsonb,
      v_service_b, v_church_b, 'pending', v_member_b
    ),
    (
      v_group_b_2, 'Church B Pending Group 2', 'Pending decline test',
      'Thursday', '19:00', '{"address": "2 Beta Way"}'::jsonb,
      v_service_b, v_church_b, 'pending', v_member_b
    );

  ALTER TABLE public.users ENABLE TRIGGER sync_churchsuite_contact_on_insert;
  ALTER TABLE public.users ENABLE TRIGGER sync_churchsuite_contact_on_church_set;
  ALTER TABLE public.groups ENABLE TRIGGER trg_set_group_service_id;
  ALTER TABLE public.groups ENABLE TRIGGER trg_groups_creator_leader;
END;
$$;

CREATE OR REPLACE FUNCTION pg_temp.act_as(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  PERFORM set_config('request.jwt.claim.sub', p_user_id::text, true);
  PERFORM set_config(
    'request.jwt.claims',
    json_build_object('sub', p_user_id::text, 'role', 'authenticated')::text,
    true
  );
  EXECUTE 'SET LOCAL ROLE authenticated';
END;
$$;

-- ---------------------------------------------------------------------------
-- 2. Church A admin cannot call dropped legacy RPCs or cross-church atomic RPCs
-- ---------------------------------------------------------------------------
SELECT pg_temp.act_as('1111aaaa-1111-4111-8111-111111111111');

SELECT throws_ok(
  $$SELECT public.approve_group('5555eeee-5555-4555-8555-555555555551'::uuid)$$,
  '42883',
  NULL,
  'Calling dropped public.approve_group(uuid) fails with undefined_function (42883)'
);

SELECT throws_ok(
  $$SELECT public.deny_group('5555eeee-5555-4555-8555-555555555552'::uuid)$$,
  '42883',
  NULL,
  'Calling dropped public.deny_group(uuid) fails with undefined_function (42883)'
);

SELECT throws_ok(
  $$SELECT public.approve_group_atomic(
    '5555eeee-5555-4555-8555-555555555551'::uuid,
    '1111aaaa-1111-4111-8111-111111111111'::uuid
  )$$,
  'P0001',
  'Failed to approve group: Access denied to church data',
  'Church A admin cannot approve Church B pending group via approve_group_atomic'
);

SELECT throws_ok(
  $$SELECT public.decline_group_atomic(
    '5555eeee-5555-4555-8555-555555555552'::uuid,
    '1111aaaa-1111-4111-8111-111111111111'::uuid
  )$$,
  'P0001',
  'Failed to decline group: Access denied to church data',
  'Church A admin cannot decline Church B pending group via decline_group_atomic'
);

-- ---------------------------------------------------------------------------
-- 3. Church A admin, NULL-church admin, and non-admin fail RLS on
--    public.churchsuite_connections INSERT for Church B
-- ---------------------------------------------------------------------------
SELECT throws_ok(
  $$
    INSERT INTO public.churchsuite_connections (
      church_id, churchsuite_identifier, churchsuite_secret_id
    ) VALUES (
      'bbbb2222-bbbb-4bbb-8bbb-bbbbbbbbbbb2'::uuid,
      'spoofed-church-b',
      '99999999-9999-4999-8999-999999999991'::uuid
    )
  $$,
  '42501',
  NULL,
  'Church A admin fails RLS when inserting churchsuite_connections row for Church B'
);

RESET ROLE;
SELECT pg_temp.act_as('3333cccc-3333-4333-8333-333333333333');

SELECT throws_ok(
  $$
    INSERT INTO public.churchsuite_connections (
      church_id, churchsuite_identifier, churchsuite_secret_id
    ) VALUES (
      'bbbb2222-bbbb-4bbb-8bbb-bbbbbbbbbbb2'::uuid,
      'null-admin-church-b',
      '99999999-9999-4999-8999-999999999992'::uuid
    )
  $$,
  '42501',
  NULL,
  'Church admin with NULL church_id fails RLS when inserting churchsuite_connections row'
);

RESET ROLE;
SELECT pg_temp.act_as('4444dddd-4444-4444-8444-444444444444');

SELECT throws_ok(
  $$
    INSERT INTO public.churchsuite_connections (
      church_id, churchsuite_identifier, churchsuite_secret_id
    ) VALUES (
      'bbbb2222-bbbb-4bbb-8bbb-bbbbbbbbbbb2'::uuid,
      'member-church-b',
      '99999999-9999-4999-8999-999999999993'::uuid
    )
  $$,
  '42501',
  NULL,
  'Non-admin member in Church B fails RLS when inserting churchsuite_connections row'
);

-- ---------------------------------------------------------------------------
-- 4. Church B admin succeeds via approve_group_atomic, decline_group_atomic,
--    and create_churchsuite_connection
-- ---------------------------------------------------------------------------
RESET ROLE;
SELECT pg_temp.act_as('2222bbbb-2222-4222-8222-222222222222');

SELECT lives_ok(
  $$SELECT public.approve_group_atomic(
    '5555eeee-5555-4555-8555-555555555551'::uuid,
    '2222bbbb-2222-4222-8222-222222222222'::uuid
  )$$,
  'Church B admin can approve Church B pending group via approve_group_atomic'
);

SELECT lives_ok(
  $$SELECT public.decline_group_atomic(
    '5555eeee-5555-4555-8555-555555555552'::uuid,
    '2222bbbb-2222-4222-8222-222222222222'::uuid
  )$$,
  'Church B admin can decline Church B pending group via decline_group_atomic'
);

SELECT lives_ok(
  $$SELECT public.create_churchsuite_connection('test-church-b', 'test-secret-value')$$,
  'Church B admin can create Church B connection via create_churchsuite_connection RPC'
);

RESET ROLE;

SELECT is(
  (SELECT status FROM public.groups WHERE id = '5555eeee-5555-4555-8555-555555555551'),
  'approved',
  'Church B group 1 is approved after approve_group_atomic'
);

SELECT is(
  (SELECT status FROM public.groups WHERE id = '5555eeee-5555-4555-8555-555555555552'),
  'denied',
  'Church B group 2 is declined after decline_group_atomic'
);

SELECT is(
  (
    SELECT count(*)::integer
    FROM public.churchsuite_connections
    WHERE church_id = 'bbbb2222-bbbb-4bbb-8bbb-bbbbbbbbbbb2'
      AND churchsuite_identifier = 'test-church-b'
  ),
  1,
  'create_churchsuite_connection inserted a row scoped to Church B'
);

-- ---------------------------------------------------------------------------
-- 5. Church A admin can still insert directly for their own church (Church A)
-- ---------------------------------------------------------------------------
SELECT pg_temp.act_as('1111aaaa-1111-4111-8111-111111111111');

SELECT lives_ok(
  $$
    INSERT INTO public.churchsuite_connections (
      church_id, churchsuite_identifier, churchsuite_secret_id
    ) VALUES (
      'aaaa1111-aaaa-4aaa-8aaa-aaaaaaaaaaa1'::uuid,
      'own-church-a',
      '99999999-9999-4999-8999-999999999994'::uuid
    )
  $$,
  'Church A admin can insert churchsuite_connections row for their own church'
);

RESET ROLE;

SELECT is(
  (
    SELECT count(*)::integer
    FROM public.churchsuite_connections
    WHERE church_id = 'aaaa1111-aaaa-4aaa-8aaa-aaaaaaaaaaa1'
      AND churchsuite_identifier = 'own-church-a'
  ),
  1,
  'Church A own-church churchsuite_connections insert persisted'
);

SELECT * FROM finish();

ROLLBACK;
