# Backend: Supabase

> **Summary.** One Supabase project serves both apps. Most reads and writes go straight from the client through PostgREST, protected by RLS. Privileged work (deleting auth users, creating referred users, anything with ChurchSuite or SendGrid secrets) runs in Edge Functions. Background jobs are `pg_cron` schedules and Postgres triggers that call Edge Functions over `pg_net`.

Last verified against code: 2026-12-20

## Layout

```text
supabase/
├── config.toml           # Local stack config, auth (Twilio SMS, test OTPs), per-function settings
├── migrations/           # The ONLY way schema, RLS, views, RPCs, triggers and cron change
├── migrations-archived/  # Superseded migrations. Never edit or re-run.
├── seed.sql              # Local seed data, loaded by `npm run db:reset`
└── functions/
    ├── _shared/          # Shared Deno modules (e.g. churchsuite.ts)
    └── <name>/index.ts   # One folder per Edge Function, with a deno.json import map
```

Generated types: `npm run db:types` writes to `packages/shared/src/database.types.ts`, consumed via `@vineme/shared`.

## Data model (core)

The ER diagram shows the main relationships only. The migrations are the source of truth.

```mermaid
erDiagram
  churches ||--o{ services : has
  churches ||--o{ groups : has
  churches ||--o{ users : "belongs to"
  users ||--o{ church_admins : "administers"
  churches ||--o{ church_admins : "managed by"
  services ||--o{ groups : "meets at"
  groups ||--o{ group_memberships : has
  users ||--o{ group_memberships : "requests / joins"
  group_memberships ||--o{ group_membership_notes : "history & notes"
  users ||--o{ referrals : "refers / is referred"
  groups |o--o{ referrals : "optional target"
  users ||--o{ friendships : has
  users ||--o{ notifications : receives
  users ||--|| user_notification_settings : has
  users ||--o{ user_push_tokens : registers
  churches ||--o| churchsuite_connections : "linked to"
  churches ||--o{ events : hosts
  categories ||--o{ events : groups
```

Other tables: `new_church_requests` (someone who requests a church while onboarding joins a hidden placeholder church as a normal user, until the VineMe team sets theirs up), `tickets`, `feature_flag` / `feature_flag_user_ids` (supaflag), and a `focus_festival` schema that belongs to a separate app and isn't used by VineMe (see [features/focus-festival](../features/focus-festival/README.md)).

### Status columns worth knowing

| Table | Column | Values |
| --- | --- | --- |
| `users` | `roles` (`text[]`) | `user`, `church_admin`, `superadmin` |
| `group_memberships` | `role` | `member`, `leader`, `admin` (treated like a leader; none in use) |
| `group_memberships` | `status` | `pending` (a join request), `active`, `inactive`, `archived` |
| `group_memberships` | `journey_status` | `null`/0 no contact yet · 1 reached out · 2 spoken to · 3 attended |
| `groups` | `status` | `pending`, `approved`, `denied`, `closed` |
| `friendships` | `status` | `pending`, `accepted`, `rejected` |

Journey status changes are recorded in `group_membership_notes` with `note_type = 'journey_status_change'`. That table is the only record of *when* a request moved stage.

`note_type = 'clergy_note'` is a note written by clergy on the dashboard; `spoken_to` is their "I've spoken to them" tick, which restarts the follow-up clock and the wait before `group-leader-reminder-notifications` nudges the leaders. `acted_as` says whether the author was acting as the group's leader (`leader`) or as a church admin (`admin`). For notes the app inserts, `trg_group_membership_notes_acted_as` fills it in, whatever the client sends. It's empty on notes from before January 2027 and on a member's own leave note.

> The Clergy Dashboard defines its own words on top of these (connected, plugged in, needs help…). Use [apps/web/docs/dashboard/glossary.md](../../apps/web/docs/dashboard/glossary.md) for those, not this table.

## Access control

