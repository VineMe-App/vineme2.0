-- Consolidate public.group_memberships RLS policies and convert helper
-- functions to LANGUAGE sql. Who can read or write what does not change.
--
-- Why:
--   Every authenticated SELECT on public.group_memberships previously evaluated
--   12 permissive policies per row, including three identical own-row policies
--   ("Read own memberships", "Users can view own memberships", "gm_read_own")
--   and three overlapping church-admin policies ("Church admins can manage
--   group memberships" FOR ALL, "gm_select_service_admin", and
--   "memberships_select_church_admin"). Both security_invoker clergy dashboard
--   views (dashboard_requests, dashboard_people) scan group_memberships under
--   authenticated RLS, multiplying this overhead. In addition,
--   is_church_admin_for_group and is_group_leader were still LANGUAGE plpgsql.
--
-- What changes:
--   1. Rewrites public.is_church_admin_for_group(uuid, uuid) and
--      public.is_group_leader(uuid, uuid) as LANGUAGE sql STABLE SECURITY
--      DEFINER SET search_path = public, keeping signatures, grants and return
--      values identical.
--   2. Drops the two duplicate own-row SELECT policies ("Read own memberships"
--      and "Users can view own memberships"), keeping "gm_read_own".
--   3. Replaces the FOR ALL policy "Church admins can manage group memberships"
--      with explicit write-only INSERT, UPDATE and DELETE policies preserving
--      its USING and WITH CHECK rules.
--   4. Drops "gm_select_service_admin" and updates
--      "memberships_select_church_admin" so one SELECT policy covers church
--      admins matching groups.church_id, groups.service_id or services.church_id
--      behind a leading (select public.current_user_has_role('church_admin'))
--      guard.
--   5. Preserves the remaining six non-overlapping SELECT policies untouched.
--
-- Tested by supabase/tests/select_policies_speed.test.sql and
-- supabase/tests/consolidate_group_membership_rls.test.sql.
--
-- allow-breaking-migration: Consolidates duplicate group_memberships SELECT policies and splits church-admin writes from reads for performance without changing read or write visibility.

begin;

-- ---------------------------------------------------------------------------
-- 1. SQL helper functions (signatures, ownership, and grants unchanged)
-- ---------------------------------------------------------------------------
create or replace function public.is_church_admin_for_group(gid uuid, uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.users u
    join public.groups g on g.id = gid
    join public.services s on s.id = g.service_id
    where u.id = uid
      and u.roles @> array['church_admin']::text[]
      and u.church_id = s.church_id
  );
$$;

create or replace function public.is_group_leader(gid uuid, uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.group_memberships gm
    where gm.group_id = gid
      and gm.user_id = uid
      and gm.status = 'active'
      and gm.role = 'leader'
  );
$$;

-- ---------------------------------------------------------------------------
-- 2. Drop duplicate own-row SELECT policies (keep gm_read_own)
-- ---------------------------------------------------------------------------
drop policy if exists "Read own memberships" on public.group_memberships;
drop policy if exists "Users can view own memberships" on public.group_memberships;

-- ---------------------------------------------------------------------------
-- 3. Replace FOR ALL church-admin policy with explicit write-only policies
-- ---------------------------------------------------------------------------
drop policy if exists "Church admins can manage group memberships" on public.group_memberships;

drop policy if exists "Church admins can insert group memberships" on public.group_memberships;
create policy "Church admins can insert group memberships" on public.group_memberships
  for insert to authenticated
  with check (public.is_church_admin_for_group(group_id, (select auth.uid())));

drop policy if exists "Church admins can update group memberships" on public.group_memberships;
create policy "Church admins can update group memberships" on public.group_memberships
  for update to authenticated
  using (public.is_church_admin_for_group(group_id, (select auth.uid())))
  with check (public.is_church_admin_for_group(group_id, (select auth.uid())));

drop policy if exists "Church admins can delete group memberships" on public.group_memberships;
create policy "Church admins can delete group memberships" on public.group_memberships
  for delete to authenticated
  using (public.is_church_admin_for_group(group_id, (select auth.uid())));

-- ---------------------------------------------------------------------------
-- 4. Consolidate church-admin SELECT policies into memberships_select_church_admin
-- ---------------------------------------------------------------------------
drop policy if exists "gm_select_service_admin" on public.group_memberships;

alter policy "memberships_select_church_admin" on public.group_memberships
  using (
    (select public.current_user_has_role('church_admin'))
    and exists (
      select 1
      from public.groups g
      left join public.services s on s.id = g.service_id
      where g.id = group_memberships.group_id
        and (
          g.church_id = (select public.current_user_church_id())
          or g.service_id = (select public.current_user_service_id())
          or s.church_id = (select public.current_user_church_id())
        )
    )
  );

commit;

notify pgrst, 'reload schema';
