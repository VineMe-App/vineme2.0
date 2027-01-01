-- Regression tests for public.church_admins, helper functions, RLS policies,
-- dashboard views, SECURITY DEFINER RPCs, and the manage-church-admins runbook
-- sync steps (docs/guides/runbooks/manage-church-admins.md).
--
-- Note: guard_users_protected_columns() tests live separately in #618.
--
-- Runs via `supabase test db` (pgTAP).

begin;

select plan(29);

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
  has_function_privilege('authenticated', 'public.current_user_is_church_admin()', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.is_church_admin_of(uuid)', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.is_service_admin_of(uuid)', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.is_church_admin_for_group(uuid, uuid)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.current_user_is_church_admin()', 'EXECUTE')
  and not has_function_privilege('anon', 'public.is_church_admin_of(uuid)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.is_service_admin_of(uuid)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.is_church_admin_for_group(uuid, uuid)', 'EXECUTE'),
  'Church-admin helper functions are executable by authenticated only'
);

-- 5. is_church_admin_for_group preserves exact parameter names and LANGUAGE sql STABLE
select ok(
  exists (
    select 1
    from pg_proc p
    join pg_language l on l.oid = p.prolang
    where p.pronamespace = 'public'::regnamespace
      and p.proname = 'is_church_admin_for_group'
      and pg_get_function_identity_arguments(p.oid) = 'gid uuid, uid uuid'
      and l.lanname = 'sql'
      and p.provolatile = 's'
      and p.prosecdef = true
      and 'search_path=public' = any (p.proconfig)
  ),
  'is_church_admin_for_group(gid uuid, uid uuid) keeps signature and SQL STABLE SECURITY DEFINER metadata'
);

-- 6. Legacy approve_group / deny_group RPCs remain absent
select is(
  (
    select count(*)::int
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('approve_group', 'deny_group')
  ),
  0,
  'Legacy approve_group and deny_group RPCs are not re-introduced'
);

-- ---------------------------------------------------------------------------
-- Fixtures: two isolated churches (A and B), services, admins, members,
-- groups (approved and pending), and memberships.
-- ---------------------------------------------------------------------------
do $$
declare
  v_church_a uuid := 'aaaaaaaa-1111-4aaa-8aaa-aaaaaaaaaaa1';
  v_church_b uuid := 'bbbbbbbb-2222-4bbb-8bbb-bbbbbbbbbbb2';
  v_service_a uuid := 'aaaaaaaa-1111-4aaa-8aaa-aaaaaaaaaa11';
  v_service_b uuid := 'bbbbbbbb-2222-4bbb-8bbb-bbbbbbbbbb22';
  v_admin_a uuid := '11111111-aaaa-4111-8111-111111111111';
  v_admin_b uuid := '22222222-bbbb-4222-8222-222222222222';
  v_member_a uuid := '33333333-aaaa-4333-8333-333333333333';
  v_member_b uuid := '44444444-bbbb-4444-8444-444444444444';
  v_group_a uuid := '77777777-aaaa-4777-8777-777777777777';
  v_group_b uuid := '88888888-bbbb-4888-8888-888888888888';
  v_group_a_pending uuid := '77777777-aaaa-4777-8777-777777777778';
