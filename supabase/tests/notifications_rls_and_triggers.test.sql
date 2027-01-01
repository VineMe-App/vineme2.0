-- Regression tests for public.notifications authorization and server-side
-- notification triggers (friendships, groups, users, group_memberships, referrals).
--
-- Runs via `supabase test db` (pgTAP).

begin;

select plan(17);

-- ---------------------------------------------------------------------------
-- Fixtures:
--   Church A:
--     Service A1: User A (member), Admin A1 (church_admin), Leader A1 (member + leader)
--     Service A2: Admin A2 (church_admin, different service in same church)
--   Church B:
--     Service B1: User B (member), Admin B1 (church_admin, different church)
-- ---------------------------------------------------------------------------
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

-- ---------------------------------------------------------------------------
-- 1. Direct INSERT and app_create_notification are blocked for authenticated
-- ---------------------------------------------------------------------------
select pg_temp.act_as('10000000-0000-4000-8000-000000000001');

-- 1. Authenticated user cannot directly INSERT into public.notifications for another user
select throws_ok(
  $$
    insert into public.notifications (user_id, type, title, body, action_url)
    values (
      '20000000-0000-4000-8000-000000000001',
      'friend_request_received',
      'Spoofed',
      'Malicious payload',
      'https://evil.example/phish'
    )
  $$,
  '42501',
  null,
  'authenticated cannot directly INSERT into public.notifications for another user'
);

-- 2. Authenticated user cannot call app_create_notification for another user
select throws_ok(
  $$
    select public.app_create_notification(
      '20000000-0000-4000-8000-000000000001'::uuid,
      'friend_request_received',
      'Spoofed',
      'Malicious RPC payload',
      '{}'::jsonb,
      'https://evil.example/phish',
      null
    )
  $$,
  '42501',
  null,
  'authenticated cannot execute public.app_create_notification'
);

-- 3. service_role can still insert into public.notifications (Edge Functions)
reset role;
set local role service_role;

select lives_ok(
  $$
    insert into public.notifications (user_id, type, title, body, action_url)
    values (
      '10000000-0000-4000-8000-000000000001',
      'join_request_received',
      'Pending Join Requests',
      '1 pending join request for your group',
      '/group-management/30000000-0000-4000-8000-000000000001?tab=requests'
    )
  $$,
  'service_role can insert into public.notifications'
);

-- 4-6. Recipients can still SELECT, UPDATE, and DELETE their own notifications
reset role;
select pg_temp.act_as('10000000-0000-4000-8000-000000000001');

select is(
  (select count(*)::int from public.notifications where user_id = '10000000-0000-4000-8000-000000000001'),
  1,
  'authenticated user can SELECT own notifications'
);

select lives_ok(
  $$
    update public.notifications
       set read = true, read_at = now()
     where user_id = '10000000-0000-4000-8000-000000000001'
  $$,
  'authenticated user can UPDATE own notifications'
);

select lives_ok(
  $$
    delete from public.notifications
     where user_id = '10000000-0000-4000-8000-000000000001'
  $$,
  'authenticated user can DELETE own notifications'
);

-- ---------------------------------------------------------------------------
-- 2. Friendship triggers + user_notification_settings opt-out
-- ---------------------------------------------------------------------------
reset role;
select pg_temp.act_as('10000000-0000-4000-8000-000000000001');

insert into public.friendships (user_id, friend_id, status)
values (
  '10000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000002',
  'pending'
);

reset role;

-- 7. Friend request creates friend_request_received for Carol
select is(
  (
    select count(*)::int
    from public.notifications
    where user_id = '10000000-0000-4000-8000-000000000002'
      and type = 'friend_request_received'
      and action_url = '/user/10000000-0000-4000-8000-000000000001?fromNotification=1'
  ),
  1,
  'pending friendship INSERT creates friend_request_received notification for recipient'
);

-- Carol accepts the friend request
select pg_temp.act_as('10000000-0000-4000-8000-000000000002');
update public.friendships
   set status = 'accepted'
 where user_id = '10000000-0000-4000-8000-000000000001'
   and friend_id = '10000000-0000-4000-8000-000000000002';

