# How we work

> **Summary.** The life of a change at VineMe, from getting set up to the moment it reaches users. Each step is a few lines here, with the detail folded away or linked.

Last verified against code: 2026-12-18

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

1. Ask for the accounts below.
2. Set up your laptop: [Environment setup › Local setup from scratch](./environment-setup.md#local-setup-from-scratch). Always install with `npm ci`, never `npm install`.
3. Install **VineMe (Dev)** on your phone: [Test a PR on your phone › Before you start](./test-a-pr-on-your-phone.md#before-you-start).
4. Point your agent at the repo. It reads [`AGENTS.md`](../../AGENTS.md) and the skills in `.agents/skills/` by itself.

| Account | What it's for | Who adds you |
| --- | --- | --- |
| GitHub collaborator on `VineMe-App/vineme2.0` | Push branches, open PRs | An organisation owner |
| `VineMe 3.0` GitHub project | The board every issue lives on | An organisation owner |
| Expo, `tonaeko` organisation | PR builds and workflow runs on expo.dev | An Expo organisation owner |
| App Store Connect and TestFlight | VineMe (Dev) and VineMe (Preview) on an iPhone | Olly |
| Slack `vineme.slack.com` | `#tech`, `#dev-prs`, `#sentry-alerts`, `#design` | Olly |
| Sentry | Error reports | Jacob |
| Supabase "VineMe Dev" org (optional) | Look at the dev database | Jacob |
| Vercel (optional) | Web deploy logs | Olly |

::: warning
Nobody new needs the production database. Don't ask for it.
:::

::: details Keep MCP configs out of git
If you connect your agent to Supabase, Expo or another service, its config file (`.mcp.json`, `.cursor/mcp.json`, `.kiro/`) holds your personal token. Those files are gitignored. Keep it that way: the repo is public.
:::

## 2. Create an issue

Every change starts with an issue ([ADR-0013](../decisions/0013-every-change-starts-with-an-issue.md)). Tell your agent:

> Use the create-issue skill. I want …

It questions you until the idea is clear, checks the code and open issues, shows you the draft, then files it. The issue lands on the board in **Disputed / Backlog**.

::: details Filing on GitHub without an agent
Pick one of the four forms (Feature / Spec, Bug Report, Decision Needed, Quick Note). Which to use, and how much spec a change needs: [Team workflow › Filing and scoping issues](./team-workflow.md#_1-filing-and-scoping-issues).
:::

::: tip Open decisions
If the issue depends on something marked "Decision needed", get the decision first. Agents are told to stop and ask.
:::

## 3. Implement it with your agent

Tell your agent:

> Use the implement-issue skill on #123.

```mermaid
flowchart LR
  R["Read issue<br/>+ AGENTS.md"] --> B["Branch off dev"]
  B --> W["Make the change"]
  W --> V["pre-pr-verify"]
  V --> P["Open PR<br/>(asks you first)"]
  P --> C["Fix failing checks"]
```

The agent never merges. It follows the [hard rules](../../AGENTS.md#hard-rules), which are worth reading yourself.

::: details All the skills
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
:::

::: tip UI work
Read [`DESIGN.md`](../../DESIGN.md) first and use theme tokens. Dan (`@danleecreates`) owns the design: ask him when `DESIGN.md` doesn't answer a question.
:::

## 4. Branches and git

- Branch off `dev` as `<type>/<issue>-<short-slug>`, for example `fix/337-reminder-notifications`. Types: `feat`, `fix`, `chore`, `docs`, `refactor`.
- GitHub refuses any other branch name, including `claude/…` and GitHub's default `459-some-title`. The only exceptions are bots that name their own branches: `dependabot/*` and `stitch/*` (the Stitch Loop agent).
- Nobody pushes to `dev` or `main` directly.
- When `dev` moves on, rebase (`git fetch origin && git rebase origin/dev`) and push with `--force-with-lease`.

::: details Why the issue number matters, and branch cleanup
The number in the branch name moves the card to **In Progress** on the board. Merged branches are deleted automatically, and branches with no PR and no commits for 30 days are archived as `archive/<branch>` tags. `npm run git:clean` tidies your local copies. Full rules: [CONTRIBUTING](../../CONTRIBUTING.md#branch-naming-rules).
:::

## 5. The checks on your PR

Title: `<type>(<scope>): <summary> (#<issue>)`. Body: the PR template, with `Closes #<issue>`.

Six checks must pass before you can merge into `dev`:

| Check | Fails when |
| --- | --- |
| `test (20.x)` | Lint, typecheck, tests or a build fail. Run `pre-pr-verify` locally |
| `supabase-gate` | A migration breaks backward compatibility, the database won't reset, RLS is missing, a security migration has no pgTAP test, or a pgTAP or Edge Function test fails |
| `codeowner-gate` | The PR touches risky paths and Jacob or Tom hasn't approved. It shows red until they approve, then the same check re-runs and turns green on its own |
| `issue-link` | No `Closes #n` and no issue number in the branch. Tiny docs fixes can use the `no-issue` label |
| `reviewer-gate` | Someone under **Reviewers** hasn't reviewed yet, or someone's latest review requests changes. Passes when nobody is requested. It re-runs by itself when reviewers or reviews change |
| `docs-check` | The PR changes something the docs describe (a migration, Edge Function, env var, CI, `package.json`, or a new or removed screen) but no docs. Update the docs, or say why none changed in the PR's Docs section and add the `docs-not-needed` label |

::: details Everything else that happens on a PR
- **Risk label:** `risk:high` when any file matches [`.github/CODEOWNERS`](../../.github/CODEOWNERS) (`supabase/`, auth, API routes, `.github/`, security docs, ADRs, `CONTRIBUTING.md`, `AGENTS.md`, skills). Otherwise `risk:standard`.
- **Vercel preview:** the website and Clergy Dashboard on dev by default. [Connected Events previews](../features/events/README.md#connect-the-isolated-events-project) use an isolated project.
- **Expo PR preview:** a QR code for same-repository PRs carrying the Events workflow. Older branches filter for changes to mobile, shared code and the lockfile.
- **Events database checks** run against a disposable local database on the CI runner for Supabase changes targeting `feat/597-events`.
- **Supabase Events Deploy** runs only on pushes to `feat/597-events` and applies pending migrations to the separate VineMe Events project.
- **Supabase preview branch:** a throwaway database, only when `supabase/` changed.
- **Codex review:** on open, and when someone comments `@codex review`. It follows the "Review guidelines" in [`AGENTS.md`](../../AGENTS.md#review-guidelines), which tell it to focus on church data isolation, auth checks, secrets and personal data rather than what CI already checks. Resolve or answer each comment: unresolved threads block the merge.
- **CodeQL:** security scanning.
- **Board:** the issue moves to **In Progress**, then **Code complete** once checks pass.
:::

## 6. Test your PR

Checks passing doesn't prove the change works. Try it like a user would.

| Changed | How to try it |
| --- | --- |
| 📱 Mobile | [Scan the QR code](./test-a-pr-on-your-phone.md) in VineMe (Dev) |
| 💻 Web or dashboard | Open the Vercel preview link on the PR |

Sign in as an invented person: 🐞 → **Users** in VineMe (Dev), or locally with their phone number and OTP `123456` ([test accounts](./dummy-data.md)). Note in the PR what you tried.

## 7. Merge into dev

You merge your own PR once it's green by clicking **Merge when ready**. That adds it to the merge queue, which runs the checks once more on your PR combined with the latest `dev` and then squash-merges it. You don't need to press **Update branch** first; only rebase when GitHub says the branch has conflicts. If the queue's checks fail, your PR leaves the queue and nothing merges. A high-risk PR needs Jacob (`@hugheshallettj`) or Tom (`@tomoakley`) to approve first, unless one of them wrote it. Agents never merge.

Want someone else, such as Olly, to look at your PR before it merges? Add them under **Reviewers** on the PR. A message in Slack isn't enough. The `reviewer-gate` check then stays red until they've reviewed, and while their latest review asks for changes. If you don't request anyone, nobody needs to review a standard-risk PR. If someone you requested no longer needs to look, remove them from **Reviewers**.

Changing design tokens (`DESIGN.md`, `design/`, the mobile theme tokens or the web CSS and Tailwind tokens)? Dan and Olly are added under **Reviewers** for you, and both must review (unless one of them wrote the PR). Add screenshots showing the effect across the apps, in light and dark.

### Stacked PRs

A stack is a chain of PRs where each one is built on the branch of the PR below it, and only the bottom one targets `dev`. Stacks pick up conflicts while they wait for review, so avoid them where you can.

- **Default to separate PRs** branched straight from `dev`. Only stack when your new work can't start without code that hasn't merged yet.
- **Keep a stack to two or three PRs.** Get the bottom one reviewed and merged quickly.
- **Review from the bottom up.** Don't start reviewing a PR until the one below it is nearly done.
- **Changes requested low in the stack?** Nothing above that PR can merge until it's fixed. The author fixes that PR first, then clicks **Rebase stack** in the merge box so the PRs above pick up the fix (if the rebase hits conflicts, they fix them locally with `gh stack rebase` and `gh stack push`). An approval survives the rebase when that PR's own diff didn't change. If it did change, ask the reviewer to look again.
- **Merge the stack from the top PR.** Clicking **Enqueue stack** on it adds that PR and every unmerged PR below it to the merge queue in order, bottom first, and each one lands on `dev` as its own squashed commit. Every PR in the stack needs its own passing checks and reviews first. If one PR fails in the queue, it and every PR above it leave the queue. To merge only part of a stack, queue a lower PR; the ones above stay open and GitHub re-targets the next one at `dev`.

GitHub's reference: [Merging stacked pull requests](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/merging-stacked-pull-requests).

## 8. What happens after you merge

| What | Where it goes |
| --- | --- |
| 🗄️ New migrations and Edge Functions | The dev database (`Supabase Deploy` workflow) |
| 📱 Mobile code | **VineMe (Preview)**, on its next launch (or a new preview build for native changes) |
| 💻 Website and dashboard | A Vercel preview of `dev` |
| 📋 The issue | Closes, and moves to **Ready for QA** |

Give VineMe (Preview) to church staff and testers for demos. Once the issue is tested there, move its card to **Done + Tested**.

## 9. Releasing to users

A release is a PR from `dev` into `main`, merged with **Create a merge commit** after one approving review. Say so in `#tech` first. Before you open it, check the website and Clergy Dashboard on [staging](./deployment.md#website-staging-real-data), which runs `dev` on real data (Jacob and Olly only).

```mermaid
flowchart LR
  M["Merge dev → main"] --> W["💻 Website<br/>live at once"]
  M --> P["🗄️ Migrations"]
  P -->|"approve on GitHub<br/>(skipped if none)"| DB["Production DB"]
  DB --> J["📱 JS-only change<br/>live (OTA)"]
  DB --> N["📱 Native change<br/>store build"]
  N -->|"approve on expo.dev"| S["App Store / Play"]
```

1. The `Release` workflow runs on GitHub. If there are database changes, open the run's summary first: the `plan-production` job lists exactly which migrations will be applied. Approving applies them straight away, and only then does the mobile release start.
2. Changed Edge Functions are deployed in the same approved step, right after the migrations. If one needs a new secret, add it in the Supabase dashboard first ([how](./edge-functions.md#deploying)).
3. Store builds still need releasing from the store consoles by someone on those accounts (Olly for Apple).

::: warning The first release is a store build
The app in the stores today was built before `expo-updates` was added, so it can't receive an over-the-air update. The first release after the monorepo move has to go out as a new store build, and people only get it once they update from the store. Every release after that can be OTA when the native code hasn't changed.
:::

::: warning Migrations must work with the apps people already have
The mobile release waits for the migrations, but people keep using older app versions for weeks. Follow **Expand → Migrate → Contract**: add first, remove only once old builds have gone. `supabase-gate` blocks the common breaking changes.
:::

::: tip Don't press "Update branch" on a release PR
It would merge `main` into `dev`. Release PRs don't need to be up to date.
:::

::: details GitHub says the release PR has conflicts
GitHub's conflict check doesn't follow renamed files, so it can report a conflict that git on your machine merges cleanly. Cut a `release/<yyyy-mm-dd>` branch from `dev`, merge `origin/main` into it, push, and open the release PR from that branch instead. [Details](./deployment.md#_3-deploying-web-apps-web).
:::

::: details Rolling back
A bad mobile update: republish the previous update to the `production` channel (`eas update:republish`) or merge a fix. No store review needed. Tags, hotfixes and everything else: [Deployment and releases](./deployment.md).
:::

## Databases at a glance

| | Local | Dev | Production |
| --- | --- | --- | --- |
| Where | `supabase start` on your laptop | `iacvrqgbtfnqkfserxmo` ("VineMe Dev" org) | `knwlfuysipixbwuzvyen` ("VineMe Production" org) |
| Data | Invented | Invented | Real people |
| Used by | Your local apps | PR previews, Dev and Preview apps, Vercel previews | Live apps and website |
| Schema changes | `npm run db:reset` | Automatic on merge to `dev` | Automatic after approval on release |

::: danger Never change a hosted database by hand
No SQL in the dashboard, no `supabase db push`, no migrations through an agent's Supabase connector. It puts the migration history out of step with the repo, which already happened once on production and had to be repaired by hand. Write a migration instead ([how](./database-migrations.md)).
:::

## When something goes wrong

| Problem | Fix |
| --- | --- |
| GitHub refuses your branch | Rename it to `<type>/<issue>-<slug>` (§4) |
| `issue-link` fails | Add `Closes #n` to the PR description |
| `docs-check` fails | Its job summary lists the docs to check. Update them, or add `docs-not-needed` and give the reason in the PR's Docs section ([Maintaining the docs](../maintaining-docs.md#update-triggers-if-you-change-x-update-y)) |
| "Branch out of date" | Rebase on `origin/dev`, push with `--force-with-lease` |
| No Expo comment or QR code won't load | [Test a PR on your phone › If it doesn't work](./test-a-pr-on-your-phone.md#if-it-doesn-t-work) |
| Sentry alert in `#sentry-alerts` | [Team workflow › Slack, GitHub and Sentry](./team-workflow.md#_4-slack-github-and-sentry) |
| You committed a secret | Revoke it at the provider first, then tell Jacob or Tom privately ([more](../../CONTRIBUTING.md#secrets)) |
| You found a security hole | Report it privately ([`SECURITY.md`](../../SECURITY.md)), never in a public issue |
