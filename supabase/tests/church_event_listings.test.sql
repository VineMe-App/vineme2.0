begin;
select plan(28);

alter table public.users disable trigger sync_churchsuite_contact_on_insert;
alter table public.users disable trigger sync_churchsuite_contact_on_church_set;
insert into public.churches (id, name, location) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1','Test host','{"text":"A"}'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2','Other church','{"text":"B"}');
insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select id, 'authenticated','authenticated',id::text || '@example.test','{}','{}',now(),now()
from unnest(array[
 '11111111-1111-4111-8111-111111111111',
 '22222222-2222-4222-8222-222222222222',
 '33333333-3333-4333-8333-333333333333'
]::uuid[]) as id;
insert into public.users (id, church_id, first_name, roles) values
 ('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1','Host','{user,church_admin}'),
 ('22222222-2222-4222-8222-222222222222','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2','Other','{user,church_admin,superadmin}'),
 ('33333333-3333-4333-8333-333333333333','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1','Member','{user}');
alter table public.users enable trigger sync_churchsuite_contact_on_insert;
alter table public.users enable trigger sync_churchsuite_contact_on_church_set;

create function pg_temp.make_draft(host uuid default 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', seats integer default 30)
returns void language sql as $$
 insert into public.church_event_listings (church_id, title, venue, starts_at, capacity)
 values (host,'Lunch','Hall',now() + interval '1 day',seats);
$$;

set local role authenticated;
set local request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
select lives_ok('select pg_temp.make_draft()', 'Host admin saves a draft');
select ok((select audience = 'church' and not is_published from public.church_event_listings), 'Private by default');
select throws_ok('select pg_temp.make_draft(seats => 0)', '23514', null, 'Capacity must be positive');
select throws_ok($$select pg_temp.make_draft('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2')$$,
  '42501',null,'Cannot create for another church');
select throws_ok($$update public.church_event_listings set church_id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2'$$,
  '42501',null,'Cannot change host');
select throws_ok($$insert into public.church_event_listings (is_published) values (true)$$,
  '42501',null,'Cannot skip the draft stage');
insert into public.church_event_listings (church_id,title,venue,starts_at,capacity,audience)
 values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1','Coffee','Hall',now() + interval '2 days',50,'public');
do $$
begin
 perform set_config('test.private', (select id::text from public.church_event_listings where audience='church'), true);
 perform set_config('test.public', (select id::text from public.church_event_listings where audience='public'), true);
end;
$$;
select is_empty($$select * from public.get_event_invitation(current_setting('test.public')::uuid)$$,'Draft has no invitation even for host');
select lives_ok($$update public.church_event_listings set capacity=20$$,'Admin can correct drafts');
select is_empty('update public.church_event_listings set is_published=true where revision=1 returning id','Stale review cannot publish');
select lives_ok('update public.church_event_listings set is_published=true', 'Admin can publish');

select ok((select bool_and(last_published_by=auth.uid() and last_published_at is not null) from public.church_event_listings),'Database records publisher');
select throws_ok($$update public.church_event_listings set audience='public' where audience='church'$$,'23514',null,'Cannot widen audience while live');

set local role anon;
set local request.jwt.claim.sub = '';
select throws_ok('select * from public.church_event_listings','42501',null,'Guest cannot read raw listings');
select throws_ok('select pg_temp.make_draft()', '42501',null,'Guest cannot create');
select is_empty($$select * from public.get_event_invitation(current_setting('test.private')::uuid)$$,'Guest cannot open a church invitation');
select is((select host_name from public.get_event_invitation(current_setting('test.public')::uuid)),'Test host','Guest can see public host');

set local role authenticated;
set local request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';
select is_empty('select * from public.church_event_listings', 'Other admin has a separate dashboard');
select is_empty($$select * from public.get_event_invitation(current_setting('test.private')::uuid)$$,'Other admin cannot open a private link');
select is_empty('update public.church_event_listings set is_published=false returning id','Other admin cannot unpublish');

select throws_ok($$update public.event_publisher_churches set church_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'$$,
  '42501',null,'Cannot transfer a publishing grant');
reset role;
update public.users set church_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'
 where id='22222222-2222-4222-8222-222222222222';
set local role authenticated;
select throws_ok('select pg_temp.make_draft()', '42501',null,'A profile church change does not confer publishing rights');
select is_empty('select * from public.church_event_listings','Changed profile cannot see another admin dashboard');

set local request.jwt.claim.sub = '33333333-3333-4333-8333-333333333333';
select is((select title from public.get_event_invitation(current_setting('test.private')::uuid)),'Lunch','Member can see published church invitation');
-- Neither group duties nor volunteering grants a church_admin role.
select throws_ok('select pg_temp.make_draft()', '42501',null,'Non-admin cannot create');
select is_empty('update public.church_event_listings set is_published=false returning id','Member cannot unpublish');

set local request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
update public.church_event_listings set is_published=false;
reset role;
update public.users set roles='{user}' where id='11111111-1111-4111-8111-111111111111';
set local role authenticated;
select throws_ok('select pg_temp.make_draft()', '42501',null,'Revoked admin cannot create with old session');
set local role anon;
set local request.jwt.claim.sub = '';
select is_empty($$select * from public.get_event_invitation(current_setting('test.public')::uuid)$$,'Old link stops working on unpublish');
reset role;
update public.users set roles='{user,church_admin}' where id='11111111-1111-4111-8111-111111111111';
set local role authenticated;
set local request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
select lives_ok('select pg_temp.make_draft()', 'Regranting the role restores publishing access');
select * from finish();
rollback;
