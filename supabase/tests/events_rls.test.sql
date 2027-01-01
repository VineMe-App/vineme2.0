-- Regression tests for public.events RLS write policies, immutability trigger,
-- and prevention of cross-church profile visibility bypass via public.can_view_user.
--
-- Runs via `supabase test db` (pgTAP).

begin;

select plan(13);

-- ---------------------------------------------------------------------------
-- Fixtures: two churches, two services, two users in different churches,
-- and an event category.
-- ---------------------------------------------------------------------------
do $$
declare
  v_church_a uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
  v_church_b uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2';
  v_service_a uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa11';
  v_service_b uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb22';
  v_user_a uuid := '11111111-1111-4111-8111-111111111111';
  v_user_b uuid := '22222222-2222-4222-8222-222222222222';
  v_category uuid := 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
begin
  -- Temporarily disable webhook triggers while inserting test fixtures.
  alter table public.users disable trigger sync_churchsuite_contact_on_insert;
  alter table public.users disable trigger sync_churchsuite_contact_on_church_set;

  insert into public.churches (id, name, location)
  values
    (v_church_a, 'Events RLS Church A', '{"text": "1 Event St"}'::jsonb),
    (v_church_b, 'Events RLS Church B', '{"text": "2 Event Rd"}'::jsonb);

  insert into public.services (id, church_id, name, day_of_week, start_time, location)
  values
    (v_service_a, v_church_a, 'Events RLS Service A', 'Sunday', '10:00', '{"text": "1 Event St"}'::jsonb),
    (v_service_b, v_church_b, 'Events RLS Service B', 'Sunday', '11:00', '{"text": "2 Event Rd"}'::jsonb);

  insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values
    (v_user_a, 'authenticated', 'authenticated', 'rls-event-a@example.test', '{}', '{}', now(), now()),
    (v_user_b, 'authenticated', 'authenticated', 'rls-event-b@example.test', '{}', '{}', now(), now());

  insert into public.users (id, first_name, last_name, church_id, service_id, roles)
  values
    (v_user_a, 'Alice', 'Alpha', v_church_a, v_service_a, array['user']::text[]),
    (v_user_b, 'Bob', 'Beta', v_church_b, v_service_b, array['user']::text[]);

  insert into public.categories (id, name)
  values
    (v_category, 'Community');

  alter table public.users enable trigger sync_churchsuite_contact_on_insert;
  alter table public.users enable trigger sync_churchsuite_contact_on_church_set;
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
-- 1. Cross-church visibility baseline and host impersonation prevention
-- ---------------------------------------------------------------------------
select pg_temp.act_as('11111111-1111-4111-8111-111111111111');

-- 1. User A cannot read cross-church User B before any event exists
select is(
  (select count(*)::int from public.users where id = '22222222-2222-4222-8222-222222222222'),
  0,
  'User A cannot read cross-church User B in public.users initially'
);

-- 2. User A cannot insert an event with User B as host_id (blocked by RLS with 42501)
select throws_ok(
  $$
    insert into public.events (
      id, title, description, church_id, host_id, category, start_date, location, is_public
    )
    values (
      'eeeeeeee-eeee-4eee-8eee-eeeeeeeeee01',
      'Forged Public Event',
      'Attempt to impersonate User B',
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2',
      '22222222-2222-4222-8222-222222222222',
      'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      now() + interval '1 day',
      '{"address": "1 Test St"}'::jsonb,
      true
    )
  $$,
  '42501',
  null,
  'User A cannot insert an event with another user as host_id'
);

-- 3. User B remains invisible to User A in public.users
select is(
  (select count(*)::int from public.users where id = '22222222-2222-4222-8222-222222222222'),
  0,
  'Cross-church User B remains invisible to User A in public.users'
);

-- ---------------------------------------------------------------------------
-- 2. Anonymous callers cannot insert events
-- ---------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claims', '{}', true);
set local role anon;