reset role;

-- 8. Accepting friendship creates friend_request_accepted for Alice
select is(
  (
    select count(*)::int
    from public.notifications
    where user_id = '10000000-0000-4000-8000-000000000001'
      and type = 'friend_request_accepted'
      and action_url = '/user/10000000-0000-4000-8000-000000000002?fromNotification=1'
  ),
  1,
  'friendship UPDATE to accepted creates friend_request_accepted notification for requester'
);

-- Opt-out test: Leader disables friend_requests notifications
update public.user_notification_settings
   set friend_requests = false
 where user_id = '10000000-0000-4000-8000-000000000003';

select pg_temp.act_as('10000000-0000-4000-8000-000000000001');
insert into public.friendships (user_id, friend_id, status)
values (
  '10000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000003',
  'pending'
);

reset role;

-- 9. Muted recipient receives no notification
select is(
  (
    select count(*)::int
    from public.notifications
    where user_id = '10000000-0000-4000-8000-000000000003'
      and type = 'friend_request_received'
  ),
  0,
  'friend_request_received respects user_notification_settings.friend_requests = false'
);

-- ---------------------------------------------------------------------------
-- 3. Group request submitted / approved / denied (admin scoping)
-- ---------------------------------------------------------------------------
select pg_temp.act_as('10000000-0000-4000-8000-000000000001');

select public.request_group(
  'New Alpha Group',
  'Weekly study',
  'Thursday',
  '{"address": "1 Test St"}'::jsonb,
  '19:30'::time,
  'aaaa1111-aaaa-4aaa-8aaa-aaaaaaaaaa11'::uuid,
  'aaaa1111-aaaa-4aaa-8aaa-aaaaaaaaaaa1'::uuid
);

reset role;

-- 10. group_request_submitted goes ONLY to Admin A1 (matching church_id & service_id)
select is(
  (
    select array_agg(user_id order by user_id)
    from public.notifications
    where type = 'group_request_submitted'
      and data->>'creatorId' = '10000000-0000-4000-8000-000000000001'
  ),
  array['10000000-0000-4000-8000-000000000004'::uuid],
  'group_request_submitted notifies only church_admin matching church_id and service_id'
);

-- Admin A1 approves the pending group
do $$
declare
  v_pending_group_id uuid;
begin
  select id into v_pending_group_id
  from public.groups
  where title = 'New Alpha Group'
  limit 1;

  perform pg_temp.act_as('10000000-0000-4000-8000-000000000004');
  update public.groups
     set status = 'approved'
   where id = v_pending_group_id;
end;
$$;

reset role;

-- 11. Creator receives group_request_approved
select is(
  (
    select count(*)::int
    from public.notifications
    where user_id = '10000000-0000-4000-8000-000000000001'
      and type = 'group_request_approved'
  ),
  1,
  'group status pending -> approved creates group_request_approved notification for creator'
);

-- ---------------------------------------------------------------------------
-- 4. Cannot-find-group reported (admin scoping)
-- ---------------------------------------------------------------------------
select pg_temp.act_as('10000000-0000-4000-8000-000000000001');

update public.users
   set cannot_find_group = true
 where id = '10000000-0000-4000-8000-000000000001';

reset role;

-- 12. cannot_find_group_reported goes ONLY to Admin A1
select is(
  (
    select array_agg(user_id order by user_id)
    from public.notifications
    where type = 'cannot_find_group_reported'
      and data->>'userId' = '10000000-0000-4000-8000-000000000001'
  ),
  array['10000000-0000-4000-8000-000000000004'::uuid],
  'cannot_find_group_reported notifies only church_admin matching church_id and service_id'
);

-- ---------------------------------------------------------------------------
-- 5. Join requests & referral-joined-group notifications
-- ---------------------------------------------------------------------------
select pg_temp.act_as('10000000-0000-4000-8000-000000000001');

insert into public.group_memberships (group_id, user_id, role, status, joined_at)
values (
  '30000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001',
  'member',
  'pending',
  null
);

