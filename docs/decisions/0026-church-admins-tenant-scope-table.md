# ADR-0026: Store church admin tenant scope in a dedicated `public.church_admins` table

> **Summary.** Decouple church-admin tenant authorisation from client-editable profile columns on `public.users` by storing authoritative `(user_id, church_id, service_id)` assignments in a service-role-managed `public.church_admins` table and locking `users.church_id` and `users.service_id` against direct client changes after onboarding.

- **Status:** Proposed
- **Date:** 2026-12-18

## Context

Previously, church-admin RLS policies, dashboard views (`dashboard_requests`, `dashboard_people`), `SECURITY DEFINER` RPCs (`get_user_contact_admin`, `create_churchsuite_connection`, `delete_churchsuite_connection`, `link_service_to_churchsuite_site`, `approve_group_atomic`, `decline_group_atomic`), and church-admin Edge Functions determined a caller's administrative tenant scope from `public.users.church_id` and `public.users.service_id`.

Because `public.guard_users_protected_columns()` only protected `roles` and `churchsuite_id`, an authenticated user could update their own `users.church_id` and `users.service_id` directly through PostgREST. A `church_admin` could thereby gain administrative read/write access to another church tenant, and a regular user could enumerate another church's member directory (`can_view_user`) and group memberships (`gm_select_same_church_active`).

## Decision

1. Create a dedicated `public.church_admins(user_id, church_id, service_id)` table with RLS enabled, `SELECT` allowed only for the caller's own rows (`user_id = auth.uid()`), and no client `INSERT`, `UPDATE`, or `DELETE` privileges. Backfill it from existing `public.users` rows containing `church_admin` in `roles`.
2. Add `SECURITY DEFINER` helper functions `public.is_church_admin_of(uuid)` and `public.is_service_admin_of(uuid)` backed by `public.church_admins`, and update all church-admin RLS policies, dashboard views, `SECURITY DEFINER` RPCs, and church-admin Edge Functions to authorise strictly against `public.church_admins`.
3. Update `public.guard_users_protected_columns()` so `anon` and `authenticated` callers cannot modify `church_id` or `service_id` on `UPDATE` once set (allowing initial assignment only when the column is `NULL` or when `old.church_id` is `REQUESTED_CHURCH_ID`). `service_role`, `postgres`, and `SECURITY DEFINER` maintenance functions remain able to update these columns.

## Consequences

- **Stronger tenant isolation:** Administrative privileges are decoupled from profile columns; even if `users.church_id` differs from `church_admins.church_id`, every admin RLS policy, view, RPC, and Edge Function authorises strictly against `public.church_admins`.
- **Onboarding preserved:** New users with `church_id IS NULL` (or `REQUESTED_CHURCH_ID`) can still complete mobile onboarding without client changes.
- **Operational requirement:** Granting or changing church-admin scope must now update `public.church_admins` via `service_role` or a database migration/RPC rather than only updating `public.users`.
- **Rollout order:** Deploy the database migration (creating and backfilling `public.church_admins`) before or atomically with the updated Edge Functions.
