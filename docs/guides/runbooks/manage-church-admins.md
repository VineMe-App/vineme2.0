# Manage church admins (add or remove)

> **Summary.** Only the VineMe team adds and removes church admins for now (a dashboard screen can come later in #408). Because `public.church_admins` is the authoritative source of truth for backend authorisation while the mobile app still reads `public.users.roles`, **always update both tables together in a single transaction**.

## Before you start

- Run these queries in the Supabase SQL Editor (or via `psql` using a privileged role). Clients cannot write to `public.church_admins` or `public.users.roles`.
- Never commit or paste real people's names, emails, phone numbers or production UUIDs into the repo, issues or PRs.
- Before running, gather the three placeholder values for the target environment:
  - `<user-uuid>` — the user's `id` in `public.users`
  - `<church-uuid>` — the church's `id` in `public.churches`
  - `<service-uuid>` — the service's `id` in `public.services` (must belong to `<church-uuid>`, or `NULL` if the admin is not scoped to a single service)

## Add (or update) a church admin

Run the entire block as one transaction so `public.church_admins` and `public.users.roles` stay in step:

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

-- 2. Ensure 'church_admin' is present in public.users.roles for the mobile app.
update public.users
set roles = array_append(coalesce(roles, array['user']::text[]), 'church_admin')
where id = '<user-uuid>'::uuid
  and not ('church_admin' = any (coalesce(roles, '{}'::text[])));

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

Run this check after adding or removing an admin; both queries should return zero rows:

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
```

## Related

- [ADR-0026: Store church admin tenant scope in a dedicated `public.church_admins` table](../../decisions/0026-church-admins-tenant-scope-table.md)
- [Backend access control](../../architecture/backend.md#access-control)
