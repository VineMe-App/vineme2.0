## Summary
<!-- What does this PR change and why? -->

## Linked Issue
<!-- All issues, including Clergy Dashboard issues, live in this repo. Use: Closes #<number>. Required: the PR Issue Link check fails without it (or a <type>/<number>-<slug> branch) unless the PR has the no-issue label. -->

## Scopes Touched
- [ ] `apps/mobile` (`mobile`)
- [ ] `apps/web` (`web`)
- [ ] `packages/shared` (`shared`)
- [ ] `supabase/` (`db` — migrations, functions, or seed)
- [ ] Docs / Tooling (`docs` / `chore`)

## Secrets
- [ ] No secrets, tokens or keys in this diff (including comments, tests and example commands), and no `.env` or MCP config files

## Database & Security Checklist (if `supabase/` changed)
- [ ] Tracked SQL migration added in `supabase/migrations/` (not run manually)
- [ ] Tested locally with `npm run db:reset`
- [ ] New views use `security_invoker = true` and RLS policies restrict cross-church access
- [ ] Shared types updated (`npm run db:types`) if schema changed

## Verification
- [ ] `npm run lint` (or scoped lint for touched app)
- [ ] `npm run typecheck`
- [ ] `npm run typecheck:mobile` (if `apps/mobile` or `packages/shared` changed)
- [ ] `npm run build:web` (if `apps/web` or `packages/shared` changed)
- [ ] `npm run test:unit` (if `apps/mobile` changed)
- [ ] `npm run test:web` (if `apps/web` changed)
- [ ] pgTAP test in `supabase/tests/` (if a migration changes policies, RLS, grants, `SECURITY DEFINER` functions or views)
- [ ] Security review with the `security-audit` skill (if `supabase/`, auth, keys, env vars, dependencies or CI changed). Findings go to a code owner privately, never in this PR

## How to test
<!-- For Events PRs, specify whether the QR and dashboard share the isolated Events database or use the default preview. -->
<!-- Steps a reviewer can follow: scan the Expo QR code in VineMe (Dev) or open the Vercel preview, sign in as a seeded user (🐞 → Users), then check each acceptance criterion. -->

## Docs
<!-- Required. Go through the "Update triggers" table in docs/maintaining-docs.md against this diff, then write one of:
     Updated: docs/architecture/backend.md (Edge Functions table), docs/security/data-protection.md (data map)
     None, because: <why every doc is still correct>. Also add the docs-not-needed label if the docs-check fails. -->
Updated:

- [ ] ADR added in `docs/decisions/` (status Proposed) if this makes a significant technical decision
