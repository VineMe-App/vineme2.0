-- Decouple church admin tenant scope from client-writable public.users columns
-- into a dedicated, service-role-managed public.church_admins table.
--
-- Built on top of the latest dev schema (including 20261218131200–20261218131502,
-- 20261219130000, 20261220160000, 20270101141500, 20270101170000, and
-- 20270101180000):
-- 1. Create public.church_admins(user_id, church_id, service_id) with a
--    composite foreign key to public.services(id, church_id) ON DELETE SET NULL
--    (service_id), RLS enabled, SELECT allowed only for a user's own rows, and
--    no client INSERT/UPDATE/DELETE grants. Backfill from existing church_admin
--    users, skipping the #620 placeholder church and leaving service_id NULL
--    where it does not belong to church_id.
-- 2. Add SECURITY DEFINER helpers public.current_user_is_church_admin(),
--    public.is_church_admin_of(uuid), and public.is_service_admin_of(uuid),
--    and update public.is_church_admin_for_group(gid uuid, uid uuid) as
--    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public.
-- 3. Update all church-admin RLS policies (preserving the faster, consolidated
--    policy structure from 20261219130000 and 20261220160000), dashboard views
--    (dashboard_requests and dashboard_people including current_groups),
--    SECURITY DEFINER RPCs (keeping approved-group checks in
--    get_user_contact_admin, 'denied' status in decline_group_atomic, and
--    without re-introducing dropped approve_group/deny_group), and admin
--    notification triggers to authorise strictly against public.church_admins.
--
-- Note: Locking users.church_id / users.service_id after onboarding ships
-- separately in #618, so guard_users_protected_columns() is intentionally
-- untouched here.
--
-- allow-breaking-migration: Migrate church-admin RLS policies on core tables to public.church_admins (backfilled in the same transaction) to prevent cross-tenant privilege escalation while preserving all mobile and dashboard flows.

begin;

-- ---------------------------------------------------------------------------
-- 1. public.church_admins table, RLS, grants, and backfill
-- ---------------------------------------------------------------------------
-- Support composite foreign key (service_id, church_id) -> services(id, church_id)
-- so church_admins.service_id must belong to church_admins.church_id.
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.services'::regclass
      and conname = 'services_id_church_id_unique'
  ) then
    alter table public.services
      add constraint services_id_church_id_unique unique (id, church_id);
  end if;
end;
$$;

create table if not exists public.church_admins (
  user_id uuid not null references public.users (id) on delete cascade,
  church_id uuid not null references public.churches (id) on delete cascade,
  service_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, church_id),
  constraint church_admins_service_church_fkey
    foreign key (service_id, church_id)
    references public.services (id, church_id)
    on delete set null (service_id)
);

comment on table public.church_admins is
  'Authoritative church-admin tenant assignments. Managed by service_role; clients may only SELECT their own rows.';

create index if not exists idx_church_admins_church_id
  on public.church_admins (church_id);

create index if not exists idx_church_admins_user_service
  on public.church_admins (user_id, service_id)
  where service_id is not null;

alter table public.church_admins enable row level security;

revoke all on table public.church_admins from public, anon, authenticated;
grant select on table public.church_admins to authenticated;
grant all on table public.church_admins to service_role;

drop policy if exists "church_admins_select_own" on public.church_admins;
create policy "church_admins_select_own" on public.church_admins
  for select to authenticated
  using (user_id = (select auth.uid()));

-- Backfill from existing public.users rows containing church_admin in roles.
-- Skip the #620 "Requested church" placeholder (c7796e35-ebf2-460a-a2a3-9e1c053b4561):
-- people who request a church are normal users until the team sets theirs up.
-- Leave service_id NULL where users.service_id does not belong to users.church_id.
insert into public.church_admins (user_id, church_id, service_id)
select
  u.id,
  u.church_id,
  case
    when exists (
      select 1
      from public.services s
      where s.id = u.service_id
        and s.church_id = u.church_id
    ) then u.service_id
    else null
  end as service_id
from public.users u
where 'church_admin' = any (u.roles)
  and u.church_id is not null
  and u.church_id <> 'c7796e35-ebf2-460a-a2a3-9e1c053b4561'::uuid
on conflict (user_id, church_id) do update
  set service_id = excluded.service_id,
      updated_at = now();

