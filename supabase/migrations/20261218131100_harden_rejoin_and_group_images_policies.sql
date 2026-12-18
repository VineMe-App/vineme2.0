-- Harden public.group_memberships rejoin policy, guard protected columns on
-- UPDATE, and remove legacy storage.objects policies for group-images.
--
-- 1. group_memberships UPDATE ("Users can rejoin their own membership"):
--    require role = 'member' in WITH CHECK, matching "Users can request to
--    join a group" on INSERT so inactive/archived members cannot self-promote
--    to leader when rejoining.
-- 2. group_memberships BEFORE UPDATE trigger: stop direct client changes to
--    id, group_id and user_id, limit created_at and role changes (SQLSTATE
--    42501). Shared with the approved-groups migration; see the comment on the
--    function below.
-- 3. storage.objects:
--    drop the three legacy "Group leaders can {upload,update,delete} group
--    images" policies that checked gm.role = 'leader' without requiring
--    gm.status = 'active'. Active leaders and church admins manage
--    groups/<group_id>/ (and uploaders manage pending/<user_id>/) via the
--    "Group leaders and church admins manage group-images (insert/update/delete)"
--    policies, and public SELECT policies remain unchanged.
--
-- allow-breaking-migration: Harden group_memberships rejoin policy to require role = 'member' matching INSERT policy; preserves all mobile rejoin, self-leave, and leader/admin approval flows

begin;

-- ---------------------------------------------------------------------------
-- 1. group_memberships: require role = 'member' on rejoin UPDATE policy
-- ---------------------------------------------------------------------------
drop policy if exists "Users can rejoin their own membership" on public.group_memberships;
create policy "Users can rejoin their own membership" on public.group_memberships
  for update to authenticated
  using (
    auth.uid() = user_id
    and status = any (array['inactive'::text, 'archived'::text])
  )
  with check (
    auth.uid() = user_id
    and status = 'pending'::text
    and role = 'member'::text
  );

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
-- 3. storage.objects: remove legacy group-images write policies lacking status check
-- ---------------------------------------------------------------------------
drop policy if exists "Group leaders can upload group images" on storage.objects;
drop policy if exists "Group leaders can update group images" on storage.objects;
drop policy if exists "Group leaders can delete group images" on storage.objects;

commit;

notify pgrst, 'reload schema';
