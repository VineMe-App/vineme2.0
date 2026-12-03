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

The kickoff draft of this ADR also covered re-referral, multi-church users and group types. Those are separate decisions and now have their own records: [ADR-0019](./0019-re-referral-creates-a-new-request.md), [ADR-0020](./0020-church-memberships-for-multi-church-users.md) and [ADR-0021](./0021-group-types.md).

## Decision

- A `users` row exists **only for someone who signed up themselves.** Everyone else (referred or leader-added people) is a group member record, linked to a user if and when they accept an invite and sign up.
- **Referred people are never pushed to ChurchSuite.** Only users are ([ADR-0008](./0008-churchsuite-contacts-only.md)). `trigger_sync_churchsuite_contact` must change to fire only for people who signed up themselves.

```mermaid
erDiagram
  groups ||--o{ group_members : has
  users |o--o{ group_members : "linked when invite accepted"
  group_members ||--o{ invites : "sent via"
  group_members {
    uuid id
    uuid group_id
    uuid user_id "null until linked"
    text display_name
    text status
    int journey_status
  }
  invites {
    uuid id
    text token
    timestamp accepted_at
  }
```

Column lists are partial, from the kickoff draft. Aonghas to finalise them against the schema in #436.

## Options considered

| Option | Pros | Cons |
| --- | --- | --- |
| Keep creating full accounts for referred people (today) | No migration | Accounts and ChurchSuite contacts for people who haven't agreed to anything |
| Separate member records, linked on invite (chosen in principle) | Nothing is created as an account, or synced, until the person signs up | Large migration across `group_memberships`, RLS, the dashboard views and the mobile app |

## Consequences

- **Existing data:** `referrals.referred_user_id` links each referral to the `users` row that was created for the referred person, which should help tell referred-only people from real sign-ups when migrating. _TODO: confirm how to tell whether a referred person has since signed up (for example a completed sign-in or onboarding)._
- **Dashboard:** every Clergy Dashboard page now reads from the `dashboard_requests` and `dashboard_people` views (DATA-1 and DATA-2, PRs #424, #425 and #432), not straight from `group_memberships`. Separating members from user accounts means updating both views and checking the dashboard numbers still line up.
- **Migration:** needs its own migration plan and RLS review (ADR-0004).
