-- Regression tests for trg_groups_guard_protected_columns / guard_groups_protected_columns().
-- Verifies that non-admin authenticated clients cannot modify public.groups.status
-- or public.groups.created_by, while leader detail edits, church admins, superadmins,
-- service_role, and SECURITY DEFINER RPCs continue working.

begin;

select plan(20);

-- ---------------------------------------------------------------------------
-- 1. Function, trigger, and execute-permission checks
-- ---------------------------------------------------------------------------
select has_function(
  'public',
  'guard_groups_protected_columns',
  array[]::text[],
  'guard_groups_protected_columns() exists'
);

select has_trigger(
  'public',
  'groups',
  'trg_groups_guard_protected_columns',
  'trg_groups_guard_protected_columns trigger is attached to public.groups'
);

select ok(
  not has_function_privilege('anon', 'public.guard_groups_protected_columns()', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.guard_groups_protected_columns()', 'EXECUTE')
  and not has_function_privilege('public', 'public.guard_groups_protected_columns()', 'EXECUTE'),
  'guard_groups_protected_columns() execute privilege is revoked from public, anon, and authenticated'
);

-- ---------------------------------------------------------------------------
-- Seeded personas (from supabase/seed.sql):
--   Mo Member    : b73f7d5c-dba9-8822-97fe-35e40def758f (St Aidan's, Evening service 2f8b87cf-c4b7-88d2-9a3f-0a9297ccf06f)
--   Lee Leader   : 372b898a-75c8-8a14-b1f6-dc4f5c215a15 (St Aidan's, Morning service 0cd3eb4c-f915-8bcf-a727-5973231644b4)
--   Alex Admin   : fd301790-a3ec-8024-b4f5-782d83de2b65 (St Aidan's church_admin)
--   Robin Admin  : 7253e7e6-1b41-8c44-9539-cb8831adc0a6 (Riverside church_admin, service efed45b3-0774-8cae-a2b2-20bc5c7d65b6)
--   Sam Super    : 11d030a5-5234-8c15-ba15-37370c59a9a3 (superadmin)
-- ---------------------------------------------------------------------------

-- 2. Regular authenticated member inserts a pending group
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b73f7d5c-dba9-8822-97fe-35e40def758f","role":"authenticated"}', true);

insert into public.groups (
  id,
  title,
  description,
  meeting_day,
  location,
  service_id,
  meeting_time,
  status,
  church_id,
  created_by
) values (
  '11111111-1111-4111-8111-111111111111',
  'Pending Member Group',
  'Initial description',
  'Wednesday',
  '{"text":"London"}'::jsonb,
  '2f8b87cf-c4b7-88d2-9a3f-0a9297ccf06f',
  '19:30:00',
  'pending',
  'd14e2a38-eeea-8787-aa22-a7c684655f5f',
  'b73f7d5c-dba9-8822-97fe-35e40def758f'
);

select is(
  (select status from public.groups where id = '11111111-1111-4111-8111-111111111111'),
  'pending',
  'Regular member created a pending group'
);

-- 3. Creator/leader cannot self-approve the pending group (SQLSTATE 42501)
select throws_ok(
  $$update public.groups set status = 'approved' where id = '11111111-1111-4111-8111-111111111111'$$,
  '42501',
  'group status cannot be changed from the client',
  'Regular member/leader receives SQLSTATE 42501 when updating status to approved'
);

-- 4. Creator/leader cannot change created_by (SQLSTATE 42501)
select throws_ok(
  $$update public.groups set created_by = '372b898a-75c8-8a14-b1f6-dc4f5c215a15' where id = '11111111-1111-4111-8111-111111111111'$$,
  '42501',
  'group created_by cannot be changed from the client',
  'Regular member/leader receives SQLSTATE 42501 when updating created_by'
);

-- 5. Creator/leader cannot bypass guard by changing service_id in the same UPDATE
select throws_ok(
  $$update public.groups
    set status = 'approved',
        service_id = '0cd3eb4c-f915-8bcf-a727-5973231644b4'
    where id = '11111111-1111-4111-8111-111111111111'$$,
  '42501',
  'group status cannot be changed from the client',
  'Regular member/leader cannot bypass guard by modifying service_id alongside status'
);

-- 6. Creator/leader can still edit title, description, and at_capacity (omitting status)
select lives_ok(
  $$update public.groups
    set title = 'Updated Member Group',
        description = 'Updated description',
        at_capacity = true
    where id = '11111111-1111-4111-8111-111111111111'$$,
  'Group leader can update title, description, and at_capacity'
);

-- 7. Creator/leader can pass unchanged status and created_by values
select lives_ok(
  $$update public.groups
    set status = 'pending',
        created_by = 'b73f7d5c-dba9-8822-97fe-35e40def758f',
        at_capacity = false
    where id = '11111111-1111-4111-8111-111111111111'$$,
  'Group leader update succeeds when status and created_by are unchanged'
);

select is(
  (select title from public.groups where id = '11111111-1111-4111-8111-111111111111'),
  'Updated Member Group',
  'Leader title edit persisted'
);

-- ---------------------------------------------------------------------------
-- 8. Same-church admin can approve via SECURITY DEFINER RPC (approve_group_atomic)
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"fd301790-a3ec-8024-b4f5-782d83de2b65","role":"authenticated"}', true);

select lives_ok(
  $$select public.approve_group_atomic(
    '11111111-1111-4111-8111-111111111111'::uuid,
    'fd301790-a3ec-8024-b4f5-782d83de2b65'::uuid
  )$$,
  'Same-church admin can approve group via approve_group_atomic RPC'
);

select is(
  (select status from public.groups where id = '11111111-1111-4111-8111-111111111111'),
  'approved',
  'Group status is approved after approve_group_atomic'
);

-- ---------------------------------------------------------------------------
-- 9. Cross-church admin (even if leader of the approved group) cannot change status,
--    even if attempting to move service_id/church_id to their own church in the same UPDATE
-- ---------------------------------------------------------------------------
reset role;
insert into public.group_memberships (group_id, user_id, role, status, joined_at, journey_status)
values (
  '11111111-1111-4111-8111-111111111111',
  '7253e7e6-1b41-8c44-9539-cb8831adc0a6',
  'leader',
  'active',
  now(),
  3
)
on conflict (group_id, user_id) do nothing;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"7253e7e6-1b41-8c44-9539-cb8831adc0a6","role":"authenticated"}', true);

select throws_ok(
  $$update public.groups set status = 'closed' where id = '11111111-1111-4111-8111-111111111111'$$,
  '42501',
  'group status cannot be changed from the client',
  'Church admin of a different church cannot change status even if leader of the group'
);

select throws_ok(
  $$update public.groups
    set status = 'closed',
        service_id = 'efed45b3-0774-8cae-a2b2-20bc5c7d65b6',
        church_id = 'c75365aa-711d-871e-9711-d8afb7fc92b4'
    where id = '11111111-1111-4111-8111-111111111111'$$,
  '42501',
  'group status cannot be changed from the client',
  'Cross-church admin cannot bypass old.id check by changing service_id in the same UPDATE'
);

-- ---------------------------------------------------------------------------
-- 10. Same-church admin can close the approved group directly (mirrors admin.ts closeGroup)
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"fd301790-a3ec-8024-b4f5-782d83de2b65","role":"authenticated"}', true);

select lives_ok(
  $$update public.groups set status = 'closed' where id = '11111111-1111-4111-8111-111111111111'$$,
  'Same-church admin can close an approved group via direct UPDATE'
);

select is(
  (select status from public.groups where id = '11111111-1111-4111-8111-111111111111'),
  'closed',
  'Group status is closed after church admin UPDATE'
);

-- ---------------------------------------------------------------------------
-- 11. Same-church admin can deny a pending group via direct UPDATE
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"b73f7d5c-dba9-8822-97fe-35e40def758f","role":"authenticated"}', true);

