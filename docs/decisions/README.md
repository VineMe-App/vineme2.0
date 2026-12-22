# Architecture Decision Records

An ADR records one significant technical decision: the context, what was chosen, and the consequences. ADRs are **append-only**. A decision changes only by writing a new ADR that supersedes the old one.

## When to write one

Write an ADR when a change:

- adds or replaces a framework, library, service or integration;
- changes how data is stored, secured (RLS, roles) or synced;
- sets a pattern others must follow (e.g. "all secrets go through Edge Functions");
- is expensive to reverse, or you'd expect someone to ask "why did we do it like this?" in six months.

Don't write one for bug fixes, refactors that keep behaviour, or copy and UI tweaks.

> **Product and definition decisions for the Clergy Dashboard** (what "connected" means, follow-up time limits…) stay in [apps/web/docs/dashboard/decisions/](../../apps/web/docs/dashboard/decisions/) as `dec-N-*.md`. This folder is for technical and architectural decisions.

## How

1. Copy [`../_templates/adr.md`](../_templates/adr.md) to `NNNN-kebab-case-title.md`, using the next number.
2. Set status to **Proposed** and open it in the same PR as the change (or before it, for discussion).
3. When the PR merges, set **Accepted** and add it to the index below.
4. To reverse a decision, write a new ADR and change the old one's status to `Superseded by ADR-XXXX`.

## Index

| ADR | Title | Status | Date |
| --- | --- | --- | --- |
| [0001](./0001-record-architecture-decisions.md) | Record architecture decisions | Accepted | 2026-11-21 |
| [0002](./0002-monorepo-with-npm-workspaces.md) | Monorepo with npm workspaces | Accepted (backfilled) | 2026-11-21 |
| [0003](./0003-phone-first-authentication.md) | Phone-first authentication with SMS OTP | Accepted (backfilled) | 2026-11-21 |
| [0004](./0004-rls-and-security-invoker-views.md) | Enforce access with RLS and `security_invoker` views | Accepted (backfilled) | 2026-11-21 |
| [0005](./0005-churchsuite-source-of-truth-for-vulnerable-flag.md) | ChurchSuite is the source of truth for the vulnerable flag | Accepted (backfilled) | 2026-11-21 |
| [0006](./0006-join-requests-share-contact-details-by-notice.md) | Join requests share contact details by notice, not opt-in consent | Accepted | 2026-11-21 |
| [0007](./0007-keep-own-database.md) | Keep VineMe's own database rather than relying on ChurchSuite's | Accepted | 2026-11-21 |
| [0008](./0008-churchsuite-contacts-only.md) | ChurchSuite sync is contacts only; group membership lives in VineMe | Accepted | 2026-11-21 |
| [0009](./0009-church-website-embed-for-group-discovery.md) | Offer a VineMe embed for church websites | Accepted | 2026-11-21 |
| [0010](./0010-separate-group-members-from-user-accounts.md) | Only create a user account when someone signs up themselves | **Proposed** (agreed in principle; design in #436) | 2026-11-21 |
| [0011](./0011-separate-dev-supabase-project.md) | Use a separate free Supabase project with dummy data for development | Accepted | 2026-12-07 |
| [0012](./0012-one-dev-branch-and-release-to-main.md) | Work on one shared `dev` branch and release to `main` | **Proposed** | 2026-12-03 |
| [0013](./0013-every-change-starts-with-an-issue.md) | Every change starts with an issue, tracked on one board | **Proposed** | 2026-12-03 |
| [0014](./0014-agents-follow-agents-md-and-project-skills.md) | AI agents follow AGENTS.md and the project skills | **Proposed** | 2026-12-03 |
| [0015](./0015-risk-tiers-decide-review.md) | Risk tiers decide who reviews a pull request | **Proposed** | 2026-12-03 |
| [0016](./0016-required-checks-on-every-pr.md) | Required automated checks on every pull request | **Proposed** | 2026-12-03 |
| [0017](./0017-keep-dev-shippable.md) | Keep `dev` shippable with feature flags and expand-migrate-contract | **Proposed** | 2026-12-03 |
| [0018](./0018-merging-is-not-releasing.md) | Merging is not releasing: web ships with `main`, mobile ships on purpose | **Proposed** | 2026-12-03 |
| [0019](./0019-public-repo-security-and-team-habits.md) | Treat the repo as public, and keep a weekly maintenance routine | **Proposed** | 2026-12-03 |
| [0020](./0020-re-referral-creates-a-new-request.md) | A re-referral archives the old request and creates a new one | **Proposed** | 2026-12-03 |
| [0021](./0021-church-memberships-for-multi-church-users.md) | Support users who belong to more than one church | **Proposed** (for later) | 2026-12-03 |
| [0022](./0022-group-types.md) | Support different types of group | **Proposed** (not scoped) | 2026-12-03 |
| [0023](./0023-ota-updates-and-eas-workflows.md) | Ship mobile JavaScript over the air and automate releases with EAS Workflows | **Proposed** | 2026-12-07 |
| [0024](./0024-design-md-from-stitch.md) | Keep one DESIGN.md in the repo as the design source of truth | **Proposed** | 2026-12-09 |
| [0025](./0025-run-every-test-in-ci.md) | Run every test in CI, with one runner per part of the repo | **Proposed** | 2026-12-12 |
| [0027](./0027-posthog-product-analytics.md) | PostHog for product analytics, consent first and no personal data | **Proposed** | 2026-12-18 |
| [0028](./0028-profile-visibility-rules.md) | Decide who can see a profile in one database function | **Proposed** | 2026-12-20 |
| [0029](./0029-church-event-publishing.md) | Church administrators publish events | **Proposed** | 2026-12-22 |
| [0030](./0030-guest-event-orders.md) | Guest orders and membership | **Proposed** | 2026-12-22 |
| [0031](./0031-event-audiences.md) | Event audiences and private attendance | **Proposed** | 2026-12-22 |
| [0006](./0006-join-requests-share-contact-details-by-notice.md) | Join requests share contact details by notice, not opt-in consent | **Proposed** (confirm) | 2026-11-21 |
| [0007](./0007-keep-own-database.md) | Keep VineMe's own database rather than relying on ChurchSuite's | **Proposed** (add reasoning) | 2026-11-21 |
| [0008](./0008-churchsuite-contacts-only.md) | ChurchSuite sync is contacts only; group membership lives in VineMe | **Proposed** | 2026-11-21 |
| [0009](./0009-church-website-embed-for-group-discovery.md) | Offer a VineMe embed for church websites | **Proposed** | 2026-11-21 |
| [0010](./0010-separate-group-members-from-user-accounts.md) | Only create a user account when someone signs up themselves | **Proposed** (not agreed; for discussion) | 2026-11-21 |

0006–0009 were confirmed by Olly on 3 Dec 2026. 0012–0019 record our ways of working, drafted from the "How we build VineMe together" deck, for the team to review. 0020–0022 were split out of 0010.

"Backfilled" means the decision was already in the code. The ADR records it after the fact, from what the code and comments show. If you know more of the original reasoning, add it to Context.