begin
  alter table public.users disable trigger sync_churchsuite_contact_on_insert;
  alter table public.users disable trigger sync_churchsuite_contact_on_church_set;
  alter table public.groups disable trigger trg_set_group_service_id;
  alter table public.groups disable trigger trg_groups_creator_leader;

  insert into public.churches (id, name, location)
  values
    (v_church_a, 'Tenant Scope Church A', '{"text": "1 Alpha St"}'::jsonb),
    (v_church_b, 'Tenant Scope Church B', '{"text": "2 Beta Rd"}'::jsonb)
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
    (v_member_b, 'authenticated', 'authenticated', 'member-b@example.test', '{}', '{}', now(), now());

  insert into public.users (id, first_name, last_name, church_id, service_id, roles)
  values
    (v_admin_a, 'Alice', 'AdminA', v_church_a, v_service_a, array['user', 'church_admin']::text[]),
    (v_admin_b, 'Bob', 'AdminB', v_church_b, v_service_b, array['user', 'church_admin']::text[]),
    (v_member_a, 'Claire', 'MemberA', v_church_a, v_service_a, array['user']::text[]),
    (v_member_b, 'David', 'MemberB', v_church_b, v_service_b, array['user']::text[]);

  insert into public.church_admins (user_id, church_id, service_id)
  values
    (v_admin_a, v_church_a, v_service_a),
    (v_admin_b, v_church_b, v_service_b);

  insert into public.groups (id, title, description, meeting_day, meeting_time, location, service_id, church_id, status, created_by)
  values
    (v_group_a, 'Church A Group', 'Group in Church A', 'Tuesday', '19:00', '{"address": "Alpha"}'::jsonb, v_service_a, v_church_a, 'approved', v_member_a),
    (v_group_b, 'Church B Group', 'Group in Church B', 'Wednesday', '19:00', '{"address": "Beta"}'::jsonb, v_service_b, v_church_b, 'approved', v_member_b),
    (v_group_a_pending, 'Church A Pending Group', 'Pending group in Church A', 'Thursday', '19:00', '{"address": "Alpha"}'::jsonb, v_service_a, v_church_a, 'pending', v_member_a);

  insert into public.group_memberships (group_id, user_id, role, status)
  values
    (v_group_a, v_member_a, 'member', 'active'),
    (v_group_b, v_member_b, 'member', 'active'),
    (v_group_a_pending, v_member_a, 'leader', 'pending');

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
-- 2. Admin A: church_admins RLS and cross-church isolation
-- ---------------------------------------------------------------------------
select pg_temp.act_as('11111111-aaaa-4111-8111-111111111111');

-- 7. Admin A can only see their own row in public.church_admins
select is(
  (select count(*)::int from public.church_admins),
  1,
  'Admin A sees only their own row in public.church_admins'
);

-- 8. Admin A cannot INSERT into public.church_admins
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

-- 9. Admin A cannot UPDATE public.church_admins
select throws_ok(
  $$update public.church_admins
    set church_id = 'bbbbbbbb-2222-4bbb-8bbb-bbbbbbbbbbb2'
    where user_id = '11111111-aaaa-4111-8111-111111111111'$$,
  '42501',
  null,
  'Authenticated client cannot UPDATE public.church_admins'
);

-- 10. Admin A cannot DELETE from public.church_admins
select throws_ok(
  $$delete from public.church_admins where user_id = '11111111-aaaa-4111-8111-111111111111'$$,
  '42501',
  null,
  'Authenticated client cannot DELETE from public.church_admins'
);

-- 11. Admin A cannot call get_user_contact_admin targeting Member B
select throws_ok(
  $$select public.get_user_contact_admin('44444444-bbbb-4444-8444-444444444444')$$,
  '42501',
  'Forbidden',
  'Admin A receives 42501 calling get_user_contact_admin for Church B member'
);

-- 12. Admin A can call get_user_contact_admin targeting Member A
select is(
  (public.get_user_contact_admin('33333333-aaaa-4333-8333-333333333333')->>'name'),
  'Claire MemberA',
  'Admin A can call get_user_contact_admin for Church A member'
);

-- 13. decline_group_atomic sets status to 'denied' (preserving 20261218131400)
select lives_ok(
  $$select public.decline_group_atomic('77777777-aaaa-4777-8777-777777777778', '11111111-aaaa-4111-8111-111111111111')$$,
  'Admin A can decline a pending group in Church A via decline_group_atomic'
);

reset role;
select is(
  (select status from public.groups where id = '77777777-aaaa-4777-8777-777777777778'),
  'denied',
  'decline_group_atomic sets group status to denied'
);

-- ---------------------------------------------------------------------------
-- 3. Diverged users.church_id vs public.church_admins: authorisation must
--    strictly follow public.church_admins
-- ---------------------------------------------------------------------------
alter table public.users disable trigger sync_churchsuite_contact_on_church_set;
update public.users
set church_id = 'bbbbbbbb-2222-4bbb-8bbb-bbbbbbbbbbb2',
    service_id = 'bbbbbbbb-2222-4bbb-8bbb-bbbbbbbbbb22'
