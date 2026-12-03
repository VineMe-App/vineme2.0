# ADR-0020: Support users who belong to more than one church

- **Status:** Proposed (split out of ADR-0010 by Olly, 3 Dec 2026; for later, owned by Aonghas)
- **Date:** 2026-12-03
- **Deciders:** Olly, Aonghas (to confirm)
- **Scope:** db, web, mobile
- **Related:** [ADR-0010](./0010-separate-group-members-from-user-accounts.md)

## Context

Today each user belongs to exactly one church (`users.church_id`). As more churches join VineMe, people will belong to, or move between, more than one church.

## Decision

Not decided yet. The kickoff draft of ADR-0010 suggested a `church_memberships` table:

```mermaid
erDiagram
  users ||--o{ church_memberships : "belongs to"
  churches ||--o{ church_memberships : has
  church_memberships {
    uuid user_id
    uuid church_id
    date valid_from
    date valid_to
    text status "member, trying out, left"
  }
```

This stays Proposed until it's designed and built. Aonghas will work it through when a second church needs it.

## Consequences

- Touches RLS (ADR-0004), the ChurchSuite sync (one contact per church) and every dashboard view that filters by church.