reset role;

-- 13. Pending join request notifies active group leader
select is(
  (
    select count(*)::int
    from public.notifications
    where user_id = '10000000-0000-4000-8000-000000000003'
      and type = 'join_request_received'
      and action_url = '/group-management/30000000-0000-4000-8000-000000000001?tab=requests'
  ),
  1,
  'pending member join request creates join_request_received notification for active leader'
);

-- Seed a referral from Carol -> Alice for Group A1 and approve Alice's membership
insert into public.referrals (referred_by_user_id, referred_user_id, church_id, group_id, status)
values (
  '10000000-0000-4000-8000-000000000002',
  '10000000-0000-4000-8000-000000000001',
  'aaaa1111-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
  '30000000-0000-4000-8000-000000000001',
  'pending'
);

select pg_temp.act_as('10000000-0000-4000-8000-000000000003');

update public.group_memberships
   set status = 'active',
       joined_at = now(),
       journey_status = 3
 where group_id = '30000000-0000-4000-8000-000000000001'
   and user_id = '10000000-0000-4000-8000-000000000001';

reset role;

-- 14. Approving join request notifies requester (Alice)
select is(
  (
    select count(*)::int
    from public.notifications
    where user_id = '10000000-0000-4000-8000-000000000001'
      and type = 'join_request_approved'
      and action_url = '/group/30000000-0000-4000-8000-000000000001'
  ),
  1,
  'join request approval creates join_request_approved notification for requester'
);

-- 15. Approving referred user's join request notifies referrer (Carol)
select is(
  (
    select count(*)::int
    from public.notifications
    where user_id = '10000000-0000-4000-8000-000000000002'
      and type = 'referral_joined_group'
      and action_url = '/group/30000000-0000-4000-8000-000000000001'
  ),
  1,
  'approving referred user join request creates referral_joined_group notification for referrer'
);

-- Carol submits a join request and Leader archives (declines) it
select pg_temp.act_as('10000000-0000-4000-8000-000000000002');

insert into public.group_memberships (group_id, user_id, role, status, joined_at)
values (
  '30000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000002',
  'member',
  'pending',
  null
);

reset role;
select pg_temp.act_as('10000000-0000-4000-8000-000000000003');

update public.group_memberships
   set status = 'archived'
 where group_id = '30000000-0000-4000-8000-000000000001'
   and user_id = '10000000-0000-4000-8000-000000000002';

reset role;

-- 16. Archiving pending join request notifies requester (Carol)
select is(
  (
    select count(*)::int
    from public.notifications
    where user_id = '10000000-0000-4000-8000-000000000002'
      and type = 'join_request_denied'
      and action_url = '/group/30000000-0000-4000-8000-000000000001'
  ),
  1,
  'archiving pending join request creates join_request_denied notification for requester'
);

-- 17. Pending membership with referral_id does NOT duplicate join_request_received
do $$
declare
  v_ref_id uuid;
  v_before_count int;
  v_after_count int;
begin
  select count(*)::int into v_before_count
  from public.notifications
  where user_id = '10000000-0000-4000-8000-000000000003'
    and type = 'join_request_received';

  insert into public.referrals (referred_by_user_id, referred_user_id, church_id, group_id, status)
  values (
    '10000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000004',
    'aaaa1111-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
    '30000000-0000-4000-8000-000000000001',
    'pending'
  )
  returning id into v_ref_id;

  insert into public.group_memberships (group_id, user_id, role, status, joined_at, referral_id)
  values (
    '30000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000004',
    'member',
    'pending',
    null,
    v_ref_id
  );

  select count(*)::int into v_after_count
  from public.notifications
  where user_id = '10000000-0000-4000-8000-000000000003'
    and type = 'join_request_received';

  if v_after_count <> v_before_count then
    raise exception 'Expected no duplicate join_request_received when referral_id is set (before=%, after=%)', v_before_count, v_after_count;
  end if;
end;
$$;

select pass('pending membership with referral_id does not emit duplicate join_request_received');

select * from finish();

rollback;
