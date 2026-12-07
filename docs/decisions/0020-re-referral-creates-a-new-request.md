# ADR-0020: A re-referral archives the old request and creates a new one

- **Status:** Proposed (split out of ADR-0010 by Olly, 3 Dec 2026)
- **Date:** 2026-12-03
- **Deciders:** Olly (to confirm with Aonghas)
- **Scope:** db, web, mobile
- **Related:** [ADR-0010](./0010-separate-group-members-from-user-accounts.md)

## Context

Someone (a user, or a person who was referred) asks to join a group, and a `group_memberships` row is created. Sometimes that group turns out not to be right for them, and they need to be pointed to a different group: a re-referral. This applies whether or not the person has an account, so it's a separate question from ADR-0010.

## Decision

- The old request's `group_memberships` row is set to **archived**, and a **new `group_memberships` row** is created for the new group, so the new group's leader is notified and owns the request.
- **Proposed addition:** link the two rows, for example with a `previous_group_membership_id` column on the new row, so a person's path through several groups can be followed. Today the rows aren't linked.

## Options considered

| Option | Pros | Cons |
| --- | --- | --- |
| Archive and create a new row (chosen; how it works today) | The new leader owns the new request; history kept | Rows aren't linked yet |
| Move the existing row to the new group | One row per person | Loses the history of the first group, and the old leader's notes move with it |

## Consequences

- **Good:** each leader sees only the requests for their own group.
- **Follow-up:** decide on and add the link column, then use it in the dashboard views so re-referrals can be reported on.