- **RLS everywhere.** Policies scope rows to the caller's church and role. Church-admin tenant scope is stored in the service-role-managed `public.church_admins` table and checked via `current_user_is_church_admin()`, `is_church_admin_of(uuid)`, `is_service_admin_of(uuid)`, and `is_church_admin_for_group(gid, uid)` rather than editable columns on `public.users` ([ADR-0026](../decisions/0026-church-admins-tenant-scope-table.md); managed via [runbook](../guides/runbooks/manage-church-admins.md)). On `group_memberships`, `trg_group_memberships_guard_protected_columns` stops direct client `UPDATE`s to `id`, `group_id` and `user_id`, allows `created_at` to change only on a self-rejoin, and lets only group leaders, church admins and superadmins change `role` (anyone can step themselves down to `member`). `trg_groups_guard_protected_columns` does the same for `groups.status` and `created_by`. On `users`, `trg_users_guard_protected_columns` stops clients changing `roles` or `churchsuite_id`, undoing `onboarding_complete`, or changing `church_id` and `service_id` once onboarding is complete (or at all, for church admins and superadmins).
- **Fast policies.** The clergy dashboard views read `users`, `groups`, `group_memberships` and `group_membership_notes` as the caller, so every policy on those tables runs for every row. Look up the caller's own roles, church, service and church-admin scope with the `SECURITY DEFINER` helpers (`current_user_has_role`, `current_user_church_id`, `current_user_service_id`, `current_user_is_church_admin`, `is_church_admin_of`, `is_service_admin_of`), never with a subquery on `users`, which runs `can_view_user()` on every user row. Outside `users`, wrap `auth.uid()` and those helpers in `(select ...)` so they run once per query. Policies on `users` itself must not contain any subquery, even `(select auth.uid())`: its UPDATE policies read `users`, and Postgres then fails with "infinite recursion detected in policy". See `20261219130000_speed_up_select_policies.sql`, `20261220160000_consolidate_group_membership_rls_policies.sql`, and `20270101190000_decouple_church_admin_tenant_scope.sql`.
- **Views** use `security_invoker = true` so RLS applies as the caller. See [ADR-0004](../decisions/0004-rls-and-security-invoker-views.md).
- **RPCs** (`SECURITY DEFINER`) are used where a client needs a controlled, checked operation. The ones called from app code:

| RPC | Called from | Purpose |
| --- | --- | --- |
| `get_auth_context` | mobile | Resolve the signed-in user's church and roles |
| `get_user_contact_admin` | mobile, web | Contact details lookup for same-church admins, self, or active leaders of an approved group |
| `delete_my_account` | mobile | Self-service account deletion |
| `link_orphaned_user` | mobile | Re-link an auth user to a profile |
| `is_feature_flag_enabled` | mobile | supaflag feature flags (`useFeatureFlag`) |
| `set_join_request_stage` | web | Move a pending request to another stage, as a church admin for the group. Refuses if the request has moved since the page loaded |
| `add_join_request_to_group` | web | Add someone who has attended |
| `archive_join_request` | web | Archive a pending request with a reason |
| `add_clergy_note` | web | Add a clergy note, with or without the "I've spoken to them" tick |
| `link_service_to_churchsuite_site` | mobile admin | Map a service to a ChurchSuite site |
| `delete_churchsuite_connection` | mobile admin | Remove a church's ChurchSuite credentials |

To refresh this list: `grep -rhoE "\.rpc\(['\"][a-z_]+" apps --include='*.ts*' --exclude-dir=node_modules | sort -u`

## Auth

