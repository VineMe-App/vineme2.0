# ADR-0026: Store church admin tenant scope in a dedicated `public.church_admins` table

> **Summary.** Decouple church-admin tenant authorisation from client-editable profile columns on `public.users` by storing authoritative `(user_id, church_id, service_id)` assignments in a service-role-managed `public.church_admins` table.

- **Status:** Proposed
- **Date:** 2026-12-18 (updated 2027-01-01)

## Context

Previously, church-admin RLS policies, dashboard views (`dashboard_requests`, `dashboard_people`), `SECURITY DEFINER` RPCs (`get_user_contact_admin`, `create_churchsuite_connection`, `delete_churchsuite_connection`, `link_service_to_churchsuite_site`, `approve_group_atomic`, `decline_group_atomic`), admin notification triggers, and church-admin Edge Functions determined a caller's administrative tenant scope from `public.users.church_id` and `public.users.service_id`.

Because `public.users.church_id` and `public.users.service_id` are profile columns on `public.users`, relying on them for administrative tenant scope coupled admin authorisation to user-editable profile data. Keeping `users.church_id` and `users.service_id` fixed after onboarding is handled separately in #618; this ADR addresses the administrative tenant scope itself.

## Decision

1. **Dedicated `public.church_admins` table:** Create `public.church_admins(user_id, church_id, service_id)` with a composite foreign key `(service_id, church_id) -> public.services(id, church_id) ON DELETE SET NULL (service_id)` so `service_id` must belong to `church_id`, RLS enabled, `SELECT` allowed only for the caller's own rows (`user_id = (select auth.uid())`), and no client `INSERT`, `UPDATE`, or `DELETE` privileges. Backfill it from existing `public.users` rows containing `'church_admin'` in `roles`, skipping the `#620` placeholder church (`c7796e35-ebf2-460a-a2a3-9e1c053b4561`) and leaving `service_id` empty where `users.service_id` does not belong to `users.church_id`.
2. **Authoritative backend helpers and policies:** Add `SECURITY DEFINER` `LANGUAGE sql STABLE` helper functions `public.current_user_is_church_admin()`, `public.is_church_admin_of(uuid)`, and `public.is_service_admin_of(uuid)` backed by `public.church_admins`, and update `public.is_church_admin_for_group(gid uuid, uid uuid)` (preserving its name, arguments, and SQL metadata for dashboard work in #419), all church-admin RLS policies, dashboard views, `SECURITY DEFINER` RPCs, admin notification triggers, and church-admin Edge Functions to authorise strictly against `public.church_admins`.
3. **Team-operated administration via runbook:** Clients never write to `public.church_admins`. For now, only the VineMe team adds and removes church admins using the repeatable SQL runbook in [docs/guides/runbooks/manage-church-admins.md](../guides/runbooks/manage-church-admins.md), which updates `public.church_admins` and `public.users` (`roles`, `church_id`, and `service_id`) together in a single transaction because the mobile app still reads `users.roles` and the dashboard still reads `users.church_id` and `users.service_id`. A dashboard screen for managing church admins can come later (#408).
4. **Separate profile-column locking:** Locking `users.church_id` and `users.service_id` against direct client changes after onboarding ships separately in #618 (`guard_users_protected_columns()` is out of scope for this change).

## Consequences

- **Stronger tenant isolation:** Administrative privileges are decoupled from profile columns; even if `users.church_id` or `users.service_id` differs from `church_admins`, every admin RLS policy, view, RPC, notification trigger, and Edge Function authorises strictly against `public.church_admins`.
- **Repeatable operations:** Adding or removing a church admin follows the documented transactional runbook so `public.church_admins` and `public.users.roles` stay in sync (verified by pgTAP tests in `supabase/tests/church_admins_tenant_scope.test.sql`).
- **Future self-service ready:** Because `public.church_admins` already holds one row per `(user_id, church_id)` with optional `service_id`, a future admin-management dashboard screen (#408) can build on top of it without schema rework.
- **Own `id` as primary key:** `(user_id, church_id)` is a unique constraint, not the primary key. As the primary key it made PostgREST see a second users–churches relationship, so every request embedding `churches` in `users` failed, including the profile request in app versions already in the stores (fixed in `20270101193000_keep_church_admins_out_of_api_joins.sql`).
- **Rollout order:** Deploy the database migration (creating and backfilling `public.church_admins`) before or atomically with the updated Edge Functions.
