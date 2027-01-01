-- Policy count, SQL helper metadata, service-scoped read parity, and
-- church-admin write parity for
-- 20261220160000_consolidate_group_membership_rls_policies.sql.
--
-- Runs via `supabase test db` (pgTAP).

begin;

select plan(25);

-- ---------------------------------------------------------------------------
-- 1. Policy inventory on public.group_memberships
-- ---------------------------------------------------------------------------
select is(
  (select count(*)::int from pg_policies
    where schemaname = 'public'
      and tablename = 'group_memberships'
      and cmd in ('SELECT', 'ALL')),
  8,
  'group_memberships has exactly 8 active SELECT/ALL policies (down from 12)');

select is(
  (select count(*)::int from pg_policies
    where schemaname = 'public'
      and tablename = 'group_memberships'
      and cmd = 'ALL'),
  0,
  'group_memberships has zero FOR ALL policies');

select is(
  (select array_agg(policyname order by policyname)::text[] from pg_policies
    where schemaname = 'public'
      and tablename = 'group_memberships'
      and cmd = 'SELECT'),
  array[
    'Leaders can view group memberships',
    'gm_read_own',
    'gm_select_friends',
    'gm_select_group_members',
    'gm_select_public_leaders',
    'gm_select_same_church_active',
    'gm_select_superadmin',
    'memberships_select_church_admin'
  ]::text[],
  'Exactly the 8 non-overlapping SELECT policies remain active');

select is(
  (select count(*)::int from pg_policies
    where schemaname = 'public'
      and tablename = 'group_memberships'
      and policyname in (
        'Church admins can insert group memberships',
        'Church admins can update group memberships',
        'Church admins can delete group memberships'
      )
      and cmd in ('INSERT', 'UPDATE', 'DELETE')),
  3,
  'Church-admin write-only INSERT, UPDATE and DELETE policies exist');

-- ---------------------------------------------------------------------------
-- 2. SQL helper metadata and grants in pg_proc
-- ---------------------------------------------------------------------------
select is(
  (select count(*)::int from pg_proc p
    join pg_language l on l.oid = p.prolang
    where p.pronamespace = 'public'::regnamespace
      and p.proname in ('is_church_admin_for_group', 'is_group_leader')
      and l.lanname = 'sql'
      and p.provolatile = 's'
      and p.prosecdef = true
      and 'search_path=public' = any (p.proconfig)),
  2,
  'is_church_admin_for_group and is_group_leader are LANGUAGE sql STABLE SECURITY DEFINER with search_path=public');

select is(
  (select pg_get_function_identity_arguments(oid) from pg_proc
    where pronamespace = 'public'::regnamespace
      and proname = 'is_church_admin_for_group'),
  'gid uuid, uid uuid',
  'is_church_admin_for_group signature is unchanged');

select is(
  (select pg_get_function_identity_arguments(oid) from pg_proc
    where pronamespace = 'public'::regnamespace
      and proname = 'is_group_leader'),
  'gid uuid, uid uuid',
  'is_group_leader signature is unchanged');

