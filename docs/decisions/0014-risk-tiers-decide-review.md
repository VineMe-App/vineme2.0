# ADR-0014: Risk tiers decide who reviews a pull request

- **Status:** Proposed (drafted from Jacob's "How we build VineMe together" deck; to confirm with Olly and Jacob)
- **Date:** 2026-12-03
- **Deciders:** Jacob, Olly (to confirm)
- **Scope:** cross-cutting
- **Related:** PR #434 (CODEOWNERS and gates), `scripts/classify-pr-risk.mjs`, `.github/workflows/pr-risk-tier.yml`, [ADR-0015](./0015-required-checks-on-every-pr.md)

## Context

The team is small and mostly volunteers. Requiring a human review on every PR would slow everything down, but some changes (database, auth, CI) are too risky to merge without a second pair of eyes.

## Decision

A bot labels every PR from the files it touches:

- **risk:low**: only docs, Markdown, static assets or tests. **Merges itself** once the required checks pass.
- **risk:medium**: app and package code, AGENTS.md, skills. **The author tests it** on the Vercel preview or in Expo, then merges.
- **risk:high**: `supabase/`, auth, permissions, API routes, `.github/` and other CODEOWNERS paths. **A Code Owner approves** before it can merge, unless a Code Owner wrote it.

If a riskier file is pushed later, the label changes and auto-merge switches off. Release PRs to `main` always need one approving review.

## Options considered

| Option | Pros | Cons |
| --- | --- | --- |
| Risk tiers (chosen) | Review effort goes where the risk is | Rules live in code and can misclassify |
| Review every PR | Maximum safety | Too slow for a volunteer team |
| No required review | Fastest | Database and auth changes unchecked |

## Consequences

- **Good:** low-risk work flows; risky work is gated.
- **Open questions for review:**
  - **Decision records and product docs auto-merge.** Everything under `docs/` and any `.md` file is risk:low, so a change to an ADR, the dashboard glossary or `apps/web/docs/dashboard/decisions/` merges with no human review. Those files are what agents treat as agreed decisions. Consider making `docs/decisions/` and `apps/web/docs/dashboard/` risk:medium or adding a product owner as a required reviewer.
  - **Product sign-off on risk:medium.** The author tests and merges their own work. Decide whether user-facing changes (for example the Clergy Dashboard) also need the product owner to look before merge.
  - **Who the Code Owners are.** The deck and CODEOWNERS list Jacob and Tom. Decide whether to add others, for example Olly for `supabase/migrations/`.
  - **Who approves release PRs** to `main`.
