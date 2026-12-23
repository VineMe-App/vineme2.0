# Events and ticketing

> **Phase 2 proposal.** A church administrator shares an invitation. Someone without a VineMe account books two free places and sends one ticket to a friend. They arrive separately and the door team admits each of them once.

This is the first journey to test, tracked in [#597](https://github.com/VineMe-App/vineme2.0/issues/597). The screens below use fictional data. The Events branch includes dashboard publishing, web invitations and an opt-in mobile booking flow. Events stay out of the current [release](../../product/roadmap.md).

## Test an Events pull request

Scan the [Expo QR code](../../guides/test-a-pr-on-your-phone.md) in the PR comment to open VineMe (Dev). On a PR targeting `feat/597-events`, the new QR update uses VineMe Events. Older QR codes can still open the sample calendar. The default Vercel preview uses shared dev unless the PR head has the overrides below. A successful Supabase PR check alone does not connect either client to a migrated database.

### Connect the isolated Events project

1. Use a separate Supabase project for dummy data only. Before replaying migrations, set its Vault `edge_functions_base_url` to its own functions URL. An older migration defaults to the production URL if this value is absent. Leave outbound integrations and their credentials disabled.
2. Apply the repository migrations in order to the new project. Load `supabase/seed.sql` with `vineme.seed_target` set to `hosted` in the same session. Verify the functions URL still belongs to the isolated project. Disable sign-ups and configure the [seeded test accounts](../../guides/dummy-data.md) for test OTP sign-in.
3. In Vercel Preview, set `EVENTS_SUPABASE_URL` and `EVENTS_SUPABASE_PUBLISHABLE_KEY` **only for the PR head branch** with the Events project URL and publishable key. Redeploy each affected preview. Keep default Preview, staging and production settings unchanged.
4. For PRs targeting `feat/597-events`, the Expo update uses VineMe Events. The build uses the pair above if set in EAS **development**. Otherwise the build uses the existing Supabase access token to read the project's designated publishable key by ID. If the lookup fails, configure the public pair in EAS development. A missing or invalid setting stops the Events update. The workflow checks both exported bundles before sharing the QR code. Push a new commit to refresh the preview. Other PRs keep the regular development settings.
5. Sign in as Alex Admin in the web dashboard and Mo Member on the phone. Follow the booking checks below. When retiring the project, remove both EAS variables and every branch override, then regenerate affected previews.

## Try the connected mobile preview

1. Use a local Supabase database with the publishing and free booking migrations and synthetic users. Point the web and mobile clients at that same local project. Leave the shared dev and production projects unchanged.
2. In **Dashboard → Events**, publish a future free event with two places. Church only is the default.
3. In `apps/mobile/.env`, set `EXPO_PUBLIC_EVENT_BOOKINGS=true`. Restart Metro and sign in to VineMe (Dev) with a member of the same church. The default preview still uses sample events.
4. Reserve both places. Check the two codes under **My tickets**, return via Home and reopen the app. Sign in as another member and check that the event is sold out and the tickets are private.
5. Unpublish the event and refresh. Its invitation and tickets disappear. Republish to restore the same booking.

This first connected flow is for existing accounts and one type of free ticket. The web invitation is read-only. Guest checkout, order emails, ticket sharing, cancellation, offline storage, payment and door admission remain proposals.

## Compatibility with earlier releases

The Supabase check on PRs targeting `feat/597-events` runs migrations and database tests locally on the CI runner for database changes. It has no deployment step. After review, pushing to that integration branch runs [Supabase Events Deploy](../../guides/deployment.md) against VineMe Events. Existing bookings and drafts survive normal deployments.

Run the current release branch’s database suite and `supabase/tests/events_legacy_compatibility.test.sql` on a seeded local copy before and after adding the Events migrations. Compare results for profile creation, upsert, legacy registration with a supplied code and joined ticket reads. Run the migration compatibility script against **all** Events migrations relative to the latest dev commit. Before release, repeat the checks with the actual older mobile build against the upgraded local backend.

The legacy `createTicket` call on main and dev omits `qr_code`, which the dev schema already requires. This is separate from the explicit-code compatibility test. The connected preview leaves those legacy endpoints unchanged.

## Two ways to the same event

| | Someone sent me a link | I already use VineMe |
| --- | --- | --- |
| Entry | Open a shared HTTPS invitation in the browser or the app if supported. | Open **Events** between Groups and Profile. **Upcoming** lists events I can see at my church. |
| Booking | See the host, venue, date, time, availability and price before giving my name and email. No account or church selection required for public or link-only events. | Open the same event details. Review my booking details and choose quantities by ticket type. |
| Arrival | Open a private link from the confirmation email. Show each ticket or share one with a friend. | Go to **Events → My tickets**, or tap **Show tickets** under My Groups on Home. Keep the codes available offline. |

![Home with a shortcut to a booked event, the Events calendar and a ticket in the mobile app](./mobile.png)

Keep the calendar useful when a church has few events. Hide the Home shortcut until someone books. Someone without a church can still open an invitation and retrieve their tickets. Keep church membership, referrals and [ChurchSuite](../../decisions/0008-churchsuite-contacts-only.md) separate from booking.

## Publishing from the Clergy Dashboard

Only a **church administrator for the hosting church** may create, duplicate, edit, publish, unpublish or cancel an event. This applies to free, paid and group events alike. A group leader can attend a group event without having the right to publish it. Member proposals and moderation can wait.

1. Start a private draft in **Dashboard → Events**. Confirm the hosting church and set the date, venue, capacity and audience. Default to **Church only**.
2. Preview the invitation and review who can book. A public listing names the church. Never use a personal host profile as the public contact.
3. Publish and copy the invitation link. Duplicating an event starts a fresh draft with a new date, fresh inventory and no attendees.

![Signed-in church administrator managing bookings above the public invitation a guest sees](./web.png)

An unlisted link can be forwarded. Use a membership check when the audience must be restricted. [ADR-0029](../../decisions/0029-church-event-publishing.md) covers permissions and [ADR-0031](../../decisions/0031-event-audiences.md) covers visibility.

## First free booking

![Selecting two free tickets, confirming the adult buyer’s details and testing door check-in](./booking.png)

The buyer holds all tickets. Each has its own code. A shared ticket gives access to that admission alone. The check-in screen in the design simulates scanning for a volunteer assigned to the event. It is a separate role from the guest.

| Test with fictional data | Expected behaviour |
| --- | --- |
| Two guests request the last seat at once. | Exactly one succeeds. A failed multi-tier request leaves every tier unchanged. |
| The buyer retries a timed-out request. | Return the same order and codes. A delivery retry does not reserve more seats. |
| A friend opens a single-ticket link. | They see one ticket and cannot manage the order or see the buyer’s details. |
| Two door devices submit one code at the same time. | Admit once. A second scan shows the original check-in time. Reject cancelled and wrong-event tickets. Without connectivity, show that admission is unconfirmed. |
| The buyer cancels an eligible booking. | Invalidate the affected codes and return each place to inventory once. |
| An admin loses their role before saving. | Reject the write, including a direct database request. Other churches cannot modify the event. |

See [ADR-0030](../../decisions/0030-guest-event-orders.md) for order ownership. Before collecting real data, review safeguarding, the DPIA, controller roles, notices, retention and the adult-only buyer policy. Defer child ticket types until reviewed. Before taking money, settle the merchant agreement, booking fee, refund cutoff, processing costs and late payment handling. Defer promo codes, wallet passes, broadcasts, city search and social attendance indicators.

## Starting point in the repository

| Existing code | What the first implementation needs |
| --- | --- |
| The Events tab in `apps/mobile/src/app/(tabs)/_layout.tsx` is hidden in release builds. `event/[id].tsx` and `src/services/events.ts` contain the earlier single-user flow. | Keep familiar navigation. Replace single-ticket registration with an order. [#595](https://github.com/VineMe-App/vineme2.0/issues/595) tracks the mobile prototype separately. |
| Mobile link handling recognises `/event/<id>`. The root layout sends signed-out users to welcome. The web app has public information pages and an admin-gated dashboard. | Test a shared HTTPS URL with and without the app installed. Allow guest access only where intended. Keep private order links browser-accessible. Check old app versions before changing paths. |
| The original schema has `events`, `categories` and `tickets`. A ticket requires a user and QR value. A listing has a single price and a personal host. | Use additive migrations. Plan for church ownership, ticket types, capacities, orders and server-issued admissions. Check older clients and existing records before retiring any legacy path. Keep the separate Focus Festival schema out of scope. |
| `friendships` and `apps/mobile/src/app/friends.tsx` already exist. | Booking must never turn a friendship into permission to see attendance. |

## Working separately from the release

The temporary integration branch [feat/597-events](https://github.com/VineMe-App/vineme2.0/tree/feat/597-events) starts at [e8379ef](https://github.com/VineMe-App/vineme2.0/commit/e8379ef9a9d6c509a26212f0755fb22ef9ea6518) on `dev`. For Events work, branch from the latest integration branch and explicitly select it as the PR base. This is a project-specific exception to the [usual workflow](../../../CONTRIBUTING.md). Keep the integration branch out of `dev` and `main` until a separate release decision.

- The test, database and review workflows filter by PR base. Record the checks run for each change. Run scoped lint, typechecks and tests, the web build for web changes, and `npm run docs:build` for docs. Request human review even if GitHub shows no required checks.
- For database changes use a local reset, compatibility checks, regenerated types and pgTAP access tests. Branching the code does not provision a separate backend. Do not apply Events migrations to hosted projects.
- Check the weekly stale-branch policy before a pause of 30 days. It uses the last commit date and excludes both ends of open PRs. Recheck migration order, shared types and mobile compatibility before planning integration with the release line.