insert into public.groups (
  id,
  title,
  description,
  meeting_day,
  location,
  service_id,
  meeting_time,
  status,
  church_id,
  created_by
) values (
  '22222222-2222-4222-8222-222222222222',
  'Second Pending Group',
  'To be denied by church admin',
  'Thursday',
  '{"text":"London"}'::jsonb,
  '2f8b87cf-c4b7-88d2-9a3f-0a9297ccf06f',
  '19:00:00',
  'pending',
  'd14e2a38-eeea-8787-aa22-a7c684655f5f',
  'b73f7d5c-dba9-8822-97fe-35e40def758f'
);

select set_config('request.jwt.claims', '{"sub":"fd301790-a3ec-8024-b4f5-782d83de2b65","role":"authenticated"}', true);

select lives_ok(
  $$update public.groups set status = 'denied' where id = '22222222-2222-4222-8222-222222222222'$$,
  'Same-church admin can deny a pending group via direct UPDATE'
);

-- ---------------------------------------------------------------------------
-- 12. Superadmin can update group status from pending to approved
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"11d030a5-5234-8c15-ba15-37370c59a9a3","role":"authenticated"}', true);

insert into public.groups (
  id,
  title,
  description,
  meeting_day,
  location,
  service_id,
  meeting_time,
  status,
  church_id,
  created_by
) values (
  '33333333-3333-4333-8333-333333333333',
  'Superadmin Pending Group',
  'Created by superadmin',
  'Friday',
  '{"text":"London"}'::jsonb,
  '0cd3eb4c-f915-8bcf-a727-5973231644b4',
  '19:00:00',
  'pending',
  'd14e2a38-eeea-8787-aa22-a7c684655f5f',
  '11d030a5-5234-8c15-ba15-37370c59a9a3'
);

select lives_ok(
  $$update public.groups set status = 'approved' where id = '33333333-3333-4333-8333-333333333333'$$,
  'Superadmin passes protected-column trigger when changing status'
);

reset role;
select is(
  (select status from public.groups where id = '33333333-3333-4333-8333-333333333333'),
  'approved',
  'Superadmin status change persisted'
);

-- ---------------------------------------------------------------------------
-- 13. service_role passes through without restriction
-- ---------------------------------------------------------------------------
set local role service_role;
select lives_ok(
  $$update public.groups
    set status = 'approved',
        created_by = '372b898a-75c8-8a14-b1f6-dc4f5c215a15'
    where id = '22222222-2222-4222-8222-222222222222'$$,
  'service_role can update status and created_by'
);

reset role;

select * from finish();

rollback;
