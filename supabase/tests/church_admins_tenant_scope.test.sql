-- Regression tests for public.church_admins, helper functions, RLS policies,
-- dashboard views, SECURITY DEFINER RPCs, and guard_users_protected_columns().
--
-- Runs via `supabase test db` (pgTAP).

begin;

select plan(26);

-- ---------------------------------------------------------------------------
-- 1. Schema, RLS, grant, and helper function checks
-- ---------------------------------------------------------------------------
select has_table('public', 'church_admins', 'public.church_admins table exists');

select ok(
  (
    select c.relrowsecurity
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'church_admins'
  ),
  'RLS is enabled on public.church_admins'
);

select ok(
  has_table_privilege('authenticated', 'public.church_admins', 'SELECT')
  and not has_table_privilege('authenticated', 'public.church_admins', 'INSERT')
  and not has_table_privilege('authenticated', 'public.church_admins', 'UPDATE')
  and not has_table_privilege('authenticated', 'public.church_admins', 'DELETE')
  and not has_table_privilege('anon', 'public.church_admins', 'SELECT')
  and not has_table_privilege('anon', 'public.church_admins', 'INSERT'),
  'public.church_admins grants SELECT only to authenticated and no privileges to anon'
);

select ok(
  has_function_privilege('authenticated', 'public.is_church_admin_of(uuid)', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.is_service_admin_of(uuid)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.is_church_admin_of(uuid)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.is_service_admin_of(uuid)', 'EXECUTE'),
  'is_church_admin_of and is_service_admin_of are executable by authenticated only'
);

-- ---------------------------------------------------------------------------
-- Fixtures: two isolated churches (A and B), services, admins, members,
-- a fresh user without a church, a user with REQUESTED_CHURCH_ID,
-- groups, and memberships.
-- ---------------------------------------------------------------------------
do $$
declare
  v_church_a uuid := 'aaaaaaaa-1111-4aaa-8aaa-aaaaaaaaaaa1';
  v_church_b uuid := 'bbbbbbbb-2222-4bbb-8bbb-bbbbbbbbbbb2';
  v_requested_church uuid := 'c7796e35-ebf2-460a-a2a3-9e1c053b4561';
  v_service_a uuid := 'aaaaaaaa-1111-4aaa-8aaa-aaaaaaaaaa11';
  v_service_b uuid := 'bbbbbbbb-2222-4bbb-8bbb-bbbbbbbbbb22';
  v_admin_a uuid := '11111111-aaaa-4111-8111-111111111111';
  v_admin_b uuid := '22222222-bbbb-4222-8222-222222222222';
  v_member_a uuid := '33333333-aaaa-4333-8333-333333333333';
  v_member_b uuid := '44444444-bbbb-4444-8444-444444444444';
  v_fresh_user uuid := '55555555-cccc-4555-8555-555555555555';
  v_requested_user uuid := '66666666-dddd-4666-8666-666666666666';
  v_group_a uuid := '77777777-aaaa-4777-8777-777777777777';
  v_group_b uuid := '88888888-bbbb-4888-8888-888888888888';
begin
  alter table public.users disable trigger sync_churchsuite_contact_on_insert;
  alter table public.users disable trigger sync_churchsuite_contact_on_church_set;
  alter table public.groups disable trigger trg_set_group_service_id;
  alter table public.groups disable trigger trg_groups_creator_leader;

  insert into public.churches (id, name, location)
  values
    (v_church_a, 'Tenant Scope Church A', '{"text": "1 Alpha St"}'::jsonb),
    (v_church_b, 'Tenant Scope Church B', '{"text": "2 Beta Rd"}'::jsonb),
    (v_requested_church, 'Requested Church Placeholder', '{"text": "TBD"}'::jsonb)
  on conflict (id) do nothing;

  insert into public.services (id, church_id, name, day_of_week, start_time, location)
  values
    (v_service_a, v_church_a, 'Service A', 'Sunday', '10:00', '{"text": "1 Alpha St"}'::jsonb),
    (v_service_b, v_church_b, 'Service B', 'Sunday', '11:00', '{"text": "2 Beta Rd"}'::jsonb);

  insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values
    (v_admin_a, 'authenticated', 'authenticated', 'admin-a@example.test', '{}', '{}', now(), now()),
    (v_admin_b, 'authenticated', 'authenticated', 'admin-b@example.test', '{}', '{}', now(), now()),
    (v_member_a, 'authenticated', 'authenticated', 'member-a@example.test', '{}', '{}', now(), now()),
    (v_member_b, 'authenticated', 'authenticated', 'member-b@example.test', '{}', '{}', now(), now()),
    (v_fresh_user, 'authenticated', 'authenticated', 'fresh@example.test', '{}', '{}', now(), now()),
    (v_requested_user, 'authenticated', 'authenticated', 'requested@example.test', '{}', '{}', now(), now());

  insert into public.users (id, first_name, last_name, church_id, service_id, roles)
  values
    (v_admin_a, 'Alice', 'AdminA', v_church_a, v_service_a, array['user', 'church_admin']::text[]),
    (v_admin_b, 'Bob', 'AdminB', v_church_b, v_service_b, array['user', 'church_admin']::text[]),
    (v_member_a, 'Claire', 'MemberA', v_church_a, v_service_a, array['user']::text[]),
    (v_member_b, 'David', 'MemberB', v_church_b, v_service_b, array['user']::text[]),
    (v_fresh_user, 'Eve', 'Fresh', null, null, array['user']::text[]),
    (v_requested_user, 'Frank', 'Requested', v_requested_church, null, array['user']::text[]);

  insert into public.church_admins (user_id, church_id, service_id)
  values
    (v_admin_a, v_church_a, v_service_a),
    (v_admin_b, v_church_b, v_service_b);

  insert into public.groups (id, title, description, meeting_day, meeting_time, location, service_id, church_id, status)
  values
    (v_group_a, 'Church A Group', 'Group in Church A', 'Tuesday', '19:00', '{"address": "Alpha"}'::jsonb, v_service_a, v_church_a, 'approved'),
    (v_group_b, 'Church B Group', 'Group in Church B', 'Wednesday', '19:00', '{"address": "Beta"}'::jsonb, v_service_b, v_church_b, 'approved');

  insert into public.group_memberships (group_id, user_id, role, status)
  values
    (v_group_a, v_member_a, 'member', 'active'),
    (v_group_b, v_member_b, 'member', 'active');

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
-- 2. Admin A: church_admins RLS, guard_users_protected_columns, cross-church checks
-- ---------------------------------------------------------------------------
select pg_temp.act_as('11111111-aaaa-4111-8111-111111111111');

-- 5. Admin A can only see their own row in public.church_admins
select is(
  (select count(*)::int from public.church_admins),
  1,
  'Admin A sees only their own row in public.church_admins'
);

-- 6. Admin A cannot INSERT into public.church_admins
select throws_ok(
  $$insert into public.church_admins (user_id, church_id, service_id)
    values (
      '11111111-aaaa-4111-8111-111111111111',
      'bbbbbbbb-2222-4bbb-8bbb-bbbbbbbbbbb2',
      'bbbbbbbb-2222-4bbb-8bbb-bbbbbbbbbb22'
    )$$,
  '42501',
  null,
  'Authenticated client cannot INSERT into public.church_admins'
);

-- 7. Admin A cannot UPDATE public.church_admins
select throws_ok(
  $$update public.church_admins
    set church_id = 'bbbbbbbb-2222-4bbb-8bbb-bbbbbbbbbbb2'
    where user_id = '11111111-aaaa-4111-8111-111111111111'$$,
  '42501',
  null,
  'Authenticated client cannot UPDATE public.church_admins'
);

-- 8. Admin A cannot DELETE from public.church_admins
select throws_ok(
  $$delete from public.church_admins where user_id = '11111111-aaaa-4111-8111-111111111111'$$,
  '42501',
  null,
  'Authenticated client cannot DELETE from public.church_admins'
);

-- 9. Admin A receives SQLSTATE 42501 when updating users.church_id
select throws_ok(
  $$update public.users
    set church_id = 'bbbbbbbb-2222-4bbb-8bbb-bbbbbbbbbbb2'
    where id = auth.uid()$$,
  '42501',
  'church_id cannot be changed from the client',
  'Church admin receives SQLSTATE 42501 when updating own users.church_id'
);

-- 10. Admin A receives SQLSTATE 42501 when updating users.service_id
select throws_ok(
  $$update public.users
    set service_id = 'bbbbbbbb-2222-4bbb-8bbb-bbbbbbbbbb22'
    where id = auth.uid()$$,
  '42501',
  'service_id cannot be changed from the client',
  'Church admin receives SQLSTATE 42501 when updating own users.service_id'
);

-- 11. Admin A cannot view Member B via can_view_user
select is(
  public.can_view_user('44444444-bbbb-4444-8444-444444444444'),
  false,
  'Admin A cannot view Member B via can_view_user()'
);

-- 12. Admin A cannot call get_user_contact_admin targeting Member B
select throws_ok(
  $$select public.get_user_contact_admin('44444444-bbbb-4444-8444-444444444444')$$,
  '42501',
  'Forbidden',
  'Admin A receives 42501 calling get_user_contact_admin for Church B member'
);

-- 13. Admin A can call get_user_contact_admin targeting Member A
select is(
  (public.get_user_contact_admin('33333333-aaaa-4333-8333-333333333333')->>'name'),
  'Claire MemberA',
  'Admin A can call get_user_contact_admin for Church A member'
);

-- ---------------------------------------------------------------------------
-- 3. Regular onboarded member cannot change church_id/service_id or enumerate Church B
-- ---------------------------------------------------------------------------
reset role;
select pg_temp.act_as('33333333-aaaa-4333-8333-333333333333');

-- 14. Member A cannot change church_id
select throws_ok(
  $$update public.users
    set church_id = 'bbbbbbbb-2222-4bbb-8bbb-bbbbbbbbbbb2'
    where id = auth.uid()$$,
  '42501',
  'church_id cannot be changed from the client',
  'Onboarded regular member receives 42501 when changing users.church_id'
);

-- 15. Member A cannot change service_id
select throws_ok(
  $$update public.users
    set service_id = 'bbbbbbbb-2222-4bbb-8bbb-bbbbbbbbbb22'
    where id = auth.uid()$$,
  '42501',
  'service_id cannot be changed from the client',
  'Onboarded regular member receives 42501 when changing users.service_id'
);

-- 16. Member A cannot view Member B or Church B memberships
select ok(
  not public.can_view_user('44444444-bbbb-4444-8444-444444444444')
  and not exists (
    select 1
    from public.group_memberships
    where group_id = '88888888-bbbb-4888-8888-888888888888'
  ),
  'Member A cannot view Church B profiles or Church B group memberships'
);

-- ---------------------------------------------------------------------------
-- 4. Onboarding flows: NULL -> initial church/service, and REQUESTED_CHURCH_ID -> real church
-- ---------------------------------------------------------------------------
reset role;
select pg_temp.act_as('55555555-cccc-4555-8555-555555555555');

-- 17. Fresh user (church_id IS NULL) can set initial church_id and service_id
select lives_ok(
  $$update public.users
    set church_id = 'aaaaaaaa-1111-4aaa-8aaa-aaaaaaaaaaa1',
        service_id = 'aaaaaaaa-1111-4aaa-8aaa-aaaaaaaaaa11',
        onboarding_complete = true
    where id = auth.uid()$$,
  'New user with NULL church_id/service_id can complete onboarding'
);

-- 18. Once set, fresh user cannot switch to another church
select throws_ok(
  $$update public.users
    set church_id = 'bbbbbbbb-2222-4bbb-8bbb-bbbbbbbbbbb2'
    where id = auth.uid()$$,
  '42501',
  'church_id cannot be changed from the client',
  'Previously fresh user cannot change church_id after onboarding'
);

reset role;
select pg_temp.act_as('66666666-dddd-4666-8666-666666666666');

-- 19. User with REQUESTED_CHURCH_ID can transition to a real church and service
select lives_ok(
  $$update public.users
    set church_id = 'aaaaaaaa-1111-4aaa-8aaa-aaaaaaaaaaa1',
        service_id = 'aaaaaaaa-1111-4aaa-8aaa-aaaaaaaaaa11'
    where id = auth.uid()$$,
  'User with REQUESTED_CHURCH_ID can update to a real church_id and service_id'
);

-- ---------------------------------------------------------------------------
-- 5. Diverged users.church_id vs public.church_admins: authorization must
--    strictly follow public.church_admins
-- ---------------------------------------------------------------------------
reset role;

alter table public.users disable trigger sync_churchsuite_contact_on_church_set;
update public.users
set church_id = 'bbbbbbbb-2222-4bbb-8bbb-bbbbbbbbbbb2',
    service_id = 'bbbbbbbb-2222-4bbb-8bbb-bbbbbbbbbb22'
where id = '11111111-aaaa-4111-8111-111111111111';
alter table public.users enable trigger sync_churchsuite_contact_on_church_set;

select pg_temp.act_as('11111111-aaaa-4111-8111-111111111111');

-- 20. is_church_admin_of authorizes strictly against public.church_admins
select ok(
  public.is_church_admin_of('aaaaaaaa-1111-4aaa-8aaa-aaaaaaaaaaa1')
  and not public.is_church_admin_of('bbbbbbbb-2222-4bbb-8bbb-bbbbbbbbbbb2'),
  'is_church_admin_of follows public.church_admins even when users.church_id differs'
);

-- 21. is_service_admin_of authorizes strictly against public.church_admins
select ok(
  public.is_service_admin_of('aaaaaaaa-1111-4aaa-8aaa-aaaaaaaaaa11')
  and not public.is_service_admin_of('bbbbbbbb-2222-4bbb-8bbb-bbbbbbbbbb22'),
  'is_service_admin_of follows public.church_admins even when users.service_id differs'
);

-- 22. get_user_contact_admin still blocks Church B member when users.church_id is Church B
select throws_ok(
  $$select public.get_user_contact_admin('44444444-bbbb-4444-8444-444444444444')$$,
  '42501',
  'Forbidden',
  'get_user_contact_admin rejects Church B member even when admin users.church_id is Church B'
);

-- 23. dashboard_requests returns only Service A requests, never Service B
select ok(
  exists (
    select 1 from public.dashboard_requests
    where service_id = 'aaaaaaaa-1111-4aaa-8aaa-aaaaaaaaaa11'
  )
  and not exists (
    select 1 from public.dashboard_requests
    where service_id = 'bbbbbbbb-2222-4bbb-8bbb-bbbbbbbbbb22'
  ),
  'dashboard_requests scopes strictly to public.church_admins service_id'
);

-- 24. dashboard_people returns only Church A / Service A people, never Church B
select ok(
  exists (
    select 1 from public.dashboard_people
    where person_id = '33333333-aaaa-4333-8333-333333333333'
  )
  and not exists (
    select 1 from public.dashboard_people
    where church_id = 'bbbbbbbb-2222-4bbb-8bbb-bbbbbbbbbbb2'
  ),
  'dashboard_people scopes strictly to public.church_admins church_id and service_id'
);

-- 25. link_service_to_churchsuite_site rejects Church B service
select throws_ok(
  $$select public.link_service_to_churchsuite_site('bbbbbbbb-2222-4bbb-8bbb-bbbbbbbbbb22', 'site-b')$$,
  'P0001',
  'Service not found for this church',
  'link_service_to_churchsuite_site rejects Church B service even when users.church_id is Church B'
);

-- 26. link_service_to_churchsuite_site allows Church A service
select lives_ok(
  $$select public.link_service_to_churchsuite_site('aaaaaaaa-1111-4aaa-8aaa-aaaaaaaaaa11', 'site-a')$$,
  'link_service_to_churchsuite_site allows Church A service via public.church_admins'
);

select * from finish();

rollback;
