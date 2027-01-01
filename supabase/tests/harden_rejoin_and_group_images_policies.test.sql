-- Regression tests for:
--   1. Hardened "Users can rejoin their own membership" RLS policy
--   2. trg_group_memberships_guard_protected_columns / guard_group_memberships_protected_columns()
--   3. Removal of legacy group-images storage.objects write policies lacking gm.status = 'active'

begin;

select plan(30);

-- ---------------------------------------------------------------------------
-- 1. Function, trigger, privilege, and storage policy metadata checks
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

select is(
  (
    select count(*)::int
    from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname in (
        'Group leaders can upload group images',
        'Group leaders can update group images',
        'Group leaders can delete group images'
      )
  ),
  0,
  'Legacy group-images write policies without gm.status = active are dropped'
);

select is(
  (
    select count(*)::int
    from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname in (
        'Group leaders and church admins manage group-images (insert)',
        'Group leaders and church admins manage group-images (update)',
        'Group leaders and church admins manage group-images (delete)'
      )
  ),
  3,
  'Active group-images management policies remain on storage.objects'
);

-- ---------------------------------------------------------------------------
-- Seeded personas (from supabase/seed.sql):
--   Mo Member    : b73f7d5c-dba9-8822-97fe-35e40def758f (St Aidan's, Evening service 2f8b87cf-c4b7-88d2-9a3f-0a9297ccf06f)
--   Nat Newcomer : 04530ab5-1284-8d4d-b30b-7769622fc108 (St Aidan's)
--   Lee Leader   : 372b898a-75c8-8a14-b1f6-dc4f5c215a15 (St Aidan's, Morning service 0cd3eb4c-f915-8bcf-a727-5973231644b4)
--   Alex Admin   : fd301790-a3ec-8024-b4f5-782d83de2b65 (St Aidan's church_admin)
--   Robin Admin  : 7253e7e6-1b41-8c44-9539-cb8831adc0a6 (Riverside church_admin, service efed45b3-0774-8cae-a2b2-20bc5c7d65b6)
--   Sam Super    : 11d030a5-5234-8c15-ba15-37370c59a9a3 (superadmin)
-- ---------------------------------------------------------------------------

-- Setup test groups and memberships as postgres (superuser).
-- trg_set_group_service_id derives service_id from auth.uid(), so set claims per creator.
select set_config('request.jwt.claims', '{"sub":"372b898a-75c8-8a14-b1f6-dc4f5c215a15","role":"authenticated"}', true);
insert into public.groups (
  id, title, description, meeting_day, location, service_id, meeting_time, status, church_id, created_by
) values (
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
  'Test Group A',
  'Primary test group',
  'Tuesday',
  '{"text":"London"}'::jsonb,
  '0cd3eb4c-f915-8bcf-a727-5973231644b4',
  '19:00:00',
  'approved',
  'd14e2a38-eeea-8787-aa22-a7c684655f5f',
  '372b898a-75c8-8a14-b1f6-dc4f5c215a15'
);

select set_config('request.jwt.claims', '{"sub":"b73f7d5c-dba9-8822-97fe-35e40def758f","role":"authenticated"}', true);
insert into public.groups (
  id, title, description, meeting_day, location, service_id, meeting_time, status, church_id, created_by
) values (
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2',
  'Test Group B',
  'Secondary St Aidans test group',
  'Wednesday',
  '{"text":"London"}'::jsonb,
  '2f8b87cf-c4b7-88d2-9a3f-0a9297ccf06f',
  '19:30:00',
  'approved',
  'd14e2a38-eeea-8787-aa22-a7c684655f5f',
  '372b898a-75c8-8a14-b1f6-dc4f5c215a15'
);

select set_config('request.jwt.claims', '{"sub":"7253e7e6-1b41-8c44-9539-cb8831adc0a6","role":"authenticated"}', true);
insert into public.groups (
  id, title, description, meeting_day, location, service_id, meeting_time, status, church_id, created_by
) values (
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3',
  'Riverside Test Group',
  'Cross-church test group',
  'Thursday',
  '{"text":"London"}'::jsonb,
  'efed45b3-0774-8cae-a2b2-20bc5c7d65b6',
  '19:30:00',
  'approved',
  'c75365aa-711d-871e-9711-d8afb7fc92b4',
  '7253e7e6-1b41-8c44-9539-cb8831adc0a6'
);

-- Remove auto-created leader membership for Mo Member if any, and ensure Lee Leader is active leader of Group A and Group B
delete from public.group_memberships
where group_id in ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3');
insert into public.group_memberships (group_id, user_id, role, status, joined_at, journey_status)
values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', '372b898a-75c8-8a14-b1f6-dc4f5c215a15', 'leader', 'active', now(), 3),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', '372b898a-75c8-8a14-b1f6-dc4f5c215a15', 'leader', 'active', now(), 3)
on conflict (group_id, user_id) do update
  set role = 'leader', status = 'active', joined_at = now(), journey_status = 3;

-- Mo Member has an inactive membership in Group A and an archived membership in Group B
insert into public.group_memberships (id, group_id, user_id, role, status, joined_at, journey_status)
values
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', 'b73f7d5c-dba9-8822-97fe-35e40def758f', 'member', 'inactive', null, null),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', 'b73f7d5c-dba9-8822-97fe-35e40def758f', 'member', 'archived', null, null);

-- Nat Newcomer is an active co-leader in Group A (to test co-leader self-leave)
insert into public.group_memberships (id, group_id, user_id, role, status, joined_at, journey_status)
values
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb3', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', '04530ab5-1284-8d4d-b30b-7769622fc108', 'leader', 'active', now(), 3);

-- Robin Admin (Riverside church_admin) has an inactive membership in St Aidan's Group A
insert into public.group_memberships (id, group_id, user_id, role, status, joined_at, journey_status)
values
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb4', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', '7253e7e6-1b41-8c44-9539-cb8831adc0a6', 'member', 'inactive', null, null);

