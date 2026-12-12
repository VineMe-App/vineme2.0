-- Restrict public.friendships write policies and tighten friendship visibility
-- in public.can_view_user.
--
-- 1. friendships UPDATE: only the recipient (friend_id) may respond to a
--    pending or rejected request, transitioning status to accepted or rejected.
-- 2. friendships INSERT: drop duplicate policy and require friend_id <> auth.uid(),
--    status = 'pending', and public.can_view_user(friend_id) so callers cannot
--    target arbitrary UUIDs across churches.
-- 3. friendships BEFORE UPDATE trigger: reject client attempts to reassign
--    user_id, friend_id, or created_at, or to transition status away from
--    'accepted' (SQLSTATE 42501). Service role, postgres, and security definer
--    functions bypass the guard via current_user check.
-- 4. public.can_view_user(uuid): grant profile visibility via friendships only
--    when status = 'accepted' (either direction) or when the caller is the
--    recipient of a pending incoming request.
--
-- allow-breaking-migration: Tighten friendships RLS policies to prevent sender self-acceptance and cross-church enumeration while preserving all mobile FriendshipService flows

begin;

-- ---------------------------------------------------------------------------
-- 1. friendships: replace permissive UPDATE policies and tighten INSERT policy
-- ---------------------------------------------------------------------------
drop policy if exists "Users can update their friendships" on public.friendships;
drop policy if exists "friendships_update_own_20250602" on public.friendships;
drop policy if exists "friendships_create_requests_20250602" on public.friendships;
drop policy if exists "Users can send friend requests" on public.friendships;

drop policy if exists "friendships_update_recipient" on public.friendships;
create policy "friendships_update_recipient" on public.friendships
  for update to authenticated
  using (
    auth.uid() = friend_id
    and status in ('pending', 'rejected')
  )
  with check (
    auth.uid() = friend_id
    and status in ('accepted', 'rejected')
  );

create policy "Users can send friend requests" on public.friendships
  for insert to authenticated
  with check (
    auth.uid() = user_id
    and friend_id <> auth.uid()
    and status = 'pending'
    and public.can_view_user(friend_id)
  );

-- ---------------------------------------------------------------------------
-- 2. friendships: BEFORE UPDATE immutability trigger
-- ---------------------------------------------------------------------------
create or replace function public.guard_friendships_immutable_columns()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  -- Only direct client requests are restricted. Service role, postgres and
  -- security definer functions (current_user = owner) pass through.
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;

  if new.id is distinct from old.id then
    raise exception 'id cannot be changed on friendships' using errcode = '42501';
  end if;
  if new.user_id is distinct from old.user_id then
    raise exception 'user_id cannot be changed on friendships' using errcode = '42501';
  end if;
  if new.friend_id is distinct from old.friend_id then
    raise exception 'friend_id cannot be changed on friendships' using errcode = '42501';
  end if;
  if new.created_at is distinct from old.created_at then
    raise exception 'created_at cannot be changed on friendships' using errcode = '42501';
  end if;
  if old.status = 'accepted' and new.status is distinct from old.status then
    raise exception 'accepted friendship status cannot be changed' using errcode = '42501';
  end if;

  return new;
end;
$$;

alter function public.guard_friendships_immutable_columns() owner to postgres;
revoke all on function public.guard_friendships_immutable_columns() from public, anon, authenticated;

drop trigger if exists trg_friendships_guard_immutable_columns on public.friendships;
create trigger trg_friendships_guard_immutable_columns
  before update on public.friendships
  for each row execute function public.guard_friendships_immutable_columns();

-- ---------------------------------------------------------------------------
-- 3. public.can_view_user: tighten friendship visibility clause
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

      -- anyone with a membership row in a group the caller is active in
      -- (fellow members, and requesters for the group's leaders)
      or exists (
        select 1
        from public.group_memberships mine
        join public.group_memberships theirs on theirs.group_id = mine.group_id
        where mine.user_id = auth.uid()
          and mine.status = 'active'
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

commit;

notify pgrst, 'reload schema';
