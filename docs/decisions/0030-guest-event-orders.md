# ADR-0030: Keep event orders independent of membership

- **Status:** Proposed
- **Date:** 2026-12-22
- **Deciders:** _TODO: confirm_
- **Scope:** web, mobile, db
- **Related:** [Events](../features/events/README.md), [ADR-0008](./0008-churchsuite-contacts-only.md), [ADR-0010](./0010-separate-group-members-from-user-accounts.md)

## Context

A guest can receive an invitation without belonging to a church. One adult might book several places. The current ticket requires a user and the original mobile flow expects a single ticket per user.

## Decision

An order holds the adult buyer’s name and email, an optional account link and a price snapshot for each ticket type. Keep guest orders separate from accounts and contacts. Do not create a profile, church membership or ChurchSuite contact at checkout. A future account claim requires verified email and proof of order access.

Issue one admission per place on the server. For free orders, check capacity and issue tickets atomically. Make retries idempotent. Send a confirmation with a calendar file and a revocable private order link. Store a digest of the access token. Give each shareable ticket separate, narrower access. Keep order details out of public queries.

For paid orders, reserve capacity for 15 minutes. Verify the signed provider event, connected account, amount and currency before issuing tickets. Reconcile expired holds before honouring any late success. Treat duplicate delivery and refunds as repeatable operations with a single effect.

## Options considered

Requiring an account would simplify recovery but force sign-up. Collecting every attendee’s details would make named badges easier while collecting personal data from people who never saw the checkout notice.

## Consequences

Plan for lost emails, revocation and secure recovery. Clear offline tickets on sign-out. Protect the group and profile routes when supporting accounts without a church. Define retention, cancellation and refund rules before the relevant release.
