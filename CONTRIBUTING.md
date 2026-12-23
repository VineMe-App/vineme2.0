# Contributing to VineMe

Welcome! This repository is a monorepo containing the VineMe mobile app, website & clergy dashboard, shared types, and Supabase backend.

> [!TIP]
> **New here?** Read [How we work](./docs/guides/how-we-work.md) first. It walks through the whole flow, from issue to release, in a few minutes. This page is the reference for the exact rules behind it.

> [!NOTE]
> Although this repository is public, pushing branches and opening Pull Requests are restricted to repository collaborators.

---

## Monorepo Scopes

| Directory | Package | Commit / PR Scope | Description |
| :--- | :--- | :--- | :--- |
| `apps/mobile` | `@vineme/mobile` | `mobile` | Expo / React Native mobile app |
| `apps/web` | `@vineme/web` | `web` | Next.js marketing website & clergy admin dashboard |
| `packages/shared` | `@vineme/shared` | `shared` | Shared TypeScript database types & constants |
| `supabase/` | — | `db` | Postgres migrations, `seed.sql`, Edge Functions, `config.toml` |

---

## Team and Area Ownership

Agreed at the team meeting on 21 November 2026 (last updated 24 November 2026):

- **Lead:** pushes the area forward and is accountable for it.
- **Contributor:** helps, reviews, and weighs in.

### People and Load

| Person | GitHub | Leads | Contributes to |
| :--- | :--- | :--- | :--- |
| Olly (founder) | `@oyoule91` | Sales, marketing and outreach; Team | Repo and ways of working; Group leader app journey; Clergy dashboard journey; Church websites |
| Jacob | `@hugheshallettj` | Repo and ways of working | Security; Database structure review; ChurchSuite integration; Church websites |
| Tom | `@tomoakley` | Security; ChurchSuite integration | Database structure review; Group leader app journey; Re-referral (review) |
| Aonghas | `@aonghas` | Database structure review; Church websites (with Dan) | Security; Repo and ways of working |
| Dan | `@danleecreates` | Clergy dashboard journey; Church websites (with Aonghas) | Security; Group leader app journey |
| Esther | `@esthersrm32` | Group leader app journey | Re-referral (design); Sales, marketing and outreach |
| Jack | `@shotgn16` | Re-referral | — |

### Areas

| Category | Area | Lead(s) | Contributor(s) |
| :--- | :--- | :--- | :--- |
| **Foundations** | Security | Tom (`@tomoakley`) | Aonghas (`@aonghas`), Dan (`@danleecreates`), Jacob (`@hugheshallettj`) |
| **Foundations** | Repo and ways of working | Jacob (`@hugheshallettj`) | Aonghas (`@aonghas`), Olly (`@oyoule91`) |
| **Foundations** | Database structure review | Aonghas (`@aonghas`) | Jacob (`@hugheshallettj`), Tom (`@tomoakley`) |
| **Product** | Group leader app journey | Esther (`@esthersrm32`) | Dan (`@danleecreates`), Tom (`@tomoakley`), Olly (`@oyoule91`) |
| **Product** | Clergy dashboard journey | Dan (`@danleecreates`) | Olly (`@oyoule91`) |
| **Product** | ChurchSuite integration | Tom (`@tomoakley`) | Jacob (`@hugheshallettj`) |
| **Product** | Church websites | Aonghas (`@aonghas`), Dan (`@danleecreates`) | Jacob (`@hugheshallettj`), Olly (`@oyoule91`) |
| **Product** | Re-referral | Jack (`@shotgn16`) | Tom (`@tomoakley`) (review), Esther (`@esthersrm32`) (design) |
| **Growth** | Sales, marketing and outreach | Olly (`@oyoule91`) | Esther (`@esthersrm32`) |
| **Growth** | Team | Olly (`@oyoule91`) | — |

---

## Branch Strategy

We use a **two-branch** workflow:

- **`dev`** — Default integration branch for all active development. Feature and fix branches start from `dev` and merge back into `dev`. Preview/staging web builds deploy from `dev`.
- **`main`** — Production release branch (live website & App Store / Play Store releases). Only updated via release PRs from `dev` → `main` (merge commit). If GitHub reports a false conflict on that PR, open it from a `release/<yyyy-mm-dd>` branch cut from `dev` with `origin/main` merged in instead ([deployment.md §3](./docs/guides/deployment.md#_3-deploying-web-apps-web)).

> [!IMPORTANT]
> Never commit directly to `dev` or `main`. All changes go through Pull Requests.

### Independent Web & Mobile Releases (Why One Shared `dev` Branch)

We deliberately keep **one shared `dev` branch** across both apps rather than separate `dev-web` and `dev-mobile` branches. Both apps share one Supabase schema and generated TypeScript types ([ADR-0002](./docs/decisions/0002-monorepo-with-npm-workspaces.md)); splitting branches per app would cause constant schema drift and painful merges.

Instead, we decouple **merging code** from **releasing to users**:

- **Web (`apps/web`) deploys automatically** via Vercel when `dev` → `main` merges (mobile-only commits skip web rebuilds via Vercel's Ignored Build Step).
- Events work targets `feat/597-events`. Follow the [Events preview setup](docs/features/events/README.md#connect-the-isolated-events-project) for connected tests. The Supabase PR check uses a local database on the runner. Pushes to that integration branch apply pending migrations to VineMe Events only.
- **Mobile (`apps/mobile`) releases run on EAS Workflows** ([ADR-0023](./docs/decisions/0023-ota-updates-and-eas-workflows.md)). Every PR gets an over-the-air preview update with a QR code. When `dev` → `main` merges, the GitHub `Release` workflow first applies any production migrations once someone approves them, then JavaScript-only changes go to users as an OTA update, and native changes are built and submitted to the stores after someone approves them on expo.dev (see [deployment.md §5](./docs/guides/deployment.md#_5-deploying-database-migrations-edge-functions-supabase)). Tag store releases (e.g. `mobile-v2.0.4`). See [deployment.md](./docs/guides/deployment.md#_4-deploying-mobile-apps-mobile).
- **Gate unfinished features with feature flags, not branches** (via `supaflag` / `useFeatureFlag` on mobile) so `dev` and `main` stay shippable for either app at any time.
- **Keep shared `supabase/` changes backward-compatible** with the currently live mobile app version (**Expand → Migrate → Contract**): add new views, tables, or nullable columns first; only drop/rename columns or tighten breaking RLS policies once older mobile builds are phased out.

---

## Branch Naming Rules

Always branch off `dev` using lowercase **kebab-case** in the following format:

```text
<type>/<issue>-<short-slug>
```

### Allowed `<type>` Prefixes

| Prefix | When to use |
| :--- | :--- |
| `feat` | New feature or enhancement |
| `fix` | Bug fix |
| `chore` | Tooling, dependency updates, repo maintenance, cleanup |
| `docs` | Documentation updates only |
| `refactor` | Code restructuring with no behaviour change |
| `release` | Release PRs into `main` only (`release/<yyyy-mm-dd>`, cut from `dev`); never merged back into `dev` |

### Examples
- `feat/15-data-1-request-view`
- `fix/337-reminder-notifications`
- `chore/branch-cleanup`
- `docs/contributing-guide`

If a piece of work is not tied to an issue number, omit `<issue>-` (e.g. `chore/branch-cleanup`). Avoid personal username prefixes (like `alice/...`) or vague names (like `fix-bug` or `minor-tweaks`).

---

## Keeping the Git Tree Clean

1. **Always start from an up-to-date `dev`**:
   ```bash
   git checkout dev
   git pull origin dev
   git checkout -b feat/15-data-1-request-view
   ```
2. **Sync your branch with `rebase`, not `merge`**:
   You only need to sync when GitHub says the branch has conflicts, or you want newer `dev` code locally. The merge queue tests every PR against the latest `dev` before it merges, so there's no need to press **Update branch** just to merge. When you do sync, rebase instead of creating merge commits inside your feature branch:
   ```bash
   git fetch origin
   git rebase origin/dev
   ```
3. **Merge strategy**:
   - **Feature / fix PRs → `dev`**: Click **Merge when ready** to add the PR to the `dev` merge queue. The queue re-runs the required checks on the PR combined with the latest `dev` (and any PRs ahead of it in the queue), then squash-merges it, so each PR lands as one clean, atomic commit on `dev`. If those checks fail, the PR is removed from the queue and nothing merges.
   - **Release PRs (`dev` → `main`)**: Use **Create a merge commit** (never Squash and merge) so `dev` and `main` share commit history and never diverge.
4. **Delete merged branches**:
   GitHub automatically deletes head branches after a PR merges (`delete_branch_on_merge`). Enable auto-pruning once locally so deleted remote branches disappear from your local refs on every `fetch`/`pull`:
   ```bash
   git config --global fetch.prune true
   ```
   Then clean up finished local branches (including squash-merged branches whose upstream is `[gone]`) anytime with:
   ```bash
   npm run git:clean
   ```

---

## Pull Request Guidelines

### PR Title Format
Because feature PRs are squashed into a single commit on `dev`, write clear, Conventional-Commit-style PR titles:

```text
<type>(<scope>): <concise summary> (<issue-ref>)
```

Examples:
- `feat(web,db): add request view for follow-ups (#421)`
- `fix(mobile): show reminder notification deep link (#337)`

### Linking Issues
- All issues, including Clergy Dashboard issues, live in `VineMe-App/vineme2.0`. Reference them as `#<number>` (e.g. `Closes #337`).
- **Every PR to `dev` must link an issue.** The `PR Issue Link` check fails unless the branch is `<type>/<issue>-<slug>` or the description has a closing keyword (`Closes #337`, `Fixes #337`, `Resolves #337`). A plain `#337` or `Refs #337` doesn't count, because the board only moves on closing links. For a small docs or tooling fix with no issue, add the `no-issue` label. Bot PRs (Dependabot) are skipped.
- **Docs change with the code.** The `PR Docs` check (`docs-check`, rules in [`scripts/check-pr-docs.mjs`](./scripts/check-pr-docs.mjs)) fails a PR to `dev` that changes a migration, Edge Function, `supabase/config.toml`, an `.env*.example`, mobile build config, CI, rulesets, `CODEOWNERS` or a `package.json`, or adds or removes a mobile screen or web page/route, but changes no markdown. Update the docs the [Update triggers table](./docs/maintaining-docs.md#update-triggers-if-you-change-x-update-y) names. If every doc is still correct, fill in the PR's Docs section with the reason and add the `docs-not-needed` label. Bot PRs are skipped.
- Dashboard issues were moved here from `VineMe-App/vineme-website`, so they have new numbers. Old links redirect, but old `vineme-website#<number>` references in past commits and PRs use the old numbers.
- Blank issues are disabled; developers using an AI coding agent should use the `create-issue` skill, and manual GitHub filing uses the structured forms in `.github/ISSUE_TEMPLATE/` (*Feature / Spec*, *Bug Report*, *Decision Needed*, or *Quick Note / Triage*).
- Right-size specs to change risk — see [docs/guides/team-workflow.md#right-sizing-specs](./docs/guides/team-workflow.md#right-sizing-specs) for when to write a full spec vs a lightweight bug report vs no spec.

### Risk-Tiered PRs & Review Policy

Risk tiering applies to **Pull Requests only** (not GitHub issues; issues follow the spec right-sizing guide in [docs/guides/team-workflow.md#right-sizing-specs](./docs/guides/team-workflow.md#right-sizing-specs) and are turned into branches and PRs using the `implement-issue` skill).

PRs targeting `dev` and `main` are automatically classified by [`.github/workflows/pr-risk-tier.yml`](./.github/workflows/pr-risk-tier.yml) ([`scripts/classify-pr-risk.mjs`](./scripts/classify-pr-risk.mjs)) based on the files touched:

| Tier | Label | Paths | Merge & Review Rule (`dev`) |
| :--- | :--- | :--- | :--- |
| **Standard** | `risk:standard` | All files outside [`.github/CODEOWNERS`](./.github/CODEOWNERS) — standard app/package code (`apps/web/`, `apps/mobile/`, `packages/shared/`), general docs (`docs/**` and other `*.md` not in `CODEOWNERS`), static assets, and tests | **Manual merge only** (auto-merge disabled); author verifies behaviour on the Vercel Preview URL, Expo, or rendered docs, ensures required CI checks pass (`test (20.x)`, `supabase-gate`, `codeowner-gate`, `issue-link`, `docs-check` and `reviewer-gate`), waits for anyone requested under **Reviewers**, then clicks **Merge when ready** to join the merge queue (0 extra approvals required) |
| **High** | `risk:high` | Any path in [`.github/CODEOWNERS`](./.github/CODEOWNERS) — `supabase/`, auth, permissions, API routes, `.github/`, CI gate & classifier scripts, security/governance/ADR docs (`docs/security/`, `SECURITY.md`, `docs/decisions/`, `docs/business-rules.md`, `CONTRIBUTING.md`), and AI agent instructions (`AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.agents/`, `.claude/`) | **Manual merge only** (auto-merge disabled); **`codeowner-gate`** requires `@hugheshallettj` or `@tomoakley` to approve unless authored by one of them + required CI checks pass |

- **Escalation & manual merge:** Any single file matching `.github/CODEOWNERS` escalates the entire PR to `risk:high`. GitHub Auto-Merge is disabled across the repository.
- **Requested reviewers:** The PR author decides who else needs to look. To ask someone (for example Olly), add them under **Reviewers** on the PR. `reviewer-gate` ([`scripts/reviewer-gate.mjs`](./scripts/reviewer-gate.mjs)) then fails while a requested person or team hasn't reviewed, or while someone's latest review is **Request changes**. With nobody requested it passes. On high-risk PRs it ignores the Code Owners that `CODEOWNERS` auto-requests, because `codeowner-gate` needs only one of them. Removing someone from **Reviewers** unblocks the PR and shows on its timeline. [`reviewer-gate-rerun.yml`](./.github/workflows/reviewer-gate-rerun.yml) re-runs the check when reviewers or reviews change.
- **Design token changes:** A PR to `dev` that changes `DESIGN.md`, `design/`, `apps/mobile/src/theme/tokens/`, `apps/web/app/globals.css` or `apps/web/tailwind.config.ts` automatically requests `@danleecreates` and `@oyoule91` (except the author), so `reviewer-gate` waits for both of them. Token changes restyle every app at once, so include screenshots of the effect across the apps, in light and dark. [`design-review.yml`](./.github/workflows/design-review.yml) does this; the paths and reviewers live in [`scripts/request-design-review.mjs`](./scripts/request-design-review.mjs).
- **Releases (`dev` → `main`):** Auto-merge is never enabled on `main`. Release PRs require **1 approving review**, passing `test (20.x)`, `supabase-gate`, and `codeowner-gate` (`issue-link`, `docs-check` and `reviewer-gate` only run on PRs to `dev`), and must use **Create a merge commit**.
- **Automated PR checks & project sync:** Every PR runs `test (20.x)` (lint, typecheck, mobile baseline gate, mobile unit/integration/e2e tests, web tests, web build), `supabase-gate` (backward-compatibility linter, pgTAP-required check for security migrations, Edge Function tests, local DB security check and pgTAP tests), `codeowner-gate` (enforcing Code Owner approval on High-risk PRs not authored by `@hugheshallettj` or `@tomoakley`) and, on PRs to `dev`, `issue-link`, `docs-check` (docs updated when the code changes something they describe) and `reviewer-gate` (everyone requested under **Reviewers** has reviewed, and no review requests changes), alongside Vercel Preview, the Expo PR preview (QR code comment), Supabase Preview branching, automated Codex review (guided by the "Review guidelines" section of `AGENTS.md`), and automatic `VineMe 3.0` board triage ([`.github/workflows/project-triage.yml`](./.github/workflows/project-triage.yml)).
- **More workflow & release guides:** Issue forms, `VineMe 3.0` board triage, Slack/Sentry channels, and AI agents live in [docs/guides/team-workflow.md](./docs/guides/team-workflow.md); environment and release steps live in [docs/guides/deployment.md](./docs/guides/deployment.md).

---

## Secrets

This repository is public, and git history is permanent: deleting a file doesn't remove a secret from it.

- **Never commit secrets** (API keys, tokens, service role keys, passwords, private keys), including in comments, tests, docs or example commands.
- Keep them in `.env` / `.env.local` (gitignored), Supabase Edge Function secrets, Supabase Vault or Vercel env vars. Commit only `.env.example` files with placeholders.
- **Don't commit AI tool or MCP configs** (`.mcp.json`, `.cursor/mcp.json`, `.kiro/`). Set them up locally with your own token.
- Share secrets through a secrets manager, never in chat.
- **If you commit a secret by mistake:** revoke or rotate it at the provider first, then tell the team privately. Removing the commit isn't enough.

Where each secret lives: [docs/security/access-and-secrets.md](./docs/security/access-and-secrets.md).

### Security Policy & Automated Scanning

- Report security or safeguarding vulnerabilities privately via [`SECURITY.md`](./SECURITY.md) — never in a public issue or PR.
- GitHub runs Secret Scanning (with push protection), CodeQL code scanning, and weekly grouped Dependabot PRs ([`.github/dependabot.yml`](./.github/dependabot.yml)) targeting `dev`.
- Keep `apps/mobile` dependency upgrades aligned with Expo SDK checks (`npx expo install --check`); `github-actions` PRs touch `.github/workflows/` and require Code Owner approval (`codeowner-gate`).
- Open security-tooling TODOs live in [`docs/security/access-and-secrets.md#checks-to-do`](./docs/security/access-and-secrets.md#checks-to-do), and the weekly Monday triage habit is documented in [`docs/guides/team-workflow.md`](./docs/guides/team-workflow.md).

---

## Database Migrations (`supabase/`)

Every schema change is a tracked migration, applied automatically on merge. Steps, the review checklist and the Expand → Migrate → Contract rule: [docs/guides/database-migrations.md](./docs/guides/database-migrations.md). Agents use the `supabase-migration` skill.

---

## Documentation

Docs live in [`docs/`](./docs/README.md). Start at its README.

- **Update docs in the same PR as the code.** Use the "Update triggers" table in [`docs/maintaining-docs.md`](./docs/maintaining-docs.md) to find which docs your change affects.
- **Significant technical decisions** (new library or service, data ownership, auth/RLS patterns) need an ADR in [`docs/decisions/`](./docs/decisions/README.md). Open it as *Proposed* in the PR and set it to *Accepted* on merge.
- **Don't add** implementation summaries (`*_SUMMARY.md`, `final-*.md`). Put that history in the PR description.
- Docs-only changes use the `docs` branch prefix and the `docs` PR scope, e.g. `docs(db): document edge function deploys`.

---

## Pre-PR Verification

Run the checks relevant to the scopes you touched before opening or updating a PR:

```bash
npm run lint              # ESLint across mobile and web
npm run typecheck         # TypeScript check on packages/shared and apps/web
npm run typecheck:mobile  # TypeScript check on apps/mobile (when mobile or shared changed)
npm run test:unit         # Mobile unit tests
npm run test:web          # Web unit tests (when web changed)
npm run build:web         # Production Next.js build (when web or shared changed)
npm run db:reset          # Migrations + seed from scratch (when supabase/ changed)
supabase test db          # pgTAP tests in supabase/tests/ (when supabase/ changed)
```

A pre-commit hook also runs on every `git commit`. `npm ci` installs it (the root `prepare` script; it's skipped in CI and builds). It checks only your staged files, using [`lint-staged.config.js`](./lint-staged.config.js): ESLint with `--fix` on mobile and web (mobile ESLint includes Prettier) and Prettier on `packages/`. Lint errors block the commit; warnings don't. If the hook isn't running, run `npm run prepare`.

Where each kind of test goes, and which CI job runs it: [docs/guides/testing/README.md](./docs/guides/testing/README.md#where-tests-go-and-what-ci-runs).

The `pre-pr-verify` skill runs the right set for you, plus a security review when the change touches the database, auth, keys, dependencies or CI. Also confirm the docs your change affects are updated (see [Documentation](#documentation)).

---

## Branch Protection & Repo Maintenance

### Repository Access
- **Collaborators only**: Pushing branches and creating Pull Requests are restricted to repository collaborators (`Settings → General → Features → Pull requests → Collaborators only`).

### Branch Protection Rules
- **`dev`**: Requires PR before merging, a merge queue (squash; required checks re-run on the PR combined with the latest `dev`, so branches don't have to be up to date), passing `test (20.x)`, `supabase-gate`, `codeowner-gate`, `issue-link` and `docs-check` checks, conversation resolution, 0 baseline approvals (so Standard PRs and Code-Owner-authored High-risk PRs can merge manually once CI passes while requiring `@hugheshallettj` or `@tomoakley` approval on High-risk PRs by others), GitHub Auto-Merge disabled, and blocks force-pushes/deletion. Only the 2 organization owners hold break-glass `admin` bypass rights; all other collaborators hold `write`.
- **`main`**: Same protections as `dev` plus **1 required approving review** (dismissing stale reviews on new pushes, auto-merge disabled).
- **Branch naming (`Enforce branch naming convention`)**: Rejects remote branch creation outside `dev`, `main`, `feat/*`, `fix/*`, `chore/*`, `docs/*`, `refactor/*`, `release/*`, `revert-*`, `dependabot/*`, `stitch/*` (the Stitch Loop agent, which picks its own branch name) and `gh-readonly-queue/**/*` (the temporary branches the `dev` merge queue tests on, such as `gh-readonly-queue/dev/pr-12-<sha>`; a single `*` does not cross `/`).

To apply or re-sync these rules, security settings, and organization/collaborator permissions via the GitHub CLI:

```bash
./scripts/setup-branch-protection.sh --sync-access
```

### Cleaning Up Old Branches
- **Automated remote cleanup**: A weekly GitHub Action ([`.github/workflows/stale-branches.yml`](./.github/workflows/stale-branches.yml)) automatically tags unmerged remote branches with no open PR and no commits for **30 days** as `archive/<branch>` and deletes the remote branch.
- **Local & manual cleanup**: Run `npm run git:clean` or [`scripts/cleanup-branches.sh`](./scripts/cleanup-branches.sh) to clean up finished branches safely:

```bash
npm run git:clean
./scripts/cleanup-branches.sh --dry-run --local --remote-merged
./scripts/cleanup-branches.sh --dry-run --archive-stale
```

- `--local` deletes local branches whose upstream is `[gone]` (e.g. after Squash & Merge) or already merged into `origin/dev`.
- `--remote-merged` deletes remote branches on `origin` already merged into `origin/dev`.
- `--archive-stale` tags unmerged remote branches older than 30 days as `archive/<branch>`, pushes the tags, and deletes the remote branches so nothing is lost.
