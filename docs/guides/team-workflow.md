# Team workflow

> **Summary.** How the VineMe team files issues, plans releases on the `VineMe 3.0` project board, automates issue triage, uses Slack and Sentry together, and works safely with AI coding agents.

---

## 1. Filing and scoping issues

All issues across mobile, website, Clergy Dashboard, and Supabase live in `VineMe-App/vineme2.0`. Blank issues are disabled (`.github/ISSUE_TEMPLATE/config.yml`), so developers working with an AI coding agent should use the **`create-issue`** skill (which interviews you via `grilling`, inspects the codebase, and fills out the right form). Manual filing on GitHub uses one of four structured forms:

| Form | Template | Auto-label | When to use |
| :--- | :--- | :--- | :--- |
| **Feature / Spec** | `.github/ISSUE_TEMPLATE/feature-spec.yml` | `enhancement` | New behaviour or a scoped implementation task with a plain-English summary, testable EARS acceptance criteria (`WHEN ... THEN ... SHALL ...`), doc/ADR links, non-goals, and data/RLS impact |
| **Bug Report** | `.github/ISSUE_TEMPLATE/bug-report.yml` | `bug` | Broken behaviour with a plain-English summary, reproduction steps, expected vs actual output, role/environment context, and fix criteria (never paste real personal data) |
| **Decision Needed** | `.github/ISSUE_TEMPLATE/decision-needed.yml` | `decision` | Any unresolved product, schema, glossary, or privacy ambiguity blocking work |
| **Quick Note / Triage** | `.github/ISSUE_TEMPLATE/quick-note.yml` | `needs-triage` | Lightweight capture for non-dev teammates or mobile filing, later expanded via `cleanup-issues` |

**Working rules:**

- **One logical issue per PR:** Keep unrelated clean-ups in separate issues rather than bundling them into an active branch.
- **Native hierarchy and blockers:** Break multi-PR work into GitHub **Sub-issues** and link prerequisites with GitHub's native **Blocking / Blocked by** feature instead of plain-text lists.
- **Stop on open decisions:** If an item relies on an open choice (such as a **"Decision needed"** marker in `apps/web/docs/dashboard/glossary.md`), file or link a *Decision Needed* issue instead of guessing.
- **Slack issue creation:** Built-in Slack `/github open` bypasses GitHub's structured YAML forms, so issue creation happens via `create-issue` or directly on GitHub rather than from Slack for now.

### Right-sizing specs

Match spec ceremony to change risk so lightweight maintenance stays fast while trust boundaries are always reviewed upfront:

| Change type | Artefact | What to include |
| :--- | :--- | :--- |
| New user behaviour, schema/RLS changes, permissions, or UK GDPR / safeguarding data | **Feature / Spec** (`feature-spec.yml` / `create-issue`) | Keep to ~1 screen: Summary, Goal, Non-goals, 3–6 testable EARS criteria (`WHEN ... THEN ... SHALL ...`), Data/RLS impact (who can read/write, `security_invoker`, personal data), and Open Decisions |
| Sentry crashes, UI regressions, and non-sensitive bugs | **Bug Report** (`bug-report.yml`) | Summary, reproduction steps, expected vs actual output, and 1–3 acceptance checks (never paste real personal data or live exploit detail) |
| Dependency bumps, docs tweaks, and routine lint/CI chores | **No spec needed** | Open a scoped branch and PR directly following [CONTRIBUTING.md](../../CONTRIBUTING.md) |

- **Small-team AI division of labour:** Humans own intent, trust boundaries, and High-risk (`CODEOWNERS`) review; AI agents implement from the spec, write regression tests, and run `pre-pr-verify` + `security-audit`; deterministic CI (`test (20.x)`, `supabase-gate`, `codeowner-gate`, `issue-link`, CodeQL) enforces the floor. The whole flow is in [How we work](./how-we-work.md).

### Labels overview

