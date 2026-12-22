# ADR-0029: Let church administrators publish events for their own church

- **Status:** Proposed
- **Date:** 2026-12-22
- **Deciders:** _TODO: confirm_
- **Scope:** web, mobile, db
- **Related:** [Events](../features/events/README.md), [ADR-0004](./0004-rls-and-security-invoker-views.md), [ADR-0028](./0028-profile-visibility-rules.md)

## Context

A guest needs to know which church stands behind an invitation. The first release needs a clear owner for event details, cancellations and safeguarding. The original model associates a listing with an individual host.

## Decision

Use a church-owned listing for the first release. Show the church as host and keep the identity of the publishing administrator private to authorised staff. Check the administrator’s current authority for that church on every write, including drafts, images, ticket types and publication. Enforce it on the server and in database access policies. Prevent reassignment to a different church.

A group audience confers no publishing rights. Give an assigned volunteer only the check-in operation for their event. Keep legacy listings out of the new catalogue by default. Use additive migrations and review profile visibility separately before exposing any legacy data.

For a later paid release, evaluate Stripe Connect Express per church. Limit paid bookings to in-person events. Store integer minor units and currency. Verify the charge model, charity pricing, fees and refunds with the church before enabling payment.

## Options considered

- Church administrators can publish directly. This fits the existing dashboard and gives guests an accountable host.
- Member submissions with church approval would let more people propose events. They require moderation, revision history and a clear escalation process.
- Independent hosts would require separate identity, payout and safeguarding checks.

## Consequences

Administrators take on all publishing work initially. Before launch, test a revoked administrator, another church’s administrator, a group leader, a volunteer and a guest against both the API and database. A role change must take effect without waiting for a screen refresh.
