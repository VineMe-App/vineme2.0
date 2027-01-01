-- Add targeted B-tree and partial indexes for RLS visibility checks and
-- church-scoped queries.
--
-- Why:
--   * Church-scoped web dashboard queries (apps/web/lib/dashboard/queries.ts)
--     filter public.users by church_id and public.groups by (church_id, status),
--     which previously lacked indexes and triggered sequential scans.
--   * Non-admin reads and cross-church rows still evaluate public.can_view_user(id)
--     per row across group_memberships, referrals, events, and focus_festival
--     tables. Indexing those foreign keys and filter columns replaces sequential
--     scans with index lookups without altering any RLS policy or access rule.
--
-- Strictly additive: no policies, functions, views, or table definitions change.

begin;

-- Church-scoped member queries and church admin visibility checks
create index if not exists idx_users_church_id
  on public.users (church_id);

-- Approved and pending group lookups by church
create index if not exists idx_groups_church_id_status
  on public.groups (church_id, status);

-- Active-leader and shared-group membership checks in public.can_view_user
create index if not exists idx_group_memberships_user_status_group
  on public.group_memberships (user_id, status, group_id);

-- Referrer and referred-user checks in public.can_view_user
create index if not exists idx_referrals_referred_by_user_id
  on public.referrals (referred_by_user_id);

create index if not exists idx_referrals_referred_user_id
  on public.referrals (referred_user_id);

-- Public-event host checks in public.can_view_user
create index if not exists idx_events_host_id_public
  on public.events (host_id)
  where is_public = true;

-- Focus Festival host, driver, and applicant lookups in public.can_view_user
create index if not exists idx_focus_festival_tents_host_id
  on focus_festival.tents (host_id);

create index if not exists idx_focus_festival_cars_driver_id
  on focus_festival.cars (driver_id);

create index if not exists idx_focus_festival_applications_applicant_resource
  on focus_festival.applications (applicant_id, resource_id);

commit;
