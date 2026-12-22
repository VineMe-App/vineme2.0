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
  users ||--o| event_publisher_churches : receives
  churches ||--o{ event_publisher_churches : authorises
  churches ||--o{ church_event_listings : publishes
  church_event_listings ||--o{ event_booking_orders : receives
  auth_users ||--o{ event_booking_orders : buys
  event_booking_orders ||--|{ event_booking_admissions : issues
  churches ||--o{ events : hosts
  categories ||--o{ events : groups
```

Other tables: `new_church_requests`, `tickets`, `feature_flag` / `feature_flag_user_ids` (supaflag), and a `focus_festival` schema that belongs to a separate app and isn't used by VineMe (see [features/focus-festival](../features/focus-festival/README.md)).

### Status columns worth knowing

| Table | Column | Values |
| --- | --- | --- |
| `church_event_listings` | `audience`, `is_published` | `church` (default) or `public`. Both start unpublished. |
| `users` | `roles` (`text[]`) | `user`, `church_admin`, `superadmin` |
| `group_memberships` | `role` | `member`, `leader`, `admin` (treated like a leader; none in use) |
| `group_memberships` | `status` | `pending` (a join request), `active`, `inactive`, `archived` |
| `group_memberships` | `journey_status` | `null`/0 no contact yet · 1 reached out · 2 spoken to · 3 attended |
| `groups` | `status` | `pending`, `approved`, `denied`, `closed` |
| `friendships` | `status` | `pending`, `accepted`, `rejected` |

Journey status changes are recorded in `group_membership_notes` with `note_type = 'journey_status_change'`. That table is the only record of *when* a request moved stage.

> The Clergy Dashboard defines its own words on top of these (connected, plugged in, needs help…). Use [apps/web/docs/dashboard/glossary.md](../../apps/web/docs/dashboard/glossary.md) for those, not this table.

## Access control

- **RLS everywhere.** Policies scope rows to the caller's church and role. On `group_memberships`, `trg_group_memberships_guard_protected_columns` stops direct client `UPDATE`s to `id`, `group_id` and `user_id`, allows `created_at` to change only on a self-rejoin, and lets only group leaders, church admins and superadmins change `role` (anyone can step themselves down to `member`). `trg_groups_guard_protected_columns` does the same for `groups.status` and `created_by`.
- **Fast policies.** The clergy dashboard views read `users`, `groups`, `group_memberships` and `group_membership_notes` as the caller, so every policy on those tables runs for every row. Look up the caller's own roles, church and service with the `SECURITY DEFINER` helpers (`current_user_has_role`, `current_user_church_id`, `current_user_service_id`), never with a subquery on `users`, which runs `can_view_user()` on every user row. Outside `users`, wrap `auth.uid()` and those helpers in `(select ...)` so they run once per query. Policies on `users` itself must not contain any subquery, even `(select auth.uid())`: its UPDATE policies read `users`, and Postgres then fails with "infinite recursion detected in policy". See `20261219130000_speed_up_select_policies.sql`.
- **Views** use `security_invoker = true` so RLS applies as the caller. See [ADR-0004](../decisions/0004-rls-and-security-invoker-views.md).
- **RPCs** (`SECURITY DEFINER`) are used where a client needs a controlled, checked operation. The ones called from app code:

| RPC | Called from | Purpose |
| --- | --- | --- |
| `my_church_event_calendar` | mobile | Published listings at the caller’s church, remaining places and only the caller’s ticket codes |
| `reserve_free_church_event` | mobile | Lock one listing, check the audience and capacity, then issue all tickets together |
| `get_event_invitation` | web | Read one published invitation if its audience allows |
| `get_auth_context` | mobile | Resolve the signed-in user's church and roles |
| `get_user_contact_admin` | mobile, web | Contact details lookup for same-church admins, self, or active leaders of an approved group |
| `delete_my_account` | mobile | Self-service account deletion |
| `link_orphaned_user` | mobile | Re-link an auth user to a profile |
| `is_feature_flag_enabled` | mobile | supaflag feature flags (`useFeatureFlag`) |
| `link_service_to_churchsuite_site` | mobile admin | Map a service to a ChurchSuite site |
| `delete_churchsuite_connection` | mobile admin | Remove a church's ChurchSuite credentials |

To refresh this list: `grep -rhoE "\.rpc\(['\"][a-z_]+" apps --include='*.ts*' --exclude-dir=node_modules | sort -u`

### Free event invitations (Events branch)

`church_event_listings` is separate from legacy events. `event_publisher_churches` records the church when an admin role is granted. The migration uses the current church for existing admins. A profile change alone cannot move publishing rights. To transfer them, remove the role, set the correct church and grant the role again. Current church admins can list and create drafts for their own church. Only draft details and publication state are writable, with the host fixed on insert. The publication trigger records the most recent publisher and time and increments the revision. The dashboard checks the reviewed revision on updates. Unpublish before editing.

`get_event_invitation(event_id)` is a read-only security definer function with an empty search path. It returns only the title, start, venue, audience and church name of a published event. Guests can read public invitations. Church-only links require the caller’s current `users.church_id` to match. This uses the same church affiliation as the rest of VineMe. It does not verify attendance or safeguarding clearance.

### Free reservations (Events branch)

The private `event_booking` schema contains `orders` and `admissions`. Both have RLS and deny direct client access. The two authenticated RPCs require the supplied account ID to match `auth.uid()`. They use an empty search path. Orders belong to an account and a listing. Deleting either removes the order and its admissions.

Each account can reserve one to four places in one order per event. The transaction locks the listing before counting admissions. Retrying the same quantity returns the same codes. A different quantity is rejected. Booked public invitations remain in the buyer’s wallet after a change of church. Church-only events require current membership. Unpublishing hides the event and its codes but keeps the reservation. Published tickets remain in the wallet for 24 hours after the event starts.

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
| `push-notify` (deployed as `push-notify-2`) | DB webhook on `notifications` insert; `group-leader-reminder-notifications` | service / self | Expo Push | Sends a push to all of a user's device tokens |
| `group-leader-reminder-notifications` | `pg_cron` job `group-leader-reminder-notifications` | secret key only | — | Nudges leaders about pending requests (3 / 7 / 14 days by journey status); returns aggregate counts only |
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
| Publishing church | `sync_event_publisher_church` on `users` | after insert or role update | SQL only |
| Booked listing guard | `guard_booked_listing` on `church_event_listings` | before audience or capacity edits | Prevent changing an audience after a sale or reducing capacity below tickets issued |
| Publication guard | `guard_event_publication` on `church_event_listings` | before update | SQL only |
| Events immutable columns guard | `BEFORE UPDATE ON events` trigger (`trg_events_guard_immutable_columns`) | on update | SQL only |
| Groups protected columns guard | `BEFORE UPDATE ON groups` trigger (`trg_groups_guard_protected_columns`) | on update | SQL only |
| Friendships immutable columns guard | `BEFORE UPDATE ON friendships` trigger (`trg_friendships_guard_immutable_columns`) | on update | SQL only |
| Group memberships protected columns guard | `BEFORE UPDATE ON group_memberships` trigger (`trg_group_memberships_guard_protected_columns`) | on update | SQL only |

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
