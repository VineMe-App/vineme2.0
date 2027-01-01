-- Tests for 20270101170000_lock_church_and_service_after_onboarding.sql.
-- Church and service can be chosen while onboarding, and only the VineMe team
-- (service role / postgres) can change them afterwards.

begin;

select plan(15);

-- ---------------------------------------------------------------------------
-- Seeded personas (from supabase/seed.sql):
--   Grace Clarke : dd84ebbe-f67a-8d19-9880-d3edc043a632 (St Aidan's, Evening, onboarded)
--   Alex Admin   : fd301790-a3ec-8024-b4f5-782d83de2b65 (St Aidan's church_admin, Morning)
--   Pat Fresh    : 9168140c-373c-89e6-b2ea-9e02f65b16f0 (no church, still onboarding)
--   Referred     : a816f940-cab5-82e8-85c4-f468d0488ca7 (St Aidan's, Morning, still onboarding)
-- Churches: St Aidan's d14e2a38-eeea-8787-aa22-a7c684655f5f
--           Riverside  c75365aa-711d-871e-9711-d8afb7fc92b4
-- ---------------------------------------------------------------------------

select ok(
  not has_function_privilege('anon', 'public.guard_users_protected_columns()', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.guard_users_protected_columns()', 'EXECUTE'),
  'guard_users_protected_columns() cannot be called by clients'
);

-- 1. Onboarded member
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"dd84ebbe-f67a-8d19-9880-d3edc043a632","role":"authenticated"}', true);

select throws_ok(
  $$update public.users set church_id = 'c75365aa-711d-871e-9711-d8afb7fc92b4' where id = 'dd84ebbe-f67a-8d19-9880-d3edc043a632'$$,
  '42501', null, 'An onboarded member cannot change their church'
);
select throws_ok(
  $$update public.users set service_id = '0cd3eb4c-f915-8bcf-a727-5973231644b4' where id = 'dd84ebbe-f67a-8d19-9880-d3edc043a632'$$,
  '42501', null, 'An onboarded member cannot change their service'
);
select throws_ok(
  $$update public.users set church_id = null where id = 'dd84ebbe-f67a-8d19-9880-d3edc043a632'$$,
  '42501', null, 'An onboarded member cannot clear their church'
);
select throws_ok(
  $$update public.users set onboarding_complete = false where id = 'dd84ebbe-f67a-8d19-9880-d3edc043a632'$$,
  '42501', null, 'An onboarded member cannot go back to onboarding'
);
select lives_ok(
  $$update public.users set bio = 'Hello', marketing_opt_in = true where id = 'dd84ebbe-f67a-8d19-9880-d3edc043a632'$$,
  'An onboarded member can still edit their profile'
);
select lives_ok(
  $$insert into public.users (id, first_name, roles, church_id, service_id, onboarding_complete)
    values ('dd84ebbe-f67a-8d19-9880-d3edc043a632', 'Grace', array['user'], 'd14e2a38-eeea-8787-aa22-a7c684655f5f', '2f8b87cf-c4b7-88d2-9a3f-0a9297ccf06f', true)
    on conflict (id) do update set first_name = excluded.first_name, church_id = excluded.church_id,
      service_id = excluded.service_id, onboarding_complete = excluded.onboarding_complete$$,
  'Saving the same church and service again still works'
);

-- 2. Church admin
select set_config('request.jwt.claims', '{"sub":"fd301790-a3ec-8024-b4f5-782d83de2b65","role":"authenticated"}', true);

select throws_ok(
  $$update public.users set church_id = 'c75365aa-711d-871e-9711-d8afb7fc92b4' where id = 'fd301790-a3ec-8024-b4f5-782d83de2b65'$$,
  '42501', null, 'A church admin cannot change their own church'
);
select throws_ok(
  $$update public.users set church_id = 'c75365aa-711d-871e-9711-d8afb7fc92b4' where id = 'a816f940-cab5-82e8-85c4-f468d0488ca7'$$,
  '42501', null, 'A church admin cannot change someone else''s church'
);

-- 3. New person onboarding: the single upsert the app sends at the end
select set_config('request.jwt.claims', '{"sub":"9168140c-373c-89e6-b2ea-9e02f65b16f0","role":"authenticated"}', true);

select lives_ok(
  $$insert into public.users (id, first_name, roles, church_id, service_id, onboarding_complete)
    values ('9168140c-373c-89e6-b2ea-9e02f65b16f0', 'Pat', array['user'], 'd14e2a38-eeea-8787-aa22-a7c684655f5f', '2f8b87cf-c4b7-88d2-9a3f-0a9297ccf06f', true)
    on conflict (id) do update set first_name = excluded.first_name, church_id = excluded.church_id,
      service_id = excluded.service_id, onboarding_complete = excluded.onboarding_complete$$,
  'A new person can choose their church and finish onboarding'
);
select throws_ok(
  $$update public.users set church_id = 'c75365aa-711d-871e-9711-d8afb7fc92b4' where id = '9168140c-373c-89e6-b2ea-9e02f65b16f0'$$,
  '42501', null, 'Once they have finished, their church is fixed'
);

-- 4. Referred person: starts with the referrer's church, picks another
select set_config('request.jwt.claims', '{"sub":"a816f940-cab5-82e8-85c4-f468d0488ca7","role":"authenticated"}', true);

select lives_ok(
  $$update public.users set church_id = 'c75365aa-711d-871e-9711-d8afb7fc92b4',
      service_id = 'efed45b3-0774-8cae-a2b2-20bc5c7d65b6', onboarding_complete = true
    where id = 'a816f940-cab5-82e8-85c4-f468d0488ca7'$$,
  'A referred person can pick a different church while onboarding'
);

-- 5. A church admin who hasn't finished onboarding
reset role;
update public.users set roles = array['user', 'church_admin'], onboarding_complete = false
where id = 'dd84ebbe-f67a-8d19-9880-d3edc043a632';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"dd84ebbe-f67a-8d19-9880-d3edc043a632","role":"authenticated"}', true);
select throws_ok(
  $$update public.users set church_id = 'c75365aa-711d-871e-9711-d8afb7fc92b4' where id = 'dd84ebbe-f67a-8d19-9880-d3edc043a632'$$,
  '42501', null, 'A church admin cannot change church during onboarding either'
);

-- 6. The VineMe team can move someone
set local role service_role;
select lives_ok(
  $$update public.users set church_id = 'c75365aa-711d-871e-9711-d8afb7fc92b4',
      service_id = 'efed45b3-0774-8cae-a2b2-20bc5c7d65b6'
    where id = 'fd301790-a3ec-8024-b4f5-782d83de2b65'$$,
  'The service role can move someone to another church'
);
reset role;
select is(
  (select church_id from public.users where id = 'fd301790-a3ec-8024-b4f5-782d83de2b65'),
  'c75365aa-711d-871e-9711-d8afb7fc92b4'::uuid,
  'The move is saved'
);

select * from finish();
rollback;
