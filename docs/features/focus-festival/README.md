# Focus Festival (separate app)

> **Summary.** The `focus_festival` schema holds tents, car shares and applications for a separate app Jacob built to help people get to Focus Festival by sharing lifts and tents. It isn't part of VineMe: neither VineMe app reads or writes it. It lives in this database only because that app signed people in with VineMe's Supabase project and `public.users`. Whether to keep, move or drop it is open in [#462](https://github.com/VineMe-App/vineme2.0/issues/462).

- **Status:** Not part of VineMe. Unused by the mobile and web apps. _TODO: confirm whether the Focus Festival app still runs against production and whether production has rows._
- **Apps:** none in this repo. The client is [hugheshallettj/focus-festival-app](https://github.com/hugheshallettj/focus-festival-app).
- **Owner:** Jacob Hughes-Hallett
- **Last verified against code:** 2026-12-07

## What it did

A signed-in user could offer a tent (with capacity and an optional same-sex-only rule) or a car (with departure and return times and a pick-up location). Other users applied for a space. The host or driver approved, rejected or removed applicants, and remaining spaces went down or up to match.

## Where the code is

| Layer | Path |
| --- | --- |
| Schema, tables, approve RPCs | `supabase/migrations/20260701191037_init_focus_festival.sql` |
| `users.gender` column | `supabase/migrations/20260701190432_add_gender_to_users.sql` |
| Columns, RLS | `20260701202641_add_return_time_to_cars.sql`, `20260701210201_add_descriptions_and_rls.sql`, `20260702202957_update_rls_and_views_for_rich_profiles.sql` |
| Views | `20260701212331_create_views_with_security_invoker.sql`, `20260702065827_update_views_with_avatar.sql`, `20260702202957_update_rls_and_views_for_rich_profiles.sql` |
| Grants | `20260702065311_grant_schema_permissions.sql` |
| Withdraw, delete and remove RPCs | `20260702204729_cancel_delete_rpcs.sql`, `20260702205300_remove_member_rpc.sql` |
| Client app | Separate repo (above) |

Nothing under `apps/`, `packages/shared` or `supabase/functions` refers to it, and it isn't in the generated types.

## Data

| Object | What it holds |
| --- | --- |
| `focus_festival.tents` | `host_id` → `users`, capacity, `remaining_spaces`, `same_sex_only`, `gender_required`, description |
| `focus_festival.cars` | `driver_id` → `users`, capacity, `remaining_spaces`, `departure_time`, `return_time`, `location`, description |
| `focus_festival.applications` | `applicant_id` → `users`, `resource_type` (`TENT` / `CAR`), `resource_id`, `status` (`PENDING`, `APPROVED`, `REJECTED`) |
| Views `tents_with_host`, `cars_with_driver`, `applications_with_applicant` | Each row joined to the person's name, gender, avatar, bio, church and service. All `security_invoker = true` |
| RPCs | `approve_tent_application`, `approve_car_application`, `withdraw_application`, `delete_resource`, `remove_member` |

RLS: any signed-in user can read tents and cars; only the host or driver can change them. Applications are visible to the applicant, the host or driver, and (once approved) to every signed-in user.

## How it touches VineMe

- **Profile visibility.** `public.can_view_user()` (`20261122120000_update_users_and_memberships_select_policies.sql`) lets any signed-in user see the profile of anyone who hosts a tent or drives a car, and lets hosts and drivers see their applicants. Remove those clauses if the schema goes.
- **`users.gender`.** Added for same-sex tents. VineMe doesn't use it.
- **Personal data.** Listed in the data map in [security/data-protection.md](../../security/data-protection.md). The views expose church and service, which are special category data.
- **Account deletion.** The three user FKs are `ON DELETE CASCADE`, so deleting a `users` row removes that person's tents, cars and applications and doesn't block deletion. `applications.resource_id` isn't a foreign key, so other people's applications to a deleted tent or car are left behind.
- **Security check.** `scripts/check-db-security.sql` checks this schema alongside `public`.

## Related

- Decision: [#462](https://github.com/VineMe-App/vineme2.0/issues/462)
- [architecture/backend.md](../../architecture/backend.md)
