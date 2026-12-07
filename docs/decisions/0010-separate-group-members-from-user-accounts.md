# ADR-0010: Only create a user account when someone signs up themselves

- **Status:** Proposed (suggested by Aonghas at the 21 Nov 2026 kickoff; **agreed in principle by Olly, 3 Dec 2026**; design to be finalised by Aonghas in issue #436)
- **Date:** 2026-11-21
- **Deciders:** Olly, Aonghas
- **Scope:** db, mobile, privacy
- **Related:** issue #436 (referrals); [ADR-0006](./0006-join-requests-share-contact-details-by-notice.md); [ADR-0008](./0008-churchsuite-contacts-only.md); [features/referrals](../features/referrals/README.md); [architecture/backend.md](../architecture/backend.md#data-model-core); [security/data-protection.md](../security/data-protection.md)

## Context

Today a referral creates a full account for the referred person. `create-referred-user`:

1. creates a Supabase **auth** user and sends an invite email (`inviteUserByEmail`);
2. inserts a `public.users` row with the referrer's `church_id` and `service_id`.

Setting `church_id` fires the `trigger_sync_churchsuite_contact` trigger, so once the ChurchSuite rollout gate is lifted, a referred person would be pushed into ChurchSuite before they have agreed to anything. Leader-added people would raise the same issue.

Referred people also never see the notice that tells someone joining a group that leaders will see their contact details ([ADR-0006](./0006-join-requests-share-contact-details-by-notice.md)), because someone else makes the request for them.

The kickoff draft of this ADR also covered re-referral, multi-church users and group types. Those are separate decisions and now have their own records: [ADR-0020](./0020-re-referral-creates-a-new-request.md), [ADR-0021](./0021-church-memberships-for-multi-church-users.md) and [ADR-0022](./0022-group-types.md).

## Decision

- A `users` row exists **only for someone who signed up themselves.**
- **We still store referred people's details.** Referrals exist because someone meets a person (say at church on a Sunday) who wants a group and willingly hands over their name, phone number and email so the church can help. VineMe keeps those details, with a record that the person agreed to share them, but **not as a user account.**
- **Consent is recorded at the point of referral.** The referrer confirms (for example with a tick box) that the person is happy for their details to be shared and to be contacted. The first message the person receives says who passed on their details and how to opt out.
- **A referred person is linked to a user account only if they sign up themselves**, for example through the invite.
- **Referred people are never pushed to ChurchSuite.** Only users are ([ADR-0008](./0008-churchsuite-contacts-only.md)). `trigger_sync_churchsuite_contact` must change to fire only for people who signed up themselves.

This record states the decision, not the schema. The tables and columns are for Aonghas to design in #436; don't take the kickoff sketch as the design.

## Options considered

| Option | Pros | Cons |
| --- | --- | --- |
| Keep creating full accounts for referred people (today) | No migration | Accounts and ChurchSuite contacts for people who haven't agreed to anything |
| Store referred people's details with a consent record, linked to an account on sign-up (chosen in principle) | Details are kept for follow-up, but nothing is created as an account, or synced, until the person signs up | Large migration across `group_memberships`, RLS, the dashboard views and the mobile app |

## Consequences

- **Existing data:** `referrals.referred_user_id` links each referral to the `users` row that was created for the referred person, which should help tell referred-only people from real sign-ups when migrating. _TODO: confirm how to tell whether a referred person has since signed up (for example a completed sign-in or onboarding)._
- **Dashboard:** every Clergy Dashboard page now reads from the `dashboard_requests` and `dashboard_people` views (DATA-1 and DATA-2, PRs #424, #425 and #432), not straight from `group_memberships`. Separating members from user accounts means updating both views and checking the dashboard numbers still line up.
- **Migration:** needs its own migration plan and RLS review (ADR-0004).
