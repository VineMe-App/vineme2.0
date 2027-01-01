-- Access checks for 20261219130000_speed_up_select_policies.sql, which rewrote
-- the SELECT policies on users, groups, group_memberships and
-- group_membership_notes for speed. Who can read what must not change.
--
-- Runs via `supabase test db` (pgTAP).

begin;

select plan(18);

-- ---------------------------------------------------------------------------
-- Fixtures: churches A and B, one service each.
--   admin_a   church admin of church A / service A
--   admin_b   church admin of church B / service B
--   leader_a  active leader of group A
--   member_a  pending request to group A; created pending group P in church A
--   outsider  church B, active member of group B
-- ---------------------------------------------------------------------------
do $$
declare
  v_church_a uuid := 'a1000000-0000-4000-8000-000000000001';
  v_church_b uuid := 'b1000000-0000-4000-8000-000000000002';
  v_service_a uuid := 'a2000000-0000-4000-8000-000000000001';
  v_service_b uuid := 'b2000000-0000-4000-8000-000000000002';
  v_admin_a uuid := 'a3000000-0000-4000-8000-000000000001';
  v_admin_b uuid := 'b3000000-0000-4000-8000-000000000002';
  v_leader_a uuid := 'a4000000-0000-4000-8000-000000000001';
  v_member_a uuid := 'a5000000-0000-4000-8000-000000000001';
  v_outsider uuid := 'b5000000-0000-4000-8000-000000000002';
  v_group_a uuid := 'a6000000-0000-4000-8000-000000000001';
  v_group_p uuid := 'a6000000-0000-4000-8000-000000000002';
  v_group_b uuid := 'b6000000-0000-4000-8000-000000000002';
begin
  alter table public.users disable trigger sync_churchsuite_contact_on_insert;
  alter table public.users disable trigger sync_churchsuite_contact_on_church_set;
  alter table public.groups disable trigger trg_set_group_service_id;
  alter table public.groups disable trigger trg_groups_creator_leader;

  insert into public.churches (id, name, location)
  values
    (v_church_a, 'Speed Test Church A', '{"text": "1 Test St"}'::jsonb),
    (v_church_b, 'Speed Test Church B', '{"text": "2 Test Rd"}'::jsonb);

  insert into public.services (id, church_id, name, day_of_week, start_time, location)
  values
    (v_service_a, v_church_a, 'Speed Test Service A', 'Sunday', '10:00', '{"text": "1 Test St"}'::jsonb),
    (v_service_b, v_church_b, 'Speed Test Service B', 'Sunday', '11:00', '{"text": "2 Test Rd"}'::jsonb);

  insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values
    (v_admin_a, 'authenticated', 'authenticated', 'speed-admin-a@example.test', '{}', '{}', now(), now()),
    (v_admin_b, 'authenticated', 'authenticated', 'speed-admin-b@example.test', '{}', '{}', now(), now()),
    (v_leader_a, 'authenticated', 'authenticated', 'speed-leader-a@example.test', '{}', '{}', now(), now()),
    (v_member_a, 'authenticated', 'authenticated', 'speed-member-a@example.test', '{}', '{}', now(), now()),
    (v_outsider, 'authenticated', 'authenticated', 'speed-outsider@example.test', '{}', '{}', now(), now());

  insert into public.users (id, first_name, last_name, church_id, service_id, roles)
  values
    (v_admin_a, 'Ada', 'Admin', v_church_a, v_service_a, array['user', 'church_admin']::text[]),
    (v_admin_b, 'Ben', 'Admin', v_church_b, v_service_b, array['user', 'church_admin']::text[]),
    (v_leader_a, 'Lee', 'Leader', v_church_a, v_service_a, array['user']::text[]),
    (v_member_a, 'Mia', 'Member', v_church_a, v_service_a, array['user']::text[]),
    (v_outsider, 'Oli', 'Outsider', v_church_b, v_service_b, array['user']::text[]);

  insert into public.church_admins (user_id, church_id, service_id)
  values
    (v_admin_a, v_church_a, v_service_a),
    (v_admin_b, v_church_b, v_service_b);

  insert into public.groups (id, title, description, meeting_day, meeting_time, location, service_id, church_id, status, created_by)
  values
    (v_group_a, 'Speed Group A', 'Approved group A', 'Tuesday', '19:00', '{"address": "Test"}'::jsonb, v_service_a, v_church_a, 'approved', v_leader_a),
    (v_group_p, 'Speed Pending P', 'Pending group in A', 'Thursday', '19:00', '{"address": "Test"}'::jsonb, v_service_a, v_church_a, 'pending', v_member_a),
    (v_group_b, 'Speed Group B', 'Approved group B', 'Wednesday', '19:00', '{"address": "Test"}'::jsonb, v_service_b, v_church_b, 'approved', v_outsider);

  insert into public.group_memberships (id, group_id, user_id, role, status)
  values
    ('a7000000-0000-4000-8000-000000000001', v_group_a, v_leader_a, 'leader', 'active'),
    ('a7000000-0000-4000-8000-000000000002', v_group_a, v_member_a, 'member', 'pending'),
    ('b7000000-0000-4000-8000-000000000002', v_group_b, v_outsider, 'member', 'active');

  insert into public.group_membership_notes (id, membership_id, group_id, user_id, created_by_user_id, note_type, note_text)
  values
    ('a8000000-0000-4000-8000-000000000001', 'a7000000-0000-4000-8000-000000000002', v_group_a, v_member_a, v_leader_a, 'manual', 'Called them'),
    ('b8000000-0000-4000-8000-000000000002', 'b7000000-0000-4000-8000-000000000002', v_group_b, v_outsider, v_outsider, 'manual', 'Church B note');

  alter table public.users enable trigger sync_churchsuite_contact_on_insert;
  alter table public.users enable trigger sync_churchsuite_contact_on_church_set;
  alter table public.groups enable trigger trg_set_group_service_id;
  alter table public.groups enable trigger trg_groups_creator_leader;
