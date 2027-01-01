-- Church admins acting on join requests from the Clergy Dashboard (#419, #383,
-- #415): each change saves with its history note, only for their own church,
-- and clergy notes are only written by admins and only read by the right people.
--
-- Runs via `supabase test db` (pgTAP).

begin;

select plan(50);

-- ---------------------------------------------------------------------------
-- Fixtures: church A (service A) and church B (service B).
--   admin_a    church admin of A, leads 'Gamma' but not 'Alpha'
--   admin_b    church admin of B
--   lead       leads 'Alpha'
--   other      leads 'Gamma' too, not 'Alpha'
--   mia        the person asking to join 'Alpha'
--   ned        an active member of 'Alpha'
-- Requests: r1 mia -> Alpha, r2 mia -> Gamma, r3 ned2 -> Alpha (Spoken to, old)
-- ---------------------------------------------------------------------------
do $$
declare
  v_church_a uuid := 'd1000000-0000-4000-8000-00000000000a';
  v_church_b uuid := 'd1000000-0000-4000-8000-00000000000b';
  v_service_a uuid := 'd2000000-0000-4000-8000-00000000000a';
  v_service_b uuid := 'd2000000-0000-4000-8000-00000000000b';
  v_admin_a uuid := 'd3000000-0000-4000-8000-000000000001';
  v_admin_b uuid := 'd3000000-0000-4000-8000-000000000002';
  v_lead uuid := 'd3000000-0000-4000-8000-000000000003';
  v_other uuid := 'd3000000-0000-4000-8000-000000000004';
  v_mia uuid := 'd3000000-0000-4000-8000-000000000005';
  v_ned uuid := 'd3000000-0000-4000-8000-000000000006';
  v_old uuid := 'd3000000-0000-4000-8000-000000000007';
  v_alpha uuid := 'd6000000-0000-4000-8000-000000000001';
  v_gamma uuid := 'd6000000-0000-4000-8000-000000000002';
begin
  alter table public.users disable trigger sync_churchsuite_contact_on_insert;
  alter table public.users disable trigger sync_churchsuite_contact_on_church_set;
  alter table public.groups disable trigger trg_set_group_service_id;
  alter table public.groups disable trigger trg_groups_creator_leader;

  insert into public.churches (id, name, location) values
    (v_church_a, 'Actions Church A', '{"text": "1 Example St"}'::jsonb),
    (v_church_b, 'Actions Church B', '{"text": "2 Example Rd"}'::jsonb);
  insert into public.services (id, church_id, name, day_of_week, start_time, location) values
    (v_service_a, v_church_a, 'Service A', 'Sunday', '10:00', '{"text": "1 Example St"}'::jsonb),
    (v_service_b, v_church_b, 'Service B', 'Sunday', '11:00', '{"text": "2 Example Rd"}'::jsonb);

  insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  select id, 'authenticated', 'authenticated', 'actions-' || right(id::text, 1) || '@example.test', '{}', '{}', now(), now()
  from unnest(array[v_admin_a, v_admin_b, v_lead, v_other, v_mia, v_ned, v_old]) as id;

  insert into public.users (id, first_name, last_name, church_id, service_id, roles) values
    (v_admin_a, 'Ada', 'Admin', v_church_a, v_service_a, array['user', 'church_admin']::text[]),
    (v_admin_b, 'Ben', 'Admin', v_church_b, v_service_b, array['user', 'church_admin']::text[]),
    (v_lead, 'Lena', 'Leader', v_church_a, v_service_a, array['user']::text[]),
    (v_other, 'Otto', 'Other', v_church_a, v_service_a, array['user']::text[]),
    (v_mia, 'Mia', 'Member', v_church_a, v_service_a, array['user']::text[]),
    (v_ned, 'Ned', 'Neighbour', v_church_a, v_service_a, array['user']::text[]),
    (v_old, 'Olive', 'Older', v_church_a, v_service_a, array['user']::text[]);

  insert into public.church_admins (user_id, church_id, service_id) values
    (v_admin_a, v_church_a, v_service_a),
    (v_admin_b, v_church_b, v_service_b);

  insert into public.groups (id, title, description, meeting_day, meeting_time, location, service_id, church_id, status, created_by) values
    (v_alpha, 'Alpha', 'A group', 'Tuesday', '19:00', '{"address": "Example"}'::jsonb, v_service_a, v_church_a, 'approved', v_lead),
    (v_gamma, 'Gamma', 'A group', 'Tuesday', '19:00', '{"address": "Example"}'::jsonb, v_service_a, v_church_a, 'approved', v_other);

  insert into public.group_memberships (id, group_id, user_id, role, status, journey_status, created_at) values
    ('d7000000-0000-4000-8000-0000000000a1', v_alpha, v_lead, 'leader', 'active', 3, now() - interval '90 days'),
    ('d7000000-0000-4000-8000-0000000000a2', v_alpha, v_ned, 'member', 'active', 3, now() - interval '90 days'),
    ('d7000000-0000-4000-8000-0000000000a3', v_gamma, v_other, 'leader', 'active', 3, now() - interval '90 days'),
    ('d7000000-0000-4000-8000-0000000000a4', v_gamma, v_admin_a, 'leader', 'active', 3, now() - interval '90 days'),
    ('d7000000-0000-4000-8000-000000000001', v_alpha, v_mia, 'member', 'pending', null, now() - interval '9 days'),
    ('d7000000-0000-4000-8000-000000000002', v_gamma, v_mia, 'member', 'pending', null, now() - interval '9 days'),
    ('d7000000-0000-4000-8000-000000000003', v_alpha, v_old, 'member', 'pending', 2, now() - interval '40 days');
  delete from public.notifications;
end $$;

create or replace function pg_temp.act_as(p_user uuid) returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  set local role authenticated;
end $$;

-- ---------------------------------------------------------------------------
-- Who can call what
-- ---------------------------------------------------------------------------
select ok(not has_function_privilege('anon', 'public.set_join_request_stage(uuid, integer, integer, text)', 'execute'), 'anon cannot move a stage');
select ok(not has_function_privilege('anon', 'public.add_join_request_to_group(uuid, text)', 'execute'), 'anon cannot add to a group');
select ok(not has_function_privilege('anon', 'public.archive_join_request(uuid, text, text)', 'execute'), 'anon cannot archive');
select ok(not has_function_privilege('anon', 'public.add_clergy_note(uuid, text, boolean)', 'execute'), 'anon cannot add a clergy note');
select ok(not has_function_privilege('authenticated', 'public.fn_insert_clergy_note(public.group_memberships, text, boolean)', 'execute'), 'The note helper is not callable from a client');
select ok(not has_function_privilege('authenticated', 'public.fn_lock_join_request_for_admin(uuid)', 'execute'), 'The lock helper is not callable from a client');

-- An admin of another church
select pg_temp.act_as('d3000000-0000-4000-8000-000000000002');
select throws_ok($$select public.set_join_request_stage('d7000000-0000-4000-8000-000000000001', 0, 1)$$, '42501', null, 'Another church''s admin cannot move a stage');
select throws_ok($$select public.add_join_request_to_group('d7000000-0000-4000-8000-000000000003')$$, '42501', null, 'Another church''s admin cannot add to a group');
select throws_ok($$select public.archive_join_request('d7000000-0000-4000-8000-000000000001', 'Not contactable')$$, '42501', null, 'Another church''s admin cannot archive');
select throws_ok($$select public.add_clergy_note('d7000000-0000-4000-8000-000000000001', 'Hello')$$, '42501', null, 'Another church''s admin cannot add a note');
select throws_ok($$select public.add_clergy_note('d7000000-0000-4000-8000-00000000dead', 'Hello')$$, '42501', 'You can only update requests to groups in your own church', 'A request that does not exist gives the same error');

-- The group's leader uses the app, not these functions
reset role;
select pg_temp.act_as('d3000000-0000-4000-8000-000000000003');
select throws_ok($$select public.add_clergy_note('d7000000-0000-4000-8000-000000000001', 'Hello')$$, '42501', null, 'A leader cannot add a clergy note through the function');
select throws_ok($$insert into public.group_membership_notes (membership_id, group_id, user_id, created_by_user_id, note_type, note_text, acted_as)
  values ('d7000000-0000-4000-8000-000000000001', 'd6000000-0000-4000-8000-000000000001', 'd3000000-0000-4000-8000-000000000005', 'd3000000-0000-4000-8000-000000000003', 'clergy_note', 'Pretend clergy', 'admin')$$,
  '42501', null, 'A leader cannot insert a clergy note directly');
select lives_ok($$insert into public.group_membership_notes (membership_id, group_id, user_id, created_by_user_id, note_type, note_text, acted_as)
  values ('d7000000-0000-4000-8000-000000000001', 'd6000000-0000-4000-8000-000000000001', 'd3000000-0000-4000-8000-000000000005', 'd3000000-0000-4000-8000-000000000003', 'manual', 'Leader note', 'admin')$$,
  'A leader can still add their own note');
select is((select acted_as from public.group_membership_notes where note_text = 'Leader note'), 'leader', 'It is recorded as written by a leader, whatever the client says');
select throws_ok($$insert into public.group_membership_notes (membership_id, group_id, user_id, created_by_user_id, note_type, note_text, spoken_to)
  values ('d7000000-0000-4000-8000-000000000001', 'd6000000-0000-4000-8000-000000000001', 'd3000000-0000-4000-8000-000000000005', 'd3000000-0000-4000-8000-000000000003', 'manual', 'Ticked', true)$$,
  '23514', null, 'Only clergy notes can carry the spoken-to tick');

-- A member logging that they left is neither
reset role;
select pg_temp.act_as('d3000000-0000-4000-8000-000000000006');
select lives_ok($$insert into public.group_membership_notes (membership_id, group_id, user_id, created_by_user_id, note_type)
  values ('d7000000-0000-4000-8000-0000000000a2', 'd6000000-0000-4000-8000-000000000001', 'd3000000-0000-4000-8000-000000000006', 'd3000000-0000-4000-8000-000000000006', 'member_left')$$,
  'A member can still log that they left');

-- ---------------------------------------------------------------------------
-- Stages
-- ---------------------------------------------------------------------------
reset role;
select is((select acted_as from public.group_membership_notes where note_type = 'member_left' and user_id = 'd3000000-0000-4000-8000-000000000006'), null, 'A member''s leave note has no role');
select pg_temp.act_as('d3000000-0000-4000-8000-000000000001');

select lives_ok($$select public.set_join_request_stage('d7000000-0000-4000-8000-000000000001', 0, 1, '  Rang them  ')$$, 'The church''s admin can move a stage');
select is((select journey_status::int from public.group_memberships where id = 'd7000000-0000-4000-8000-000000000001'), 1, 'The stage is saved');
select results_eq(
  $$select note_type::text, previous_journey_status, new_journey_status, note_text, acted_as, created_by_user_id, spoken_to
    from public.group_membership_notes where membership_id = 'd7000000-0000-4000-8000-000000000001' and note_type <> 'manual' order by created_at$$,
  $$values
    ('journey_status_change', null::integer, 1, 'Reached out', 'admin', 'd3000000-0000-4000-8000-000000000001'::uuid, false),
    ('clergy_note', null, null, 'Rang them', 'admin', 'd3000000-0000-4000-8000-000000000001', false)$$,
  'The change and the optional note are both in the history, in order, as an admin');
select throws_ok($$select public.set_join_request_stage('d7000000-0000-4000-8000-000000000001', 0, 2)$$, 'PT409', null, 'A change made since the admin loaded the page is not overwritten');
select throws_ok($$select public.set_join_request_stage('d7000000-0000-4000-8000-000000000001', 1, 4)$$, '22023', null, 'There is no stage 4');
select lives_ok($$select public.set_join_request_stage('d7000000-0000-4000-8000-000000000001', 1, 0)$$, 'A stage can be taken back');
select is((select journey_status::int from public.group_memberships where id = 'd7000000-0000-4000-8000-000000000001'), null, 'Not contacted is saved as empty, as the app does');
select is((select note_text from public.group_membership_notes where membership_id = 'd7000000-0000-4000-8000-000000000001' and note_type = 'journey_status_change' order by created_at desc limit 1), 'Reset to not contacted', 'Taking a stage back uses the app''s wording');

select lives_ok($$select public.set_join_request_stage('d7000000-0000-4000-8000-000000000002', 0, 3)$$, 'An admin can move a request to a group they lead');
select is((select acted_as from public.group_membership_notes where membership_id = 'd7000000-0000-4000-8000-000000000002'), 'leader', 'For their own group it is recorded as the leader');

-- ---------------------------------------------------------------------------
-- Clergy notes and the follow-up clock. r3 has been at Spoken to for 40 days.
-- ---------------------------------------------------------------------------
select is((select follow_up from public.dashboard_requests where request_id = 'd7000000-0000-4000-8000-000000000003'), 'needs_attention', 'An old request needs attention');
select lives_ok($$select public.add_clergy_note('d7000000-0000-4000-8000-000000000003', 'Left a voicemail')$$, 'An admin can add a clergy note');
select is((select follow_up from public.dashboard_requests where request_id = 'd7000000-0000-4000-8000-000000000003'), 'needs_attention', 'A note without the tick does not reset the clock');
select throws_ok($$select public.add_clergy_note('d7000000-0000-4000-8000-000000000003', '   ')$$, '22023', null, 'An empty note is refused');
select throws_ok(format($$select public.add_clergy_note('d7000000-0000-4000-8000-000000000003', %L)$$, repeat('a', 501)), '22023', null, 'A note over 500 characters is refused');
select lives_ok($$select public.add_clergy_note('d7000000-0000-4000-8000-000000000003', '', true)$$, 'The tick can be saved with no text');
select is((select follow_up from public.dashboard_requests where request_id = 'd7000000-0000-4000-8000-000000000003'), 'on_track', 'The tick resets the clock');
select is((select stage::int from public.dashboard_requests where request_id = 'd7000000-0000-4000-8000-000000000003'), 2, 'The tick does not change the stage');
select lives_ok($$select public.add_clergy_note('d7000000-0000-4000-8000-000000000001', 'Chatted on Sunday', true)$$, 'The tick can be used at Not contacted');
select is((select follow_up from public.dashboard_requests where request_id = 'd7000000-0000-4000-8000-000000000001'), 'needs_attention', 'A Not contacted request stays on its first-contact clock');

-- Who can read them
reset role;
select pg_temp.act_as('d3000000-0000-4000-8000-000000000003');
select is((select count(*)::int from public.group_membership_notes where note_type = 'clergy_note' and group_id = 'd6000000-0000-4000-8000-000000000001'), 4, 'The group''s leader can read clergy notes');
reset role;
select pg_temp.act_as('d3000000-0000-4000-8000-000000000004');
select is((select count(*)::int from public.group_membership_notes where note_type = 'clergy_note'), 0, 'A leader of another group cannot');
reset role;
select pg_temp.act_as('d3000000-0000-4000-8000-000000000006');
select is((select count(*)::int from public.group_membership_notes where note_type = 'clergy_note'), 0, 'A member of the group cannot');
reset role;
select pg_temp.act_as('d3000000-0000-4000-8000-000000000005');
select is((select count(*)::int from public.group_membership_notes where note_type = 'clergy_note'), 0, 'The person the note is about cannot');
reset role;
select pg_temp.act_as('d3000000-0000-4000-8000-000000000002');
select is((select count(*)::int from public.group_membership_notes where note_type = 'clergy_note'), 0, 'An admin of another church cannot');
reset role;
select is((select count(*)::int from public.notifications), 0, 'Notes and stage changes notify nobody');

-- ---------------------------------------------------------------------------
-- Add to group and Archive
-- ---------------------------------------------------------------------------
select pg_temp.act_as('d3000000-0000-4000-8000-000000000001');
select throws_ok($$select public.add_join_request_to_group('d7000000-0000-4000-8000-000000000003')$$, 'PT409', null, 'Nobody is added before they have attended');
select lives_ok($$
  select public.set_join_request_stage('d7000000-0000-4000-8000-000000000003', 2, 3);
  select public.add_join_request_to_group('d7000000-0000-4000-8000-000000000003', 'Welcome')$$, 'An admin can add someone who has attended');
select lives_ok($$select public.archive_join_request('d7000000-0000-4000-8000-000000000001', 'Not contactable')$$, 'An admin can archive a request');
select throws_ok($$select public.archive_join_request('d7000000-0000-4000-8000-000000000001', 'Not contactable')$$, 'PT409', null, 'A request can only be archived once');

reset role;
select results_eq(
  $$select m.status::text, m.joined_at is not null, n.note_type::text, n.previous_status::text, n.new_status::text, n.reason, n.acted_as
    from public.group_memberships m
    join public.group_membership_notes n on n.membership_id = m.id and n.new_status is not null
    where m.id in ('d7000000-0000-4000-8000-000000000001', 'd7000000-0000-4000-8000-000000000003') order by m.id$$,
  $$values
    ('archived', false, 'request_archived', 'pending', 'archived', 'Not contactable', 'admin'),
    ('active', true, 'request_approved', 'pending', 'active', null, 'admin')$$,
  'Both are saved with the history rows the app writes');
select results_eq(
  $$select type::text, body from public.notifications
    where user_id in ('d3000000-0000-4000-8000-000000000005', 'd3000000-0000-4000-8000-000000000007') order by type$$,
  $$values
    ('join_request_approved', 'Ada Admin approved your request to join "Alpha"'),
    ('join_request_denied', 'Ada Admin declined your request to join "Alpha"')$$,
  'People get the same messages as today');

select * from finish();
rollback;
