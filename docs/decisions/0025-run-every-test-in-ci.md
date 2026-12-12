# ADR-0025: Run every test in CI, with one runner per part of the repo

- **Status:** Proposed
- **Date:** 2026-12-12
- **Deciders:** _TODO: confirm (Jacob Hughes-Hallett proposed it)_
- **Scope:** cross-cutting
- **Related:** [#494](https://github.com/VineMe-App/vineme2.0/issues/494), [#120](https://github.com/VineMe-App/vineme2.0/issues/120), [ADR-0016](./0016-required-checks-on-every-pr.md)

## Context

More PRs now come from agents (Claude, the Stitch bot), and they write their own tests. In December 2026 some of those tests never ran: `apps/web` had no test runner, so web tests passed CI without being executed, and no workflow ran Edge Function tests. Migrations could change RLS without any database test. A green check didn't mean what reviewers assumed.

## Decision

We will give each part of the repo one test runner, and CI will run all of them:

- Mobile: Jest (unchanged).
- Web and Clergy Dashboard: **Vitest** with jsdom, `npm run test:web`, in `test (20.x)`.
- Edge Functions: **Deno** (`deno test`), the runtime they deploy to, in `supabase-check`.
- Database: pgTAP in `supabase/tests/`, in `supabase-check`. A migration that changes policies, RLS, grants, `SECURITY DEFINER` functions or views must add or change a pgTAP test, unless it carries a `-- no-db-test: <reason>` line.

## Options considered

| Option | Pros | Cons |
| --- | --- | --- |
| Vitest for web (chosen) | Standard for Vite and Next.js projects; TS, TSX and `@/` paths work with little config; fast | New dev dependency; agents must use it rather than `node:test` |
| Jest for web | Same runner as mobile | Needs Babel or SWC setup for Next.js; slower |
| `node --test` with a custom TS loader | No new dependency | Every author writes a loader; fragile; not what agents expect |
| Deno for Edge Functions (chosen) | Same runtime as production; runs `node:test` and `Deno.test` | Extra setup step in CI |

## Consequences

- **Good:** a passing check means the tests in the PR ran. Security migrations come with proof of who can see what.
- **Bad / trade-offs:** some PRs need a pgTAP test where none was written before, including view changes for the dashboard. Vitest is pinned to 3.x and jsdom to 27.x because CI runs Node 20; newer majors need Node 22.
- **Follow-ups:** move CI to Node 22 (Node 20 is past end of life), then upgrade Vitest. UI end-to-end tests stay in #120.
