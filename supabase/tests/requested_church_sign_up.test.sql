begin;
select plan(5);

select is(
  (select visible from public.churches where id = 'c7796e35-ebf2-460a-a2a3-9e1c053b4561'),
  false, 'the placeholder church exists and is hidden');
select is(
  (select church_id from public.services where id = '49189600-7dd7-42bf-af05-4f12f2458493'),
  'c7796e35-ebf2-460a-a2a3-9e1c053b4561'::uuid, 'the placeholder service belongs to it');

insert into auth.users (id, email)
values ('00000000-0000-4000-8000-00000000a001', 'requester@example.com');

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-00000000a001","role":"authenticated"}', true);

-- The same writes the app makes: the church step, then the last step.
select lives_ok($$
  insert into public.users (id, first_name, last_name, roles, church_id, service_id, newcomer)
  values ('00000000-0000-4000-8000-00000000a001', 'Robin', 'Requester', array['user'],
    'c7796e35-ebf2-460a-a2a3-9e1c053b4561', '49189600-7dd7-42bf-af05-4f12f2458493', false)
  on conflict (id) do update set roles = excluded.roles, church_id = excluded.church_id,
    service_id = excluded.service_id, newcomer = excluded.newcomer
$$, 'someone who requests a church can save their profile');
select lives_ok($$
  insert into public.users (id, first_name, last_name, roles, church_id, service_id, onboarding_complete)
  values ('00000000-0000-4000-8000-00000000a001', 'Robin', 'Requester', array['user'],
    'c7796e35-ebf2-460a-a2a3-9e1c053b4561', '49189600-7dd7-42bf-af05-4f12f2458493', true)
  on conflict (id) do update set roles = excluded.roles, church_id = excluded.church_id,
    service_id = excluded.service_id, onboarding_complete = excluded.onboarding_complete
$$, 'and finish onboarding');

reset role;
select is(
  (select roles from public.users where id = '00000000-0000-4000-8000-00000000a001'),
  array['user']::text[], 'they are a normal user');

select * from finish();
rollback;
