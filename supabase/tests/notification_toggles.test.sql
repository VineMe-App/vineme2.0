-- Every category toggle in Communication & Security (issue #262): with it off,
-- only its own notifications stop; with everything on, they all arrive.
--
-- Runs the same set of events once per toggle. Runs via `supabase test db` (pgTAP).

begin;

select plan(9);

do $$
declare
  v_church_a uuid := 'aaaa1111-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
  v_church_b uuid := 'bbbb2222-bbbb-4bbb-8bbb-bbbbbbbbbbb2';
  v_service_a1 uuid := 'aaaa1111-aaaa-4aaa-8aaa-aaaaaaaaaa11';
  v_service_a2 uuid := 'aaaa1111-aaaa-4aaa-8aaa-aaaaaaaaaa12';
  v_service_b1 uuid := 'bbbb2222-bbbb-4bbb-8bbb-bbbbbbbbbb21';

  v_user_a uuid := '10000000-0000-4000-8000-000000000001';
  v_user_c uuid := '10000000-0000-4000-8000-000000000002';
  v_leader_a1 uuid := '10000000-0000-4000-8000-000000000003';
  v_admin_a1 uuid := '10000000-0000-4000-8000-000000000004';
  v_admin_a2 uuid := '10000000-0000-4000-8000-000000000005';
  v_user_b uuid := '20000000-0000-4000-8000-000000000001';
  v_admin_b1 uuid := '20000000-0000-4000-8000-000000000002';

  v_group_a1 uuid := '30000000-0000-4000-8000-000000000001';
begin
  alter table public.users disable trigger sync_churchsuite_contact_on_insert;
  alter table public.users disable trigger sync_churchsuite_contact_on_church_set;
  alter table public.groups disable trigger trg_set_group_service_id;
  alter table public.groups disable trigger trg_groups_creator_leader;

  insert into public.churches (id, name, location)
  values
    (v_church_a, 'Notif Test Church A', '{"text": "1 Test St"}'::jsonb),
    (v_church_b, 'Notif Test Church B', '{"text": "2 Test Rd"}'::jsonb);

  insert into public.services (id, church_id, name, day_of_week, start_time, location)
  values
    (v_service_a1, v_church_a, 'Service A1', 'Sunday', '09:30', '{"text": "1 Test St"}'::jsonb),
    (v_service_a2, v_church_a, 'Service A2', 'Sunday', '11:30', '{"text": "1 Test St"}'::jsonb),
    (v_service_b1, v_church_b, 'Service B1', 'Sunday', '10:00', '{"text": "2 Test Rd"}'::jsonb);

  insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values
    (v_user_a, 'authenticated', 'authenticated', 'notif-user-a@example.test', '{}', '{}', now(), now()),
    (v_user_c, 'authenticated', 'authenticated', 'notif-user-c@example.test', '{}', '{}', now(), now()),
    (v_leader_a1, 'authenticated', 'authenticated', 'notif-leader-a1@example.test', '{}', '{}', now(), now()),
    (v_admin_a1, 'authenticated', 'authenticated', 'notif-admin-a1@example.test', '{}', '{}', now(), now()),
    (v_admin_a2, 'authenticated', 'authenticated', 'notif-admin-a2@example.test', '{}', '{}', now(), now()),
    (v_user_b, 'authenticated', 'authenticated', 'notif-user-b@example.test', '{}', '{}', now(), now()),
    (v_admin_b1, 'authenticated', 'authenticated', 'notif-admin-b1@example.test', '{}', '{}', now(), now());

  insert into public.users (id, first_name, last_name, church_id, service_id, roles)
  values
    (v_user_a, 'Alice', 'Member', v_church_a, v_service_a1, array['user']::text[]),
    (v_user_c, 'Carol', 'Member', v_church_a, v_service_a1, array['user']::text[]),
    (v_leader_a1, 'Leo', 'Leader', v_church_a, v_service_a1, array['user']::text[]),
    (v_admin_a1, 'Ada', 'AdminOne', v_church_a, v_service_a1, array['user', 'church_admin']::text[]),
    (v_admin_a2, 'Adam', 'AdminTwo', v_church_a, v_service_a2, array['user', 'church_admin']::text[]),
    (v_user_b, 'Bob', 'OtherChurch', v_church_b, v_service_b1, array['user']::text[]),
    (v_admin_b1, 'Beth', 'AdminB', v_church_b, v_service_b1, array['user', 'church_admin']::text[]);

  -- Admin scope comes from church_admins, not users.roles.
  insert into public.church_admins (user_id, church_id, service_id)
  values
    (v_admin_a1, v_church_a, v_service_a1),
    (v_admin_a2, v_church_a, v_service_a2),
    (v_admin_b1, v_church_b, v_service_b1);

  insert into public.groups (id, title, description, meeting_day, meeting_time, location, service_id, church_id, created_by, status)
  values
    (v_group_a1, 'Existing Group A1', 'Active group', 'Tuesday', '19:00', '{"address": "1 Test St"}'::jsonb, v_service_a1, v_church_a, v_leader_a1, 'approved');

  insert into public.group_memberships (group_id, user_id, role, status, joined_at, journey_status)
  values
    (v_group_a1, v_leader_a1, 'leader', 'active', now(), 3);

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

-- Run every notifying event with one toggle off (or none, for null) and return
-- the notification types created. Everything is undone before it returns.
create or replace function pg_temp.types_sent_with_off(p_setting text)
returns text[]
language plpgsql
as $$
declare
  v_alice uuid := '10000000-0000-4000-8000-000000000001';
  v_carol uuid := '10000000-0000-4000-8000-000000000002';
  v_leader uuid := '10000000-0000-4000-8000-000000000003';
  v_admin uuid := '10000000-0000-4000-8000-000000000004';
  v_group uuid := '30000000-0000-4000-8000-000000000001';
  v_church uuid := 'aaaa1111-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
  v_service uuid := 'aaaa1111-aaaa-4aaa-8aaa-aaaaaaaaaa11';
  v_types text[];
begin
  begin
    if p_setting is not null then
      execute format(
        'update public.user_notification_settings set %I = false', p_setting
      );
    end if;

    -- Alice asks Carol to be friends, asks for two groups, says no group fits
    -- and asks to join the leader's group.
    perform pg_temp.act_as(v_alice);
    insert into public.friendships (user_id, friend_id, status)
    values (v_alice, v_carol, 'pending');
    perform public.request_group('Toggle Yes', 'x', 'Thursday', '{}'::jsonb, '19:30'::time, v_service, v_church);
    perform public.request_group('Toggle No', 'x', 'Thursday', '{}'::jsonb, '19:30'::time, v_service, v_church);
    update public.users set cannot_find_group = true where id = v_alice;
    insert into public.group_memberships (group_id, user_id, role, status)
    values (v_group, v_alice, 'member', 'pending');

    -- Carol accepts, and asks to join too.
    perform pg_temp.act_as(v_carol);
    update public.friendships set status = 'accepted'
     where user_id = v_alice and friend_id = v_carol;
    insert into public.group_memberships (group_id, user_id, role, status)
    values (v_group, v_carol, 'member', 'pending');

    reset role;
    insert into public.referrals (referred_by_user_id, referred_user_id, church_id, group_id, status)
    values (v_carol, v_alice, v_church, v_group, 'pending');

    -- The admin approves one group and declines the other.
    perform pg_temp.act_as(v_admin);
    update public.groups set status = 'approved' where title = 'Toggle Yes';
    update public.groups set status = 'denied' where title = 'Toggle No';

    -- The leader accepts Alice and declines Carol.
    perform pg_temp.act_as(v_leader);
    update public.group_memberships
       set status = 'active', journey_status = 3, joined_at = now()
     where group_id = v_group and user_id = v_alice;
    update public.group_memberships set status = 'archived'
     where group_id = v_group and user_id = v_carol;
    reset role;

    select array_agg(distinct n.type::text order by n.type::text) into v_types
    from public.notifications n
    where n.user_id in (v_alice, v_carol, v_leader, v_admin);

    raise exception using errcode = 'P0262', message = 'undo';
  exception when sqlstate 'P0262' then
    null;
  end;
  return v_types;
end;
$$;

create temp table all_types as
select unnest(array[
  'cannot_find_group_reported', 'friend_request_accepted',
  'friend_request_received', 'group_request_approved', 'group_request_denied',
  'group_request_submitted', 'join_request_approved', 'join_request_denied',
  'join_request_received', 'referral_joined_group'
]) as type;

create or replace function pg_temp.all_except(variadic p_types text[])
returns text[]
language sql
as $$
  select array_agg(type order by type) from all_types where type <> all(p_types);
$$;

select is(pg_temp.types_sent_with_off(null), pg_temp.all_except(''),
  'everything on: every notification arrives');
select is(pg_temp.types_sent_with_off('friend_requests'),
  pg_temp.all_except('friend_request_received'),
  'friend_requests off stops only friend requests');
select is(pg_temp.types_sent_with_off('friend_request_accepted'),
  pg_temp.all_except('friend_request_accepted'),
  'friend_request_accepted off stops only accepted friend requests');
select is(pg_temp.types_sent_with_off('group_requests'),
  pg_temp.all_except('group_request_submitted', 'cannot_find_group_reported'),
  'group_requests off stops only new group requests and no-group-fits reports');
select is(pg_temp.types_sent_with_off('group_request_responses'),
  pg_temp.all_except('group_request_approved', 'group_request_denied'),
  'group_request_responses off stops only group approvals and declines');
select is(pg_temp.types_sent_with_off('join_requests'),
  pg_temp.all_except('join_request_received'),
  'join_requests off stops only new join requests');
select is(pg_temp.types_sent_with_off('join_request_responses'),
  pg_temp.all_except('join_request_approved', 'join_request_denied'),
  'join_request_responses off stops only join approvals and declines');
select is(pg_temp.types_sent_with_off('referral_updates'),
  pg_temp.all_except('referral_joined_group'),
  'referral_updates off stops only referral updates');

-- New accounts start with referral notifications on.
select is(
  (select referral_updates from public.user_notification_settings
    where user_id = '10000000-0000-4000-8000-000000000001'),
  true,
  'referral_updates is on by default'
);

select * from finish();
rollback;