where id = '11111111-aaaa-4111-8111-111111111111';
alter table public.users enable trigger sync_churchsuite_contact_on_church_set;

select pg_temp.act_as('11111111-aaaa-4111-8111-111111111111');

-- 15. is_church_admin_of authorises strictly against public.church_admins
select ok(
  public.is_church_admin_of('aaaaaaaa-1111-4aaa-8aaa-aaaaaaaaaaa1')
  and not public.is_church_admin_of('bbbbbbbb-2222-4bbb-8bbb-bbbbbbbbbbb2'),
  'is_church_admin_of follows public.church_admins even when users.church_id differs'
);

-- 16. is_service_admin_of authorises strictly against public.church_admins
select ok(
  public.is_service_admin_of('aaaaaaaa-1111-4aaa-8aaa-aaaaaaaaaa11')
  and not public.is_service_admin_of('bbbbbbbb-2222-4bbb-8bbb-bbbbbbbbbb22'),
  'is_service_admin_of follows public.church_admins even when users.service_id differs'
);

-- 17. is_church_admin_for_group authorises strictly against public.church_admins
select ok(
  public.is_church_admin_for_group('77777777-aaaa-4777-8777-777777777777', '11111111-aaaa-4111-8111-111111111111')
  and not public.is_church_admin_for_group('88888888-bbbb-4888-8888-888888888888', '11111111-aaaa-4111-8111-111111111111'),
  'is_church_admin_for_group follows public.church_admins even when users.church_id differs'
);

-- 18. get_user_contact_admin still blocks Church B member when users.church_id is Church B
select throws_ok(
  $$select public.get_user_contact_admin('44444444-bbbb-4444-8444-444444444444')$$,
  '42501',
  'Forbidden',
  'get_user_contact_admin rejects Church B member even when admin users.church_id is Church B'
);

-- 19. dashboard_requests returns only Service A requests, never Service B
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

-- 20. dashboard_people returns Church A / Service A people with current_groups, never Church B
select ok(
  exists (
    select 1 from public.dashboard_people
    where person_id = '33333333-aaaa-4333-8333-333333333333'
      and current_groups = array['Church A Group']::text[]
  )
  and not exists (
    select 1 from public.dashboard_people
    where church_id = 'bbbbbbbb-2222-4bbb-8bbb-bbbbbbbbbbb2'
  ),
  'dashboard_people scopes strictly to public.church_admins and preserves current_groups'
);

-- 21. link_service_to_churchsuite_site rejects Church B service
select throws_ok(
  $$select public.link_service_to_churchsuite_site('bbbbbbbb-2222-4bbb-8bbb-bbbbbbbbbb22', 'site-b')$$,
  'P0001',
  'Service not found for this church',
  'link_service_to_churchsuite_site rejects Church B service even when users.church_id is Church B'
);

-- 22. link_service_to_churchsuite_site allows Church A service
select lives_ok(
  $$select public.link_service_to_churchsuite_site('aaaaaaaa-1111-4aaa-8aaa-aaaaaaaaaa11', 'site-a')$$,
  'link_service_to_churchsuite_site allows Church A service via public.church_admins'
);

-- ---------------------------------------------------------------------------
-- 4. Runbook parity: following docs/guides/runbooks/manage-church-admins.md
--    keeps public.users.roles and public.church_admins in step
-- ---------------------------------------------------------------------------
reset role;

-- 23. Add Member A as a church admin of Church A using the runbook's SQL steps
--     (start with service_id = null on users to prove the runbook syncs it too)
update public.users
set service_id = null
where id = '33333333-aaaa-4333-8333-333333333333'::uuid;

