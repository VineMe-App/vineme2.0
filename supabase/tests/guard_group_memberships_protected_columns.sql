-- Regression tests for trg_group_memberships_guard_protected_columns /
-- guard_group_memberships_protected_columns() and approved-group requirements
-- in public.get_user_contact_admin, public.can_view_user, and
-- "Users can request to join a group".

begin;

select plan(26);

-- ---------------------------------------------------------------------------
-- 1. Function, trigger, and execute-permission checks
-- ---------------------------------------------------------------------------
select has_function(
  'public',
  'guard_group_memberships_protected_columns',
  array[]::text[],
  'guard_group_memberships_protected_columns() exists'
);

select has_trigger(
  'public',
  'group_memberships',
  'trg_group_memberships_guard_protected_columns',
  'trg_group_memberships_guard_protected_columns trigger is attached to public.group_memberships'
);

select ok(
  not has_function_privilege('anon', 'public.guard_group_memberships_protected_columns()', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.guard_group_memberships_protected_columns()', 'EXECUTE')
  and not has_function_privilege('public', 'public.guard_group_memberships_protected_columns()', 'EXECUTE'),
  'guard_group_memberships_protected_columns() execute privilege is revoked from public, anon, and authenticated'
);

-- ---------------------------------------------------------------------------
-- Fixtures: two churches, a leader & admin & member in Church A, a cross-church
-- victim in Church B, an approved group and a pending group in Church A.
-- ---------------------------------------------------------------------------
do $$
declare
  v_church_a uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01';
  v_church_b uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb02';
  v_service_a uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa11';
  v_service_b uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb22';
  v_leader_a uuid := '11111111-1111-4111-8111-111111111101';
  v_admin_a uuid := '11111111-1111-4111-8111-111111111102';
  v_member_a uuid := '11111111-1111-4111-8111-111111111103';
  v_victim_b uuid := '22222222-2222-4222-8222-222222222201';
  v_approved_group uuid := '33333333-3333-4333-8333-333333333301';
  v_other_approved_group uuid := '33333333-3333-4333-8333-333333333302';
  v_pending_group uuid := '33333333-3333-4333-8333-333333333303';
  v_member_row uuid := '44444444-4444-4444-8444-444444444401';
  v_inactive_row uuid := '44444444-4444-4444-8444-444444444402';
begin
  alter table public.users disable trigger sync_churchsuite_contact_on_insert;
  alter table public.users disable trigger sync_churchsuite_contact_on_church_set;
  alter table public.groups disable trigger trg_set_group_service_id;
  alter table public.groups disable trigger trg_groups_creator_leader;

  insert into public.churches (id, name, location)
  values
    (v_church_a, 'Membership Guard Church A', '{"text": "1 Guard St"}'::jsonb),
    (v_church_b, 'Membership Guard Church B', '{"text": "2 Guard Rd"}'::jsonb);

  insert into public.services (id, church_id, name, day_of_week, start_time, location)
  values
    (v_service_a, v_church_a, 'Guard Service A', 'Sunday', '10:00', '{"text": "1 Guard St"}'::jsonb),
    (v_service_b, v_church_b, 'Guard Service B', 'Sunday', '11:00', '{"text": "2 Guard Rd"}'::jsonb);

  insert into auth.users (id, aud, role, email, phone, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values
    (v_leader_a, 'authenticated', 'authenticated', 'gm-leader-a@example.test', '+447700900101', '{}', '{}', now(), now()),
    (v_admin_a, 'authenticated', 'authenticated', 'gm-admin-a@example.test', '+447700900102', '{}', '{}', now(), now()),
    (v_member_a, 'authenticated', 'authenticated', 'gm-member-a@example.test', '+447700900103', '{}', '{}', now(), now()),
    (v_victim_b, 'authenticated', 'authenticated', 'gm-victim-b@example.test', '+447700900201', '{}', '{}', now(), now());

  insert into public.users (id, first_name, last_name, church_id, service_id, roles)
  values
    (v_leader_a, 'Liam', 'Leader', v_church_a, v_service_a, array['user']::text[]),
    (v_admin_a, 'Ada', 'Admin', v_church_a, v_service_a, array['user', 'church_admin']::text[]),
    (v_member_a, 'Mia', 'Member', v_church_a, v_service_a, array['user']::text[]),
    (v_victim_b, 'Victor', 'CrossChurch', v_church_b, v_service_b, array['user']::text[]);

  insert into public.church_admins (user_id, church_id, service_id)
  values
    (v_admin_a, v_church_a, v_service_a);

  insert into public.groups (id, title, description, meeting_day, meeting_time, location, service_id, church_id, status, created_by)
  values
    (v_approved_group, 'Approved Group A', 'Approved group', 'Wednesday', '19:00', '{"text": "London"}'::jsonb, v_service_a, v_church_a, 'approved', v_leader_a),
    (v_other_approved_group, 'Other Approved Group A', 'Second approved group', 'Thursday', '19:00', '{"text": "London"}'::jsonb, v_service_a, v_church_a, 'approved', v_leader_a),
    (v_pending_group, 'Pending Group A', 'Pending group', 'Friday', '19:00', '{"text": "London"}'::jsonb, v_service_a, v_church_a, 'pending', v_leader_a);

  -- Leader is active leader of all three groups
  insert into public.group_memberships (group_id, user_id, role, status, joined_at, journey_status)
  values
    (v_approved_group, v_leader_a, 'leader', 'active', now(), 3),
    (v_other_approved_group, v_leader_a, 'leader', 'active', now(), 3),
    (v_pending_group, v_leader_a, 'leader', 'active', now(), 3);

  -- Member A has a pending membership in Approved Group A and an inactive row in Other Approved Group A
  insert into public.group_memberships (id, group_id, user_id, role, status, joined_at, journey_status, created_at)
  values
    (v_member_row, v_approved_group, v_member_a, 'member', 'pending', null, 1, now() - interval '2 days'),
    (v_inactive_row, v_other_approved_group, v_member_a, 'member', 'inactive', now() - interval '10 days', 3, now() - interval '10 days');

  -- Cross-church victim has a pending membership row in Pending Group A (inserted as superuser)
  insert into public.group_memberships (group_id, user_id, role, status, joined_at, journey_status)
  values
    (v_pending_group, v_victim_b, 'member', 'pending', null, null);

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
-- 2. Leader cannot mutate immutable columns on public.group_memberships
-- ---------------------------------------------------------------------------
select pg_temp.act_as('11111111-1111-4111-8111-111111111101');

select throws_ok(
  $$update public.group_memberships
    set user_id = '22222222-2222-4222-8222-222222222201'
    where id = '44444444-4444-4444-8444-444444444401'$$,
  '42501',
  'group_memberships user_id cannot be changed from the client',
  'Leader receives SQLSTATE 42501 when updating user_id'
);

select throws_ok(
  $$update public.group_memberships
    set group_id = '33333333-3333-4333-8333-333333333302'
    where id = '44444444-4444-4444-8444-444444444401'$$,
  '42501',
  'group_memberships group_id cannot be changed from the client',
  'Leader receives SQLSTATE 42501 when updating group_id'
);

select throws_ok(
  $$update public.group_memberships
    set id = '44444444-4444-4444-8444-444444444499'
    where id = '44444444-4444-4444-8444-444444444401'$$,
  '42501',
  'group_memberships id cannot be changed from the client',
  'Leader receives SQLSTATE 42501 when updating id'
);

select throws_ok(
  $$update public.group_memberships
    set created_at = now()
    where id = '44444444-4444-4444-8444-444444444401'$$,
  '42501',
  'group_memberships created_at cannot be changed from the client',
  'Leader receives SQLSTATE 42501 when updating created_at'
);

-- Legitimate leader updates (journey_status, status, role, joined_at) succeed
select lives_ok(
  $$update public.group_memberships
    set status = 'active',
        role = 'leader',
        journey_status = 3,
        joined_at = now()
    where id = '44444444-4444-4444-8444-444444444401'$$,
  'Leader can legitimately update status, role, journey_status, and joined_at'
);

select is(
  (select status || ':' || role from public.group_memberships where id = '44444444-4444-4444-8444-444444444401'),
  'active:leader',
  'Legitimate leader update persisted'
);

-- ---------------------------------------------------------------------------
-- 3. Church admin cannot mutate immutable columns on public.group_memberships
-- ---------------------------------------------------------------------------
select pg_temp.act_as('11111111-1111-4111-8111-111111111102');

select throws_ok(
  $$update public.group_memberships
    set user_id = '22222222-2222-4222-8222-222222222201'
    where id = '44444444-4444-4444-8444-444444444401'$$,
  '42501',
  'group_memberships user_id cannot be changed from the client',
  'Church admin receives SQLSTATE 42501 when updating user_id'
);

select throws_ok(
  $$update public.group_memberships
    set group_id = '33333333-3333-4333-8333-333333333302'
    where id = '44444444-4444-4444-8444-444444444401'$$,
  '42501',
  'group_memberships group_id cannot be changed from the client',
  'Church admin receives SQLSTATE 42501 when updating group_id'
);

select throws_ok(
  $$update public.group_memberships
    set id = '44444444-4444-4444-8444-444444444499'
    where id = '44444444-4444-4444-8444-444444444401'$$,
  '42501',
  'group_memberships id cannot be changed from the client',
  'Church admin receives SQLSTATE 42501 when updating id'
);

select throws_ok(
  $$update public.group_memberships
    set created_at = now()
    where id = '44444444-4444-4444-8444-444444444401'$$,
  '42501',
  'group_memberships created_at cannot be changed from the client',
  'Church admin receives SQLSTATE 42501 when updating created_at'
);

select lives_ok(
  $$update public.group_memberships
    set role = 'member'
    where id = '44444444-4444-4444-8444-444444444401'$$,
  'Church admin can legitimately update role'
);

-- ---------------------------------------------------------------------------
-- 4. Member self-rejoin compatibility (mobile refreshes created_at on rejoin)
-- ---------------------------------------------------------------------------
select pg_temp.act_as('11111111-1111-4111-8111-111111111103');

select throws_ok(
  $$update public.group_memberships
    set status = 'pending',
        joined_at = null,
        journey_status = null,
        group_id = '33333333-3333-4333-8333-333333333301'
    where id = '44444444-4444-4444-8444-444444444402'$$,
  '42501',
  'group_memberships group_id cannot be changed from the client',
  'Member cannot change group_id while rejoining their own inactive membership'
);

select lives_ok(
  $$update public.group_memberships
    set status = 'pending',
        joined_at = null,
        journey_status = null,
        created_at = now()
    where id = '44444444-4444-4444-8444-444444444402'$$,
  'Member can rejoin their own inactive membership and refresh created_at'
);

-- ---------------------------------------------------------------------------
-- 5. Pending groups do not grant get_user_contact_admin or can_view_user access
-- ---------------------------------------------------------------------------
select pg_temp.act_as('11111111-1111-4111-8111-111111111101');

select throws_ok(
  $$select public.get_user_contact_admin('22222222-2222-4222-8222-222222222201'::uuid)$$,
  '42501',
  'Forbidden',
  'Leader of a pending group cannot read contact details via get_user_contact_admin'
);

select is(
  public.can_view_user('22222222-2222-4222-8222-222222222201'::uuid),
  false,
  'Leader of a pending group cannot view cross-church member profile via can_view_user'
);

-- Pending group creator can still view their own contact details and profile
select lives_ok(
  $$select public.get_user_contact_admin('11111111-1111-4111-8111-111111111101'::uuid)$$,
  'Pending group creator can still call get_user_contact_admin for themselves'
);

select is(
  public.can_view_user('11111111-1111-4111-8111-111111111101'::uuid),
  true,
  'Pending group creator can still view their own profile via can_view_user'
);

-- ---------------------------------------------------------------------------
-- 6. Join requests targeting pending groups are rejected; approved groups succeed
-- ---------------------------------------------------------------------------
select pg_temp.act_as('11111111-1111-4111-8111-111111111103');

select throws_ok(
  $$insert into public.group_memberships (group_id, user_id, role, status, joined_at)
    values (
      '33333333-3333-4333-8333-333333333303',
      '11111111-1111-4111-8111-111111111103',
      'member',
      'pending',
      null
    )$$,
  '42501',
  null,
  'Authenticated user cannot submit a join request targeting a pending group'
);

select pg_temp.act_as('22222222-2222-4222-8222-222222222201');

select lives_ok(
  $$insert into public.group_memberships (group_id, user_id, role, status, joined_at)
    values (
      '33333333-3333-4333-8333-333333333301',
      '22222222-2222-4222-8222-222222222201',
      'member',
      'pending',
      null
    )$$,
  'Authenticated user can submit a join request targeting an approved group'
);

-- ---------------------------------------------------------------------------
-- 7. SECURITY DEFINER RPC (approve_group_atomic) and post-approval access
-- ---------------------------------------------------------------------------
select pg_temp.act_as('11111111-1111-4111-8111-111111111102');

select lives_ok(
  $$select public.approve_group_atomic(
    '33333333-3333-4333-8333-333333333303'::uuid,
    '11111111-1111-4111-8111-111111111102'::uuid
  )$$,
  'SECURITY DEFINER approve_group_atomic succeeds for church admin'
);

select pg_temp.act_as('11111111-1111-4111-8111-111111111101');

select is(
  public.can_view_user('22222222-2222-4222-8222-222222222201'::uuid),
  true,
  'Leader can view member profile via can_view_user once the group is approved'
);

select is(
  (public.get_user_contact_admin('22222222-2222-4222-8222-222222222201'::uuid))->>'email',
  'gm-victim-b@example.test',
  'Leader can call get_user_contact_admin once the group is approved'
);

-- ---------------------------------------------------------------------------
-- 8. service_role bypasses the BEFORE UPDATE immutability trigger
-- ---------------------------------------------------------------------------
reset role;
set local role service_role;

select lives_ok(
  $$update public.group_memberships
    set created_at = now() - interval '1 day'
    where id = '44444444-4444-4444-8444-444444444401'$$,
  'service_role bypasses protected-column trigger when updating created_at'
);

reset role;

select * from finish();

rollback;