-- Sam Super has an inactive membership in Group A (to test superadmin trigger pass-through)
insert into public.group_memberships (id, group_id, user_id, role, status, joined_at, journey_status)
values
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb5', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', '11d030a5-5234-8c15-ba15-37370c59a9a3', 'member', 'inactive', null, null);

-- ---------------------------------------------------------------------------
-- 2. Non-privileged member cannot escalate role or mutate group_id/user_id on rejoin
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b73f7d5c-dba9-8822-97fe-35e40def758f","role":"authenticated"}', true);

select throws_ok(
  $$update public.group_memberships
    set status = 'pending', role = 'leader'
    where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1'$$,
  '42501',
  'group_memberships role cannot be changed from the client',
  'Inactive member receives SQLSTATE 42501 when rejoining with role = leader'
);

select throws_ok(
  $$update public.group_memberships
    set status = 'pending', role = 'leader'
    where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2'$$,
  '42501',
  'group_memberships role cannot be changed from the client',
  'Archived member receives SQLSTATE 42501 when rejoining with role = leader'
);

select throws_ok(
  $$update public.group_memberships
    set status = 'pending', group_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3'
    where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1'$$,
  '42501',
  'group_memberships group_id cannot be changed from the client',
  'Inactive member receives SQLSTATE 42501 when changing group_id on rejoin'
);

select throws_ok(
  $$update public.group_memberships
    set status = 'pending', user_id = '04530ab5-1284-8d4d-b30b-7769622fc108'
    where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1'$$,
  '42501',
  'group_memberships user_id cannot be changed from the client',
  'Inactive member receives SQLSTATE 42501 when changing user_id on rejoin'
);

-- ---------------------------------------------------------------------------
-- 3. Normal rejoin (mirrors apps/mobile/src/services/groups.ts rejoin flow)
-- ---------------------------------------------------------------------------
select lives_ok(
  $$update public.group_memberships
    set status = 'pending',
        joined_at = null,
        journey_status = null,
        created_at = now()
    where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1'$$,
  'Inactive member can rejoin normally with role unchanged as member'
);

select is(
  (select status || ':' || role from public.group_memberships where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1'),
  'pending:member',
  'Rejoined membership has status = pending and role = member'
);

-- ---------------------------------------------------------------------------
-- 4. Leader approval, role promotion/demotion, and group_id/user_id protection
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"372b898a-75c8-8a14-b1f6-dc4f5c215a15","role":"authenticated"}', true);

select lives_ok(
  $$update public.group_memberships
    set status = 'active',
        joined_at = now(),
        journey_status = 3
    where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1'$$,
  'Active group leader can approve a pending rejoin request'
);

select lives_ok(
  $$update public.group_memberships
    set role = 'leader'
    where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1'$$,
  'Active group leader can promote a member to leader'
);

select lives_ok(
  $$update public.group_memberships
    set role = 'member'
    where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1'$$,
  'Active group leader can demote a leader back to member'
);

select throws_ok(
  $$update public.group_memberships
    set group_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2'
    where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1'$$,
  '42501',
  'group_memberships group_id cannot be changed from the client',
  'Active group leader receives SQLSTATE 42501 when attempting to change group_id'
);

select throws_ok(
  $$update public.group_memberships
    set user_id = '04530ab5-1284-8d4d-b30b-7769622fc108'
    where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1'$$,
  '42501',
  'group_memberships user_id cannot be changed from the client',
  'Active group leader receives SQLSTATE 42501 when attempting to change user_id'
);

-- ---------------------------------------------------------------------------
-- 5. Member self-leave and co-leader self-leave (mirrors groups.ts leaveGroup)
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"b73f7d5c-dba9-8822-97fe-35e40def758f","role":"authenticated"}', true);

select lives_ok(
  $$update public.group_memberships
    set status = 'inactive', role = 'member'
    where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1'$$,
  'Active member can leave their own membership'
);

select set_config('request.jwt.claims', '{"sub":"04530ab5-1284-8d4d-b30b-7769622fc108","role":"authenticated"}', true);