insert into public.church_admins (user_id, church_id, service_id)
values (
  '33333333-aaaa-4333-8333-333333333333'::uuid,
  'aaaaaaaa-1111-4aaa-8aaa-aaaaaaaaaaa1'::uuid,
  'aaaaaaaa-1111-4aaa-8aaa-aaaaaaaaaa11'::uuid
)
on conflict (user_id, church_id) do update
  set service_id = excluded.service_id,
      updated_at = now();

update public.users
set roles = case
      when 'church_admin' = any (coalesce(roles, '{}'::text[])) then roles
      else array_append(coalesce(roles, array['user']::text[]), 'church_admin')
    end,
    church_id = 'aaaaaaaa-1111-4aaa-8aaa-aaaaaaaaaaa1'::uuid,
    service_id = 'aaaaaaaa-1111-4aaa-8aaa-aaaaaaaaaa11'::uuid
where id = '33333333-aaaa-4333-8333-333333333333'::uuid;

select ok(
  exists (
    select 1 from public.church_admins
    where user_id = '33333333-aaaa-4333-8333-333333333333'
      and church_id = 'aaaaaaaa-1111-4aaa-8aaa-aaaaaaaaaaa1'
      and service_id = 'aaaaaaaa-1111-4aaa-8aaa-aaaaaaaaaa11'
  )
  and (
    select 'church_admin' = any (roles)
      and church_id = 'aaaaaaaa-1111-4aaa-8aaa-aaaaaaaaaaa1'::uuid
      and service_id = 'aaaaaaaa-1111-4aaa-8aaa-aaaaaaaaaa11'::uuid
    from public.users
    where id = '33333333-aaaa-4333-8333-333333333333'
  )
  and not exists (
    select 1
    from public.church_admins ca
    join public.users u on u.id = ca.user_id
    where ca.user_id = '33333333-aaaa-4333-8333-333333333333'
      and (u.church_id is distinct from ca.church_id
        or u.service_id is distinct from ca.service_id)
  ),
  'Runbook add step inserts into public.church_admins and keeps users.roles, church_id, and service_id in step'
);

-- 24. Re-running the add step (e.g. for a second church) is idempotent on users.roles (no duplicate)
insert into public.church_admins (user_id, church_id, service_id)
values (
  '33333333-aaaa-4333-8333-333333333333'::uuid,
  'bbbbbbbb-2222-4bbb-8bbb-bbbbbbbbbbb2'::uuid,
  'bbbbbbbb-2222-4bbb-8bbb-bbbbbbbbbb22'::uuid
)
on conflict (user_id, church_id) do update
  set service_id = excluded.service_id,
      updated_at = now();

update public.users
set roles = array_append(coalesce(roles, array['user']::text[]), 'church_admin')
where id = '33333333-aaaa-4333-8333-333333333333'::uuid
  and not ('church_admin' = any (coalesce(roles, '{}'::text[])));

select is(
  (
    select count(*)::int
    from public.users u, unnest(u.roles) as r
    where u.id = '33333333-aaaa-4333-8333-333333333333'
      and r = 'church_admin'
  ),
  1,
  'Runbook add step does not duplicate church_admin in users.roles when adding a second church'
);

-- 25. Removing one church while another remains keeps church_admin in users.roles
delete from public.church_admins
where user_id = '33333333-aaaa-4333-8333-333333333333'::uuid
  and church_id = 'bbbbbbbb-2222-4bbb-8bbb-bbbbbbbbbbb2'::uuid;

update public.users u
set roles = array_remove(u.roles, 'church_admin')
where u.id = '33333333-aaaa-4333-8333-333333333333'::uuid
  and 'church_admin' = any (coalesce(u.roles, '{}'::text[]))
  and not exists (
    select 1
    from public.church_admins ca
    where ca.user_id = u.id
  );

select ok(
  (
    select count(*)::int from public.church_admins
    where user_id = '33333333-aaaa-4333-8333-333333333333'
  ) = 1
  and (
    select 'church_admin' = any (roles)
    from public.users
    where id = '33333333-aaaa-4333-8333-333333333333'
  ),
  'Runbook remove step keeps church_admin in users.roles while another church_admins row remains'
);

