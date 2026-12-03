# ADR-0015: Required automated checks on every pull request

- **Status:** Proposed (drafted from Jacob's "How we build VineMe together" deck; to confirm with Olly and Jacob)
- **Date:** 2026-12-03
- **Deciders:** Jacob, Olly (to confirm)
- **Scope:** cross-cutting
- **Related:** PR #434, [ADR-0014](./0014-risk-tiers-decide-review.md), [ADR-0004](./0004-rls-and-security-invoker-views.md)

## Context

Agents write most of the code and most PRs merge without a human review (see ADR-0014). Machines need to catch broken builds, unsafe migrations and missing approvals before anything reaches `dev` or `main`.

## Decision

Branch protection on `dev` and `main` requires:

- **test (20.x)**: lint, typecheck, unit, integration and e2e tests, and the web build.
- **supabase-gate**: migrations stay backward compatible, plus a local database security check (RLS on, `security_invoker` on views).
- **codeowner-gate**: blocks risk:high PRs until a Code Owner approves.
- **Conversation resolution**: every review comment resolved.

Advisory, not blocking: **CodeQL** security scanning and **Codex** AI review on every PR (comment `@codex review` to rerun). Every PR also gets a Vercel preview and a Supabase preview branch.

Before pushing, authors run the scoped checks (`pre-pr-verify` skill): `npm run lint`, `typecheck`, `test:unit`, `build:web`, and `db:reset` plus `db:types` when `supabase/` changed.

## Options considered

| Option | Pros | Cons |
| --- | --- | --- |
| Required gates plus advisory scans (chosen) | Hard stops on the things that break production | CI time on every PR |
| Advisory only | Faster merges | Relies on people reading results |

## Consequences

- **Good:** nothing merges with a broken build, an incompatible migration or a missing Code Owner approval.
- **Trade-off:** the gates are code (CODEOWNERS paths) and must be maintained.
