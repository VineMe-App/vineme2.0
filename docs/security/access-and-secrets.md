# Access and secrets

> **Summary.** Who can change the code and the production database, and how secrets are kept. Clients only ever hold the anon key; the service role key lives in Edge Function secrets and in one Vercel server route.

Last verified against code: 2026-12-05

## Repository

- `VineMe-App/vineme2.0` is **public**. _Decision needed: should it stay public?_
- Branch rulesets for `dev`, `main`, and branch naming are kept as code in `.github/rulesets/` and active on GitHub: no deletion, no force-push, changes through a pull request, required status checks (`test (20.x)`, `supabase-gate` and `codeowner-gate`, plus `issue-link`, `docs-check` and `reviewer-gate` on `dev`), GitHub Auto-Merge disabled across the repository, and Code Owner review on High-risk (`CODEOWNERS`) paths (enforced by `codeowner-gate` when not authored by `@hugheshallettj` or `@tomoakley`).
- Only the 2 organization owners hold `admin` rights (for break-glass emergencies); all other collaborators hold `write` and cannot bypass rulesets or `CODEOWNERS`.
- Pull requests and branch creation are restricted to repository collaborators (`collaborators_only`).
- Full branch, risk-tier PR, and merge workflow: [CONTRIBUTING.md](../../CONTRIBUTING.md).

## Where secrets live

The complete list of variables per environment is in [guides/environment-setup.md](../guides/environment-setup.md). This table covers the secrets.