-- 26. Removing the last church removes church_admin from users.roles, leaving both tables in step
delete from public.church_admins
where user_id = '33333333-aaaa-4333-8333-333333333333'::uuid
  and church_id = 'aaaaaaaa-1111-4aaa-8aaa-aaaaaaaaaaa1'::uuid;

update public.users u
set roles = array_remove(u.roles, 'church_admin')
where u.id = '33333333-aaaa-4333-8333-333333333333'::uuid
  and 'church_admin' = any (coalesce(u.roles, '{}'::text[]))
  and not exists (
    select 1
    from public.church_admins ca
    where ca.user_id = u.id
  );

select ok(
  not exists (
    select 1 from public.church_admins
    where user_id = '33333333-aaaa-4333-8333-333333333333'
  )
  and not (
    select 'church_admin' = any (roles)
    from public.users
    where id = '33333333-aaaa-4333-8333-333333333333'
  )
  and not exists (
    select 1
    from public.users u
    where u.id in (
      '11111111-aaaa-4111-8111-111111111111',
      '22222222-bbbb-4222-8222-222222222222',
      '33333333-aaaa-4333-8333-333333333333',
      '44444444-bbbb-4444-8444-444444444444'
    )
    and ('church_admin' = any (coalesce(u.roles, '{}'::text[])))
      is distinct from exists (
        select 1 from public.church_admins ca where ca.user_id = u.id
      )
  ),
  'Runbook remove step clears church_admin from users.roles once last church_admins row is deleted'
);

-- ---------------------------------------------------------------------------
-- 5. Composite foreign key: service_id must belong to church_id, and
--    deleting a service sets only service_id to NULL
-- ---------------------------------------------------------------------------
-- 27. Inserting a mismatched (church_id, service_id) pair is refused
select throws_ok(
  $$
    insert into public.church_admins (user_id, church_id, service_id)
    values (
      '33333333-aaaa-4333-8333-333333333333'::uuid,
      'aaaaaaaa-1111-4aaa-8aaa-aaaaaaaaaaa1'::uuid,
      'bbbbbbbb-2222-4bbb-8bbb-bbbbbbbbbb22'::uuid
    )
  $$,
  '23503',
  null,
  'public.church_admins refuses a service_id that belongs to a different church_id'
);

-- 28. Inserting a row with NULL service_id is allowed
select lives_ok(
  $$
    insert into public.church_admins (user_id, church_id, service_id)
    values (
      '33333333-aaaa-4333-8333-333333333333'::uuid,
      'aaaaaaaa-1111-4aaa-8aaa-aaaaaaaaaaa1'::uuid,
      null
    )
  $$,
  'public.church_admins allows a NULL service_id for church-wide admins'
);

-- 29. Deleting a referenced service sets service_id to NULL without deleting the church_admins row
insert into public.services (id, church_id, name, day_of_week, start_time, location)
values (
  'aaaaaaaa-1111-4aaa-8aaa-aaaaaaaaaa99'::uuid,
  'aaaaaaaa-1111-4aaa-8aaa-aaaaaaaaaaa1'::uuid,
  'Temporary Service A',
  'Sunday',
  '17:00',
  '{"text": "1 Alpha St"}'::jsonb
);

update public.church_admins
set service_id = 'aaaaaaaa-1111-4aaa-8aaa-aaaaaaaaaa99'::uuid
where user_id = '33333333-aaaa-4333-8333-333333333333'::uuid
  and church_id = 'aaaaaaaa-1111-4aaa-8aaa-aaaaaaaaaaa1'::uuid;

delete from public.services
where id = 'aaaaaaaa-1111-4aaa-8aaa-aaaaaaaaaa99'::uuid;

select ok(
  exists (
    select 1
    from public.church_admins
    where user_id = '33333333-aaaa-4333-8333-333333333333'::uuid
      and church_id = 'aaaaaaaa-1111-4aaa-8aaa-aaaaaaaaaaa1'::uuid
      and service_id is null
  ),
  'Deleting a service clears church_admins.service_id via ON DELETE SET NULL (service_id) while keeping the row'
);

select * from finish();

rollback;
