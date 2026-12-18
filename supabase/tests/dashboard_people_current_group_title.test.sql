-- pgTAP tests for public.dashboard_people.current_group_title, view security,
-- test-account exclusion, and church/service scoping.
-- Run via: supabase test db

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(13);

-- 1. View security attributes and grants
select ok(
  (
    select coalesce(c.reloptions, array[]::text[]) @> array['security_invoker=true']
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname = 'dashboard_people'
      and c.relkind = 'v'
  ),
  'dashboard_people sets security_invoker = true'
);

select is(
  has_table_privilege('anon', 'public.dashboard_people', 'SELECT'),
  false,
  'anon cannot select from dashboard_people'
);

select is(
  has_table_privilege('authenticated', 'public.dashboard_people', 'SELECT'),
  true,
  'authenticated can select from dashboard_people'
);

select is(
  has_table_privilege('service_role', 'public.dashboard_people', 'SELECT'),
  true,
  'service_role can select from dashboard_people'
);

-- Fixtures: two churches, two services in church A, one admin, test members,
-- and groups exercising active/pending/archived/unassigned selection.
do $$
declare
  v_church_a uuid := 'cccccccc-0000-4000-8000-000000000001';
  v_church_b uuid := 'cccccccc-0000-4000-8000-000000000002';
  v_service_a1 uuid := 'cccccccc-0000-4000-8000-000000000011';
  v_service_a2 uuid := 'cccccccc-0000-4000-8000-000000000012';
  v_service_b1 uuid := 'cccccccc-0000-4000-8000-000000000013';

  v_admin_a1 uuid := 'cccccccc-0000-4000-8000-000000000101';
  v_member_active_and_pending uuid := 'cccccccc-0000-4000-8000-000000000102';
  v_member_two_active uuid := 'cccccccc-0000-4000-8000-000000000103';
  v_member_pending_only uuid := 'cccccccc-0000-4000-8000-000000000104';
  v_member_archived_only uuid := 'cccccccc-0000-4000-8000-000000000105';
  v_member_no_requests uuid := 'cccccccc-0000-4000-8000-000000000106';
  v_member_test_account uuid := 'cccccccc-0000-4000-8000-000000000107';
  v_member_other_service uuid := 'cccccccc-0000-4000-8000-000000000108';
  v_member_other_church uuid := 'cccccccc-0000-4000-8000-000000000109';

  v_group_alpha uuid := 'cccccccc-0000-4000-8000-000000000201';
  v_group_beta uuid := 'cccccccc-0000-4000-8000-000000000202';
  v_group_gamma uuid := 'cccccccc-0000-4000-8000-000000000203';
