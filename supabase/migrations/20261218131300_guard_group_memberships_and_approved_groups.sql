-- Guard immutable columns on public.group_memberships and require approved
-- groups for membership-based contact lookups, profile visibility, and join
-- requests.
--
-- 1. group_memberships BEFORE UPDATE trigger: block direct anon/authenticated
--    client mutations to id, group_id, user_id, and created_at (SQLSTATE
--    42501), while allowing the existing mobile self-rejoin transition
--    (old.user_id = auth.uid(), old.status in ('inactive', 'archived'),
--    new.status = 'pending') to refresh created_at so live mobile builds keep
--    working. Role changes are limited to group leaders, church admins,
--    superadmins and self step-downs to 'member'. Service role, postgres, and
--    SECURITY DEFINER functions pass through via the current_user check. The
--    function is shared with the rejoin-hardening migration (see below).
-- 2. public.get_user_contact_admin(uuid): require groups.status = 'approved'
--    in the group-leader authorisation branch.
-- 3. public.can_view_user(uuid): require groups.status = 'approved' in the
--    shared-group visibility branch.
-- 4. "Users can request to join a group" INSERT policy on
--    public.group_memberships: require groups.status = 'approved'.
--
-- allow-breaking-migration: Restrict group_memberships join request INSERT policy to approved groups to close cross-church pending-group IDOR while preserving all mobile join flows for approved groups

begin;

