-- Speed up the SELECT policies on users, group_memberships, groups and
-- group_membership_notes. Who can read what does not change.
--
-- Why: the 22 Nov policies (20261122120000) made every read of public.users
-- call public.can_view_user() for each row. Several older policies on groups
-- and group_membership_notes look a person up in public.users with a plain
-- subquery, so each of those lookups scanned users under RLS and called
-- can_view_user() on every row, once per group or note checked. The clergy
-- dashboard views (security_invoker) read all four tables, so on the dev
-- project, which has the 22 Nov policies, each dashboard query took seconds.
-- Production still has the old open policies, so it would slow down the same
-- way when they are released.
--
-- What changes:
--   * Lookups of the signed-in user's own roles, church and service use the
--     existing SECURITY DEFINER helpers (current_user_has_role,
--     current_user_church_id, current_user_service_id), which read only the
--     caller's own row, instead of subqueries on public.users under RLS.
--   * Outside public.users, auth.uid() and those helpers are wrapped in
--     (select ...), so Postgres works them out once per statement, not once
--     per row (Supabase's RLS performance advice).
--   * users_select_visible checks the caller's own row and their own church
--     (for church admins) before calling can_view_user(). Both are already
--     allowed by other policies, so the result is the same.
--   * is_church_admin_for_group and is_group_leader are marked STABLE (they
--     only read) and get a fixed search_path.
--
-- ALTER POLICY changes only USING; roles and WITH CHECK stay as they are.
-- The pgTAP test supabase/tests/select_policies_speed.test.sql checks the
-- access rules these policies give.
--
-- allow-breaking-migration: Rewrites SELECT policies on core tables for speed only; every policy admits exactly the same rows as before.

begin;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
alter function public.is_church_admin_for_group(uuid, uuid) stable;
alter function public.is_church_admin_for_group(uuid, uuid) set search_path = public;
alter function public.is_group_leader(uuid, uuid) stable;
alter function public.is_group_leader(uuid, uuid) set search_path = public;

-- ---------------------------------------------------------------------------
-- users
-- ---------------------------------------------------------------------------
-- Policies on users must not use subqueries, not even (select auth.uid()):
-- the UPDATE policies on users read users, and Postgres then reports
-- "infinite recursion detected in policy" for any users policy with a
-- subquery. So these call the helpers directly.
alter policy "users_select_visible" on public.users
  using (
    id = auth.uid()
    or (
      public.current_user_has_role('church_admin')
      and church_id = public.current_user_church_id()
    )
    or public.can_view_user(id)
  );

-- ---------------------------------------------------------------------------
-- groups
-- ---------------------------------------------------------------------------
-- Was: exists (users u join services s ...) where u.id = auth.uid() and u is a
-- church admin of the service's church.
alter policy "Church admins can manage groups" on public.groups
  using (
    (select public.current_user_has_role('church_admin'))
    and exists (
      select 1 from public.services s
      where s.id = groups.service_id
        and s.church_id = (select public.current_user_church_id())
    )
  );

alter policy "groups_select_church_admin" on public.groups
  using (
    (select public.current_user_has_role('church_admin'))
    and church_id = (select public.current_user_church_id())
  );

-- Was: pending and exists (users u where u.id = auth.uid() and u.church_id =
-- groups.church_id and u is a church admin).
alter policy "groups_select_church_admin_pending" on public.groups
  using (
    status = 'pending'
    and (select public.current_user_has_role('church_admin'))
    and church_id = (select public.current_user_church_id())
  );

alter policy "groups_select_creator_pending" on public.groups
  using (created_by = (select auth.uid()) and status = 'pending');

-- ---------------------------------------------------------------------------
-- group_memberships
-- ---------------------------------------------------------------------------
alter policy "Church admins can manage group memberships" on public.group_memberships
  using (public.is_church_admin_for_group(group_id, (select auth.uid())));

alter policy "Leaders can view group memberships" on public.group_memberships
  using (public.is_group_leader(group_id, (select auth.uid())));

alter policy "Read own memberships" on public.group_memberships
  using ((select auth.uid()) = user_id);

alter policy "Users can view own memberships" on public.group_memberships
  using ((select auth.uid()) = user_id);

alter policy "gm_read_own" on public.group_memberships
  using (user_id = (select auth.uid()));

alter policy "gm_select_friends" on public.group_memberships
  using (
    status = 'active'
    and exists (
      select 1 from public.friendships f
      where f.status = 'accepted'
        and (
          (f.user_id = (select auth.uid()) and f.friend_id = group_memberships.user_id)
          or (f.friend_id = (select auth.uid()) and f.user_id = group_memberships.user_id)
        )
    )
  );

alter policy "gm_select_same_church_active" on public.group_memberships
  using (
    status = 'active'
    and exists (
      select 1 from public.groups g
      where g.id = group_memberships.group_id
        and g.status = 'approved'
        and g.church_id is not null
        and g.church_id = (select public.current_user_church_id())
    )
  );

alter policy "gm_select_service_admin" on public.group_memberships
  using (
    (select public.current_user_has_role('church_admin'))
    and exists (
      select 1 from public.groups g
      where g.id = group_memberships.group_id
        and g.service_id = (select public.current_user_service_id())
    )
  );

alter policy "gm_select_superadmin" on public.group_memberships
  using ((select public.current_user_has_role('superadmin')));

alter policy "memberships_select_church_admin" on public.group_memberships
  using (
    (select public.current_user_has_role('church_admin'))
    and exists (
      select 1 from public.groups g
      where g.id = group_memberships.group_id
        and g.church_id = (select public.current_user_church_id())
    )
  );

-- ---------------------------------------------------------------------------
-- group_membership_notes
-- ---------------------------------------------------------------------------
-- Was: exists (users admin join groups g ...) where admin.id = auth.uid(), admin
-- is a church admin with a service, and the note's group is in that service.
alter policy "Church admins can read group membership notes for their service" on public.group_membership_notes
  using (
    (select public.current_user_has_role('church_admin'))
    and (select public.current_user_service_id()) is not null
    and exists (
      select 1 from public.groups g
      where g.id = group_membership_notes.group_id
        and g.service_id = (select public.current_user_service_id())
    )
  );

alter policy "Group leaders can view notes for their group members" on public.group_membership_notes
  using (
    exists (
      select 1 from public.group_memberships gm
      where gm.group_id = group_membership_notes.group_id
        and gm.user_id = (select auth.uid())
        and gm.role = any (array['leader', 'admin'])
        and gm.status = 'active'
    )
  );

commit;

notify pgrst, 'reload schema';
