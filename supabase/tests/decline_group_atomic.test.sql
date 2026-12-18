-- Regression test for decline_group_atomic (issue #542): declining a pending
-- group sets status 'denied' (the value groups_status_check allows) and removes
-- the creator's pending leader membership. Cross-church admins are refused.
-- Uses seeded personas from supabase/seed.sql.

begin;

select plan(5);

-- Mo Member (St Aidan's) creates a pending group; the creator trigger adds a
-- pending leader membership.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b73f7d5c-dba9-8822-97fe-35e40def758f","role":"authenticated"}', true);

insert into public.groups (
  id, title, description, meeting_day, location, service_id, meeting_time,
  status, church_id, created_by
) values (
  '54200000-0000-4000-8000-000000000001',
  'Decline Test Group',
  'Group to decline',
  'Wednesday',
  '{"text":"London"}'::jsonb,
  '2f8b87cf-c4b7-88d2-9a3f-0a9297ccf06f',
  '19:30:00',
  'pending',
  'd14e2a38-eeea-8787-aa22-a7c684655f5f',
  'b73f7d5c-dba9-8822-97fe-35e40def758f'
);

reset role;

select is(
  (select count(*)::int from public.group_memberships
    where group_id = '54200000-0000-4000-8000-000000000001'
      and user_id = 'b73f7d5c-dba9-8822-97fe-35e40def758f'
      and role = 'leader'),
  1,
  'Creator has a leader membership on the pending group'
);

-- Robin Admin (Riverside) cannot decline St Aidan's group.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"7253e7e6-1b41-8c44-9539-cb8831adc0a6","role":"authenticated"}', true);

select throws_ok(
  $$select public.decline_group_atomic('54200000-0000-4000-8000-000000000001', '7253e7e6-1b41-8c44-9539-cb8831adc0a6')$$,
  NULL,
  NULL,
  'Cross-church admin cannot decline the group'
);

-- Alex Admin (St Aidan's) declines it.
select set_config('request.jwt.claims', '{"sub":"fd301790-a3ec-8024-b4f5-782d83de2b65","role":"authenticated"}', true);

select lives_ok(
  $$select public.decline_group_atomic('54200000-0000-4000-8000-000000000001', 'fd301790-a3ec-8024-b4f5-782d83de2b65')$$,
  'Same-church admin can decline a pending group'
);

reset role;

select is(
  (select status from public.groups where id = '54200000-0000-4000-8000-000000000001'),
  'denied',
  'Declined group has status denied'
);

select is(
  (select count(*)::int from public.group_memberships
    where group_id = '54200000-0000-4000-8000-000000000001'
      and user_id = 'b73f7d5c-dba9-8822-97fe-35e40def758f'),
  0,
  'Creator''s leader membership is removed'
);

select * from finish();

rollback;
