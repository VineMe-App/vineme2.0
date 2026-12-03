# ADR-0012: Every change starts with an issue, tracked on one board

- **Status:** Proposed (drafted from Jacob's "How we build VineMe together" deck; to confirm with Olly and Jacob)
- **Date:** 2026-12-03
- **Deciders:** Jacob, Olly (to confirm)
- **Scope:** cross-cutting
- **Related:** [guides/team-workflow.md](../guides/team-workflow.md), PR #447 (project auto-triage)

## Context

Work was arriving from chats, Sentry, meetings and ideas, with no single place to see what was planned, in progress or done. Volunteers come and go, so the reasoning behind work needs to live somewhere everyone can find it.

## Decision

We will:

- Start every change from an issue in `VineMe-App/vineme2.0`, using an issue form: **Bug Report**, **Feature / Spec** or **Decision Needed**. Blank issues are for maintainers only. Small dependency bumps, doc tweaks and lint fixes can go straight to a PR.
- Size the spec to the risk: a typo needs none, risky work gets a full spec (the `write-spec` skill).
- Track all work on the one organisation-level board, **VineMe 3.0**. The project-triage workflow moves cards from GitHub activity: Backlog, Ready, In Progress, Code Complete, Ready for QA.
- Move a card to **Done** by hand, only after checking the change on the Vercel or Expo preview.
- Never put real people's data, secrets or exploit details in an issue, because the repo is public.

## Options considered

| Option | Pros | Cons |
| --- | --- | --- |
| Issue first, one automated board (chosen) | One place to look, cards move themselves, reasons are written down | Some overhead for small changes |
| Work from chat and PRs only | Faster for tiny changes | Decisions get lost, nobody can see the whole picture |

## Consequences

- **Good:** the board shows real status without manual upkeep.
- **Trade-off:** issue forms and board columns must stay in step with the automation.
- **Follow-ups:** a few live column names ("Disputed / Backlog", "Todo", "Code complete") don't match what the automation expects (Backlog, Ready, Code Complete). Rename them.
- **Open question:** who moves a card to Done for product changes, the developer or the product owner?
