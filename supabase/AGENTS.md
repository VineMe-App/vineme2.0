# VineMe Supabase (`supabase/`)

Shared Postgres schema, Row-Level Security (RLS), `seed.sql`, `config.toml`, and Edge Functions.

## Migrations

- Never edit remote or local database schemas manually; always create a tracked SQL migration from the repository root:
  ```bash
  npm run db:migration:new <descriptive_snake_case_name>
  ```
- Don't apply migrations to the dev or production project yourself, by CLI or through a Supabase MCP connector. The `Supabase Deploy` workflow applies them to dev on merge to `dev`, and the `Release` workflow applies them to production on an approved release to `main`, which keeps the migration history in step with the repo. See `docs/guides/deployment.md` §5.
- **Keep migrations backward-compatible with live mobile builds:** Because mobile apps stay live across app-store rollout windows, follow **Expand → Migrate → Contract** (see [CONTRIBUTING.md](../CONTRIBUTING.md)) and never drop/rename live tables, views, functions, or columns, alter column types, add `NOT NULL` columns without `DEFAULT`, tighten `SET NOT NULL`, or alter core mobile table RLS policies in place. Run `node scripts/check-migration-compat.mjs <migration-file>` locally; CI enforces it automatically on added/modified migrations. For intentional Contract-phase cleanups after older mobile builds are retired, annotate with `-- allow-breaking-migration: <reason>` (at least 10 characters).

## Security & RLS

- **Views:** Every Postgres view queried by the app or dashboard must set `WITH (security_invoker = true)` so RLS policies apply per signed-in user and church.
- **Tables:** Enable RLS on all new tables and scope policies explicitly by church/service. Never leak data across churches.
- **Join tables:** Give a table that links two others its own `id` primary key, with the pair as a unique constraint. If the primary key contains both foreign keys, PostgREST sees a second relationship between those tables and existing embeds such as `users` → `churches` fail with PGRST201, in live app versions too. `supabase/tests/api_join_ambiguity.test.sql` checks this for users, groups, churches and services.
- **Sensitive auth fields:** Never expose `auth.users` email addresses to client roles—read emails server-side only.

## Edge Functions (`supabase/functions/`)

- Register every new Edge Function in `supabase/config.toml`.
- If a function requires `verify_jwt = false` (e.g., cron triggers, webhooks, or internal triggers), include a comment in `supabase/config.toml` explaining how it authenticates requests instead.

## Verification & Shared Types

1. Test the full migration chain and `supabase/seed.sql` locally:
   ```bash
   npm run db:reset
   ```
   A migration that changes policies, RLS, grants, `SECURITY DEFINER` functions or views needs a pgTAP test in `supabase/tests/` that proves who can and can't read or write the data. Run it with `supabase test db`. CI fails without one (escape hatch: `-- no-db-test: <reason>` in the migration).
   Edge Function tests go next to the function as `*.test.ts` and run with `deno test --allow-read --allow-env` from its folder.
2. Regenerate Supabase TypeScript types after schema or view changes:
   ```bash
   npm run db:types
   ```
   (`npm run db:types` writes `packages/shared/src/database.types.ts`; also update `packages/shared/src/database.ts` if shared model interfaces changed, then run `npm run typecheck` and `npm run typecheck:mobile`.)
