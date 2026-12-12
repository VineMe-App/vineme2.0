-- Regression tests for public.friendships RLS policies, immutability trigger,
-- and public.can_view_user friendship visibility rules.
--
-- Runs via `supabase test db` (pgTAP).

begin;

select plan(20);

-- ---------------------------------------------------------------------------
-- Fixtures: two churches, three users (A & C in Church A, B in Church B),
-- and an approved group in Church B with User B as an active member.
-- ---------------------------------------------------------------------------
do $$
declare
  v_church_a uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
  v_church_b uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2';
  v_service_a uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa11';
  v_service_b uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb22';
  v_user_a uuid := '11111111-1111-4111-8111-111111111111';
  v_user_b uuid := '22222222-2222-4222-8222-222222222222';
  v_user_c uuid := '33333333-3333-4333-8333-333333333333';
  v_group_b uuid := '44444444-4444-4444-8444-444444444444';
  v_membership_b uuid := '55555555-5555-4555-8555-555555555555';
begin
  -- Temporarily disable webhook/auth-dependent triggers while inserting test fixtures.
  alter table public.users disable trigger sync_churchsuite_contact_on_insert;
  alter table public.users disable trigger sync_churchsuite_contact_on_church_set;
  alter table public.groups disable trigger trg_set_group_service_id;
  alter table public.groups disable trigger trg_groups_creator_leader;

  insert into public.churches (id, name, location)
  values
    (v_church_a, 'RLS Test Church A', '{"text": "1 Test St"}'::jsonb),
    (v_church_b, 'RLS Test Church B', '{"text": "2 Test Rd"}'::jsonb);

  insert into public.services (id, church_id, name, day_of_week, start_time, location)
  values
    (v_service_a, v_church_a, 'RLS Test Service A', 'Sunday', '10:00', '{"text": "1 Test St"}'::jsonb),
    (v_service_b, v_church_b, 'RLS Test Service B', 'Sunday', '11:00', '{"text": "2 Test Rd"}'::jsonb);

  insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values
    (v_user_a, 'authenticated', 'authenticated', 'rls-friend-a@example.test', '{}', '{}', now(), now()),
    (v_user_b, 'authenticated', 'authenticated', 'rls-friend-b@example.test', '{}', '{}', now(), now()),
    (v_user_c, 'authenticated', 'authenticated', 'rls-friend-c@example.test', '{}', '{}', now(), now());

  insert into public.users (id, first_name, last_name, church_id, service_id, roles)
  values
    (v_user_a, 'Alice', 'Alpha', v_church_a, v_service_a, array['user']::text[]),
    (v_user_b, 'Bob', 'Beta', v_church_b, v_service_b, array['user']::text[]),
    (v_user_c, 'Carol', 'Churchmate', v_church_a, v_service_a, array['user']::text[]);

  insert into public.groups (id, title, description, meeting_day, meeting_time, location, service_id, church_id, status)
  values
    (v_group_b, 'Church B Group', 'Test group in Church B', 'Wednesday', '19:00', '{"address": "Test"}'::jsonb, v_service_b, v_church_b, 'approved');

  insert into public.group_memberships (id, group_id, user_id, role, status)
  values
    (v_membership_b, v_group_b, v_user_b, 'member', 'active');

  alter table public.users enable trigger sync_churchsuite_contact_on_insert;
  alter table public.users enable trigger sync_churchsuite_contact_on_church_set;
  alter table public.groups enable trigger trg_set_group_service_id;
  alter table public.groups enable trigger trg_groups_creator_leader;
end;
$$;

-- Helper to switch the current session to a given authenticated user.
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
-- 1. INSERT policy checks as User A
-- ---------------------------------------------------------------------------
select pg_temp.act_as('11111111-1111-4111-8111-111111111111');

