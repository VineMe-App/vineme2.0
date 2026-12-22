begin;
select plan(23);
alter table public.users disable trigger sync_churchsuite_contact_on_insert;
alter table public.users disable trigger sync_churchsuite_contact_on_church_set;
insert into public.churches (id,name,location) values
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1','Test host','{}'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2','Other church','{}');
insert into auth.users (id,aud,role,email,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
select id,'authenticated','authenticated',id::text || '@example.test','{}','{}',now(),now()
from unnest(array[
 '11111111-1111-4111-8111-111111111111',
 '22222222-2222-4222-8222-222222222222',
 '33333333-3333-4333-8333-333333333333'
]::uuid[]) as id;
insert into public.users (id,church_id,first_name,roles) values
 ('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1','Admin','{user,church_admin}'),
 ('22222222-2222-4222-8222-222222222222','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2','Other','{user}'),
 ('33333333-3333-4333-8333-333333333333','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1','Buyer','{user}');
insert into public.church_event_listings
 (id,church_id,title,venue,starts_at,capacity,is_published,audience)
select ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee'||n)::uuid,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
 'Event '||n,'Hall',now() + case when n=4 then interval '-1 hour' else interval '1 day' end,
 3,n<>3,case when n=2 then 'public' else 'church' end
from generate_series(1,4) n;

create function pg_temp.book(n integer, quantity integer) returns uuid[]
language sql as $$
 select public.reserve_free_church_event(auth.uid(),('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee'||n)::uuid,quantity)
$$;
set local role anon;
select throws_ok('select * from public.my_church_event_calendar(null)','42501',null,'No anonymous calendar');
select throws_ok('select pg_temp.book(1,1)','42501',null,'Guests cannot use account booking');

set local role authenticated;
set local request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';
select is_empty('select * from public.my_church_event_calendar(auth.uid())','Other church calendar is separate');
select throws_ok('select pg_temp.book(1,1)','P0002',null,'Other church cannot book a private listing');
select lives_ok('select pg_temp.book(2,1)','Account from another church can use a public invitation');
select is((select cardinality(ticket_codes) from public.my_church_event_calendar(auth.uid())),1,'Own public ticket remains retrievable');

set local request.jwt.claim.sub = '33333333-3333-4333-8333-333333333333';
select is((select count(*)::int from public.my_church_event_calendar(auth.uid())),2,'Member sees only upcoming published events');
select is((select cardinality(ticket_codes) from public.my_church_event_calendar(auth.uid()) where title='Event 2'),0,'Other buyer codes are private');
select throws_ok('select * from event_booking.admissions','42501',null,'No direct ticket reads');
select throws_ok('insert into event_booking.orders default values','42501',null,'No direct order writes');
select throws_ok($$select public.reserve_free_church_event('22222222-2222-4222-8222-222222222222',
 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1',1)$$,'42501',null,'Wrong account rejected');
select throws_ok('select pg_temp.book(3,1)','P0002',null,'Draft unavailable');
select throws_ok('select pg_temp.book(4,1)','P0002',null,'Started event unavailable');
select throws_ok('select pg_temp.book(1,0)','22023',null,'Reject zero');
select throws_ok('select pg_temp.book(1,5)','22023',null,'Enforce purchase limit');
select is((select count(distinct code)::int from unnest(pg_temp.book(1,2)) code),2,'Two distinct server-issued codes');
select is(pg_temp.book(1,2),(select ticket_codes from public.my_church_event_calendar(auth.uid()) where title='Event 1'),'Retry returns original codes');
select throws_ok('select pg_temp.book(1,1)','23505',null,'A second quantity cannot duplicate an order');

set local request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
select throws_ok('select pg_temp.book(1,2)','P0001',null,'No partial bookings');
select is((select remaining from public.my_church_event_calendar(auth.uid()) where title='Event 1'),1,'Failed order left one place');
select is((select cardinality(ticket_codes) from public.my_church_event_calendar(auth.uid()) where title='Event 1'),0,'Admin cannot read other buyers’ tickets');
update public.church_event_listings set is_published=false where title='Event 1';
select throws_ok($$update public.church_event_listings set capacity=1 where title='Event 1'$$,'23514',null,'Cannot reduce below issued places');
set local request.jwt.claim.sub = '33333333-3333-4333-8333-333333333333';
select is_empty($$select * from public.my_church_event_calendar(auth.uid()) where title='Event 1'$$,'Withdrawn tickets disappear');
select * from finish();
rollback;