begin
  alter table public.users disable trigger sync_churchsuite_contact_on_insert;
  alter table public.users disable trigger sync_churchsuite_contact_on_church_set;
  alter table public.groups disable trigger trg_set_group_service_id;
  alter table public.groups disable trigger trg_groups_creator_leader;

  insert into public.churches (id, name, location)
  values
    (v_church_a, 'People View Church A', '{"text": "1 Church Lane"}'::jsonb),
    (v_church_b, 'People View Church B', '{"text": "2 Church Lane"}'::jsonb);

  insert into public.services (id, church_id, name, day_of_week, start_time, location)
  values
    (v_service_a1, v_church_a, 'Morning Service', 'Sunday', '10:00', '{"text": "1 Church Lane"}'::jsonb),
    (v_service_a2, v_church_a, 'Evening Service', 'Sunday', '18:00', '{"text": "1 Church Lane"}'::jsonb),
    (v_service_b1, v_church_b, 'Other Church Service', 'Sunday', '10:30', '{"text": "2 Church Lane"}'::jsonb);

  insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values
    (v_admin_a1, 'authenticated', 'authenticated', 'dp-admin-a1@example.test', '{}', '{}', now(), now()),
    (v_member_active_and_pending, 'authenticated', 'authenticated', 'dp-active-pending@example.test', '{}', '{}', now(), now()),
    (v_member_two_active, 'authenticated', 'authenticated', 'dp-two-active@example.test', '{}', '{}', now(), now()),
    (v_member_pending_only, 'authenticated', 'authenticated', 'dp-pending-only@example.test', '{}', '{}', now(), now()),
    (v_member_archived_only, 'authenticated', 'authenticated', 'dp-archived-only@example.test', '{}', '{}', now(), now()),
    (v_member_no_requests, 'authenticated', 'authenticated', 'dp-no-requests@example.test', '{}', '{}', now(), now()),
    (v_member_test_account, 'authenticated', 'authenticated', 'dp-test-account@example.test', '{}', '{}', now(), now()),
    (v_member_other_service, 'authenticated', 'authenticated', 'dp-other-service@example.test', '{}', '{}', now(), now()),
    (v_member_other_church, 'authenticated', 'authenticated', 'dp-other-church@example.test', '{}', '{}', now(), now());

  insert into public.users (id, first_name, last_name, church_id, service_id, roles)
  values
    (v_admin_a1, 'Grace', 'Admin', v_church_a, v_service_a1, array['church_admin']::text[]),
    (v_member_active_and_pending, 'Hannah', 'ActivePending', v_church_a, v_service_a1, array['user']::text[]),
    (v_member_two_active, 'Isaac', 'TwoActive', v_church_a, v_service_a1, array['user']::text[]),
    (v_member_pending_only, 'Joanna', 'PendingOnly', v_church_a, v_service_a1, array['user']::text[]),
    (v_member_archived_only, 'Kaleb', 'ArchivedOnly', v_church_a, v_service_a1, array['user']::text[]),
    (v_member_no_requests, 'Lydia', 'NoRequests', v_church_a, v_service_a1, array['user']::text[]),
    (v_member_test_account, 'Test', 'Account', v_church_a, v_service_a1, array['user']::text[]),
    (v_member_other_service, 'Noah', 'OtherService', v_church_a, v_service_a2, array['user']::text[]),
    (v_member_other_church, 'Olivia', 'OtherChurch', v_church_b, v_service_b1, array['user']::text[]);

  insert into public.groups (id, title, description, meeting_day, meeting_time, location, service_id, church_id, status)
  values
    (v_group_alpha, 'Alpha Group', 'Alpha', 'Tuesday', '19:30', '{"address": "1 Church Lane"}'::jsonb, v_service_a1, v_church_a, 'approved'),
    (v_group_beta, 'Beta Group', 'Beta', 'Wednesday', '19:30', '{"address": "1 Church Lane"}'::jsonb, v_service_a1, v_church_a, 'approved'),
    (v_group_gamma, 'Gamma Group', 'Gamma', 'Thursday', '19:30', '{"address": "1 Church Lane"}'::jsonb, v_service_a1, v_church_a, 'closed');

  -- Active + newer pending -> active wins
  insert into public.group_memberships (id, group_id, user_id, role, status, journey_status, joined_at, created_at)
  values
    ('cccccccc-0000-4000-8000-000000000301', v_group_alpha, v_member_active_and_pending, 'member', 'active', 3, now() - interval '10 days', now() - interval '10 days'),
    ('cccccccc-0000-4000-8000-000000000302', v_group_beta, v_member_active_and_pending, 'member', 'pending', 1, null, now() - interval '1 day');

  -- Two active memberships -> newest created_at wins deterministically
  insert into public.group_memberships (id, group_id, user_id, role, status, journey_status, joined_at, created_at)
  values
    ('cccccccc-0000-4000-8000-000000000303', v_group_alpha, v_member_two_active, 'member', 'active', 3, now() - interval '20 days', now() - interval '20 days'),
    ('cccccccc-0000-4000-8000-000000000304', v_group_beta, v_member_two_active, 'member', 'active', 3, now() - interval '2 days', now() - interval '2 days');

  -- Two pending memberships -> newest created_at wins deterministically
  insert into public.group_memberships (id, group_id, user_id, role, status, journey_status, joined_at, created_at)
  values
    ('cccccccc-0000-4000-8000-000000000305', v_group_alpha, v_member_pending_only, 'member', 'pending', 1, null, now() - interval '5 days'),
    ('cccccccc-0000-4000-8000-000000000306', v_group_gamma, v_member_pending_only, 'member', 'pending', 2, null, now() - interval '1 day');

  -- Archived and inactive only -> current_group_title is null
  insert into public.group_memberships (id, group_id, user_id, role, status, journey_status, joined_at, created_at)
  values
    ('cccccccc-0000-4000-8000-000000000307', v_group_alpha, v_member_archived_only, 'member', 'archived', 1, null, now() - interval '7 days'),
    ('cccccccc-0000-4000-8000-000000000308', v_group_beta, v_member_archived_only, 'member', 'inactive', 3, now() - interval '15 days', now() - interval '15 days');

  alter table public.users enable trigger sync_churchsuite_contact_on_insert;
  alter table public.users enable trigger sync_churchsuite_contact_on_church_set;
  alter table public.groups enable trigger trg_set_group_service_id;
  alter table public.groups enable trigger trg_groups_creator_leader;
