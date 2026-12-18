-- Harden public.group_memberships rejoin policy, guard protected columns on
-- UPDATE, and remove legacy storage.objects policies for group-images.
--
-- 1. group_memberships UPDATE ("Users can rejoin their own membership"):
--    require role = 'member' in WITH CHECK, matching "Users can request to
--    join a group" on INSERT so inactive/archived members cannot self-promote
--    to leader when rejoining.
-- 2. group_memberships BEFORE UPDATE trigger:
--    reject direct anon/authenticated client changes to user_id or group_id
--    unless the caller is a church admin for old.group_id or a superadmin, and
--    reject changes to role unless the caller is an active leader of
--    old.group_id, a church admin for old.group_id, or a superadmin (SQLSTATE
--    42501). Privileged callers (postgres, service_role, and SECURITY DEFINER
--    functions) pass through via current_user check.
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
-- 2. group_memberships: BEFORE UPDATE protected-column guard trigger
-- ---------------------------------------------------------------------------
create or replace function public.guard_group_memberships_protected_columns()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  -- Only direct client requests are restricted. Service role, postgres, and
  -- SECURITY DEFINER functions (current_user = owner) pass through.
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;

  if new.user_id is distinct from old.user_id then
    if not (
      public.is_church_admin_for_group(old.group_id, auth.uid())
      or public.fn_current_user_has_role('superadmin')
    ) then
      raise exception 'group membership user_id cannot be changed from the client'
        using errcode = '42501';
    end if;
  end if;

  if new.group_id is distinct from old.group_id then
    if not (
      public.is_church_admin_for_group(old.group_id, auth.uid())
      or public.fn_current_user_has_role('superadmin')
    ) then
      raise exception 'group membership group_id cannot be changed from the client'
        using errcode = '42501';
    end if;
  end if;

  if new.role is distinct from old.role then
    if not (
      public.is_group_leader(old.group_id, auth.uid())
      or public.is_church_admin_for_group(old.group_id, auth.uid())
      or public.fn_current_user_has_role('superadmin')
    ) then
      raise exception 'group membership role cannot be changed from the client'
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
