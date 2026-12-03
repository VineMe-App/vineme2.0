# ADR-0011: Work on one shared `dev` branch and release to `main`

- **Status:** Proposed (drafted from Jacob's "How we build VineMe together" deck; to confirm with Olly and Jacob)
- **Date:** 2026-12-03
- **Deciders:** Jacob, Olly (to confirm)
- **Scope:** cross-cutting
- **Related:** [ADR-0002](./0002-monorepo-with-npm-workspaces.md), [CONTRIBUTING.md](../../CONTRIBUTING.md), [guides/team-workflow.md](../guides/team-workflow.md)

## Context

The repo holds the mobile app, the website and Clergy Dashboard, shared types and the Supabase schema. Both apps share one schema and one set of generated types. We need a branching model that keeps everyone's work visible and stops schema drift between apps.

## Decision

We will keep two long-lived branches:

- **`dev`** is where we work. Every feature and fix PR targets `dev` and is merged with **squash and merge**, so each PR becomes one commit and the PR title becomes the commit message.
- **`main`** is what people use. Only release PRs from `dev` go into `main`, merged with a **merge commit** (never squashed) so the two branches share history.

Nobody commits straight to `dev` or `main`. Short-lived branches are named `<type>/<issue>-<slug>` (`type` is feat, fix, chore, docs or refactor), and a ruleset rejects other names. Branches are kept up to date by rebasing on `origin/dev`, not by merging `dev` in, and pushed with `--force-with-lease`.

## Options considered

| Option | Pros | Cons |
| --- | --- | --- |
| One `dev` plus `main` (chosen) | One schema, one set of types, simple to follow | Web and mobile releases are coupled to the same branch |
| Separate `dev-web` and `dev-mobile` | Apps release independently | Constant schema and type drift between the branches |
| Trunk only (`main`) | Simplest | No buffer between merged work and what users see |

## Consequences

- **Good:** everyone can see what's in flight, and the branch name links work to its issue.
- **Trade-off:** `dev` must always be releasable for either app (see [ADR-0016](./0016-keep-dev-shippable.md)).
- **Open question:** database migrations merged to `dev` only reach the production database when `dev` is released to `main`, but `dev` code currently runs against production. In November this left the dashboard on `dev` reading views that didn't exist yet. Decide whether `dev` gets its own database or how migrations are applied ahead of release.
