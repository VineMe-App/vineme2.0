# ADR-0017: Keep `dev` shippable with feature flags and expand-migrate-contract

- **Status:** Proposed (drafted from Jacob's "How we build VineMe together" deck; to confirm with Olly and Jacob)
- **Date:** 2026-12-03
- **Deciders:** Jacob, Olly (to confirm)
- **Scope:** cross-cutting, db
- **Related:** [ADR-0012](./0012-one-dev-branch-and-release-to-main.md), supaflag (`useFeatureFlag`), supabase-gate

## Context

Web and mobile share one `dev` branch (ADR-0012), so `dev` must be releasable for either app at any time. `dev`, previews and QA run against a separate dev Supabase project ([ADR-0011](./0011-separate-dev-supabase-project.md)), but every released web version and every installed mobile build shares the one production database. People run older mobile builds for months, so production has to keep serving them after each schema change.

## Decision

We will:

- Hide half-built features behind a **feature flag** (supaflag, `useFeatureFlag`) rather than keeping long-lived branches.
- Change the database with **expand, migrate, contract**:
  1. **Expand:** add new tables, views or nullable columns.
  2. **Migrate:** move the apps over to the new shape.
  3. **Contract:** drop or rename the old shape, or tighten RLS in a breaking way, only once older mobile builds are phased out.
- Let **supabase-gate** check every migration for backward compatibility, and require `security_invoker = true` on every view.

## Options considered

| Option | Pros | Cons |
| --- | --- | --- |
| Flags plus expand-migrate-contract (chosen) | `dev` always releasable; old apps keep working | Extra steps and clean-up for schema changes |
| Long-lived feature branches | Simple to start | Merge pain, schema drift |
| Breaking migrations with forced app updates | Fewer steps | Breaks users on older builds |

## Consequences

- **Good:** we can release either app at any time.
- **Trade-off:** someone has to remember the contract step; old shapes linger until then.
- **Open question:** expand migrations reach production only when someone applies them on release, and there is no automated path yet (see ADR-0012). Agree who applies them and when: before the web release that needs them, and before any mobile build that needs them is submitted.