-- ---------------------------------------------------------------------------
-- 2. Helper functions backed by public.church_admins
-- ---------------------------------------------------------------------------
create or replace function public.current_user_is_church_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null
    and exists (
      select 1
      from public.church_admins ca
      where ca.user_id = auth.uid()
    );
$$;

alter function public.current_user_is_church_admin() owner to postgres;
revoke all on function public.current_user_is_church_admin() from public, anon;
grant execute on function public.current_user_is_church_admin() to authenticated, service_role;

create or replace function public.is_church_admin_of(target_church_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null
    and target_church_id is not null
    and exists (
      select 1
      from public.church_admins ca
      where ca.user_id = auth.uid()
        and ca.church_id = target_church_id
    );
$$;

alter function public.is_church_admin_of(uuid) owner to postgres;
revoke all on function public.is_church_admin_of(uuid) from public, anon;
grant execute on function public.is_church_admin_of(uuid) to authenticated, service_role;

create or replace function public.is_service_admin_of(target_service_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null
    and target_service_id is not null
    and exists (
      select 1
      from public.church_admins ca
      where ca.user_id = auth.uid()
        and ca.service_id = target_service_id
    );
$$;

alter function public.is_service_admin_of(uuid) owner to postgres;
revoke all on function public.is_service_admin_of(uuid) from public, anon;
grant execute on function public.is_service_admin_of(uuid) to authenticated, service_role;

-- Keep the exact name, parameter names (gid, uid), and LANGUAGE sql STABLE
-- SECURITY DEFINER SET search_path = public metadata from 20261220160000
-- (used by group_memberships write policies and dashboard work in #419).
create or replace function public.is_church_admin_for_group(gid uuid, uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select gid is not null
    and uid is not null
    and exists (
      select 1
      from public.church_admins ca
      join public.groups g on g.id = gid
      left join public.services s on s.id = g.service_id
      where ca.user_id = uid
        and ca.church_id = coalesce(s.church_id, g.church_id)
    );
$$;

alter function public.is_church_admin_for_group(uuid, uuid) owner to postgres;
revoke all on function public.is_church_admin_for_group(uuid, uuid) from public, anon;
grant execute on function public.is_church_admin_for_group(uuid, uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3. Update church-admin RLS policies (preserving 20261219130000 & 20261220160000)
-- ---------------------------------------------------------------------------

-- public.users
-- Policies on users must not use subqueries (not even (select auth.uid()));
-- call SECURITY DEFINER helpers directly.
alter policy "users_select_visible" on public.users
  using (
    id = auth.uid()
    or public.is_church_admin_of(church_id)
    or public.can_view_user(id)
  );

drop policy if exists "Service church admins can update users" on public.users;
drop policy if exists "service church admins can update users" on public.users;
create policy "Service church admins can update users" on public.users
  for update to authenticated
  using (
    auth.uid() = id
    or public.is_service_admin_of(users.service_id)
  )
  with check (
    auth.uid() = id
    or public.is_service_admin_of(users.service_id)
  );

drop policy if exists "users_select_church_admin" on public.users;
create policy "users_select_church_admin" on public.users
  for select to authenticated
  using (public.is_church_admin_of(church_id));

drop policy if exists "users_select_service_admin" on public.users;
create policy "users_select_service_admin" on public.users
  for select to authenticated
  using (public.is_service_admin_of(service_id));

-- public.groups
drop policy if exists "Church admins can manage groups" on public.groups;
create policy "Church admins can manage groups" on public.groups
  using (
    (select public.current_user_is_church_admin())
    and exists (
      select 1
      from public.services s
      where s.id = groups.service_id
        and public.is_church_admin_of(s.church_id)
    )
  )
  with check (
    (select public.current_user_is_church_admin())
    and exists (
      select 1
      from public.services s
      where s.id = groups.service_id
        and public.is_church_admin_of(s.church_id)
    )
  );

alter policy "groups_select_church_admin" on public.groups
  using (
    (select public.current_user_is_church_admin())
    and public.is_church_admin_of(church_id)
  );

alter policy "groups_select_church_admin_pending" on public.groups
  using (
    status = 'pending'
    and (select public.current_user_is_church_admin())
    and public.is_church_admin_of(church_id)
  );

-- public.group_memberships
-- Preserve the consolidated 8 SELECT policies and 3 write-only policies from
-- 20261220160000. The 3 write policies already delegate to
-- public.is_church_admin_for_group(group_id, (select auth.uid())).
alter policy "memberships_select_church_admin" on public.group_memberships
  using (
    (select public.current_user_is_church_admin())
    and exists (
      select 1
      from public.groups g
      left join public.services s on s.id = g.service_id
      where g.id = group_memberships.group_id
        and (
          public.is_church_admin_of(g.church_id)
          or public.is_service_admin_of(g.service_id)
          or public.is_church_admin_of(s.church_id)
        )
    )
  );

-- public.group_membership_notes
alter policy "Church admins can read group membership notes for their service" on public.group_membership_notes
  using (
    (select public.current_user_is_church_admin())
    and exists (
      select 1
      from public.groups g
      where g.id = group_membership_notes.group_id
        and public.is_service_admin_of(g.service_id)
    )
  );

-- public.new_church_requests
drop policy if exists "Church admins can read new church requests" on public.new_church_requests;
create policy "Church admins can read new church requests" on public.new_church_requests
  for select to authenticated
  using (
    (select public.current_user_is_church_admin())
    and exists (
      select 1
      from public.users u
      where u.id = new_church_requests.requester_id
        and public.is_service_admin_of(u.service_id)
    )
  );

-- public.services
drop policy if exists "services_select_church_admin" on public.services;
create policy "services_select_church_admin" on public.services
  for select to authenticated
  using (
    (select public.current_user_is_church_admin())
    and public.is_church_admin_of(church_id)
  );

-- public.churchsuite_connections
drop policy if exists "Allow church admins to read their own churchsuite connection" on public.churchsuite_connections;
create policy "Allow church admins to read their own churchsuite connection" on public.churchsuite_connections
  for select to authenticated
  using (
    (select public.current_user_is_church_admin())
    and public.is_church_admin_of(church_id)
  );

drop policy if exists "Church admins can create new churchsuite connections" on public.churchsuite_connections;
create policy "Church admins can create new churchsuite connections" on public.churchsuite_connections
  for insert to authenticated
  with check (
    (select public.current_user_is_church_admin())
    and public.is_church_admin_of(church_id)
  );

-- storage.objects group-images policies
do $do$
declare
  cond text := $q$bucket_id = 'group-images' AND (
    (split_part(name, '/', 1) = 'groups' AND EXISTS (
      SELECT 1 FROM public.groups g
      WHERE g.id::text = split_part(objects.name, '/', 2)
        AND (
          EXISTS (SELECT 1 FROM public.group_memberships gm
                  WHERE gm.group_id = g.id AND gm.user_id = (select auth.uid())
                    AND gm.status = 'active' AND gm.role = ANY (ARRAY['leader', 'admin']))
          OR public.is_church_admin_of(g.church_id)
        )))
    OR (split_part(name, '/', 1) = 'pending' AND split_part(name, '/', 2) = (select auth.uid())::text)
  )$q$;
begin
  execute 'drop policy if exists "Group leaders and church admins manage group-images (insert)" on storage.objects';
  execute format(
    'create policy %I on storage.objects for insert with check (%s)',
    'Group leaders and church admins manage group-images (insert)',
    cond
  );

  execute 'drop policy if exists "Group leaders and church admins manage group-images (update)" on storage.objects';
  execute format(
    'create policy %I on storage.objects for update using (%s) with check (%s)',
    'Group leaders and church admins manage group-images (update)',
    cond,
    cond
  );

  execute 'drop policy if exists "Group leaders and church admins manage group-images (delete)" on storage.objects';
  execute format(
    'create policy %I on storage.objects for delete using (%s)',
    'Group leaders and church admins manage group-images (delete)',
    cond
  );
end
$do$;

-- ---------------------------------------------------------------------------
-- 4. Update dashboard views (security_invoker = true, preserving all columns)
-- ---------------------------------------------------------------------------
create or replace view public.dashboard_requests
with (security_invoker = true)
as
with people as materialized (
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
  select membership_id
  , max(created_at) as last_action_at
  , min(created_at) filter (where new_status = 'active') as first_added_at
  from notes
  where note_type = 'manual'
     or new_journey_status > coalesce(previous_journey_status, 0)
     or new_status is distinct from previous_status
  group by membership_id
)
, archived as materialized (
  select distinct on (membership_id) membership_id
  , created_at as archived_at
  , reason as archive_reason
  from notes
  where new_status = 'archived'
  order by membership_id, created_at desc
)
, group_leaders as materialized (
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
  , coalesce(sd.reached_out_at, sd.spoken_to_at, sd.attended_at, j.joined_at)::date as reached_out_on
  , coalesce(sd.spoken_to_at, sd.attended_at, j.joined_at)::date as spoken_to_on
  , coalesce(sd.attended_at, j.joined_at)::date as attended_on
  , case gm.journey_status
    when 1 then 10
    when 2 then 14
    when 3 then 30
    else 6
    end as limit_days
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
    -- Signed-in church admins see their assigned service's requests via church_admins.
    public.is_service_admin_of(g.service_id)
    -- Database roles that already bypass row-level security see every service.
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

comment on view public.dashboard_requests is
  'Clergy dashboard: one row per request (group_memberships row) with stage, time limit, follow-up state and followed up in time. Definitions in apps/web/docs/dashboard/glossary.md. DATA-1, INS-4.';

revoke all on public.dashboard_requests from public, anon;
grant select on public.dashboard_requests to authenticated, service_role;

create or replace view public.dashboard_people
with (security_invoker = true)
as
with members as (
  -- Everyone at the reader's church and service. Leaders and admins included, test
  -- accounts excluded.
  select u.id as person_id
  , u.first_name
  , u.last_name
  , u.name as person_name
  , u.avatar_url as person_avatar_url
  , u.church_id
  , u.service_id
  , u.created_at as signed_up_at
  , coalesce(u.newcomer, false) as newcomer
  , coalesce('church_admin' = any(u.roles), false) as is_admin
  , u.cannot_find_group_requested_at as needs_help_requested_at
  , u.cannot_find_group_contacted_at as needs_help_contacted_at
  , u.cannot_find_group_resolved_at as needs_help_resolved_at
  from public.users u
  where coalesce(u.first_name, '') not ilike '%test%'
    and coalesce(u.last_name, '') not ilike '%test%'
    and (
      -- Signed-in church admins see members of their assigned church and service via church_admins.
      (public.is_church_admin_of(u.church_id)
        and public.is_service_admin_of(u.service_id))
      -- Database roles that already bypass row-level security see everyone.
      or current_user in ('postgres', 'service_role')
    )
)
, by_person as (
  select gm.user_id as person_id
  , count(*) as requests
  , count(*) filter (where gm.status = 'pending') as pending_requests
  , bool_or(gm.journey_status = 3) as connected
  , bool_or(gm.journey_status = 3 and gm.status in ('active', 'inactive')) as plugged_in
  , max(coalesce(gm.journey_status, 0))
    filter (where gm.status = 'pending' and coalesce(gm.journey_status, 0) < 3) as best_pending_stage
  , bool_and(gm.status = 'archived') as all_archived
  , count(*) filter (where gm.status in ('active', 'inactive') and gm.journey_status is distinct from 3) as data_errors
  , bool_or(gm.role in ('leader', 'admin') and gm.status = 'active') as is_leader
  , bool_or(gm.status = 'active') as in_group_now
  from public.group_memberships gm
  join members m on m.person_id = gm.user_id
  group by gm.user_id
)
, follow_ups as (
  select r.person_id
  , count(*) filter (where r.follow_up = 'needs_attention') as needs_attention_requests
  from public.dashboard_requests r
  group by r.person_id
)
, active_groups as (
  -- The groups they're in now, A to Z: each title once, as the Members page lists them.
  -- Kept apart from by_person so that reads which don't ask for current_groups skip it.
  -- ICU ordering, so case and accents sort as people expect rather than by byte.
  select t.person_id
  , array_agg(t.title order by t.title collate "en-x-icu", t.title) as titles
  from (
    select distinct gm.user_id as person_id
    , g.title
    from public.group_memberships gm
    join members m on m.person_id = gm.user_id
    join public.groups g on g.id = gm.group_id
    where gm.status = 'active'
      and g.title <> ''
  ) t
  group by t.person_id
)
select m.person_id
, m.first_name
, m.last_name
, m.person_name
, m.person_avatar_url
, m.church_id
, m.service_id
, m.signed_up_at
, m.signed_up_at >= now() - interval '30 days' as is_new
, m.newcomer
, m.is_admin
, coalesce(p.is_leader, false) as is_leader
, case when m.is_admin then 'admin'
  when coalesce(p.is_leader, false) then 'leader'
  when m.newcomer then 'newcomer'
  else 'existing_member'
  end as role
, coalesce(p.requests, 0) as requests
, coalesce(p.pending_requests, 0) as pending_requests
, coalesce(p.connected, false) as connected
, coalesce(p.plugged_in, false) as plugged_in
, coalesce(p.in_group_now, false) as in_group_now
, coalesce(p.all_archived, false) as all_archived
, case when p.person_id is null then 'no_requests'
  when p.connected then 'connected'
  when p.best_pending_stage is not null then 'not_yet_connected'
  when p.all_archived then 'archived'
  else 'check_data'
  end as outcome
, case when p.person_id is null then 'no_requests'
  when p.connected then 'connected'
  when p.best_pending_stage = 2 then 'spoken_to'
  when p.best_pending_stage = 1 then 'reached_out'
  when p.best_pending_stage = 0 then 'not_contacted'
  when p.all_archived then 'archived'
  else 'check_data'
  end as furthest_stage
, coalesce(f.needs_attention_requests, 0) as needs_attention_requests
, coalesce(f.needs_attention_requests, 0) > 0 as needs_attention
, m.needs_help_requested_at is not null
  and (m.needs_help_resolved_at is null or m.needs_help_resolved_at < m.needs_help_requested_at)
  as needs_help
, case when m.needs_help_requested_at is null then null
  when m.needs_help_resolved_at >= m.needs_help_requested_at then 'resolved'
  when m.needs_help_contacted_at >= m.needs_help_requested_at then 'contacted'
  else 'not_contacted'
  end as needs_help_state
, m.needs_help_requested_at
, m.needs_help_contacted_at
, m.needs_help_resolved_at
, coalesce(p.data_errors, 0) as data_errors
-- Titles of the groups they're in now (active memberships), open or closed. Empty, never null.
, coalesce(a.titles, '{}'::text[]) as current_groups
from members m
left join by_person p on p.person_id = m.person_id
left join follow_ups f on f.person_id = m.person_id
left join active_groups a on a.person_id = m.person_id;

comment on view public.dashboard_people is
  'Clergy dashboard: one row per member with role, outcome, furthest stage, request counts, needs help and current_groups. Definitions in apps/web/docs/dashboard/glossary.md. DATA-2.';

revoke all on public.dashboard_people from public, anon;
grant select on public.dashboard_people to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 5. Update SECURITY DEFINER RPCs to authorise against public.church_admins
-- ---------------------------------------------------------------------------
create or replace function public.get_user_contact_admin(target_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  result jsonb;
  user_name text;
  user_phone text;
  user_email text;
begin
  -- Ensure caller is authenticated
  if auth.uid() is null then
    raise exception 'Unauthorized' using errcode = '42501';
  end if;

  -- Ensure caller is authorised: either a church admin for the user's church
  -- (via public.church_admins), a leader/admin for an approved group the user
  -- belongs to (pending or active), or the user themselves.
  if not (
    target_user_id = auth.uid()
    or exists (
      select 1
      from public.users target
      where target.id = target_user_id
        and public.is_church_admin_of(target.church_id)
    )
    or exists (
      select 1
      from public.group_memberships leader_membership
      join public.groups g on g.id = leader_membership.group_id
      where leader_membership.user_id = auth.uid()
        and leader_membership.status = 'active'
        and leader_membership.role in ('leader', 'admin')
        and g.status = 'approved'
        and exists (
          select 1
          from public.group_memberships target_membership
          where target_membership.group_id = leader_membership.group_id
            and target_membership.user_id = target_user_id
            and target_membership.status in ('active', 'pending')
        )
    )
  ) then
    raise exception 'Forbidden' using errcode = '42501';
  end if;

  -- Get name from public.users
  select
    coalesce(
      trim(concat(coalesce(first_name, ''), ' ', coalesce(last_name, ''))),
      ''
    ) as name
  into user_name
  from public.users
  where id = target_user_id;

  if user_name is null then
    user_name := '';
  end if;

  -- Attempt to get email/phone from auth.users
  begin
    select email, phone into user_email, user_phone
    from auth.users
    where id = target_user_id;
  exception
    when others then
      user_email := null;
      user_phone := null;
  end;

  result := jsonb_build_object(
    'name', user_name,
    'email', user_email,
    'phone', user_phone
  );

  return result;
end;
$$;

alter function public.get_user_contact_admin(uuid) owner to postgres;
revoke all on function public.get_user_contact_admin(uuid) from public, anon;
grant execute on function public.get_user_contact_admin(uuid) to authenticated, service_role;

create or replace function public.create_churchsuite_connection(
  p_identifier text,
  p_secret text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_church_id uuid;
  v_secret_id uuid;
  v_connection_id uuid;
begin
  select ca.church_id into v_church_id
  from public.church_admins ca
  where ca.user_id = auth.uid()
  order by ca.created_at asc
  limit 1;

  if v_church_id is null then
    raise exception 'Only a church admin can create a ChurchSuite connection';
  end if;

  select vault.create_secret(p_secret, 'churchsuite_' || v_church_id)
  into v_secret_id;

  insert into public.churchsuite_connections (church_id, churchsuite_identifier, churchsuite_secret_id)
  values (v_church_id, p_identifier, v_secret_id)
  returning id into v_connection_id;

  return v_connection_id;
end;
$$;

alter function public.create_churchsuite_connection(text, text) owner to postgres;
revoke all on function public.create_churchsuite_connection(text, text) from public, anon;
grant execute on function public.create_churchsuite_connection(text, text) to authenticated, service_role;

create or replace function public.delete_churchsuite_connection()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_church_id uuid;
  v_secret_id uuid;
begin
  select ca.church_id into v_church_id
  from public.church_admins ca
  where ca.user_id = auth.uid()
  order by ca.created_at asc
  limit 1;

  if v_church_id is null then
    raise exception 'Only a church admin can delete a ChurchSuite connection';
  end if;

  select churchsuite_secret_id into v_secret_id
  from public.churchsuite_connections
  where church_id = v_church_id;

  delete from public.churchsuite_connections where church_id = v_church_id;

  if v_secret_id is not null then
    delete from vault.secrets where id = v_secret_id;
  end if;
end;
$$;

alter function public.delete_churchsuite_connection() owner to postgres;
revoke all on function public.delete_churchsuite_connection() from public, anon;
grant execute on function public.delete_churchsuite_connection() to authenticated, service_role;

create or replace function public.link_service_to_churchsuite_site(
  p_service_id uuid,
  p_churchsuite_site_id text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1
    from public.church_admins ca
    where ca.user_id = auth.uid()
  ) then
    raise exception 'Only a church admin can link a service to a ChurchSuite site';
  end if;

  update public.services s
  set churchsuite_site_id = p_churchsuite_site_id
  where s.id = p_service_id
    and public.is_church_admin_of(s.church_id);

  if not found then
    raise exception 'Service not found for this church';
  end if;
end;
$$;

alter function public.link_service_to_churchsuite_site(uuid, text) owner to postgres;
revoke all on function public.link_service_to_churchsuite_site(uuid, text) from public, anon;
grant execute on function public.link_service_to_churchsuite_site(uuid, text) to authenticated, service_role;

create or replace function public.approve_group_atomic(p_group_id uuid, p_admin_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller_id uuid;
  v_caller_roles text[];
  v_is_church_admin boolean;
  v_group_status text;
  v_group_church_id uuid;
  v_created_by uuid;
  v_leader_membership_id uuid;
  v_leader_membership_status text;
  v_result jsonb;
begin
  v_caller_id := auth.uid();
  if v_caller_id is null then
    raise exception 'Unauthorized' using errcode = '42501';
  end if;

  if v_caller_id != p_admin_id then
    raise exception 'Caller ID does not match admin ID' using errcode = '42501';
  end if;

  select roles
  into v_caller_roles
  from public.users
  where id = v_caller_id;

  if v_caller_roles is null then
    raise exception 'User not found' using errcode = 'P0001';
  end if;

  select exists (
    select 1 from public.church_admins ca where ca.user_id = v_caller_id
  ) into v_is_church_admin;

  if not (v_is_church_admin or 'superadmin' = any(v_caller_roles)) then
    raise exception 'Church admin role required for this action' using errcode = '42501';
  end if;

  select g.status, g.created_by, coalesce(s.church_id, g.church_id)
  into v_group_status, v_created_by, v_group_church_id
  from public.groups g
  left join public.services s on s.id = g.service_id
  where g.id = p_group_id;

  if v_group_status is null then
    raise exception 'Group not found';
  end if;

  if v_group_status != 'pending' then
    raise exception 'Group is not pending approval';
  end if;

  if not (
    'superadmin' = any(v_caller_roles)
    or public.is_church_admin_of(v_group_church_id)
  ) then
    raise exception 'Access denied to church data' using errcode = '42501';
  end if;

  if v_created_by is not null then
    select id, status
    into v_leader_membership_id, v_leader_membership_status
    from public.group_memberships
    where group_id = p_group_id
      and user_id = v_created_by
      and role = 'leader'
    limit 1;

    if v_leader_membership_id is null then
      insert into public.group_memberships (
        group_id,
        user_id,
        role,
        status,
        joined_at
      ) values (
        p_group_id,
        v_created_by,
        'leader',
        'active',
        now()
      ) returning id into v_leader_membership_id;
    elsif v_leader_membership_status != 'active' then
      update public.group_memberships
      set status = 'active',
          joined_at = coalesce(joined_at, now())
      where id = v_leader_membership_id;
    end if;
  end if;

  update public.groups
  set status = 'approved',
      updated_at = now()
  where id = p_group_id;

  v_result := jsonb_build_object(
    'success', true,
    'group_id', p_group_id,
    'leader_membership_id', v_leader_membership_id
  );

  return v_result;
exception
  when others then
    raise exception 'Failed to approve group: %', sqlerrm;
end;
$$;

alter function public.approve_group_atomic(uuid, uuid) owner to postgres;
revoke all on function public.approve_group_atomic(uuid, uuid) from public, anon;
grant execute on function public.approve_group_atomic(uuid, uuid) to authenticated, service_role;

create or replace function public.decline_group_atomic(p_group_id uuid, p_admin_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller_id uuid;
  v_caller_roles text[];
  v_is_church_admin boolean;
  v_group_status text;
  v_group_church_id uuid;
  v_created_by uuid;
  v_leader_membership_id uuid;
  v_result jsonb;
begin
  v_caller_id := auth.uid();
  if v_caller_id is null then
    raise exception 'Unauthorized' using errcode = '42501';
  end if;

  if v_caller_id != p_admin_id then
    raise exception 'Caller ID does not match admin ID' using errcode = '42501';
  end if;

  select roles
  into v_caller_roles
  from public.users
  where id = v_caller_id;

  if v_caller_roles is null then
    raise exception 'User not found' using errcode = 'P0001';
  end if;

  select exists (
    select 1 from public.church_admins ca where ca.user_id = v_caller_id
  ) into v_is_church_admin;

  if not (v_is_church_admin or 'superadmin' = any(v_caller_roles)) then
    raise exception 'Church admin role required for this action' using errcode = '42501';
  end if;

  select g.status, g.created_by, coalesce(s.church_id, g.church_id)
  into v_group_status, v_created_by, v_group_church_id
  from public.groups g
  left join public.services s on s.id = g.service_id
  where g.id = p_group_id;

  if v_group_status is null then
    raise exception 'Group not found';
  end if;

  if v_group_status != 'pending' then
    raise exception 'Group is not pending approval';
  end if;

  if not (
    'superadmin' = any(v_caller_roles)
    or public.is_church_admin_of(v_group_church_id)
  ) then
    raise exception 'Access denied to church data' using errcode = '42501';
  end if;

  if v_created_by is not null then
    select id
    into v_leader_membership_id
    from public.group_memberships
    where group_id = p_group_id
      and user_id = v_created_by
      and role = 'leader'
    limit 1;

    if v_leader_membership_id is not null then
      delete from public.group_memberships
      where id = v_leader_membership_id;
    end if;
  end if;

  -- Keep status = 'denied' (fixed in 20261218131400_fix_decline_group_atomic_status.sql)
  update public.groups
  set status = 'denied',
      updated_at = now()
  where id = p_group_id;

  v_result := jsonb_build_object(
    'success', true,
    'group_id', p_group_id,
    'membership_removed', v_leader_membership_id is not null
  );

  return v_result;
exception
  when others then
    raise exception 'Failed to decline group: %', sqlerrm;
end;
$$;

alter function public.decline_group_atomic(uuid, uuid) owner to postgres;
revoke all on function public.decline_group_atomic(uuid, uuid) from public, anon;
grant execute on function public.decline_group_atomic(uuid, uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 6. Update church-admin notification triggers (from 20261218131502)
-- ---------------------------------------------------------------------------
create or replace function public.notify_on_group_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor_name text;
  v_admin record;
begin
  if tg_op = 'INSERT'
    and new.status = 'pending'
    and new.church_id is not null
    and new.service_id is not null
  then
    v_actor_name := public.fn_user_display_name(new.created_by, 'A member');

    for v_admin in
      select ca.user_id as id
      from public.church_admins ca
      where ca.church_id = new.church_id
        and ca.service_id = new.service_id
    loop
      perform public.fn_create_notification_for_user(
        v_admin.id,
        'group_request_submitted',
        'New Group Request',
        format('%s has requested to create "%s"', v_actor_name, new.title),
        jsonb_build_object(
          'groupId', new.id,
          'groupTitle', new.title,
          'creatorId', new.created_by,
          'creatorName', v_actor_name,
          'churchId', new.church_id
        ),
        format('/admin/manage-groups?groupId=%s', new.id),
        'group_requests'
      );
    end loop;

  elsif tg_op = 'UPDATE'
    and old.status = 'pending'
    and new.status = 'approved'
    and new.created_by is not null
  then
    v_actor_name := public.fn_user_display_name(auth.uid(), 'A church admin');

    perform public.fn_create_notification_for_user(
      new.created_by,
      'group_request_approved',
      'Group Request Approved',
      format('Your group "%s" has been approved by %s', new.title, v_actor_name),
      jsonb_build_object(
        'groupId', new.id,
        'groupTitle', new.title,
        'approvedByName', v_actor_name
      ),
      format('/group/%s', new.id),
      'group_request_responses'
    );

  elsif tg_op = 'UPDATE'
    and old.status = 'pending'
    and new.status = 'denied'
    and new.created_by is not null
  then
    v_actor_name := public.fn_user_display_name(auth.uid(), 'A church admin');

    perform public.fn_create_notification_for_user(
      new.created_by,
      'group_request_denied',
      'Group Request Declined',
      format('Your group "%s" was declined by %s', new.title, v_actor_name),
      jsonb_build_object(
        'groupId', new.id,
        'groupTitle', new.title,
        'deniedByName', v_actor_name
      ),
      '/(tabs)',
      'group_request_responses'
    );
  end if;

  return new;
end;
$$;

alter function public.notify_on_group_change() owner to postgres;
revoke all on function public.notify_on_group_change() from public, anon, authenticated;

create or replace function public.notify_on_user_cannot_find_group()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_name text;
  v_admin record;
begin
  if coalesce(old.cannot_find_group, false) = false
    and new.cannot_find_group = true
    and new.church_id is not null
    and new.service_id is not null
  then
    v_user_name := public.fn_user_display_name(new.id, 'A member');

    for v_admin in
      select ca.user_id as id
      from public.church_admins ca
      where ca.church_id = new.church_id
        and ca.service_id = new.service_id
    loop
      perform public.fn_create_notification_for_user(
        v_admin.id,
        'cannot_find_group_reported',
        'No Group Fits',
        format('%s reported that no group fits them.', v_user_name),
        jsonb_build_object(
          'userId', new.id,
          'userName', v_user_name,
          'churchId', new.church_id,
          'serviceId', new.service_id
        ),
        format('/admin/manage-users?tab=needs_help&userId=%s', new.id),
        'group_requests'
      );
    end loop;
  end if;

  return new;
end;
$$;

alter function public.notify_on_user_cannot_find_group() owner to postgres;
revoke all on function public.notify_on_user_cannot_find_group() from public, anon, authenticated;

commit;

notify pgrst, 'reload schema';