- **Issue type:** `enhancement`, `bug`, `decision`, `question`, `wontfix`
- **Ownership areas (from [CONTRIBUTING.md](../../CONTRIBUTING.md#team-and-area-ownership)):** `area:security`, `area:repo`, `area:database`, `area:group-leader`, `area:clergy-dashboard`, `area:churchsuite`, `area:church-websites`, `area:re-referral`
- **Code scopes & cross-cutting tags:** `mobile`, `web`, `db`, `integrations`, `design`, `notifications`
- **Clergy Dashboard page & dev tags:** `overview`, `follow-ups`, `groups`, `members`, `insights`, `settings`, `shared`, `needs-dev`
- **Triage & sizing:** `needs-triage`, `good first issue`, `urgent`, `size:S` (<1h), `size:M` (2–3h), `size:L` (>1 session)
- **Automation (bot-managed):** `risk:standard`, `risk:high` (PR-only), `eas-build`, `codex`
- **PR escape hatch:** `no-issue` lets a PR to `dev` pass the `PR Issue Link` check without a linked issue (small docs or tooling fixes only)

---

## 2. Planning with VineMe 3.0 and Milestones

Rather than splitting separate project boards per feature or app, the team shares **one living Organization-level GitHub Project (`VineMe 3.0`)** under `VineMe-App`. Every issue must live on `VineMe 3.0`:

- **Status columns (`Status` field):** `Disputed / Backlog` → `Todo` → `In Progress` → `Code complete` → `Ready for QA` → `Done + Tested` (plus `Blocked` for issues with unresolved `blocked_by` dependencies)
- **Recommended Saved Views on `VineMe 3.0`:**
  - **Board:** Kanban grouped by `Status` for daily stand-ups and sprint flow
  - **Dashboard:** Filtered to `area:clergy-dashboard` / `web` issues
  - **Mobile:** Filtered to `mobile` / `area:group-leader` issues
  - **QA Queue:** Filtered to `Status = Ready for QA` for testing against Preview builds before shipping to `main`
  - **Decisions Needed:** Filtered to `label = decision` to unblock stalled engineering work
  - **Roadmap:** Grouped by **Milestone**
- **Milestones:** Use repository milestones for concrete phases and releases (for example `1. Decide and audit` through `5. Polish`, `V2 release`, or release-scoped milestones) rather than a permanent catch-all backlog.

---

## 3. Automated issue triage

The diagram below shows how GitHub events automatically move an issue across `VineMe 3.0` via [`.github/workflows/project-triage.yml`](../../.github/workflows/project-triage.yml) and [`scripts/project-triage.mjs`](../../scripts/project-triage.mjs):

```mermaid
flowchart LR
  O["Issue opened<br/>(with or without Area Lead)"] --> B["Disputed / Backlog"]
  T["Todo<br/>(human triaged)"] --> IP["In Progress"]
  W["Branch created (`<type>/<n>-*`)<br/>or PR opened to dev"] --> IP
  IP -->|"CI green (+ Code Owner<br/>if risk:high)"| CC["Code complete"]
  CC -->|"Changes requested or<br/>draft/CI re-run"| IP
  CC -->|"Merged into dev"| QA["Ready for QA"]
  QA -->|"Human QA verified"| D["Done + Tested"]
```

| Transition | Trigger evaluated by `scripts/project-triage.mjs` | Guardrails |
| :--- | :--- | :--- |
| **→ `Disputed / Backlog`** | Issue opened (whether unassigned or pre-assigned to an Area Lead) | Skipped if issue already has a board status; assigning an issue never changes its status |
| **→ `In Progress`** | Matching branch created (`feat\|fix\|chore\|docs\|refactor/<issue>-*`); draft or open PR targeting `dev` awaiting checks/review; changes requested (`CHANGES_REQUESTED`) | Never pulls an issue back from `Ready for QA` or `Done + Tested`; issue assignment does not trigger this transition |
| **→ `Code complete`** | Non-draft PR targeting `dev` where required checks (`test (20.x)` and `supabase-gate`) both pass, no reviewer has `CHANGES_REQUESTED`, and (if `risk:high`) either the PR author is a listed Code Owner (`@hugheshallettj` or `@tomoakley`) or a non-author Code Owner in [`.github/CODEOWNERS`](../../.github/CODEOWNERS) has `APPROVED` | Pulls back to `In Progress` if switched to draft, changes are requested, or a new push resets checks |
| **→ `Ready for QA`** | Linked PR (`Closes #<n>` or branch `<type>/<n>-...`) is merged into `dev` | Never moves an issue already in `Done + Tested`; release PRs targeting `main` are ignored |
| **→ `Done + Tested`** | **Manual** move after verifying on Vercel Preview (`dev`) / Expo `preview` | — |

The `→ In Progress` move only works if the work names its issue. [`.github/workflows/pr-issue-link.yml`](../../.github/workflows/pr-issue-link.yml) ([`scripts/check-pr-issue-link.mjs`](../../scripts/check-pr-issue-link.mjs)) fails any PR to `dev` that has neither a `<type>/<issue>-<slug>` branch nor a closing keyword in its description, unless it has the `no-issue` label. When you create a branch from an issue's **Development** sidebar, rename it to `<type>/<issue>-<slug>`: GitHub's default (`459-some-title`) is refused by the branch naming ruleset.

New issues reach the board only from this repository. GitHub can't block issue creation in other repositories, so keep Issues turned off on any other `VineMe-App` repository (or add a built-in **Auto-add to project** workflow on `VineMe 3.0` for it).

### One-time `VineMe 3.0` setup checklist

For the workflow to update the Org-level project automatically:

1. **Add repo secret `PROJECT_AUTOMATION_TOKEN`:** Create a token (or GitHub App secret) with **Organization Projects (Read & Write)** and **Repository (Read)** access, then save it under **Settings → Secrets and variables → Actions → Repository secrets**. (Until set, the workflow logs a skip message and exits `0`.)
2. **Confirm exact Status option names on `VineMe 3.0`:** Ensure the `Status` single-select field includes `Disputed / Backlog`, `Todo`, `In Progress`, `Code complete`, `Ready for QA`, `Done + Tested`, and `Blocked`.
3. **Disable GitHub's built-in `Item closed → Done` workflow on `VineMe 3.0`:** Because `dev` is the default branch, merging `Closes #<n>` closes the issue immediately; disabling that built-in rule prevents GitHub from jumping the card past `Ready for QA`.
4. **Make `issue-link` a required check:** add the `issue-link` status check to the `dev` branch ruleset (it's listed in `.github/rulesets/dev-branch-ruleset.json`; apply it with `scripts/setup-branch-protection.sh` or in **Settings → Rules → Rulesets**), so a PR without a linked issue can't merge.

---

## 4. Slack, GitHub and Sentry

We use free native integrations across four channels in `vineme.slack.com` to keep noise low:

| Channel | Purpose | Integration & Team Habit |
| :--- | :--- | :--- |
| **`#tech`** | Architecture, engineering chat, release heads-up, blocking decisions | Humans announce `dev → main` / mobile releases and escalate `decision` issues (no automated issue spam) |
| **`#dev-prs`** | Pull request lifecycle & review pings | Subscribed via `/github subscribe VineMe-App/vineme2.0 pulls reviews` (intentionally omits issue-open/comment chatter) |
| **`#sentry-alerts`** | Error tracking (`vineme-mobile` and `vineme-web`) | Automated Sentry alerts; **3-step triage:** (1) react with 👀 when investigating, (2) file a *Bug Report* referencing the Sentry short ID without personal data, (3) react with ✅ once linked or resolved |
| **`#product-strategy` & `#design`** | Product direction, UX feedback, design handoff | Cross-post `decision` issues and screenshots when product or design input is needed |

---

## 5. Working with AI coding agents

Context and guardrails live in the repository so every developer's agent shares the same rules:

- **Instruction hierarchy:** Root [`AGENTS.md`](../../AGENTS.md) plus scoped guides (`apps/mobile/AGENTS.md`, `apps/web/AGENTS.md`, `supabase/AGENTS.md`). Each `CLAUDE.md` imports its matching `AGENTS.md`.
- **Reusable skills (`.agents/skills/`, symlinked at `.claude/skills/`):**
  - `create-issue` — Interview via `grilling`, inspect codebase/docs, and publish a spec-ready GitHub issue
  - `cleanup-issues` — Audit, align, split, and wire sub-issues/blockers across open GitHub issues
  - `grilling` — Relentless design-tree interview to resolve requirements and open choices
  - `humanizer` — Remove AI writing tells from human-facing prose without changing facts
  - `implement-issue` — End-to-end issue flow from `dev` branch through PR and verification
  - `supabase-migration` — Safe SQL migrations (`security_invoker`, RLS, backward compatibility, `db:types`)
  - `pre-pr-verify` — Scoped lint, typecheck, test, build, and migration checks before committing
  - `church-data-protection` — UK GDPR and safeguarding checks for personal data changes
  - `security-audit` — Security review checklist (findings stay out of tracked files and public PRs)
- **Automated PR reviews:** Codex (`chatgpt-codex-connector`) reviews PRs automatically on open and on `@codex review` comments. See [CONTRIBUTING.md](../../CONTRIBUTING.md) for the full branching, risk-tier PR, and merge rules.

---

## 6. Weekly security and quality hygiene

Run a **20–30 minute Monday "Zero-Inbox Hygiene" pass** rather than letting dependency and code-scanning alerts accumulate or building noisy unattended PR bots:

1. **Dependabot PRs:** Review and Squash & merge the grouped weekly PRs targeting `dev` once CI passes (verify `apps/web` Vercel Preview builds; keep `apps/mobile` aligned with `npx expo install --check` rather than piecemeal React Native bumps).
2. **`#sentry-alerts`:** Triage unresolved alerts (`👀` while investigating → *Bug Report* referencing the Sentry short ID without personal data → `✅`).
3. **GitHub Security and quality (CodeQL):** Keep open alerts at zero by fixing genuine findings in small PRs with neutral titles, or dismissing confirmed false positives in GitHub with a documented reason.

- **Public-repo safety rule:** Never post leaked secrets, unpatched exploit details, or church-member personal data in public issues, PRs, or automated bot comments. Report vulnerabilities privately via [`SECURITY.md`](../../SECURITY.md).
- **Scanner policy & open setup tasks:** See [GitHub Security and quality](../security/access-and-secrets.md#github-security-and-quality) and the open [security-tooling TODO checklist](../security/access-and-secrets.md#checks-to-do).
