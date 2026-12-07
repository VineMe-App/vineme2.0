# ADR-0006: Join requests share contact details by notice, not opt-in consent

- **Status:** Accepted (confirmed by Olly, 3 Dec 2026)
- **Date:** 2026-11-21
- **Deciders:** Olly
- **Scope:** mobile, db, privacy
- **Related:** commit `cbd4eaa` (2025-10-15) "remove contact_consent from insertion/mutation"; [`archive/2025-kiro-specs/admin-features/requirements.md`](../archive/2025-kiro-specs/admin-features/requirements.md) Requirement 4; issue #439 (privacy policy review); [ADR-0010](./0010-separate-group-members-from-user-accounts.md)

## Context

_Backfilled: this context is reconstructed from the code and commit history. Add the original reasoning if you know it._

The 2025 admin-features spec made contact sharing **opt-in**: on a join request the user was asked whether they consented to share contact details, `contact_consent` was stored, and leaders could only contact users who said yes.

In October 2025 the `contact_consent` writes were commented out of `apps/mobile/src/services/joinRequests.ts`. The join prompt (`GroupDetail.tsx`) now says: *"The connect group leaders will be able to see your contact details when you request to join. Do you wish to send your join request?"* Sending the request therefore counts as agreement, and nothing records the user's choice.

## Decision

Sending a join request shares the requester's contact details with that group's leaders. The user is told this before they send. There's no separate opt-in and no stored consent flag.

## Consequences

- **Good:** leaders can always follow up, which the whole follow-up flow (and the Clergy Dashboard) depends on.
- **Trade-off:** no per-request record of consent. Olly owns the privacy policy (`apps/web/app/legal/privacy-policy`); checking that it covers this notice is tracked in issue #439.
- **Gap:** people who are **referred** never see this notice, because someone else makes the request for them. That's handled in [ADR-0010](./0010-separate-group-members-from-user-accounts.md).
- **Rule:** don't reintroduce `contact_consent` or remove the notice without a new ADR.
