# Manage church admins (add or remove)

> **Summary.** Only the VineMe team adds and removes church admins for now (a dashboard screen can come later in #408). Because `public.church_admins` is the authoritative source of truth for backend authorisation while the mobile app still reads `public.users.roles` and the dashboard still reads `public.users.church_id` and `public.users.service_id`, **always update `public.church_admins` and `public.users` together in a single transaction** so the admin's profile has the same church and service as their `church_admins` row.

## Before you start

- Run these queries in the Supabase SQL Editor (or via `psql` using a privileged role). Clients cannot write to `public.church_admins` or `public.users.roles`.
- Never commit or paste real people's names, emails, phone numbers or production UUIDs into the repo, issues or PRs.
- Before running, gather the three placeholder values for the target environment:
  - `<user-uuid>` — the user's `id` in `public.users`
  - `<church-uuid>` — the church's `id` in `public.churches`
  - `<service-uuid>` — the service's `id` in `public.services` (must belong to `<church-uuid>`, enforced by the database, or `NULL` if the admin is not scoped to a single service)

## Add (or update) a church admin

Run the entire block as one transaction so `public.church_admins` and `public.users` (`roles`, `church_id`, and `service_id`) stay in step. The dashboard still reads `users.church_id` and `users.service_id`, so an admin's profile must have the same church and service as their `church_admins` row (if an admin manages more than one church, set `users.church_id` and `users.service_id` to their primary church and service):

```sql
begin;

-- 1. Grant (or update) authoritative church-admin tenant scope.
insert into public.church_admins (user_id, church_id, service_id)
values (
  '<user-uuid>'::uuid,
  '<church-uuid>'::uuid,
  '<service-uuid>'::uuid
)
on conflict (user_id, church_id) do update
  set service_id = excluded.service_id,
      updated_at = now();

-- 2. Keep public.users in step: ensure 'church_admin' is in roles (for the
--    mobile app) and match church_id and service_id (for the dashboard).
update public.users
set roles = case
      when 'church_admin' = any (coalesce(roles, '{}'::text[])) then roles
      else array_append(coalesce(roles, array['user']::text[]), 'church_admin')
    end,
    church_id = '<church-uuid>'::uuid,
    service_id = '<service-uuid>'::uuid
where id = '<user-uuid>'::uuid;

commit;
```

## Remove a church admin

Run the entire block as one transaction. If the user is a church admin at more than one church, removing one church keeps `'church_admin'` in `public.users.roles` until their last `public.church_admins` row is removed:

```sql
begin;

-- 1. Revoke authoritative church-admin tenant scope for this church.
delete from public.church_admins
where user_id = '<user-uuid>'::uuid
  and church_id = '<church-uuid>'::uuid;

-- 2. Remove 'church_admin' from public.users.roles when no church_admins rows remain.
update public.users u
set roles = array_remove(u.roles, 'church_admin')
where u.id = '<user-uuid>'::uuid
  and 'church_admin' = any (coalesce(u.roles, '{}'::text[]))
  and not exists (
    select 1
    from public.church_admins ca
    where ca.user_id = u.id
  );

commit;
```

## Verify both tables are in step

Run this check after adding or removing an admin; all three queries should return zero rows (for multi-church admins, only their non-primary church rows will appear in the third query):

```sql
-- Users with 'church_admin' in users.roles but no row in public.church_admins
select u.id
from public.users u
where 'church_admin' = any (coalesce(u.roles, '{}'::text[]))
  and not exists (
    select 1 from public.church_admins ca where ca.user_id = u.id
  );

-- Rows in public.church_admins whose user is missing 'church_admin' in users.roles
select ca.user_id, ca.church_id, ca.service_id
from public.church_admins ca
join public.users u on u.id = ca.user_id
where not ('church_admin' = any (coalesce(u.roles, '{}'::text[])));

-- Admins whose users.church_id or users.service_id differs from their public.church_admins row
-- (the dashboard still reads users.church_id and users.service_id)
select
  ca.user_id,
  ca.church_id as admin_church_id,
  u.church_id as profile_church_id,
  ca.service_id as admin_service_id,
  u.service_id as profile_service_id
from public.church_admins ca
join public.users u on u.id = ca.user_id
where u.church_id is distinct from ca.church_id
   or u.service_id is distinct from ca.service_id;
```

## Related

- [ADR-0026: Store church admin tenant scope in a dedicated `public.church_admins` table](../../decisions/0026-church-admins-tenant-scope-table.md)
- [Backend access control](../../architecture/backend.md#access-control)
