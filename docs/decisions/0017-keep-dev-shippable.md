# ADR-0017: Keep `dev` shippable with feature flags and expand-migrate-contract

- **Status:** Proposed (drafted from Jacob's "How we build VineMe together" deck; to confirm with Olly and Jacob)
- **Date:** 2026-12-03
- **Deciders:** Jacob, Olly (to confirm)
- **Scope:** cross-cutting, db
- **Related:** [ADR-0012](./0012-one-dev-branch-and-release-to-main.md), supaflag (`useFeatureFlag`), supabase-gate

## Context

Web and mobile share one `dev` branch and one database (ADR-0012), so `dev` must be releasable for either app at any time. People also run older mobile builds for months, and those builds keep talking to the same database.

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
- **Open question:** expand migrations merged to `dev` don't reach the production database until release, while `dev` code may already depend on them (see ADR-0012). Agree how and when expand migrations are applied to production.
