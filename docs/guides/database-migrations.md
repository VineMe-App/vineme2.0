# Database migrations

> **Summary.** Every schema, RLS, view, RPC, trigger and cron change is a tracked SQL file in `supabase/migrations/`. You write it and test it locally. Merging applies it to the dev database, and a release applies it to production after a person approves it.

```mermaid
flowchart LR
  W["✍️ Write migration"] --> L["💻 db:reset locally"]
  L --> PR["🔀 PR<br/>(supabase-gate)"]
  PR -->|"merge"| D["🗄️ Dev database"]
  D -->|"release + approval"| P["🗄️ Production"]
```

## Steps

1. Create the file from the repo root: `npm run db:migration:new <descriptive_name>`.
2. Write the SQL. Work through the checklist below.
3. Rebuild your local database from scratch with the seed: `npm run db:reset`.
4. If tables or views changed, regenerate types: `npm run db:types`.
5. Check it won't break app versions people already have: `node scripts/check-migration-compat.mjs supabase/migrations/<file>.sql`.
6. If it touches policies, RLS, grants, `SECURITY DEFINER` functions or views, add a pgTAP test in `supabase/tests/` and run `supabase test db` ([Testing](./testing/README.md#where-tests-go-and-what-ci-runs)).
7. If it inserts rows, include the file in `scripts/reset-dev-data.sql` too, or a [dev data reset](./dummy-data.md#reset-the-dev-data) would lose them. CI fails if you forget.
8. Open the PR. `supabase-gate` runs the same checks in CI.

::: danger Never apply it yourself
Don't run the migration on the dev or production database, by CLI, dashboard or an agent's Supabase connector. The `Supabase Deploy` workflow applies it on merge ([Deployment §5](./deployment.md#_5-deploying-database-migrations-edge-functions-supabase)).
:::

::: details Expand → Migrate → Contract
Mobile JavaScript reaches users the moment `main` moves, and older app versions stay installed for weeks. So add first (new tables, views, nullable or defaulted columns), and only drop or rename things once old builds have gone. For an intentional cleanup, add `-- allow-breaking-migration: <reason>` (at least 10 characters) to the file.
:::

k through the checklist below before you open the PR.

## Checklist

- [ ] New tables: `ENABLE ROW LEVEL SECURITY` and policies scoped to the caller's church ([ADR-0004](../decisions/0004-rls-and-security-invoker-views.md)).
- [ ] New views: `WITH (security_invoker = true)`.
- [ ] `SECURITY DEFINER` functions check `auth.uid()` and set `search_path`.
- [ ] Security changes (policies, RLS, grants, `SECURITY DEFINER`, views) have a pgTAP test in `supabase/tests/`, or a `-- no-db-test: <reason>` line. CI fails without one.
- [ ] Cron schedules are read from Vault, like the existing `reschedule_*` functions. Don't hard-code project URLs or keys.
- [ ] Idempotent where you can (`IF NOT EXISTS`, `CREATE OR REPLACE`).
- [ ] Backward-compatible with live mobile builds (**Expand → Migrate → Contract**): `node scripts/check-migration-compat.mjs <migration_file>` passes (or intentional Contract-phase cleanups include `-- allow-breaking-migration: <reason>` with at least 10 characters).
- [ ] Docs updated per [maintaining-docs.md](../maintaining-docs.md#update-triggers-if-you-change-x-update-y) (ER diagram, status table, RPC table, background jobs).

## Don'ts

- Don't edit a migration that's been merged. Write a new one.
- Don't touch `supabase/migrations-archived/`.
- Don't put secrets in migrations.