- **Mobile:** phone-first sign up / sign in with SMS OTP (`signInWithOtp` in `apps/mobile/src/services/auth.ts`), with email verification as a second factor. SMS goes through Twilio. Locally, fixed test OTPs are mapped in `supabase/config.toml`. See [ADR-0003](../decisions/0003-phone-first-authentication.md).
- **Web dashboard:** admin sign-in via `apps/web/components/auth/AdminLoginForm.tsx`, gated by `AdminGate`.
- **Dev only:** `dev-impersonate-user` lets developers sign in as a seeded dummy user without an OTP. It fails closed: it needs `ALLOW_DEV_IMPERSONATION=true`, runs only on the local stack or a project listed in `DEV_IMPERSONATION_PROJECT_REFS`, refuses the production project in code, and only lists or signs in auth users with `app_metadata.seed = true` ([dummy data](../guides/dummy-data.md)). It must never be deployed to production. See [environment setup](../guides/environment-setup.md#edge-functions).

```mermaid
sequenceDiagram
  actor U as User
  participant M as Mobile app
  participant A as Supabase Auth
  participant T as Twilio
  participant DB as Postgres
  U->>M: Enter phone number
  M->>A: signInWithOtp({ phone })
  A->>T: Send SMS code
  T-->>U: SMS
  U->>M: Enter code
  M->>A: verifyOtp
  A-->>M: Session (JWT)
  M->>DB: rpc get_auth_context
  DB-->>M: church, roles
```

## Edge Functions

| Function | Trigger / caller | Auth | External | What it does |
| --- | --- | --- | --- | --- |
| `create-referred-user` | mobile `services/referrals.ts` | user JWT | — | Creates an auth user and `public.users` profile for someone being referred |
| `delete-auth-user` | mobile `services/users.ts` | user JWT | — | Deletes from `auth.users` via the Admin API |
| `push-notify` (deployed as `push-notify-2`) | DB webhook on `notifications` insert; `group-leader-reminder-notifications` | service / self | Expo Push | Sends a push to all of a user's device tokens, unless they switched push notifications off |
| `group-leader-reminder-notifications` | `pg_cron` job `group-leader-reminder-notifications` | secret key only | — | Nudges leaders about pending requests (3 / 7 / 14 days by journey status); skips leaders with "Join requests" off; returns aggregate counts only |
| `notify-missing-service` | _caller not found in app code; check before changing_ | — | SendGrid | Emails the team when a user's service is missing |
| `export-groups-csv` | mobile admin `ExportGroupsCsv.tsx` | church admin JWT | SendGrid | Exports groups and members as ChurchSuite import CSVs (download or email) |
| `create-churchsuite-connection` | mobile `admin/churchsuite.tsx` | church admin JWT | ChurchSuite | Stores credentials and provisions VineMe tags |
| `get-churchsuite-sites` | mobile `admin/churchsuite.tsx` | user JWT | ChurchSuite | Lists ChurchSuite sites for mapping to services |
| `list-churchsuite-vineme-contacts` | mobile `admin/churchsuite.tsx` | church admin JWT | ChurchSuite | Lists contacts VineMe created or matched |
| `create-churchsuite-contact` | Postgres trigger on `users` (church set, not yet linked) | webhook secret | ChurchSuite | Creates or matches a ChurchSuite contact and stores `churchsuite_id` |
| `mark-user-vulnerable` | church admin (_no caller in app code yet_) | church admin JWT | ChurchSuite | Sets `users.is_vulnerable` and applies the Vulnerable Person tag |
| `sync-churchsuite-vulnerable-tags` | `pg_cron` daily job, or a church admin | webhook secret or JWT | ChurchSuite | Reconciles `is_vulnerable` from ChurchSuite (ChurchSuite wins) |
| `dev-impersonate-user` | mobile devtools | none (fails closed: opt-in secret, dev allowlist, seed users only) | — | Dev-only sign in as a seeded dummy user. Never deployed to production |

Per-function settings (`verify_jwt`, entrypoint, import map) live in `supabase/config.toml`. Each function's header comment is the detailed reference. Keep it up to date. How-to: [guides/edge-functions.md](../guides/edge-functions.md).

## Background jobs

| Job | Mechanism | Schedule | Calls |
| --- | --- | --- | --- |
| `sync-churchsuite-vulnerable-tags-daily` | `pg_cron` → `trigger_sync_all_churchsuite_vulnerable_tags()` → `pg_net` | Read from Vault secret (re-apply with `reschedule_churchsuite_vulnerable_tags_sync()`) | `sync-churchsuite-vulnerable-tags` |
| `group-leader-reminder-notifications` | `pg_cron` → `trigger_group_leader_reminder_notifications()` → `pg_net` | Read from Vault secret | `group-leader-reminder-notifications` |
| ChurchSuite contact sync | `AFTER INSERT/UPDATE OF church_id ON users` trigger | on change | `create-churchsuite-contact` |
| Push on new notification | Database webhook on `notifications` insert (commented out in the initial migration, so it's configured in the Supabase dashboard; confirm it there) | on insert | `push-notify-2` |
| Default notification settings | `AFTER INSERT ON users` trigger | on insert | SQL only |
| In-app notification triggers | `AFTER INSERT/UPDATE/DELETE` triggers on `friendships`, `groups`, `users`, `group_memberships` (`trg_notify_on_*`) | on change | SQL only (`public.notifications`) |
| Events immutable columns guard | `BEFORE UPDATE ON events` trigger (`trg_events_guard_immutable_columns`) | on update | SQL only |
| Groups protected columns guard | `BEFORE UPDATE ON groups` trigger (`trg_groups_guard_protected_columns`) | on update | SQL only |
| Friendships immutable columns guard | `BEFORE UPDATE ON friendships` trigger (`trg_friendships_guard_immutable_columns`) | on update | SQL only |
| Group memberships protected columns guard | `BEFORE UPDATE ON group_memberships` trigger (`trg_group_memberships_guard_protected_columns`) | on update | SQL only |
| Who a follow-up note's author acted as | `BEFORE INSERT ON group_membership_notes` trigger (`trg_group_membership_notes_acted_as`) | on insert | SQL only |

Local helpers: `npm run cron:status`, `npm run cron:disable`, `npm run cron:enable`.

## Join request lifecycle

```mermaid
stateDiagram-v2
  [*] --> pending: Member requests to join (or is referred)
  state pending {
    [*] --> NoContact
    NoContact --> ReachedOut: leader logs contact (journey 1)
    ReachedOut --> SpokenTo: journey 2
    SpokenTo --> Attended: journey 3
  }
  pending --> active: Leader accepts
  pending --> archived: Closed with reason
  active --> inactive
  active --> archived
```

Reminders: `group-leader-reminder-notifications` nudges the leader when a request has sat at a stage for longer than 3 days (no contact), 7 days (reached out) or 14 days (spoken to). The thresholds are hard-coded constants for now.
