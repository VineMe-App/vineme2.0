-- Run unchanged against dev before applying Events and again after each
-- migration. These are the same legacy tables and joins used by older apps.
begin;
select plan(8);
alter table public.users disable trigger sync_churchsuite_contact_on_insert;
alter table public.users disable trigger sync_churchsuite_contact_on_church_set;

insert into public.churches (id, name, location) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1','Compatibility church','{}');
insert into auth.users (id,aud,role,email,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
  values ('11111111-1111-4111-8111-111111111111','authenticated','authenticated',
          'compat@example.test','{}','{}',now(),now());
insert into public.categories (id,name)
  values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','Legacy test');
set local role authenticated;
set local request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
set local request.jwt.claims = '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}';

select lives_ok($$
  insert into public.users(id, first_name, church_id, roles)
  values (auth.uid(),'Example','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1','{user}')
$$, 'A normal profile can still be created');
select lives_ok($$
  insert into public.users(id, first_name, roles) values (auth.uid(),'Updated','{user}')
  on conflict(id) do update set first_name=excluded.first_name, roles=excluded.roles
$$, 'Profile upsert can repeat roles');
select is((select first_name from public.users where id=auth.uid()),'Updated','Profile change is visible');
select lives_ok($$
  insert into public.events(id,title,description,church_id,host_id,category,start_date,location,is_public)
  values ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeee01','Legacy gathering','Fixture',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',auth.uid(),'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    now()+interval '1 day','{}',true)
$$,'Legacy host write still works independently of church listings');
select lives_ok($$
  insert into public.tickets(event_id,user_id,qr_code,status)
  values ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeee01',auth.uid(),'legacy-fixture','active')
$$, 'Legacy registration with a supplied code still works');
select is((select t.qr_code from public.tickets t join public.events e on t.event_id=e.id
  join public.categories c on e.category=c.id join public.churches ch on e.church_id=ch.id
  join public.users u on e.host_id=u.id where t.user_id=auth.uid() and t.status='active'
  and e.id='eeeeeeee-eeee-4eee-8eee-eeeeeeeeee01'),'legacy-fixture','Legacy ticket detail still resolves');
reset role;
update public.users set roles='{user,church_admin}' where id=auth.uid();
set local role authenticated;
select lives_ok($$
  update public.users set first_name='Admin',roles=roles where id=auth.uid()
$$,'Existing admins can update their profile without a new assignment');
select is((select first_name from public.users where id=auth.uid()),'Admin','Admin update persisted');
select * from finish();
rollback;