-- 1. User A cannot send a friend request across churches to User B
select throws_ok(
  $$
    insert into public.friendships (user_id, friend_id, status)
    values (
      '11111111-1111-4111-8111-111111111111',
      '22222222-2222-4222-8222-222222222222',
      'pending'
    )
  $$,
  '42501',
  null,
  'User A cannot insert a friend request targeting a user in another church'
);

-- 2. User A cannot send a friend request to themselves
select throws_ok(
  $$
    insert into public.friendships (user_id, friend_id, status)
    values (
      '11111111-1111-4111-8111-111111111111',
      '11111111-1111-4111-8111-111111111111',
      'pending'
    )
  $$,
  '42501',
  null,
  'User A cannot insert a self-friendship'
);

-- 3. User A cannot insert a pre-accepted friendship with a same-church user
select throws_ok(
  $$
    insert into public.friendships (user_id, friend_id, status)
    values (
      '11111111-1111-4111-8111-111111111111',
      '33333333-3333-4333-8333-333333333333',
      'accepted'
    )
  $$,
  '42501',
  null,
  'User A cannot insert a friendship with status = accepted'
);

-- 4. User A can send a pending friend request to same-church User C
select lives_ok(
  $$
    insert into public.friendships (user_id, friend_id, status)
    values (
      '11111111-1111-4111-8111-111111111111',
      '33333333-3333-4333-8333-333333333333',
      'pending'
    )
  $$,
  'User A can insert a pending friend request to a same-church user'
);

-- ---------------------------------------------------------------------------
-- 2. Seed a pre-existing cross-church pending friendship (A -> B) as postgres
--    to test UPDATE policies, immutability trigger, and can_view_user.
-- ---------------------------------------------------------------------------
reset role;

insert into public.friendships (id, user_id, friend_id, status)
values (
  '66666666-6666-4666-8666-666666666666',
  '11111111-1111-4111-8111-111111111111',
  '22222222-2222-4222-8222-222222222222',
  'pending'
);

-- ---------------------------------------------------------------------------
-- 3. Visibility and UPDATE checks as sender (User A)
-- ---------------------------------------------------------------------------
select pg_temp.act_as('11111111-1111-4111-8111-111111111111');

-- 5. User A cannot read User B's profile via an unaccepted outgoing request
select is(
  (select count(*)::int from public.users where id = '22222222-2222-4222-8222-222222222222'),
  0,
  'User A cannot read User B in public.users while request is pending'
);

-- 6. User A cannot read User B's group memberships while request is pending
select is(
  (select count(*)::int from public.group_memberships where user_id = '22222222-2222-4222-8222-222222222222'),
  0,
  'User A cannot read User B in public.group_memberships while request is pending'
);

-- 7. User A cannot self-accept their outgoing friend request
with updated as (
  update public.friendships
  set status = 'accepted'
  where id = '66666666-6666-4666-8666-666666666666'
  returning id
)
select is(
  (select count(*)::int from updated),
  0,
  'Sender (User A) cannot update outgoing friendship status to accepted'
);

-- 8. User A cannot swap user_id/friend_id on their outgoing request
with updated as (
  update public.friendships
  set user_id = '22222222-2222-4222-8222-222222222222',
      friend_id = '11111111-1111-4111-8111-111111111111'
  where id = '66666666-6666-4666-8666-666666666666'
  returning id
)
select is(
  (select count(*)::int from updated),
  0,
  'Sender (User A) cannot swap user_id and friend_id on outgoing friendship'
);

-- ---------------------------------------------------------------------------
-- 4. Visibility, immutability trigger, and state transition checks as recipient (User B)
-- ---------------------------------------------------------------------------
select pg_temp.act_as('22222222-2222-4222-8222-222222222222');

-- 9. Recipient (User B) can view sender (User A) for a pending incoming request
select is(
  (select count(*)::int from public.users where id = '11111111-1111-4111-8111-111111111111'),
  1,
  'Recipient (User B) can read sender (User A) in public.users for a pending incoming request'
);