end;
$$;

create or replace function pg_temp.act_as(p_user_id uuid)
returns void
language plpgsql
as $$
begin
  perform set_config('request.jwt.claim.sub', p_user_id::text, true);
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', p_user_id::text, 'role', 'authenticated')::text,
    true
  );
  execute 'set local role authenticated';
end;
$$;

-- ---------------------------------------------------------------------------
-- Church admin of church A
-- ---------------------------------------------------------------------------
select pg_temp.act_as('a3000000-0000-4000-8000-000000000001');

select is(
  (select count(*)::int from public.users where id = 'a5000000-0000-4000-8000-000000000001'),
  1, 'Church admin A can read a member of their church');

select is(
  (select count(*)::int from public.users where id = 'b5000000-0000-4000-8000-000000000002'),
  0, 'Church admin A cannot read a member of church B');

select is(
  (select count(*)::int from public.groups where id = 'a6000000-0000-4000-8000-000000000002'),
  1, 'Church admin A can read a pending group in their church');

select is(
  (select count(*)::int from public.group_memberships where id = 'a7000000-0000-4000-8000-000000000002'),
  1, 'Church admin A can read a pending request in their service');

select is(
  (select count(*)::int from public.group_membership_notes where id = 'a8000000-0000-4000-8000-000000000001'),
  1, 'Church admin A can read notes for their service');

select is(
  (select count(*)::int from public.group_membership_notes where id = 'b8000000-0000-4000-8000-000000000002'),
  0, 'Church admin A cannot read notes for church B');

select is(
  (select count(*)::int from public.dashboard_requests where request_id = 'a7000000-0000-4000-8000-000000000002'),
  1, 'Church admin A sees the pending request in dashboard_requests');

select is(
  (select count(*)::int from public.dashboard_people where person_id = 'a5000000-0000-4000-8000-000000000001'),
  1, 'Church admin A sees the requester in dashboard_people');

-- ---------------------------------------------------------------------------
-- Church admin of church B
-- ---------------------------------------------------------------------------
reset role;
select pg_temp.act_as('b3000000-0000-4000-8000-000000000002');

select is(
  (select count(*)::int from public.groups where id = 'a6000000-0000-4000-8000-000000000002'),
  0, 'Church admin B cannot read a pending group in church A');

select is(
  (select count(*)::int from public.group_memberships where id = 'a7000000-0000-4000-8000-000000000002'),
  0, 'Church admin B cannot read a pending request in church A');

select is(
  (select count(*)::int from public.group_membership_notes where id = 'a8000000-0000-4000-8000-000000000001'),
  0, 'Church admin B cannot read notes for church A');

-- ---------------------------------------------------------------------------
-- Leader of group A
-- ---------------------------------------------------------------------------
reset role;
select pg_temp.act_as('a4000000-0000-4000-8000-000000000001');

select is(
  (select count(*)::int from public.group_membership_notes where id = 'a8000000-0000-4000-8000-000000000001'),
  1, 'Group leader can read notes for their group');

select is(
  (select count(*)::int from public.group_memberships where id = 'a7000000-0000-4000-8000-000000000002'),
  1, 'Group leader can read pending requests to their group');

-- ---------------------------------------------------------------------------
-- Member who asked to join group A and created pending group P
-- ---------------------------------------------------------------------------
reset role;
select pg_temp.act_as('a5000000-0000-4000-8000-000000000001');

select is(
  (select count(*)::int from public.group_membership_notes where id = 'a8000000-0000-4000-8000-000000000001'),
  0, 'A requester cannot read notes about their own request');

select is(
  (select count(*)::int from public.groups where id = 'a6000000-0000-4000-8000-000000000002'),
  1, 'A creator can read their own pending group');

-- ---------------------------------------------------------------------------
-- Member of church B
-- ---------------------------------------------------------------------------
reset role;
select pg_temp.act_as('b5000000-0000-4000-8000-000000000002');

select is(
  (select count(*)::int from public.group_memberships where id = 'a7000000-0000-4000-8000-000000000002'),
  0, 'A member of church B cannot read a pending request in church A');

-- ---------------------------------------------------------------------------
-- Helpers are STABLE with a fixed search_path
-- ---------------------------------------------------------------------------
reset role;

select is(
  (select count(*)::int from pg_proc
    where pronamespace = 'public'::regnamespace
      and proname in ('is_church_admin_for_group', 'is_group_leader')
      and provolatile = 's'),
  2, 'is_church_admin_for_group and is_group_leader are STABLE');

select is(
  (select count(*)::int from pg_proc
    where pronamespace = 'public'::regnamespace
      and proname in ('is_church_admin_for_group', 'is_group_leader')
      and 'search_path=public' = any (proconfig)),
  2, 'is_church_admin_for_group and is_group_leader have a fixed search_path');

select * from finish();
rollback;
