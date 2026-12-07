# ADR-0012: Work on one shared `dev` branch and release to `main`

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
- **Trade-off:** `dev` must always be releasable for either app (see [ADR-0017](./0017-keep-dev-shippable.md)).
- **Database:** in November, `dev` code ran against production, which left the dashboard on `dev` reading views that didn't exist there yet. Since 7 Dec 2026, `dev`, previews and QA use a separate dev Supabase project with dummy data ([ADR-0011](./0011-separate-dev-supabase-project.md)), so migrations merged to `dev` can be checked there before release.
- **Open question:** how migrations reach production on release. Production's migration history doesn't match the repo, so `supabase db push` can't be used as is (see [guides/deployment.md](../guides/deployment.md), section 5).