| Secret | Where | Used by |
| --- | --- | --- |
| Supabase anon key | `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Both apps. Public by design: RLS protects data |
| Events migrations | `SUPABASE_ACCESS_TOKEN` in the `supabase-dev` GitHub environment | Supabase Events Deploy targets the isolated project explicitly. It does not use the Dev database password. |
| Events preview | `EVENTS_SUPABASE_URL`, `EVENTS_SUPABASE_PUBLISHABLE_KEY` | EAS development and Vercel Preview for the Events PR head only. These values ship in both clients. Use only the isolated project’s public client values. If the pair is absent, the Events PR build uses the existing EAS development Supabase access token to read just the designated publishable key. Keep that token in the build environment. |
| Supabase service role key | Edge Function secrets; `SUPABASE_SERVICE_ROLE_KEY` on Vercel | Edge Functions; `apps/web/app/api/contact/route.ts` (server only) |
| ChurchSuite | `CHURCHSUITE_*` Edge Function secrets; per-church secret in `churchsuite_connections`, read via RPC | ChurchSuite functions |
| SendGrid | `SENDGRID_API_KEY` (Edge Functions and Vercel) | Exports, contact form, missing-service email |
| Cron schedules and webhook secret | Supabase Vault | `pg_cron` jobs |
| Twilio | Supabase Auth settings | SMS codes |
| PostHog project key | `EXPO_PUBLIC_POSTHOG_KEY` (EAS production env), `NEXT_PUBLIC_POSTHOG_KEY` (Vercel Production) | Both apps. Public by design: it can only send events. Never put a PostHog **personal** API key in the apps or the repo |

Rule: the service role key must never be in a `NEXT_PUBLIC_*` or `EXPO_PUBLIC_*` variable, because those end up in the app bundle.

The full rules for contributors are in [CONTRIBUTING.md](../../CONTRIBUTING.md#secrets), and for agents in the root `AGENTS.md`.

Rule: AI tool and MCP configs (`.mcp.json`, `.cursor/mcp.json`, `.kiro/`) hold personal access tokens. They're gitignored. Set them up per developer with your own token, and never commit them.

## Environments

| Environment | Data |
| --- | --- |
| Local | `supabase start`, seeded from `supabase/seed.sql` (fake data) |
| Preview | Dev project `iacvrqgbtfnqkfserxmo` in the free "VineMe Dev" org: dummy data only ([ADR-0011](../decisions/0011-separate-dev-supabase-project.md)) |
| Website staging | Production project, through the anon key and each person's own login. Code from `dev` only, behind Vercel login for Vercel team members (Jacob, Olly). See [Deployment › Website staging](../guides/deployment.md#website-staging-real-data) |
| Production | Real people's data. Hackathon contributors and new joiners should never need it |

## GitHub Security and quality

GitHub monitors `VineMe-App/vineme2.0` using three scanners in the **Security and quality** tab, alongside our public reporting policy in [`SECURITY.md`](../../SECURITY.md):

- **Secret scanning and push protection:** Enabled via [`scripts/setup-branch-protection.sh`](../../scripts/setup-branch-protection.sh). Push protection blocks new credential leaks before they reach GitHub. Any historical secret alert must be handled privately: revoke or rotate active credentials at the provider first, then mark the alert **Revoked** in GitHub — never describe leaked keys in a public issue or PR.
- **Dependabot (alerts and grouped updates):** Vulnerability alerts are enabled, and [`.github/dependabot.yml`](../../.github/dependabot.yml) schedules grouped weekly Monday PRs targeting `dev` (`dependabot/*` is allowed by [`.github/rulesets/branch-naming-ruleset.json`](../../.github/rulesets/branch-naming-ruleset.json)). Triage by blast radius: prioritise internet-facing `apps/web` runtime packages; keep `apps/mobile` aligned with Expo SDK versions (`npx expo install --check`) rather than piecemeal React Native or Metro bumps; `github-actions` PRs touch `.github/workflows/` (`CODEOWNERS`, `risk:high`) so `codeowner-gate` requires `@hugheshallettj` or `@tomoakley` approval.
- **Code scanning (CodeQL):** Default setup runs weekly and on pushes/PRs to `dev` (`javascript-typescript` and `actions`). Keep open alerts at zero — fix genuine findings with neutral public PR titles, or dismiss confirmed false positives in GitHub with a documented reason — so new regressions on PRs stand out immediately.
- **Automated fix PR policy (public repo):** Automated dependency PRs work well when grouped, whereas unattended AI/bot PRs for CodeQL or Sentry alerts are avoided while the repository is public because they can advertise unpatched vulnerabilities, expose UK GDPR personal data, or cause review fatigue. Prefer human-triggered fixes (such as GitHub Copilot Autofix or Sentry Seer reviewed by an engineer) or capped **Draft** PRs with zero personal data or exploit detail in public text.
- **Public vs private repository trade-off:** GitHub Free includes CodeQL and Secret Scanning on **public** repositories at no cost; making the repository private turns those scanners off unless on a paid GitHub plan. While the repo stays public, maintain strict hygiene around secrets, Sentry links, and neutral security PR titles.

## Checks to do

**Repo access** (Jacob, Olly)

- [ ] Remove people who have left (periodically audit collaborators).
- [x] Drop admin rights from anyone who doesn't need them (`VineMe-App` default permission set to `write`; only the 2 org owners keep break-glass `admin`).
- [x] Only contributors can create branches and PRs (`collaborators_only` PR policy + branch-naming ruleset).
- [x] Protect `dev` and `main` (rulesets active with `test (20.x)`, `supabase-gate`, and `codeowner-gate`).
- [ ] Decide whether the repo stays public.
- [x] Turn on GitHub secret scanning, push protection, and Dependabot ([`.github/dependabot.yml`](../../.github/dependabot.yml)).

**Secrets**

- [ ] No secrets in git history. Rotate anything that was ever committed.
- [ ] Share env vars through a secrets manager, not chat.

**Database**

- [ ] RLS on every table, with policies reviewed by someone other than their author.
- [ ] Service role key used server-side only (see the table above).
- [ ] Review the Metabase read-only user, which bypasses RLS, and who can reach Metabase, until Metabase is retired.
- [x] Separate dev and production projects with fake seed data, so hackathon contributors never see real people ([ADR-0011](../decisions/0011-separate-dev-supabase-project.md)).
- [ ] Named owners for running migrations against production. _TODO: name them._
- [x] `dev-impersonate-user` can't run in production: it isn't deployed there (checked 2026-12-07), it refuses the production project ref in code, needs `ALLOW_DEV_IMPERSONATION=true`, and only touches seeded dummy users.

**GitHub Security and quality**

- [ ] **Triage open Secret Scanning alerts privately:** audit any flagged historical credentials in the GitHub Security tab, revoke or rotate anything still active at the provider, mark resolved alerts as **Revoked**, and enable Secret scanning validity checks.
- [ ] **Enable GitHub Private Vulnerability Reporting** (and decide whether to add a dedicated `security@vineme.app` alias), then update [`SECURITY.md`](../../SECURITY.md).
- [ ] **One-time dependency baseline refresh (`chore(deps)`):** update key runtime dependencies across `apps/web`, root `package-lock.json`, and `mocks/` (verifying `npm run build:web`, `npm run test:unit`, and `npx expo install --check` for `apps/mobile`) to clear the historical Dependabot backlog before enabling automated security-update PRs.
- [ ] **One-time CodeQL backlog burn-down:** triage open CodeQL alerts (including adding explicit `permissions:` blocks in `.github/workflows/`), fix genuine findings in small PRs with neutral titles, and dismiss confirmed false positives with documented reasons so open alerts reach zero.
- [ ] **Tune ongoing Dependabot and CI automation (after baseline cleanup):** refine [`.github/dependabot.yml`](../../.github/dependabot.yml) into targeted Monday groups (`web`, `mobile` excluding Expo-managed major bumps, `github-actions`, and `mocks` if retained), enable Dependabot security updates (`automated-security-fixes`), and handle Dependabot's read-only `GITHUB_TOKEN` in [`.github/workflows/pr-risk-tier.yml`](../../.github/workflows/pr-risk-tier.yml) so bot PRs stay green.
- [ ] **Optional PR gate and scheduled hygiene:** once CodeQL alerts reach zero, consider adding a Code Scanning rule on `dev` for new High/Critical findings, and optionally a weekly Monday triage digest for Dependabot, CodeQL, and Sentry (human-reviewed, with no unattended auto-merge or public personal data).
- [ ] **Options for AI-drafted fix PRs (not set up yet, pick later):**
  - **Copilot Autofix** for CodeQL alerts (free on public repos), using security campaigns to batch fixes into one PR.
  - **Weekly hygiene workflow** (`anthropics/claude-code-action` or Codex on a Monday cron) that reads Dependabot, CodeQL and Sentry and opens one small PR per area after `pre-pr-verify` and `security-audit`. Open the PRs with a GitHub App token, not `GITHUB_TOKEN`, so required checks run. Send only stack traces and Sentry short IDs to the AI: mobile Sentry sets `sendDefaultPii: true`. The workflow sits in `.github/`, so it is High-risk (`risk:high`).
  - **Sentry Seer** (a paid Sentry add-on), which does root-cause analysis and opens fix PRs from Sentry issues.
  - Adopting any of these replaces the "no unattended PR bots" stance in [`docs/guides/team-workflow.md`](../guides/team-workflow.md#6-weekly-security-and-quality-hygiene). Update that guide in the same change.