-- ---------------------------------------------------------------------------
-- group_memberships: BEFORE UPDATE protected-column guard trigger
-- ---------------------------------------------------------------------------
-- This function is defined identically in
-- 20261218131100_harden_rejoin_and_group_images_policies.sql and
-- 20261218131300_guard_group_memberships_and_approved_groups.sql, so the result
-- is the same whichever of the two migrations is applied last.
--
-- Rules for direct anon/authenticated clients:
--   * id, group_id and user_id never change.
--   * created_at only changes when a user rejoins their own inactive or
--     archived membership (live mobile builds refresh it so the request shows
--     at the top of the leader's list).
--   * role only changes when the caller is an active leader of the group, a
--     church admin for the group, a superadmin, or is stepping themselves down
--     to 'member' (leaveGroup in apps/mobile/src/services/groups.ts).
-- Service role, postgres and SECURITY DEFINER functions (current_user = owner)
-- pass through.
create or replace function public.guard_group_memberships_protected_columns()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;

  if new.id is distinct from old.id then
    raise exception 'group_memberships id cannot be changed from the client'
      using errcode = '42501';
  end if;

  if new.group_id is distinct from old.group_id then
    raise exception 'group_memberships group_id cannot be changed from the client'
      using errcode = '42501';
  end if;

  if new.user_id is distinct from old.user_id then
    raise exception 'group_memberships user_id cannot be changed from the client'
      using errcode = '42501';
  end if;

  if new.created_at is distinct from old.created_at then
    if not (
      old.user_id = auth.uid()
      and old.status in ('inactive', 'archived')
      and new.status = 'pending'
    ) then
      raise exception 'group_memberships created_at cannot be changed from the client'
        using errcode = '42501';
    end if;
  end if;

  if new.role is distinct from old.role then
    if not (
      public.is_group_leader(old.group_id, auth.uid())
      or public.is_church_admin_for_group(old.group_id, auth.uid())
      or public.fn_current_user_has_role('superadmin')
      or (old.user_id = auth.uid() and new.role = 'member')
    ) then
      raise exception 'group_memberships role cannot be changed from the client'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

alter function public.guard_group_memberships_protected_columns() owner to postgres;
revoke all on function public.guard_group_memberships_protected_columns() from public, anon, authenticated;

drop trigger if exists trg_group_memberships_guard_protected_columns on public.group_memberships;
create trigger trg_group_memberships_guard_protected_columns
  before update on public.group_memberships
  for each row execute function public.guard_group_memberships_protected_columns();

-- ---------------------------------------------------------------------------
-- 2. public.get_user_contact_admin: require approved group in leader branch
-- ---------------------------------------------------------------------------
create or replace function public.get_user_contact_admin(target_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'auth'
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

  -- Ensure caller is authorised: either a church admin for the user's church,
  -- a leader/admin for an approved group the user belongs to (pending or active),
  -- or the user themselves.
  if not (
    target_user_id = auth.uid()
    or exists (
      select 1
      from public.users target
      join public.users caller on caller.id = auth.uid()
      where target.id = target_user_id
        and caller.church_id is not null
        and caller.church_id = target.church_id
        and caller.roles @> array['church_admin']::text[]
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

  -- Build result object
  result := jsonb_build_object(
    'name', user_name,
    'email', user_email,
    'phone', user_phone
  );

  return result;
end;
$$;

alter function public.get_user_contact_admin(uuid) owner to postgres;

-- ---------------------------------------------------------------------------
-- 3. public.can_view_user: require approved group in shared-group branch
-- ---------------------------------------------------------------------------
create or replace function public.can_view_user(target_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null
    and target_user_id is not null
    and (
      -- own row
      target_user_id = auth.uid()

      -- superadmin
      or exists (
        select 1 from public.users me
        where me.id = auth.uid() and 'superadmin' = any (me.roles)
      )

      -- same church
      or exists (
        select 1
        from public.users me
        join public.users them on them.id = target_user_id
        where me.id = auth.uid()
          and me.church_id is not null
          and me.church_id = them.church_id
      )

      -- church admins (onboarding shows a service's admins before a church is chosen)
      or exists (
        select 1 from public.users them
        where them.id = target_user_id and 'church_admin' = any (them.roles)
      )

      -- accepted friends (either direction), or sender of a pending incoming request
      or exists (
        select 1 from public.friendships f
        where (
          f.status = 'accepted'
          and (
            (f.user_id = auth.uid() and f.friend_id = target_user_id)
            or (f.friend_id = auth.uid() and f.user_id = target_user_id)
          )
        )
        or (
          f.friend_id = auth.uid()
          and f.user_id = target_user_id
          and f.status = 'pending'
        )
      )

      -- active leaders of approved groups (shown when browsing groups)
      or exists (
        select 1
        from public.group_memberships gm
        join public.groups g on g.id = gm.group_id
        where gm.user_id = target_user_id
          and gm.status = 'active'
          and gm.role = any (array['leader', 'admin'])
          and g.status = 'approved'
      )

      -- anyone with a membership row in an approved group the caller is active in
      -- (fellow members, and requesters for the group's leaders)
      or exists (
        select 1
        from public.group_memberships mine
        join public.groups g on g.id = mine.group_id
        join public.group_memberships theirs on theirs.group_id = mine.group_id
        where mine.user_id = auth.uid()
          and mine.status = 'active'
          and g.status = 'approved'
          and theirs.user_id = target_user_id
      )

      -- referrer and referred person
      or exists (
        select 1 from public.referrals r
        where (r.referred_by_user_id = auth.uid() and r.referred_user_id = target_user_id)
           or (r.referred_user_id = auth.uid() and r.referred_by_user_id = target_user_id)
      )

      -- hosts of public events
      or exists (
        select 1 from public.events e
        where e.host_id = target_user_id and e.is_public = true
      )

      -- Focus Festival: tent hosts, car drivers, and applicants to the caller's tents/cars
      or exists (select 1 from focus_festival.tents t where t.host_id = target_user_id)
      or exists (select 1 from focus_festival.cars c where c.driver_id = target_user_id)
      or exists (
        select 1 from focus_festival.applications a
        where a.applicant_id = target_user_id
          and (
            exists (select 1 from focus_festival.tents t where t.id = a.resource_id and t.host_id = auth.uid())
            or exists (select 1 from focus_festival.cars c where c.id = a.resource_id and c.driver_id = auth.uid())
          )
      )
    );
$$;

alter function public.can_view_user(uuid) owner to postgres;
revoke all on function public.can_view_user(uuid) from public, anon;
grant execute on function public.can_view_user(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4. "Users can request to join a group": require approved group
-- ---------------------------------------------------------------------------
drop policy if exists "Users can request to join a group" on public.group_memberships;
create policy "Users can request to join a group" on public.group_memberships
  for insert to authenticated
  with check (
    auth.uid() is not null
    and auth.uid() = user_id
    and status = 'pending'
    and role = 'member'
    and exists (
      select 1
      from public.groups g
      where g.id = group_id
        and g.status = 'approved'
    )
  );

commit;

notify pgrst, 'reload schema';
