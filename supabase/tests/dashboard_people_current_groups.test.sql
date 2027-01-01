-- current_groups on dashboard_people (#593): the right titles, and only for the
-- signed-in church admin's own church and service.
--
-- Runs via `supabase test db` (pgTAP).

begin;

select plan(14);

-- ---------------------------------------------------------------------------
-- Fixtures: church A (services A1 and A2) and church B (service B1).
--   admin_a    church admin of church A / service A1, in no groups
--   admin_b    church admin of church B / service B1
--   mia        A1: active in 'beta', 'Alpha' and closed 'Éclair', active in a second
--              group also called 'Alpha', pending for 'Zeta', left 'Omega'
--   pat        A1: pending request only
--   tess       A1: test account (last name), active in 'Alpha'
--   sam        A2: active in 'Alpha'
--   bea        church B: active in 'Bravo'
-- ---------------------------------------------------------------------------
do $$
declare
  v_church_a uuid := 'c1000000-0000-4000-8000-00000000000a';
  v_church_b uuid := 'c1000000-0000-4000-8000-00000000000b';
  v_service_a1 uuid := 'c2000000-0000-4000-8000-0000000000a1';
  v_service_a2 uuid := 'c2000000-0000-4000-8000-0000000000a2';
  v_service_b uuid := 'c2000000-0000-4000-8000-0000000000b1';
  v_admin_a uuid := 'c3000000-0000-4000-8000-000000000001';
  v_admin_b uuid := 'c3000000-0000-4000-8000-000000000002';
  v_mia uuid := 'c3000000-0000-4000-8000-000000000003';
  v_pat uuid := 'c3000000-0000-4000-8000-000000000004';
  v_tess uuid := 'c3000000-0000-4000-8000-000000000005';
  v_sam uuid := 'c3000000-0000-4000-8000-000000000006';
  v_bea uuid := 'c3000000-0000-4000-8000-000000000007';
begin
  alter table public.users disable trigger sync_churchsuite_contact_on_insert;
  alter table public.users disable trigger sync_churchsuite_contact_on_church_set;
  alter table public.groups disable trigger trg_set_group_service_id;
  alter table public.groups disable trigger trg_groups_creator_leader;

  insert into public.churches (id, name, location)
  values
    (v_church_a, 'Groups Church A', '{"text": "1 Example St"}'::jsonb),
    (v_church_b, 'Groups Church B', '{"text": "2 Example Rd"}'::jsonb);

  insert into public.services (id, church_id, name, day_of_week, start_time, location)
  values
    (v_service_a1, v_church_a, 'Service A1', 'Sunday', '10:00', '{"text": "1 Example St"}'::jsonb),
    (v_service_a2, v_church_a, 'Service A2', 'Sunday', '18:00', '{"text": "1 Example St"}'::jsonb),
    (v_service_b, v_church_b, 'Service B1', 'Sunday', '11:00', '{"text": "2 Example Rd"}'::jsonb);

  insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  select id, 'authenticated', 'authenticated', 'groups-' || right(id::text, 1) || '@example.test', '{}', '{}', now(), now()
  from unnest(array[v_admin_a, v_admin_b, v_mia, v_pat, v_tess, v_sam, v_bea]) as id;

  insert into public.users (id, first_name, last_name, church_id, service_id, roles)
  values
    (v_admin_a, 'Ada', 'Admin', v_church_a, v_service_a1, array['user', 'church_admin']::text[]),
    (v_admin_b, 'Ben', 'Admin', v_church_b, v_service_b, array['user', 'church_admin']::text[]),
    (v_mia, 'Mia', 'Member', v_church_a, v_service_a1, array['user']::text[]),
    (v_pat, 'Pat', 'Pending', v_church_a, v_service_a1, array['user']::text[]),
    (v_tess, 'Tess', 'Test', v_church_a, v_service_a1, array['user']::text[]),
    (v_sam, 'Sam', 'Second', v_church_a, v_service_a2, array['user']::text[]),
    (v_bea, 'Bea', 'Bravo', v_church_b, v_service_b, array['user']::text[]);

  insert into public.church_admins (user_id, church_id, service_id)
  values
    (v_admin_a, v_church_a, v_service_a1),
    (v_admin_b, v_church_b, v_service_b);

  insert into public.groups (id, title, description, meeting_day, meeting_time, location, service_id, church_id, status, created_by)
  select ('c6000000-0000-4000-8000-00000000000' || g.n)::uuid, g.title, 'A group', 'Tuesday', '19:00',
    '{"address": "Example"}'::jsonb, g.service_id, g.church_id, g.status, g.created_by
  from (values
    (1, 'beta', v_service_a1, v_church_a, 'approved', v_admin_a),
    (2, 'Alpha', v_service_a1, v_church_a, 'approved', v_admin_a),
    (3, 'Éclair', v_service_a1, v_church_a, 'closed', v_admin_a),
    (4, 'Alpha', v_service_a1, v_church_a, 'approved', v_admin_a),
    (5, 'Zeta', v_service_a1, v_church_a, 'approved', v_admin_a),
    (6, 'Omega', v_service_a1, v_church_a, 'approved', v_admin_a),
    (7, 'Bravo', v_service_b, v_church_b, 'approved', v_admin_b)
  ) as g (n, title, service_id, church_id, status, created_by);

  insert into public.group_memberships (group_id, user_id, role, status, journey_status)
  select ('c6000000-0000-4000-8000-00000000000' || m.n)::uuid, m.user_id, 'member', m.status, m.stage
  from (values
    (1, v_mia, 'active', 3),
    (2, v_mia, 'active', 3),
    (3, v_mia, 'active', 3),
    (4, v_mia, 'active', 3),
    (5, v_mia, 'pending', 1),
    (6, v_mia, 'inactive', 3),
    (5, v_pat, 'pending', null),
    (2, v_tess, 'active', 3),
    (2, v_sam, 'active', 3),
    (7, v_bea, 'active', 3)
  ) as m (n, user_id, status, stage);
end $$;

create or replace function pg_temp.act_as(p_user uuid) returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  set local role authenticated;
end $$;

select ok(
  (select 'security_invoker=true' = any (reloptions) from pg_class where oid = 'public.dashboard_people'::regclass),
  'dashboard_people is still security_invoker');

select col_type_is('public', 'dashboard_people', 'current_groups', 'text[]', 'current_groups is text[]');

-- ---------------------------------------------------------------------------
-- Church admin of A / A1
-- ---------------------------------------------------------------------------
select pg_temp.act_as('c3000000-0000-4000-8000-000000000001');

select is(
  (select current_groups from public.dashboard_people where person_id = 'c3000000-0000-4000-8000-000000000003'),
  array['Alpha', 'beta', 'Éclair'],
  'Lists active groups once each, A to Z ignoring case and accents, closed ones included');

select is(
  (select requests::int from public.dashboard_people where person_id = 'c3000000-0000-4000-8000-000000000003'),
  6, 'Every request is still counted once');

select is(
  (select current_groups from public.dashboard_people where person_id = 'c3000000-0000-4000-8000-000000000004'),
  '{}'::text[], 'Someone with only a pending request has an empty list, not null');

select is(
  (select current_groups from public.dashboard_people where person_id = 'c3000000-0000-4000-8000-000000000001'),
  '{}'::text[], 'Someone with no requests has an empty list, not null');

select is(
  (select count(*)::int from public.dashboard_people where person_id = 'c3000000-0000-4000-8000-000000000005'),
  0, 'Test accounts are left out');

select is(
  (select count(*)::int from public.dashboard_people where person_id = 'c3000000-0000-4000-8000-000000000006'),
  0, 'An admin cannot see members of another service');

select is(
  (select count(*)::int from public.dashboard_people where person_id = 'c3000000-0000-4000-8000-000000000007'),
  0, 'An admin cannot see members of another church');

select is(
  (select count(*)::int from public.dashboard_people),
  3, 'One row per member, however many groups they are in');

-- ---------------------------------------------------------------------------
-- Church admin of B
-- ---------------------------------------------------------------------------
reset role;
select pg_temp.act_as('c3000000-0000-4000-8000-000000000002');

select is(
  (select current_groups from public.dashboard_people where person_id = 'c3000000-0000-4000-8000-000000000007'),
  array['Bravo'], 'The other church''s admin sees their own member''s groups');

select is(
  (select count(*)::int from public.dashboard_people where 'Alpha' = any (current_groups)),
  0, 'The other church''s admin sees none of church A''s groups');

-- ---------------------------------------------------------------------------
-- Not a church admin, and not signed in
-- ---------------------------------------------------------------------------
reset role;
select pg_temp.act_as('c3000000-0000-4000-8000-000000000003');

select is(
  (select count(*)::int from public.dashboard_people),
  0, 'A member who is not a church admin sees nobody, themselves included');

reset role;

select ok(
  not has_table_privilege('anon', 'public.dashboard_people', 'select'),
  'Signed-out visitors cannot read the view');

select * from finish();
rollback;
