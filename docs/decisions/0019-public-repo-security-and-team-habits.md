# ADR-0019: Treat the repo as public, and keep a weekly maintenance routine

- **Status:** Proposed (drafted from Jacob's "How we build VineMe together" deck; to confirm with Olly and Jacob)
- **Date:** 2026-12-03
- **Deciders:** Jacob, Olly (to confirm)
- **Scope:** cross-cutting
- **Related:** [security/access-and-secrets.md](../security/access-and-secrets.md), `church-data-protection` skill

## Context

The repository and its whole history are public. VineMe holds church members' personal data, some of it special category. Alerts and dependency updates pile up if nobody owns them.

## Decision

**Security, all the way through:**

- No secrets in git. Keys, tokens and passwords go in `.env.local`, Vercel or Supabase secrets. The service role key never goes in a `NEXT_PUBLIC_` or `EXPO_PUBLIC_` variable.
- No real people's data in issues, PRs, screenshots or AI prompts.
- Vulnerabilities are reported privately, never in a public issue. Security fix PRs have neutral titles.
- A committed secret is revoked at the provider first, then the team is told privately. Deleting the commit isn't enough.

**Where we talk (Slack):**

- **#dev-prs**: GitHub posts PRs and reviews.
- **#tech**: people only; engineering discussion, blocking decisions, release announcements.
- **#sentry-alerts**: react 👀, file a Bug Report with the Sentry short ID, react ✅.
- **#product-strategy** and **#design**: cross-post Decision Needed issues that need product or design input.

**Every Monday (20 to 30 minutes):** merge green Dependabot PRs, clear #sentry-alerts, and fix or dismiss CodeQL findings. The aim is zero open alerts each week.

## Options considered

| Option | Pros | Cons |
| --- | --- | --- |
| Written rules plus a weekly routine (chosen) | Clear habits, nothing piles up | Needs someone to own Mondays |
| Ad hoc | No commitment | Alerts and updates pile up |

## Consequences

- **Good:** fewer leaks, and alerts don't build up.
- **Follow-ups:** the deck refers to SECURITY.md, which isn't in the repo yet. Add it. Decide who owns the Monday routine.
- **Note for review:** this ADR bundles security, Slack and the weekly routine. If you'd rather keep one decision per file, split it into three.
