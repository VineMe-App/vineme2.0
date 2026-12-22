# Data protection (UK GDPR)

> **Summary.** What personal data VineMe holds, where it goes, and the data protection checks still open. Membership of a church or group reveals religious belief, which is special category data (UK GDPR Article 9), so every use needs both a lawful basis and an Article 9 condition.

Last verified against code: 2026-11-22

## Data map

A first draft from the schema. _TODO: add who can see each item (from RLS), the retention period and the lawful basis._

| Data | Where | Notes |
| --- | --- | --- |
| Phone number, email | `auth.users` (Supabase Auth) | Phone is the sign-in method ([ADR-0003](../decisions/0003-phone-first-authentication.md)) |
| Name, bio, avatar, gender | `public.users`, Storage (avatars) | `gender` added in `20260701190432_add_gender_to_users.sql` for the Focus Festival app; VineMe doesn't use it |
| Church and service | `users.church_id`, `users.service_id` | **Special category:** implies religious belief |
| Event publishing access | `event_publisher_churches` | Administrator ID and assigned church. Only the administrator can read their own assignment. Removed on role revocation or account deletion. |
| Free bookings (development only) | `event_booking.orders`, `event_booking.admissions` | Account ID, listing, booking time and one random code per place. Attendance can reveal religious belief. Codes are private to the buyer. Account or listing deletion cascades. Confirm retention and privacy notices before rollout. |
| Free listings (Events branch) | `church_event_listings` | Title, venue, time, church and audience appear on published invitations. Capacity, latest publisher ID and publication time stay with church admins. Publisher ID clears on account deletion. No guest lists. Confirm retention before release. |
| Group memberships and join requests | `group_memberships` | **Special category** |
| Follow-up notes | `group_membership_notes` | Free text written by leaders and clergy, so it could contain anything |
| Needs help | `users.cannot_find_group*` | |
| Vulnerable person flag | `users.is_vulnerable` | Safeguarding data, owned by ChurchSuite ([ADR-0005](../decisions/0005-churchsuite-source-of-truth-for-vulnerable-flag.md)) |
| Referrals | `referrals`, plus an account created for the referred person | Entered by someone else, see below |
| Friends | `friendships` | |
| Push tokens, notifications | `user_push_tokens`, `notifications` | |
| Marketing preference | `users.marketing_opt_in` | |
| New church requests | `new_church_requests` (requester name, email and role; church contact name and email) | Sent from the website contact form and the app. `requester_role` and `source` recorded in `20261207120000_capture_production_only_schema.sql` |
| Focus Festival (separate app) | `focus_festival.*` (tents, cars, applications) | Not used by VineMe ([features/focus-festival](../features/focus-festival/README.md)). Includes gender, and views join church and service. Keep or remove: #462 |
| ChurchSuite copy | ChurchSuite contacts | Created or matched by VineMe ([features/churchsuite](../features/churchsuite/README.md)) |

## Suppliers that process personal data

Each one needs a data processing agreement. _TODO: record whether each is in place, and each supplier's hosting region._

| Supplier | What it receives |
| --- | --- |
| Supabase | Everything (database, auth, storage). Production project region: `eu-west-2` (London), checked 2026-12-07. |
| Vercel | Web app traffic; the contact form passes through it. Also hosts website staging, which reads production data through the anon key and each person's login, for Vercel team members only ([deployment](../guides/deployment.md#website-staging-real-data)) |
| SendGrid | Email addresses and email content (exports, contact form, missing-service emails) |
| Twilio | Phone numbers (SMS sign-in codes) |
| Expo Push | Push tokens and notification text |
| Sentry | Error reports, which can include personal data |
| PostHog (EU cloud) | Only after consent: Supabase user ID, role (member, group leader, church admin, superadmin), screens and pages visited, click and scroll positions on public web pages (heatmaps), which app buttons are tapped (component name and test ID, no on-screen text), device and app version. No names, contact details, church, group or safeguarding data; IP addresses discarded ([ADR-0027](../decisions/0027-posthog-product-analytics.md)) |
| ChurchSuite | Contacts and tags |
| Metabase | Read access to the database while it's still in use. It's being retired |
| Mapbox | Address and place search text typed in the mobile app |
| Google (Maps SDK) | Map views in the mobile app. _TODO: confirm whether device location is sent_ |

## Checks to do

- [ ] Complete the data map above: who sees each item, how long it's kept.
- [ ] Lawful basis for each use, including the Article 9 condition for special category data.
- [ ] **Referrals:** someone entered by a friend hasn't consented. Today a referral creates their auth account, sends an invite email and creates a `users` row that would sync to ChurchSuite once the rollout gate is lifted ([features/referrals](../features/referrals/README.md)). Ties into [ADR-0010](../decisions/0010-separate-group-members-from-user-accounts.md).
- [ ] **Join requests** share contact details with leaders by notice, not stored consent ([ADR-0006](../decisions/0006-join-requests-share-contact-details-by-notice.md), still Proposed). Confirm this is covered by the privacy notice.
- [ ] **Account deletion** removes or anonymises everything about the person: `delete_my_account` and `delete-auth-user` in the database, plus ChurchSuite, Sentry, PostHog and email logs. PostHog deletion isn't automated yet (ADR-0027 follow-ups).
- [ ] Privacy notice in the app and on any embed. The website's privacy policy is at `apps/web/app/legal/privacy-policy`.
- [ ] Data processing agreements with every supplier above.
- [ ] Check whether ICO registration is needed.
- [ ] **Website staging** (issue #551): real personal data, including special category data, is shown by code that is reviewed and merged to `dev` but not released. Safeguards: reviewed code only, Vercel login for two people, RLS with their own accounts, no service role key, no data copied. Record the lawful basis (assumed to be the same as running the service, since checking a change before release is part of providing it) once the lawful-basis work above is done.