select lives_ok(
  $$update public.group_memberships
    set status = 'inactive', role = 'member'
    where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb3'$$,
  'Active co-leader can self-leave and demote own role to member'
);

select is(
  (select status || ':' || role from public.group_memberships where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb3'),
  'inactive:member',
  'Co-leader self-leave persisted status = inactive and role = member'
);

-- ---------------------------------------------------------------------------
-- 6. Same-church admin vs cross-church admin vs superadmin vs service_role
-- ---------------------------------------------------------------------------
-- Cross-church admin (Robin Admin, Riverside) cannot escalate role or move group_id on St Aidan's row
select set_config('request.jwt.claims', '{"sub":"7253e7e6-1b41-8c44-9539-cb8831adc0a6","role":"authenticated"}', true);

select throws_ok(
  $$update public.group_memberships
    set status = 'pending', role = 'leader'
    where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb4'$$,
  '42501',
  'group_memberships role cannot be changed from the client',
  'Cross-church admin cannot escalate role on another church group membership'
);

select throws_ok(
  $$update public.group_memberships
    set status = 'pending', group_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3'
    where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb4'$$,
  '42501',
  'group_memberships group_id cannot be changed from the client',
  'Cross-church admin cannot reassign group_id of another church group membership'
);

-- Same-church admin (Alex Admin, St Aidan's) can update role, but group_id
-- never changes from the client (move someone by ending one membership and
-- starting another).
select set_config('request.jwt.claims', '{"sub":"fd301790-a3ec-8024-b4f5-782d83de2b65","role":"authenticated"}', true);

select lives_ok(
  $$update public.group_memberships
    set role = 'leader'
    where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1'$$,
  'Same-church admin can update membership role'
);

select throws_ok(
  $$update public.group_memberships
    set role = 'member', group_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2'
    where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb4'$$,
  '42501',
  'group_memberships group_id cannot be changed from the client',
  'Same-church admin cannot change membership group_id from the client'
);

-- Superadmin (Sam Super) can rejoin their own membership but not move it to another group
select set_config('request.jwt.claims', '{"sub":"11d030a5-5234-8c15-ba15-37370c59a9a3","role":"authenticated"}', true);

select throws_ok(
  $$update public.group_memberships
    set status = 'pending', group_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2'
    where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb5'$$,
  '42501',
  'group_memberships group_id cannot be changed from the client',
  'Superadmin cannot change group_id from the client either'
);

-- service_role passes through without restriction
reset role;
set local role service_role;

select lives_ok(
  $$update public.group_memberships
    set role = 'leader', status = 'inactive'
    where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1'$$,
  'service_role can update protected columns on group_memberships without restriction'
);

-- ---------------------------------------------------------------------------
-- 7. storage.objects group-images write policies require active leadership
-- ---------------------------------------------------------------------------
-- At this point, Mo Member has role = 'leader', status = 'inactive' in Group A
-- (set by service_role above), simulating a legacy/inactive leader row.
-- First, verify the hardened rejoin RLS WITH CHECK blocks rejoining when role is already 'leader'
-- (even without changing role in the UPDATE, which bypasses the role-change trigger check).
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b73f7d5c-dba9-8822-97fe-35e40def758f","role":"authenticated"}', true);

select throws_ok(
  $$update public.group_memberships
    set status = 'pending'
    where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1'$$,
  '42501',
  null,
  'Hardened rejoin RLS WITH CHECK blocks rejoining when existing role is leader'
);

-- Inactive leader must NOT be able to write to legacy <group_id>/ or groups/<group_id>/ paths.

select throws_ok(
  $$insert into storage.objects (bucket_id, name, owner)
    values ('group-images', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1/legacy.jpg', auth.uid())$$,
  '42501',
  null,
  'Inactive leader cannot upload to legacy <group_id>/ path in group-images'
);

select throws_ok(
  $$insert into storage.objects (bucket_id, name, owner)
    values ('group-images', 'groups/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1/inactive.jpg', auth.uid())$$,
  '42501',
  null,
  'Inactive leader cannot upload to groups/<group_id>/ path in group-images'
);

-- Active leader (Lee Leader) cannot upload to dropped legacy <group_id>/ path,
-- but CAN upload to groups/<group_id>/ path.
select set_config('request.jwt.claims', '{"sub":"372b898a-75c8-8a14-b1f6-dc4f5c215a15","role":"authenticated"}', true);

select throws_ok(
  $$insert into storage.objects (bucket_id, name, owner)
    values ('group-images', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1/legacy.jpg', auth.uid())$$,
  '42501',
  null,
  'Active leader cannot upload to removed legacy <group_id>/ path in group-images'
);

select lives_ok(
  $$insert into storage.objects (bucket_id, name, owner)
    values ('group-images', 'groups/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1/active.jpg', auth.uid())$$,
  'Active leader can upload to groups/<group_id>/ path in group-images'
);

reset role;

select * from finish();

rollback;