end;
$$;

-- Switch to authenticated church admin for Church A, Service A1
select set_config('request.jwt.claim.sub', 'cccccccc-0000-4000-8000-000000000101', true);
select set_config(
  'request.jwt.claims',
  json_build_object('sub', 'cccccccc-0000-4000-8000-000000000101', 'role', 'authenticated')::text,
  true
);
set local role authenticated;

-- 2. current_group_title selection rules
select is(
  (select current_group_title from public.dashboard_people where person_id = 'cccccccc-0000-4000-8000-000000000102'),
  'Alpha Group',
  'active membership takes precedence over newer pending membership'
);

select is(
  (select current_group_title from public.dashboard_people where person_id = 'cccccccc-0000-4000-8000-000000000103'),
  'Beta Group',
  'multiple active memberships deterministically pick newest created_at'
);

select is(
  (select current_group_title from public.dashboard_people where person_id = 'cccccccc-0000-4000-8000-000000000104'),
  'Gamma Group',
  'pending-only memberships deterministically pick newest created_at'
);

select is(
  (select current_group_title from public.dashboard_people where person_id = 'cccccccc-0000-4000-8000-000000000105'),
  null::text,
  'archived and inactive memberships return null current_group_title'
);

select is(
  (select current_group_title from public.dashboard_people where person_id = 'cccccccc-0000-4000-8000-000000000106'),
  null::text,
  'members with no memberships return null current_group_title'
);

-- 3. Test-account exclusion and church/service scoping
select is(
  (select count(*)::int from public.dashboard_people where person_id = 'cccccccc-0000-4000-8000-000000000107'),
  0,
  'test accounts are excluded from dashboard_people'
);

select is(
  (select count(*)::int from public.dashboard_people where person_id = 'cccccccc-0000-4000-8000-000000000108'),
  0,
  'church_admin cannot see members in another service'
);

select is(
  (select count(*)::int from public.dashboard_people where person_id = 'cccccccc-0000-4000-8000-000000000109'),
  0,
  'church_admin cannot see members in another church'
);

-- 4. Regular non-admin authenticated user sees zero rows
select set_config('request.jwt.claim.sub', 'cccccccc-0000-4000-8000-000000000106', true);
select set_config(
  'request.jwt.claims',
  json_build_object('sub', 'cccccccc-0000-4000-8000-000000000106', 'role', 'authenticated')::text,
  true
);

select is(
  (select count(*)::int from public.dashboard_people),
  0,
  'non-admin authenticated user cannot read dashboard_people rows'
);

select * from finish();

rollback;