-- 10. Recipient cannot reassign user_id (blocked by BEFORE UPDATE trigger with 42501)
select throws_ok(
  $$
    update public.friendships
    set user_id = '33333333-3333-4333-8333-333333333333',
        status = 'accepted'
    where id = '66666666-6666-4666-8666-666666666666'
  $$,
  '42501',
  null,
  'Recipient cannot reassign user_id on friendships'
);

-- 11. Recipient cannot reassign friend_id (blocked by BEFORE UPDATE trigger with 42501)
select throws_ok(
  $$
    update public.friendships
    set friend_id = '33333333-3333-4333-8333-333333333333',
        status = 'accepted'
    where id = '66666666-6666-4666-8666-666666666666'
  $$,
  '42501',
  null,
  'Recipient cannot reassign friend_id on friendships'
);

-- 12. Recipient cannot reassign created_at (blocked by BEFORE UPDATE trigger with 42501)
select throws_ok(
  $$
    update public.friendships
    set created_at = now() - interval '10 days',
        status = 'accepted'
    where id = '66666666-6666-4666-8666-666666666666'
  $$,
  '42501',
  null,
  'Recipient cannot modify created_at on friendships'
);

-- 13. Recipient can reject a pending request
update public.friendships
set status = 'rejected'
where id = '66666666-6666-4666-8666-666666666666';

select is(
  (select status from public.friendships where id = '66666666-6666-4666-8666-666666666666'),
  'rejected',
  'Recipient (User B) can reject a pending incoming friend request'
);

-- 14. After rejecting, recipient (User B) can no longer read sender (User A) across churches
select is(
  (select count(*)::int from public.users where id = '11111111-1111-4111-8111-111111111111'),
  0,
  'Recipient (User B) cannot read sender (User A) in public.users after rejecting'
);

-- 15. Recipient can accept a previously rejected request (acceptRejectedFriendRequest flow)
update public.friendships
set status = 'accepted'
where id = '66666666-6666-4666-8666-666666666666';

select is(
  (select status from public.friendships where id = '66666666-6666-4666-8666-666666666666'),
  'accepted',
  'Recipient (User B) can accept a previously rejected incoming friend request'
);

-- 16. Recipient cannot transition an accepted friendship back to rejected
with updated as (
  update public.friendships
  set status = 'rejected'
  where id = '66666666-6666-4666-8666-666666666666'
  returning id
)
select is(
  (select count(*)::int from updated),
  0,
  'Recipient cannot change status away from accepted'
);

-- ---------------------------------------------------------------------------
-- 5. Post-acceptance visibility and unfriending checks as User A
-- ---------------------------------------------------------------------------
select pg_temp.act_as('11111111-1111-4111-8111-111111111111');

-- 17. Once accepted, User A can read User B's profile
select is(
  (select count(*)::int from public.users where id = '22222222-2222-4222-8222-222222222222'),
  1,
  'User A can read User B in public.users after User B accepts'
);

-- 18. Once accepted, User A can read User B's active group memberships
select is(
  (select count(*)::int from public.group_memberships where user_id = '22222222-2222-4222-8222-222222222222'),
  1,
  'User A can read User B active group_memberships after User B accepts'
);

-- 19. Service role bypasses the immutability trigger
reset role;
set local role service_role;

select lives_ok(
  $$
    update public.friendships
    set status = 'rejected'
    where id = '66666666-6666-4666-8666-666666666666'
  $$,
  'service_role bypasses the friendships immutability trigger'
);

-- 20. Either participant can still delete (unfriend)
reset role;
select pg_temp.act_as('11111111-1111-4111-8111-111111111111');

with deleted as (
  delete from public.friendships
  where id = '66666666-6666-4666-8666-666666666666'
  returning id
)
select is(
  (select count(*)::int from deleted),
  1,
  'Participant (User A) can delete/unfriend an existing friendship'
);

reset role;

select * from finish();

rollback;
