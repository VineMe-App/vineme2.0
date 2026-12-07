# ADR-0022: Support different types of group

- **Status:** Proposed (split out of ADR-0010 by Olly, 3 Dec 2026; not yet scoped)
- **Date:** 2026-12-03
- **Deciders:** Olly (to confirm)
- **Scope:** db, web, mobile, product
- **Related:** [ADR-0010](./0010-separate-group-members-from-user-accounts.md)

## Context

`groups` has no type, so connect groups, serving teams, hobby groups, courses and events can't be told apart. VineMe V3 aims to go beyond small groups to things like social clubs and serving teams.

## Decision

Not decided yet. VineMe should support different group types, but this hasn't been scoped. Options to weigh:

| Option | Pros | Cons |
| --- | --- | --- |
| A `group_type` field on `groups` | Simple | Hard to give each type its own settings |
| A `group_types` table | Each type can have its own settings, labels and behaviour | More to build |

## Consequences

- Needs a spec before any schema change: what differs between types (joining, capacity, leaders, what the dashboard shows).
