-- Let church admins act on join requests from the Clergy Dashboard (#419, #383, #415).
--
-- What changes:
--   1. group_membership_notes gets a 'clergy_note' type, a spoken_to flag (the
--      "I've spoken to them" tick) and acted_as: whether the author was acting as
--      a leader of the group or as a church admin. Empty for rows written before
--      this, and when a member logs that they left.
--   2. One function per action, each saving the change and its history note
--      together: set_join_request_stage, add_join_request_to_group,
--      archive_join_request and add_clergy_note. They write the same rows the
--      app writes, so people get the same notifications as today.
--   3. dashboard_requests counts a clergy note with the tick as a last action.
--
-- Who can do what: every function checks is_church_admin_for_group, so an admin
-- can only touch requests to groups in their own church. App users still can't
-- write clergy notes, and can't claim to have acted as an admin. Who can read
-- notes doesn't change: the group's active leaders, and church admins of the
-- group's service.
--
-- Tested by supabase/tests/follow_up_actions.test.sql.
--
-- allow-breaking-migration: The new insert policy only blocks the new clergy_note type, which no released app writes; every note the app writes today still saves.

begin;

-- ---------------------------------------------------------------------------
-- 1. group_membership_notes
-- ---------------------------------------------------------------------------
alter table public.group_membership_notes
  add column if not exists spoken_to boolean not null default false,
  add column if not exists acted_as text;

comment on column public.group_membership_notes.spoken_to is
  'Clergy ticked "I''ve spoken to them". Resets the follow-up clock. Only on clergy_note.';
comment on column public.group_membership_notes.acted_as is
  'leader: the author led this group when they wrote it. admin: they acted as a church admin. Null: not recorded, or the member''s own leave note.';

alter table public.group_membership_notes
  drop constraint if exists group_membership_notes_note_type_check;
alter table public.group_membership_notes
  add constraint group_membership_notes_note_type_check check (
    note_type in (
      'manual', 'request_approved', 'request_archived', 'member_left',
      'journey_status_change', 'role_change', 'clergy_note'
    )
  );

alter table public.group_membership_notes
  add constraint group_membership_notes_acted_as_check
    check (acted_as in ('leader', 'admin')),
  add constraint group_membership_notes_spoken_to_check
    check (not spoken_to or note_type = 'clergy_note'),
  add constraint group_membership_notes_clergy_note_check
    check (note_type <> 'clergy_note' or (note_text is not null and acted_as is not distinct from 'admin'));

-- Restrictive, so it holds whatever other insert policies allow.
create policy "Clergy notes are only written by add_clergy_note"
  on public.group_membership_notes
  as restrictive
  for insert
  to anon, authenticated
  with check (note_type <> 'clergy_note');

-- The app inserts its own notes and doesn't send acted_as, so work it out here.
-- Never trust a value from the client.
create or replace function public.set_group_membership_note_acted_as()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  -- The functions below run as the owner and set acted_as themselves.
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;

  new.acted_as := case
    when exists (
      select 1
      from public.group_memberships gm
      where gm.group_id = new.group_id
        and gm.user_id = auth.uid()
        and gm.role in ('leader', 'admin')
        and gm.status = 'active'
    ) then 'leader'
  end;
  return new;
end;
$$;

alter function public.set_group_membership_note_acted_as() owner to postgres;
revoke all on function public.set_group_membership_note_acted_as() from public, anon, authenticated;

create trigger trg_group_membership_notes_acted_as
  before insert on public.group_membership_notes
  for each row execute function public.set_group_membership_note_acted_as();

-- ---------------------------------------------------------------------------
-- 2. Helpers. Only the functions below call these.
-- ---------------------------------------------------------------------------

-- Locks a pending request for a church admin of its group, or raises. The same
-- error covers "no such request" and "not your church", so it gives nothing away.
create or replace function public.fn_lock_join_request_for_admin(p_request_id uuid)
returns public.group_memberships
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request public.group_memberships;
begin
  select * into v_request
  from public.group_memberships
  where id = p_request_id
  for update;

  if not found
    or auth.uid() is null
    or not public.is_church_admin_for_group(v_request.group_id, auth.uid())
  then
    raise exception 'You can only update requests to groups in your own church'
      using errcode = '42501';
  end if;

  if v_request.status is distinct from 'pending' then
    raise exception 'This request is no longer pending'
      using errcode = 'PT409';
  end if;

  return v_request;
end;
$$;

-- Whether the signed-in admin also leads this group.
create or replace function public.fn_acted_as_for_group(p_group_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case when exists (
    select 1
    from public.group_memberships gm
    where gm.group_id = p_group_id
      and gm.user_id = auth.uid()
      and gm.role in ('leader', 'admin')
      and gm.status = 'active'
  ) then 'leader' else 'admin' end;
$$;

-- Saves a clergy note, if there is one. clock_timestamp() keeps notes saved
-- together in the order they were written.
create or replace function public.fn_insert_clergy_note(
  p_request public.group_memberships,
  p_note text,
  p_spoken_to boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_note text := nullif(btrim(p_note), '');
begin
  if length(v_note) > 500 then
    raise exception 'Notes can be up to 500 characters' using errcode = '22023';
  end if;
  if v_note is null then
    if not coalesce(p_spoken_to, false) then
      return;
    end if;
    -- The app shows a note's text, so a tick on its own needs some.
    v_note := 'Spoke to them';
  end if;

  insert into public.group_membership_notes (
    membership_id, group_id, user_id, created_by_user_id,
    note_type, note_text, spoken_to, acted_as, created_at
  ) values (
    p_request.id, p_request.group_id, p_request.user_id, auth.uid(),
    'clergy_note', v_note, coalesce(p_spoken_to, false), 'admin', clock_timestamp()
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. One function per action
-- ---------------------------------------------------------------------------

-- Moves a request to a stage: 0 Not contacted, 1 Reached out, 2 Spoken to,
-- 3 Attended. p_from_stage is the stage the admin was looking at, so they can't
-- overwrite a change a leader made in the meantime.
create or replace function public.set_join_request_stage(
  p_request_id uuid,
  p_from_stage integer,
  p_to_stage integer,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request public.group_memberships;
  v_from integer;
begin
  if p_to_stage is null or p_to_stage not between 0 and 3 then
    raise exception 'Unknown stage' using errcode = '22023';
  end if;

  v_request := public.fn_lock_join_request_for_admin(p_request_id);
  v_from := coalesce(v_request.journey_status, 0);

  if v_from is distinct from p_from_stage then
    raise exception 'Someone else has moved this request' using errcode = 'PT409';
  end if;
  if v_from = p_to_stage then
    raise exception 'This request is already at that stage' using errcode = '22023';
  end if;

  update public.group_memberships
  set journey_status = nullif(p_to_stage, 0)
  where id = v_request.id;

  -- The same wording as getJourneyStatusNoteText in the app's joinRequests.ts.
  insert into public.group_membership_notes (
    membership_id, group_id, user_id, created_by_user_id, note_type,
    previous_journey_status, new_journey_status, note_text, acted_as, created_at
  ) values (
    v_request.id, v_request.group_id, v_request.user_id, auth.uid(), 'journey_status_change',
    v_request.journey_status, nullif(p_to_stage, 0),
    case
      when p_to_stage = 0 then 'Reset to not contacted'
      when p_to_stage > v_from then (array['Reached out', 'Spoken to', 'Attended Group'])[p_to_stage]
      else (array['Reset to reached out', 'Reset to spoken to'])[p_to_stage]
    end,
    public.fn_acted_as_for_group(v_request.group_id), clock_timestamp()
  );

  perform public.fn_insert_clergy_note(v_request, p_note, false);
end;
$$;

-- Adds someone who has attended to the group.
create or replace function public.add_join_request_to_group(
  p_request_id uuid,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request public.group_memberships;
begin
  v_request := public.fn_lock_join_request_for_admin(p_request_id);

  if v_request.journey_status is distinct from 3 then
    raise exception 'They need to have attended before they can be added'
      using errcode = 'PT409';
  end if;

  update public.group_memberships
  set status = 'active',
      joined_at = now()
  where id = v_request.id;

  insert into public.group_membership_notes (
    membership_id, group_id, user_id, created_by_user_id, note_type,
    previous_status, new_status, acted_as, created_at
  ) values (
    v_request.id, v_request.group_id, v_request.user_id, auth.uid(), 'request_approved',
    'pending', 'active', public.fn_acted_as_for_group(v_request.group_id), clock_timestamp()
  );

  perform public.fn_insert_clergy_note(v_request, p_note, false);
end;
$$;

-- Archives a request with a reason.
create or replace function public.archive_join_request(
  p_request_id uuid,
  p_reason text,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request public.group_memberships;
  v_reason text := nullif(btrim(p_reason), '');
begin
  if v_reason is null or length(v_reason) > 100 then
    raise exception 'Pick a reason for archiving' using errcode = '22023';
  end if;

  v_request := public.fn_lock_join_request_for_admin(p_request_id);

  update public.group_memberships
  set status = 'archived'
  where id = v_request.id;

  insert into public.group_membership_notes (
    membership_id, group_id, user_id, created_by_user_id, note_type,
    previous_status, new_status, reason, acted_as, created_at
  ) values (
    v_request.id, v_request.group_id, v_request.user_id, auth.uid(), 'request_archived',
    'pending', 'archived', v_reason, public.fn_acted_as_for_group(v_request.group_id), clock_timestamp()
  );

  perform public.fn_insert_clergy_note(v_request, p_note, false);
end;
$$;

-- Adds a clergy note to a pending request. p_spoken_to is the "I've spoken to
-- them" tick: it resets the follow-up clock and never changes the stage.
create or replace function public.add_clergy_note(
  p_request_id uuid,
  p_note text,
  p_spoken_to boolean default false
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request public.group_memberships;
begin
  v_request := public.fn_lock_join_request_for_admin(p_request_id);

  if nullif(btrim(p_note), '') is null and not coalesce(p_spoken_to, false) then
    raise exception 'Write a note first' using errcode = '22023';
  end if;

  perform public.fn_insert_clergy_note(v_request, p_note, p_spoken_to);
end;
$$;

alter function public.fn_lock_join_request_for_admin(uuid) owner to postgres;
alter function public.fn_acted_as_for_group(uuid) owner to postgres;
alter function public.fn_insert_clergy_note(public.group_memberships, text, boolean) owner to postgres;
alter function public.set_join_request_stage(uuid, integer, integer, text) owner to postgres;
alter function public.add_join_request_to_group(uuid, text) owner to postgres;
alter function public.archive_join_request(uuid, text, text) owner to postgres;
alter function public.add_clergy_note(uuid, text, boolean) owner to postgres;

revoke all on function public.fn_lock_join_request_for_admin(uuid) from public, anon, authenticated;
revoke all on function public.fn_acted_as_for_group(uuid) from public, anon, authenticated;
revoke all on function public.fn_insert_clergy_note(public.group_memberships, text, boolean) from public, anon, authenticated;

revoke all on function public.set_join_request_stage(uuid, integer, integer, text) from public, anon;
revoke all on function public.add_join_request_to_group(uuid, text) from public, anon;
revoke all on function public.archive_join_request(uuid, text, text) from public, anon;
revoke all on function public.add_clergy_note(uuid, text, boolean) from public, anon;

grant execute on function public.set_join_request_stage(uuid, integer, integer, text) to authenticated;
grant execute on function public.add_join_request_to_group(uuid, text) to authenticated;
grant execute on function public.archive_join_request(uuid, text, text) to authenticated;
grant execute on function public.add_clergy_note(uuid, text, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. dashboard_requests: a clergy note with the tick is a last action.
--    Only the actions step changes; the columns stay the same.
-- ---------------------------------------------------------------------------
create or replace view public.dashboard_requests
with (security_invoker = true)
as
with people as materialized (
	-- Everyone who isn't a test account, read once. Joining users row by row made row-level
	-- security run its checks once per request for every user, which timed out (see header).
	select u.id
	, u.first_name
	, u.last_name
	, u.name
	, u.avatar_url
	, u.newcomer
	from public.users u
	where coalesce(u.first_name, '') not ilike '%test%'
	  and coalesce(u.last_name, '') not ilike '%test%'
)
, notes as materialized (
	-- Notes that belong to the current request on each membership row.
	select n.*
	from public.group_membership_notes n
	join public.group_memberships gm on gm.id = n.membership_id
	where n.created_at >= gm.created_at
)
, journey_taps as (
	select membership_id
	, created_at
	, new_journey_status
	, lead(new_journey_status) over (partition by membership_id order by created_at) as next_journey
	, lead(created_at) over (partition by membership_id order by created_at) as next_at
	from notes
	where new_journey_status is not null
)
, stage_dates as materialized (
	-- When each stage was first reached. Taps undone within an hour are ignored.
	select membership_id
	, min(created_at) filter (where new_journey_status = 1) as reached_out_at
	, min(created_at) filter (where new_journey_status = 2) as spoken_to_at
	, min(created_at) filter (where new_journey_status = 3) as attended_at
	from journey_taps
	where next_journey is null
	   or next_journey >= new_journey_status
	   or next_at - created_at >= interval '1 hour'
	group by membership_id
)
, actions as materialized (
	-- Last action: a leader's note, a stage moving forward, a status change, or a
	-- clergy note marked "I've spoken to them". Other clergy notes don't count.
	select membership_id
	, max(created_at) as last_action_at
	, min(created_at) filter (where new_status = 'active') as first_added_at
	from notes
	where note_type = 'manual'
	   or spoken_to
	   or new_journey_status > coalesce(previous_journey_status, 0)
	   or new_status is distinct from previous_status
	group by membership_id
)
, archived as materialized (
	-- The note that archived the request, with the reason the leader picked.
	select distinct on (membership_id) membership_id
	, created_at as archived_at
	, reason as archive_reason
	from notes
	where new_status = 'archived'
	order by membership_id, created_at desc
)
, group_leaders as materialized (
	-- Every active leader of each group, worked out once per group rather than per request.
	select lm.group_id
	, jsonb_agg(
		jsonb_build_object('id', lu.id, 'name', lu.name, 'avatar_url', lu.avatar_url)
		order by lu.name
	) as leaders
	from public.group_memberships lm
	join people lu on lu.id = lm.user_id
	where lm.role in ('leader', 'admin')
	  and lm.status = 'active'
	group by lm.group_id
)
, base as (
	select gm.id as request_id
	, gm.user_id as person_id
	, u.first_name
	, u.last_name
	, u.name as person_name
	, u.avatar_url as person_avatar_url
	, u.newcomer
	, gm.group_id
	, g.title as group_title
	, g.status as group_status
	, g.at_capacity as group_at_capacity
	, g.service_id
	, g.church_id
	, coalesce(l.leaders, '[]'::jsonb) as leaders
	, gm.role
	, gm.status
	, gm.journey_status as stage
	, gm.created_at as requested_at
	, sd.reached_out_at
	, sd.spoken_to_at
	, sd.attended_at
	, case when gm.status in ('active', 'inactive')
		then coalesce(gm.joined_at, a.first_added_at) end as added_at
	, case when gm.status = 'archived' then ar.archived_at end as archived_at
	, case when gm.status = 'archived' then ar.archive_reason end as archive_reason
	, a.last_action_at
	-- The day each stage was first reached, for the Team measures. A skipped stage takes
	-- the date of the later one, and an added request with no stage notes falls back to
	-- the day it was added. joined_at from before the request belongs to an earlier
	-- request on a reused row, so it's ignored, like the notes above.
	, coalesce(sd.reached_out_at, sd.spoken_to_at, sd.attended_at, j.joined_at)::date as reached_out_on
	, coalesce(sd.spoken_to_at, sd.attended_at, j.joined_at)::date as spoken_to_on
	, coalesce(sd.attended_at, j.joined_at)::date as attended_on
	, case gm.journey_status
		when 1 then 10
		when 2 then 14
		when 3 then 30
		else 6
		end as limit_days
	-- Not contacted counts from the request; every other stage from the last action.
	, case when gm.journey_status is null then gm.created_at::date
		else coalesce(a.last_action_at, gm.created_at)::date
		end as clock_start_on
	from public.group_memberships gm
	join people u on u.id = gm.user_id
	join public.groups g on g.id = gm.group_id
	left join group_leaders l on l.group_id = gm.group_id
	left join stage_dates sd on sd.membership_id = gm.id
	left join actions a on a.membership_id = gm.id
	left join archived ar on ar.membership_id = gm.id
	cross join lateral (
		select case when gm.joined_at >= gm.created_at then gm.joined_at end as joined_at
	) j
	where (
		-- Signed-in church admins see their own service's requests.
		(public.current_user_has_role('church_admin') and g.service_id = public.current_user_service_id())
		-- Database roles that already bypass row-level security (the SQL editor, Metabase,
		-- server code) see every service, so they can filter by service_id themselves.
		or current_user in ('postgres', 'service_role')
	  )
)
select request_id
, person_id
, first_name
, last_name
, person_name
, person_avatar_url
, newcomer
, group_id
, group_title
, group_status
, group_at_capacity
, service_id
, church_id
, leaders
, role
, status
, stage
, requested_at
, reached_out_at
, spoken_to_at
, attended_at
, added_at
, archived_at
, archive_reason
, last_action_at
, case when status = 'pending' then current_date - clock_start_on end as days_since_last_action
, case when status = 'pending' then limit_days end as limit_days
, case when status <> 'pending' then null
	when current_date - clock_start_on > limit_days then 'needs_attention'
	when stage is null then 'needs_first_contact'
	else 'on_track'
	end as follow_up
, case when status = 'pending' then limit_days - (current_date - clock_start_on) end as days_until_due
-- Followed up in time (DEC-3): 'hit', 'miss', or null while the result isn't known yet.
-- Limits count from the request date: reached out within 6 days, spoken to within 16,
-- attended within 30. Archived before reaching the stage is a miss, whatever the reason.
, reached_out_on
, spoken_to_on
, attended_on
, case when reached_out_on is not null
		then case when reached_out_on - requested_at::date <= 6 then 'hit' else 'miss' end
	when status = 'archived' then 'miss'
	when current_date - requested_at::date > 6 then 'miss'
	end as reached_out_in_time
, case when spoken_to_on is not null
		then case when spoken_to_on - requested_at::date <= 16 then 'hit' else 'miss' end
	when status = 'archived' then 'miss'
	when current_date - requested_at::date > 16 then 'miss'
	end as spoken_to_in_time
, case when attended_on is not null
		then case when attended_on - requested_at::date <= 30 then 'hit' else 'miss' end
	when status = 'archived' then 'miss'
	when current_date - requested_at::date > 30 then 'miss'
	end as attended_in_time
from base;

commit;

notify pgrst, 'reload schema';
