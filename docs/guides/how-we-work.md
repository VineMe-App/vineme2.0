# How we work

> **Summary.** The life of a change at VineMe, from getting set up to the moment it reaches users. Read it once when you join and come back to it when something surprises you. Each step links to the detailed guide.

Last verified against code: 2026-12-09

## The short version

1. Get your accounts and install the VineMe (Dev) app on your phone ([§1](#_1-get-set-up)).
2. Every change starts with a GitHub issue. Ask your agent to run the `create-issue` skill ([§2](#_2-create-an-issue)).
3. Ask your agent to run `implement-issue` on it. It branches off `dev`, does the work, runs the checks and opens a PR ([§3](#_3-implement-it-with-your-agent)).
4. CI and bots check the PR. The Expo bot posts a QR code and Vercel posts a preview link ([§5](#_5-the-checks-on-your-pr)).
5. Try the change yourself on the preview. Use the QR code for mobile and the Vercel link for web ([§6](#_6-test-your-pr)).
6. When everything is green, you squash and merge into `dev` yourself. A PR that touches risky paths needs Jacob or Tom to approve it first ([§7](#_7-merge-into-dev)).
7. Merging into `dev` updates the dev database and the VineMe (Preview) app automatically ([§8](#_8-what-happens-after-you-merge)).
8. Releases are a PR from `dev` into `main`. Users get the web change and the mobile JavaScript straight away. Store builds and production database changes wait for a person to approve them ([§9](#_9-releasing-to-users)).

```mermaid
flowchart LR
  I["📝 Issue"] --> A["🤖 Agent builds it"]
  A --> PR["🔀 Pull request"]
  PR --> T["📱 Test on preview"]
  T --> D["✅ Merge to dev"]
  D --> R["🚀 Release to main"]
```

| Stage | Where it goes | What you get |
| --- | --- | --- |
| 🔀 Pull request | Checks, Vercel preview, Expo QR code | Something to try before merging |
| ✅ Merge to `dev` | Dev database, VineMe (Preview) app | A build to demo to churches |
| 🚀 Release to `main` | Website, App Store and Google Play, production database | Real users have it |

## 1. Get set up

### Accounts

Ask Jacob or Olly for anything on this list you don't have yet.

| Account | What it's for | Who adds you |
| --- | --- | --- |
| GitHub, collaborator on `VineMe-App/vineme2.0` | Push branches and open PRs (outsiders can't) | An organisation owner |
| `VineMe 3.0` GitHub project | The board every issue lives on | An organisation owner |
| Expo, member of the `tonaeko` organisation | See PR preview builds and workflow runs on expo.dev | An Expo organisation owner |
| App Store Connect user and TestFlight internal tester | Install VineMe (Dev) and VineMe (Preview) on an iPhone | Olly (the Apple account is his) |
| Slack `vineme.slack.com` | `#tech`, `#dev-prs`, `#sentry-alerts`, `#design` | _TODO: confirm_ |
| Supabase "VineMe Dev" organisation | Look at the dev database (dummy data only). Optional | Jacob (_TODO: confirm_) |
| Vercel | Web deploy logs. Optional | Olly (the Vercel project is in his account) |
| Sentry | Error reports. Optional | _TODO: confirm_ |

You don't need access to the production database, and new joiners shouldn't have it.

### Your computer

Follow [Environment setup › Local setup from scratch](./environment-setup.md#local-setup-from-scratch). In short: install Docker and the Supabase CLI, run `npm ci` at the repo root, `supabase start`, `npm run db:reset`, copy the `.env.example` files and fill them in. Then `npm run dev:mobile` or `npm run dev:web`.

Always install with `npm ci`. `npm install` rewrites `package-lock.json`, and a lockfile change you didn't mean to make will turn up in your PR.

### Your phone

Install VineMe (Dev). It's the only app that can open the QR codes on PRs. On Android, use the APK link in any recent Expo bot comment on a PR. On iPhone, accept the TestFlight invite and install it from TestFlight. Details and fixes: [Mobile dev app and PR previews](./mobile-dev-app.md).

### Your agent

Any coding agent works (Claude Code, Cursor, Codex and others). You don't need to set anything up: the rules live in the repo.

- The agent reads the root [`AGENTS.md`](../../AGENTS.md) at the start of every session. Claude Code reads it through `CLAUDE.md`. Each area also has its own file (`apps/mobile/AGENTS.md`, `apps/web/AGENTS.md`, `supabase/AGENTS.md`).
- The project's skills are in `.agents/skills/` (Claude Code finds them through `.claude/skills`). Ask for one by name, for example "use the implement-issue skill on #412".
- Connect the agent to GitHub so it can read issues and open PRs (the `gh` CLI signed in as you is enough).
- If you add MCP servers (Supabase, Expo, Stitch), keep their config files out of git. `.mcp.json`, `.cursor/mcp.json` and `.kiro/` are gitignored because they hold your personal tokens. The repo is public.

## 2. Create an issue

Every change starts with an issue in `VineMe-App/vineme2.0` ([ADR-0013](../decisions/0013-every-change-starts-with-an-issue.md)). The issue is where the decision about what to build gets made, so your agent doesn't make it up.

The easiest way is to ask your agent: "Use the create-issue skill. I want …". It asks you questions until the idea is clear (the `grilling` skill), checks the code and the open issues, shows you the full draft and then files it with labels. If you're on GitHub without an agent, pick one of the four forms:

| Form | Use it for |
| --- | --- |
| Feature / Spec | New behaviour, schema or RLS changes, anything touching personal data |
| Bug Report | Something broken. Never paste a real person's data |
| Decision Needed | An open question that blocks work |
| Quick Note / Triage | A quick idea from your phone, tidied up later with `cleanup-issues` |

How much spec a change needs depends on its risk: [Team workflow › Right-sizing specs](./team-workflow.md#right-sizing-specs). New issues land on the `VineMe 3.0` board in **Disputed / Backlog** automatically. Someone triages them into **Todo**.

If an issue depends on something marked "Decision needed" (in the issue or in the [dashboard glossary](../../apps/web/docs/dashboard/glossary.md)), get the decision first. Agents are told to stop and ask when they hit one.

## 3. Implement it with your agent

Tell your agent "Use the implement-issue skill on #123". It will:

1. Read the issue, the `AGENTS.md` files for the areas it touches, and the docs they point to.
2. Create a branch off the latest `dev` named `<type>/<issue>-<short-slug>`.
3. Make the change, sticking to the issue. Anything else it notices goes into a new issue.
4. Follow `supabase-migration` for any database change and `church-data-protection` for anything touching personal data.
5. Run `pre-pr-verify`: the lint, typecheck, tests and builds for each area it changed, plus a security review when the change touches the database, auth, keys or CI.
6. Ask you before it commits, pushes or opens the PR.
7. Open the PR against `dev`, then watch the checks and fix what fails.

The skills you'll use:

| Skill | Ask for it when you want to… |
| --- | --- |
| `create-issue` | Turn an idea or bug into a well-specified issue |
| `grilling` (or `grill-me`) | Get questioned on a plan until the gaps show |
| `implement-issue` | Do an issue end to end, from branch to PR |
| `supabase-migration` | Change tables, views, RLS, functions, cron or Edge Functions |
| `pre-pr-verify` | Run the right checks before pushing |
| `church-data-protection` | Check a feature against UK GDPR and safeguarding |
| `security-audit` | Review a change for security, or run a full audit |
| `cleanup-issues` | Tidy, split and link existing issues |
| `humanizer` | Make docs and PR text read like a person wrote them |

The rules every agent must follow are under "Hard rules" in [`AGENTS.md`](../../AGENTS.md#hard-rules). It's worth reading them yourself, because they're the same rules you follow.

### UI work

Read [`DESIGN.md`](../../DESIGN.md) before changing how anything looks. Use theme tokens, never hard-coded colours, font sizes or spacing. Dan (`@danleecreates`) owns the design. If a change needs a design decision that `DESIGN.md` doesn't make, ask him instead of letting the agent pick.

## 4. Branches and git

The full rules are in [CONTRIBUTING.md](../../CONTRIBUTING.md#branch-strategy). The ones that bite:

- **Two long-lived branches.** `dev` is where everything merges. `main` is what users have. Nobody commits to either directly: the rulesets block it.
- **Branch names are enforced.** GitHub refuses any new branch that isn't `feat/`, `fix/`, `chore/`, `docs/`, `refactor/` or `release/` (plus `dependabot/` and `revert-*`). Use `<type>/<issue>-<short-slug>`, for example `fix/337-reminder-notifications`. Names like `claude/…`, `alice/…` or GitHub's default `459-some-title` are refused.
- **Put the issue number in the branch name.** That's what moves the card to **In Progress** on the board when you push.
- **Rebase, don't merge.** When `dev` moves on, run `git fetch origin && git rebase origin/dev` and push with `--force-with-lease`. Never merge `dev` into your branch.
- **Your PR goes out of date whenever someone else merges.** `dev` requires branches to be up to date before merging, so expect to rebase (or press **Update branch**) before you merge.
- **Merged branches are deleted for you.** Branches with no PR and no commits for 30 days are archived as `archive/<branch>` tags. `npm run git:clean` tidies your local copies.

## 5. The checks on your PR

PR titles follow `<type>(<scope>): <summary> (#<issue>)`, for example `fix(mobile): show reminder deep link (#337)`. Fill in the PR template and include `Closes #<issue>`.

Four checks must pass before a PR can merge into `dev`:

| Check | What it does | When it fails |
| --- | --- | --- |
| `test (20.x)` | Lint (mobile and web), typecheck, mobile typecheck baseline, CI script tests, mobile unit, integration and e2e tests, web build, docs build when docs changed | Run `pre-pr-verify` locally and fix what it reports |
| `supabase-gate` | When `supabase/` changed: the backward-compatibility check on migrations, a full local `db reset` with seed, RLS and `security_invoker` checks, and pgTAP tests | See [Database migrations](./database-migrations.md) |
| `codeowner-gate` | High-risk PRs need approval from `@hugheshallettj` or `@tomoakley`, unless one of them wrote it | Ask one of them to review |
| `issue-link` | The PR must link an issue: a `<type>/<issue>-<slug>` branch, or `Closes #n` in the description | Add `Closes #n`. Small docs or tooling fixes with no issue can use the `no-issue` label |

_TODO: confirm `issue-link` has been added to the live `dev` ruleset. It's in `.github/rulesets/dev-branch-ruleset.json` but wasn't required on GitHub on 9 Dec 2026._

Other things that happen on every PR:

- **Risk label.** `PR Risk Tier` labels the PR `risk:standard` or `risk:high`. It's high when any file matches [`.github/CODEOWNERS`](../../.github/CODEOWNERS): `supabase/`, auth, API routes, `.github/`, security docs, ADRs, `CONTRIBUTING.md`, `AGENTS.md` and the agent skills. See [CONTRIBUTING › Risk-tiered PRs](../../CONTRIBUTING.md#risk-tiered-prs--review-policy).
- **Vercel preview.** A preview deployment of the website and Clergy Dashboard, linked from the PR. It uses the dev database.
- **Expo PR preview.** When `apps/mobile/` or `packages/shared/` changed, the `PR preview` workflow on expo.dev publishes an update and the Expo bot comments with a QR code (see §6).
- **Supabase preview branch.** When `supabase/` changed, the Supabase GitHub integration builds a throwaway database from the PR's migrations and `seed.sql`. Otherwise its bot comments that it skipped the PR.
- **Codex review.** Codex reviews the PR when it's opened and whenever someone comments `@codex review`. Treat its comments like any reviewer's.
- **CodeQL** scans for security problems.
- **Board.** The issue moves to **In Progress**, then **Code complete** once the checks pass (and a code owner has approved, if the PR is high risk).

## 6. Test your PR

Checks passing doesn't prove the change works. Before you merge, try it the way a user would.

**Mobile.** Wait for the Expo bot's comment (a few minutes for JavaScript changes, longer if the queue is busy). Scan the **Updates** QR code with your phone camera and open it in VineMe (Dev). The app downloads that PR's code and restarts with it. If the PR changes native code (a new native library, a permission, most `app.config.ts` changes), it builds a new dev app first. Install that build before you scan: the APK link in the comment on Android, or the latest build in TestFlight on iPhone. The live app and Expo Go can't open these codes.

**Web.** Open the Vercel preview link on the PR.

**Signing in.** Previews use the dev database, which holds only invented people ([Dummy data](./dummy-data.md)). In VineMe (Dev), tap 🐞 → Users to sign in as any seeded person: Alex Admin for the Clergy Dashboard view, Lee Leader for a group leader, Nat Newcomer for a newcomer and so on. Locally, sign in with their phone number and the OTP `123456`.

Step by step, with fixes: [Test a PR on your phone](./test-a-pr-on-your-phone.md).

Write down how you tested in the PR, especially for the issue's acceptance criteria. Then follow [Mobile dev app › Troubleshooting](./mobile-dev-app.md#troubleshooting) if something doesn't load.

## 7. Merge into dev

- You merge your own PR, with **Squash and merge**. Auto-merge is switched off.
- A standard PR needs no approvals once the checks are green and the conversations are resolved.
- A high-risk PR needs Jacob (`@hugheshallettj`) or Tom (`@tomoakley`) to approve, unless one of them wrote it.
- Agents don't merge. Merging is the moment a person says "I've checked this".

## 8. What happens after you merge

Merging into `dev` sets off these jobs. None of them touches real users or real data.

| What | Where it goes |
| --- | --- |
| New migrations and every Edge Function | The dev Supabase project, through the `Supabase Deploy` GitHub workflow (only when `supabase/` changed) |
| Mobile JavaScript | The `preview` channel, so **VineMe (Preview)** picks it up on its next launch. A native change makes a new preview build instead (`Dev preview` workflow on expo.dev) |
| Website and dashboard | A Vercel preview deployment of `dev` |
| The issue | Closes, and its card moves to **Ready for QA** |

**VineMe (Preview)** is a normal-looking app that always runs the latest `dev`, against the dev database. Give it to church staff and testers for demos. Once someone has tested the issue there, move its card to **Done + Tested** by hand.

## 9. Releasing to users

A release is a PR from `dev` into `main`. Before you open one, say so in `#tech`.

- It needs one approving review and the same checks as above, and it's merged with **Create a merge commit**, never squash. That keeps `dev` and `main` on the same history.
- **Website.** Vercel deploys `apps/web` to production when `main` changes. Commits that only touch mobile skip the build.
- **Database.** The `Supabase Deploy` workflow's production job waits for approval in the `supabase-production` GitHub environment. Once approved, it applies the migrations straight away, so check what's coming before you approve: the new files under `supabase/migrations/` in the release PR's diff are what will run. The run's "Show pending migrations" step only runs after approval, as a record. It doesn't deploy Edge Functions to production. If the release changes one, deploy it by hand before merging ([Edge Functions › Deploying](./edge-functions.md#deploying)).
- **Mobile, JavaScript only.** The `Release` workflow on expo.dev sends an update to the `production` channel straight away. Users get it the next time they open the app.
- **Mobile, native change.** EAS makes store builds and then waits for someone to approve the run on expo.dev. Approving submits them to App Store Connect and Google Play. The release to users is still done in the store consoles, by someone on the Apple and Play accounts (Olly for Apple).

Because mobile JavaScript reaches users the moment `main` moves, production migrations have to be backward-compatible with the app versions people already have installed. Follow **Expand → Migrate → Contract**: add first, remove only once old builds have gone. `supabase-gate` blocks the common breaking changes.

To roll back a bad mobile update, republish the previous update to the `production` channel (`eas update:republish`) or merge a fix. Rollbacks never need store review. More on releases, tags and hotfixes: [Deployment and releases](./deployment.md).

## Databases at a glance

| | Local | Dev | Production |
| --- | --- | --- | --- |
| What | `supabase start` on your computer | Supabase project `iacvrqgbtfnqkfserxmo` (free "VineMe Dev" org) | Supabase project `knwlfuysipixbwuzvyen` ("VineMe Production" org, Pro plan) |
| Data | Seed data | The same seed data. Invented people only | Real people. Never copy it anywhere |
| Used by | Your local apps | PR previews, VineMe (Dev), VineMe (Preview), Vercel previews | The live apps and website |
| Schema changes | `npm run db:reset` | `Supabase Deploy` on merge to `dev` | `Supabase Deploy` on an approved release |

Nobody changes the dev or production schema by hand, from the dashboard, or through an agent's Supabase connector. Doing so leaves the migration history out of step with the repo. That happened on production before, and it had to be repaired by hand in December 2026. The full reasoning is in [ADR-0011](../decisions/0011-separate-dev-supabase-project.md) and [Deployment §5](./deployment.md#_5-deploying-database-migrations-edge-functions-supabase).

## When something goes wrong

| Problem | Where to look |
| --- | --- |
| GitHub refuses to create your branch | The name doesn't match the allowed prefixes (§4) |
| `issue-link` fails | Add `Closes #n` to the PR description |
| PR says "branch out of date" | Rebase on `origin/dev` and push with `--force-with-lease` |
| No Expo comment, or the workflow fails on expo.dev | Check the run on expo.dev → Workflows. If the account is out of build minutes, PR previews and updates fail until the plan renews or is upgraded. Ask Jacob or Olly |
| QR code opens but nothing loads | [Mobile dev app › Troubleshooting](./mobile-dev-app.md#troubleshooting) |
| A Sentry alert in `#sentry-alerts` | [Team workflow › Slack, GitHub and Sentry](./team-workflow.md#_4-slack-github-and-sentry) |
| You committed a secret | Revoke it at the provider first, then tell Jacob or Tom privately. Deleting the commit isn't enough. See [CONTRIBUTING › Secrets](../../CONTRIBUTING.md#secrets) |
| You found a security hole | Report it privately ([`SECURITY.md`](../../SECURITY.md)), never in a public issue or PR |

## Read next

- [CONTRIBUTING.md](../../CONTRIBUTING.md): the full branching, PR and review rules, and who leads each area
- [Team workflow](./team-workflow.md): the board, labels, Slack and Sentry
- [Deployment and releases](./deployment.md): every environment and release step in detail
- [Mobile dev app and PR previews](./mobile-dev-app.md): installing the apps, TestFlight, build errors
- [Environment setup](./environment-setup.md): every env var and secret
- [Database migrations](./database-migrations.md) and [Edge Functions](./edge-functions.md)