select ok(
  has_function_privilege('authenticated', 'public.is_church_admin_for_group(uuid, uuid)', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.is_group_leader(uuid, uuid)', 'EXECUTE'),
  'authenticated retains EXECUTE privilege on both helpers');

-- ---------------------------------------------------------------------------
-- Fixtures:
--   Church C (two services: S1 and S2) and Church D (service S3).
--   admin_c        church_admin of Church C / Service S1
--   svc_admin_c    church_admin with church_id = NULL / Service S1 (tests g.service_id branch)
--   admin_d        church_admin of Church D / Service S3
--   leader_c       active leader of group_c_s1
--   member_c       regular user in Church C / Service S1
--   member_d       regular user in Church D / Service S3
--   group_c_s1     church_id = C, service_id = S1 (approved)
--   group_c_s2     church_id = C, service_id = S2 (pending in sibling service)
--   group_d_s3     church_id = D, service_id = S3 (approved)
-- ---------------------------------------------------------------------------
do $$
declare
  v_church_c uuid := 'c1000000-0000-4000-8000-000000000001';
  v_church_d uuid := 'd1000000-0000-4000-8000-000000000002';
  v_church_svc uuid := 'c1000000-0000-4000-8000-000000000099';
  v_service_s1 uuid := 'c2000000-0000-4000-8000-000000000001';
  v_service_s2 uuid := 'c2000000-0000-4000-8000-000000000002';
  v_service_s3 uuid := 'd2000000-0000-4000-8000-000000000003';
  v_service_s4 uuid := 'c2000000-0000-4000-8000-000000000004';
  v_admin_c uuid := 'c3000000-0000-4000-8000-000000000001';
  v_svc_admin_c uuid := 'c3000000-0000-4000-8000-000000000003';
  v_admin_d uuid := 'd3000000-0000-4000-8000-000000000002';
  v_leader_c uuid := 'c4000000-0000-4000-8000-000000000001';
  v_member_c uuid := 'c5000000-0000-4000-8000-000000000001';
  v_member_d uuid := 'd5000000-0000-4000-8000-000000000002';
  v_group_c_s1 uuid := 'c6000000-0000-4000-8000-000000000001';
  v_group_c_s2 uuid := 'c6000000-0000-4000-8000-000000000002';
  v_group_d_s3 uuid := 'd6000000-0000-4000-8000-000000000004';
  v_group_s4 uuid := 'c6000000-0000-4000-8000-000000000005';
begin
  alter table public.users disable trigger sync_churchsuite_contact_on_insert;
  alter table public.users disable trigger sync_churchsuite_contact_on_church_set;
  alter table public.groups disable trigger trg_set_group_service_id;
  alter table public.groups disable trigger trg_groups_creator_leader;

  insert into public.churches (id, name, location)
  values
    (v_church_c, 'Consolidate Test Church C', '{"text": "10 Test Way"}'::jsonb),
    (v_church_d, 'Consolidate Test Church D', '{"text": "20 Test Way"}'::jsonb),
    (v_church_svc, 'Consolidate Test Service-Only Church', '{"text": "30 Test Way"}'::jsonb);

  insert into public.services (id, church_id, name, day_of_week, start_time, location)
  values
    (v_service_s1, v_church_c, 'Service S1', 'Sunday', '09:30', '{"text": "10 Test Way"}'::jsonb),
    (v_service_s2, v_church_c, 'Service S2', 'Sunday', '11:30', '{"text": "10 Test Way"}'::jsonb),
    (v_service_s3, v_church_d, 'Service S3', 'Sunday', '10:30', '{"text": "20 Test Way"}'::jsonb),
    (v_service_s4, v_church_svc, 'Service S4', 'Sunday', '18:00', '{"text": "30 Test Way"}'::jsonb);

  insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values
    (v_admin_c, 'authenticated', 'authenticated', 'consolidate-admin-c@example.test', '{}', '{}', now(), now()),
    (v_svc_admin_c, 'authenticated', 'authenticated', 'consolidate-svc-admin-c@example.test', '{}', '{}', now(), now()),
    (v_admin_d, 'authenticated', 'authenticated', 'consolidate-admin-d@example.test', '{}', '{}', now(), now()),
    (v_leader_c, 'authenticated', 'authenticated', 'consolidate-leader-c@example.test', '{}', '{}', now(), now()),
    (v_member_c, 'authenticated', 'authenticated', 'consolidate-member-c@example.test', '{}', '{}', now(), now()),
    (v_member_d, 'authenticated', 'authenticated', 'consolidate-member-d@example.test', '{}', '{}', now(), now());

  insert into public.users (id, first_name, last_name, church_id, service_id, roles)
  values
    (v_admin_c, 'Cara', 'Admin', v_church_c, v_service_s1, array['user', 'church_admin']::text[]),
    (v_svc_admin_c, 'Sam', 'ServiceAdmin', null, v_service_s4, array['user', 'church_admin']::text[]),
    (v_admin_d, 'Dan', 'Admin', v_church_d, v_service_s3, array['user', 'church_admin']::text[]),
    (v_leader_c, 'Leo', 'Leader', v_church_c, v_service_s1, array['user']::text[]),
    (v_member_c, 'Mila', 'Member', v_church_c, v_service_s1, array['user']::text[]),
    (v_member_d, 'Noah', 'Member', v_church_d, v_service_s3, array['user']::text[]);

  insert into public.church_admins (user_id, church_id, service_id)
  values
    (v_admin_c, v_church_c, v_service_s1),
    (v_svc_admin_c, v_church_svc, v_service_s4),
    (v_admin_d, v_church_d, v_service_s3);

  insert into public.groups (id, title, description, meeting_day, meeting_time, location, service_id, church_id, status, created_by)
  values
    (v_group_c_s1, 'Group C S1', 'Approved in C/S1', 'Monday', '19:00', '{"address": "Test"}'::jsonb, v_service_s1, v_church_c, 'approved', v_leader_c),
    (v_group_c_s2, 'Group C S2', 'Pending in C/S2', 'Tuesday', '19:00', '{"address": "Test"}'::jsonb, v_service_s2, v_church_c, 'pending', v_leader_c),
    (v_group_d_s3, 'Group D S3', 'Approved in D/S3', 'Thursday', '19:00', '{"address": "Test"}'::jsonb, v_service_s3, v_church_d, 'approved', v_member_d),
    (v_group_s4, 'Group S4', 'Approved in S4', 'Friday', '19:00', '{"address": "Test"}'::jsonb, v_service_s4, v_church_svc, 'approved', v_leader_c);

  insert into public.group_memberships (id, group_id, user_id, role, status)
  values
    ('c7000000-0000-4000-8000-000000000001', v_group_c_s1, v_leader_c, 'leader', 'active'),
    ('c7000000-0000-4000-8000-000000000002', v_group_c_s2, v_member_c, 'member', 'pending'),
    ('c7000000-0000-4000-8000-000000000003', v_group_c_s1, v_member_c, 'member', 'pending'),
    ('d7000000-0000-4000-8000-000000000004', v_group_d_s3, v_member_d, 'member', 'pending'),
    ('c7000000-0000-4000-8000-000000000005', v_group_s4, v_member_c, 'member', 'pending');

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
-- 3. Helper return-value parity
-- ---------------------------------------------------------------------------
select is(
  public.is_church_admin_for_group('c6000000-0000-4000-8000-000000000002', 'c3000000-0000-4000-8000-000000000001'),
  true,
  'is_church_admin_for_group returns true for church admin of service church');

select is(
  public.is_church_admin_for_group('c6000000-0000-4000-8000-000000000002', 'd3000000-0000-4000-8000-000000000002'),
  false,
  'is_church_admin_for_group returns false for admin of another church');

select is(
  public.is_group_leader('c6000000-0000-4000-8000-000000000001', 'c4000000-0000-4000-8000-000000000001'),
  true,
  'is_group_leader returns true for active leader');

select is(
  public.is_group_leader('c6000000-0000-4000-8000-000000000001', 'c5000000-0000-4000-8000-000000000001'),
  false,
  'is_group_leader returns false for non-leader');

-- ---------------------------------------------------------------------------
-- 4. Service-scoped church-admin reads & cross-church isolation
-- ---------------------------------------------------------------------------
select pg_temp.act_as('c3000000-0000-4000-8000-000000000001');

select is(
  (select count(*)::int from public.group_memberships where id = 'c7000000-0000-4000-8000-000000000002'),
  1,
  'Church admin C can read pending membership in sibling service S2 via church_id / services.church_id');

select is(
  (select count(*)::int from public.group_memberships where id = 'd7000000-0000-4000-8000-000000000004'),
  0,
  'Church admin C cannot read pending membership in Church D');

-- Service-scoped church_admin (service_id = S4 in its own church) matches via g.service_id
reset role;
select pg_temp.act_as('c3000000-0000-4000-8000-000000000003');

select is(
  (select count(*)::int from public.group_memberships where id = 'c7000000-0000-4000-8000-000000000005'),
  1,
  'Service-scoped church admin can read pending membership in their service S4');

select is(
  (select count(*)::int from public.group_memberships where id = 'c7000000-0000-4000-8000-000000000002'),
  0,
  'Service-scoped church admin cannot read pending membership in another church service S2');

-- ---------------------------------------------------------------------------
-- 5. Church-admin INSERT, UPDATE, and DELETE write parity
-- ---------------------------------------------------------------------------
reset role;
select pg_temp.act_as('c3000000-0000-4000-8000-000000000001');

select lives_ok(
  $$
    insert into public.group_memberships (id, group_id, user_id, role, status)
    values (
      'c7000000-0000-4000-8000-000000000099',
      'c6000000-0000-4000-8000-000000000001',
      'c3000000-0000-4000-8000-000000000001',
      'member',
      'active'
    )
  $$,
  'Church admin C can INSERT a membership in their church group');

select lives_ok(
  $$
    update public.group_memberships
    set role = 'leader'
    where id = 'c7000000-0000-4000-8000-000000000099'
  $$,
  'Church admin C can UPDATE a membership in their church group');

select is(
  (select role from public.group_memberships where id = 'c7000000-0000-4000-8000-000000000099'),
  'leader',
  'Church admin C UPDATE persisted the new role');

select lives_ok(
  $$
    delete from public.group_memberships
    where id = 'c7000000-0000-4000-8000-000000000099'
  $$,
  'Church admin C can DELETE a membership in their church group');

select is(
  (select count(*)::int from public.group_memberships where id = 'c7000000-0000-4000-8000-000000000099'),
  0,
  'Church admin C DELETE removed the membership');

-- Cross-church admin D must be blocked from INSERT, UPDATE, DELETE on Church C
reset role;
select pg_temp.act_as('d3000000-0000-4000-8000-000000000002');

select throws_ok(
  $$
    insert into public.group_memberships (id, group_id, user_id, role, status)
    values (
      'd7000000-0000-4000-8000-000000000098',
      'c6000000-0000-4000-8000-000000000001',
      'c5000000-0000-4000-8000-000000000001',
      'member',
      'active'
    )
  $$,
  '42501',
  null,
  'Church admin D cannot INSERT a membership into Church C group');

update public.group_memberships
set status = 'active'
where id = 'c7000000-0000-4000-8000-000000000002';

delete from public.group_memberships
where id = 'c7000000-0000-4000-8000-000000000002';

reset role;
select is(
  (select status from public.group_memberships where id = 'c7000000-0000-4000-8000-000000000002'),
  'pending',
  'Church admin D UPDATE and DELETE on Church C membership had zero effect');

-- ---------------------------------------------------------------------------
-- 6. Own-row SELECT parity via gm_read_own (after dropping duplicate policies)
-- ---------------------------------------------------------------------------
select pg_temp.act_as('c5000000-0000-4000-8000-000000000001');

select is(
  (select count(*)::int from public.group_memberships where id in (
    'c7000000-0000-4000-8000-000000000002',
    'c7000000-0000-4000-8000-000000000003'
  )),
  2,
  'Regular member still reads their own pending memberships via gm_read_own');

select is(
  (select count(*)::int from public.group_memberships where id = 'd7000000-0000-4000-8000-000000000004'),
  0,
  'Regular member cannot read another user pending membership');

reset role;
select * from finish();
rollback;