-- 4. Anon cannot insert an event
select throws_ok(
  $$
    insert into public.events (
      id, title, description, church_id, host_id, category, start_date, location, is_public
    )
    values (
      'eeeeeeee-eeee-4eee-8eee-eeeeeeeeee02',
      'Anon Event',
      'Should be rejected',
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
      '11111111-1111-4111-8111-111111111111',
      'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      now() + interval '1 day',
      '{"address": "1 Test St"}'::jsonb,
      true
    )
  $$,
  '42501',
  null,
  'Anonymous caller cannot insert into public.events'
);

-- ---------------------------------------------------------------------------
-- 3. Authenticated host INSERT and UPDATE checks as User A
-- ---------------------------------------------------------------------------
reset role;
select pg_temp.act_as('11111111-1111-4111-8111-111111111111');

-- 5. User A can insert their own event
select lives_ok(
  $$
    insert into public.events (
      id, title, description, church_id, host_id, category, start_date, location, is_public
    )
    values (
      'eeeeeeee-eeee-4eee-8eee-eeeeeeeeee03',
      'Alice Event',
      'Legitimate event hosted by User A',
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
      '11111111-1111-4111-8111-111111111111',
      'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      now() + interval '2 days',
      '{"address": "1 Event St"}'::jsonb,
      true
    )
  $$,
  'User A can insert an event with host_id = auth.uid()'
);

-- 6. User A can update mutable fields on their own event
update public.events
set title = 'Alice Event Updated'
where id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeee03';

select is(
  (select title from public.events where id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeee03'),
  'Alice Event Updated',
  'User A can update mutable columns on their own event'
);

-- 7. User A cannot reassign host_id on their own event (blocked by trigger with 42501)
select throws_ok(
  $$
    update public.events
    set host_id = '22222222-2222-4222-8222-222222222222'
    where id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeee03'
  $$,
  '42501',
  null,
  'User A cannot reassign host_id on their own event'
);

-- 8. User A cannot change id on their own event (blocked by trigger with 42501)
select throws_ok(
  $$
    update public.events
    set id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeee99'
    where id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeee03'
  $$,
  '42501',
  null,
  'User A cannot modify id on their own event'
);

-- 9. User A cannot change created_at on their own event (blocked by trigger with 42501)
select throws_ok(
  $$
    update public.events
    set created_at = now() - interval '10 days'
    where id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeee03'
  $$,
  '42501',
  null,
  'User A cannot modify created_at on their own event'
);

-- 10. User B remains invisible to User A after failed host_id reassignment
select is(
  (select count(*)::int from public.users where id = '22222222-2222-4222-8222-222222222222'),
  0,
  'Cross-church User B remains invisible to User A after failed host_id update'
);

-- ---------------------------------------------------------------------------
-- 4. Cross-user UPDATE denial and legitimate public-host visibility as User B
-- ---------------------------------------------------------------------------
reset role;
select pg_temp.act_as('22222222-2222-4222-8222-222222222222');

-- 11. User B cannot update User A's event
with updated as (
  update public.events
  set title = 'Hijacked Title'
  where id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeee03'
  returning id
)
select is(
  (select count(*)::int from updated),
  0,
  'User B cannot update an event hosted by User A'
);

-- 12. User B can legitimately read User A because User A hosts a public event
select is(
  (select count(*)::int from public.users where id = '11111111-1111-4111-8111-111111111111'),
  1,
  'User B can read User A in public.users when User A legitimately hosts a public event'
);

-- ---------------------------------------------------------------------------
-- 5. Privileged service_role bypasses RLS and immutability trigger
-- ---------------------------------------------------------------------------
reset role;
set local role service_role;

-- 13. service_role can reassign host_id on an event
select lives_ok(
  $$
    update public.events
    set host_id = '22222222-2222-4222-8222-222222222222'
    where id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeee03'
  $$,
  'service_role bypasses the events immutability trigger'
);

reset role;

select * from finish();

rollback;
