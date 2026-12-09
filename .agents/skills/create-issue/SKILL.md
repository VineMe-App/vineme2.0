---
name: create-issue
description: >-
  Use when creating a GitHub issue or writing an implementation-ready spec in
  VineMe (`VineMe-App/vineme2.0`) from a feature idea, bug report, or open
  decision. Interviews the user via `grilling`, checks the codebase and open
  issues, humanizes prose with `humanizer`, previews the full draft, and
  publishes via `gh` with labels, milestones, sub-issues, and blocking links.
---

# Create Issue

Turn a feature idea, bug report, or unresolved decision into a complete, implementation-ready GitHub issue in `VineMe-App/vineme2.0`, grounded in VineMe's live issue templates, domain glossary, actual database schema, and security boundaries.

## Steps

### 1. Read canonical templates and inspect context first

Never ask the user for facts you can verify in the repository or on GitHub.

- **Read live templates:** Inspect `.github/ISSUE_TEMPLATE/feature-spec.yml`, `bug-report.yml`, and `decision-needed.yml` as the single source of truth for headings and fields.
- **Check scoped rules and docs:**
  - Read the scoped `AGENTS.md` for affected workspaces (`apps/mobile/AGENTS.md`, `apps/web/AGENTS.md`, `supabase/AGENTS.md`).
  - Read `docs/glossary.md`, plus `apps/web/docs/dashboard/glossary.md` and `apps/web/docs/dashboard/decisions/` for Clergy Dashboard work.
  - Check relevant `docs/decisions/` (ADRs) and `docs/features/`.
- **Check real schema and types:** Inspect `packages/shared/src/database.ts`, `packages/shared/src/database.types.ts`, and recent `supabase/migrations/`. Never assume tables, views, or columns exist without verifying them.
- **Check existing GitHub issues and milestones:**
  ```bash
  gh issue list --repo VineMe-App/vineme2.0 --state open --limit 100 --json number,title,labels
  gh api repos/VineMe-App/vineme2.0/milestones --jq '.[] | {number, title}'
  gh label list --repo VineMe-App/vineme2.0 --limit 100 --json name,description
  ```
  Spot potential duplicates, parent epics, or blocking issues (especially open `decision` issues).

### 2. Right-sized interview via `grilling`

Load `.agents/skills/grilling/SKILL.md` and conduct the interview in numbered rounds with a recommended answer per question. Right-size the depth to match `docs/guides/team-workflow.md#right-sizing-specs`:

- **Small bug or narrow UI fix:** Run 1 quick round covering only missing reproduction steps, affected role/environment, or expected behaviour that could not be inferred from code or Sentry.
- **Feature, schema/RLS change, permissions, UK GDPR/safeguarding data, or product ambiguity:** Run full multi-round `grilling` across the design tree until goal, acceptance criteria, non-goals, data/RLS boundaries, and open decisions are settled.

Rules during grilling:

- **Auto-fill discoverable technical fields:** Determine Scopes Touched, Glossary/Doc/ADR references, affected tables/views, `WITH (security_invoker = true)` and church/service RLS impact, labels (step 4), size estimate (`size:S`/`M`/`L`), milestone, and parent/blocking issues yourself so the user only makes product and intent decisions.
- **Stop on open decisions:** If implementation depends on an unresolved product, schema, or privacy choice (including any **"Decision needed"** marker in `glossary.md`), offer to file a separate *Decision Needed* issue (`decision-needed.yml`) and wire it as a native blocker instead of guessing.
- **Split oversized work:** If the request spans multiple PRs or workstreams, propose a parent issue with scoped sub-issues sized to one focused PR each.

### 3. Draft the issue and humanize prose selectively

- Choose the matching template (`feature-spec.yml`, `bug-report.yml`, or `decision-needed.yml`) and format the body with headings matching the template's labels, opening with a concise **Summary** (1–3 plain-English sentences so anyone can scan what the issue is and why it matters).
- Load `.agents/skills/humanizer/SKILL.md` (Embedded mode) and apply it **only to human-facing prose** (`Summary`, `Goal`, `Context`) so it reads plainly without AI filler.
- **Keep structured/technical fields exact (do not humanize):** EARS acceptance criteria (`- [ ] WHEN ... THEN the system SHALL ...`), exact table/view/column/file names, `Data, RLS & Privacy Impact`, reproduction steps, and error logs.
- **Public-repo safety check:** Never include secrets, tokens, personal data (names, emails, phone numbers, safeguarding notes), or live exploit details.

### 4. Choose labels, group by group

Labels drive the `VineMe 3.0` board views, the Area Lead and sizing, and issues filed with only one label (such as `design`) fall out of all of them. Don't pick labels from memory or stop at the first one that fits. Work through **every** group below against the live list from `gh label list`, and write down a decision for each, including "none" with a reason where none is allowed:

| Group | Rule | Choose from |
| :--- | :--- | :--- |
| Type | Exactly one | `enhancement`, `bug`, `decision`, `question` |
| Area | At least one; add a second only if a second Area Lead must be involved | `area:*` (see `## Team and Area Ownership` in `CONTRIBUTING.md`) |
| Code scope | Every workspace the fix will touch. Required for `enhancement`/`bug` unless it is `area:repo` work with no app or DB code | `mobile` (`apps/mobile`), `web` (`apps/web`), `db` (`supabase/`) |
| Cross-cutting | Each that applies | `design` (visual design, colours, tokens), `notifications` (push, SMS, email), `integrations` (ChurchSuite, Twilio, SendGrid, Sentry, PostHog…) |
| Dashboard page | Required when the issue is `area:clergy-dashboard` + `web`: every page it changes, or `shared` for shared components or several pages. Add `needs-dev` if it also needs app or backend work beyond the dashboard | `overview`, `follow-ups`, `groups`, `members`, `insights`, `settings`, `shared`, `needs-dev` |
| Size | Exactly one, except none for `decision`/`question` | `size:S` (under an hour), `size:M` (2 to 3 hours), `size:L` (more than one session; consider splitting) |
| Triage | Only if true | `urgent`, `good first issue` |

Rules:

- Base each choice on what you found in step 1 (the files, tables and pages the work touches), not on the title alone. A design token change that edits `apps/mobile` is `design` **and** `mobile`.
- Use only labels that exist. If none fits, say so in the preview and ask; don't create labels.
- Never add bot or PR-only labels to an issue: `risk:*`, `eas-build`, `codex`, `no-issue`. Never add `wontfix` or `needs-triage` to an issue you've specced.
- For a parent issue with sub-issues, label each sub-issue on its own; don't copy the parent's labels blindly.

Then run the check and fix every problem it lists before showing the draft:

```bash
node scripts/check-issue-labels.mjs --labels "<label1>,<label2>,..."
```

It enforces the Type, Area, Size, Code scope and Dashboard page rules and that each label exists. Passing it is the floor, not proof the labels are right: the Cross-cutting and Triage groups are yours to judge. The `Issue Labels` workflow runs the same check on every new issue and adds `needs-triage` to any that fail.

### 5. Preview and confirm before publishing

Read `## Team and Area Ownership` in `CONTRIBUTING.md` to determine the matching ownership area and Area Lead.

Present the complete draft to the user before touching GitHub:

- **Title:** Following the template prefix (`feat(<scope>): ...`, `fix(<scope>): ...`, or `decision: ...`).
- **Body:** Full Markdown body.
- **Labels:** A table with one row per group from step 4 (Type, Area, Code scope, Cross-cutting, Dashboard page, Size, Triage), the label(s) chosen or "none", and a short reason for each, plus the output of `scripts/check-issue-labels.mjs`.
- **Milestone:** Proposed milestone (if applicable).
- **Native GitHub relationships:** Parent issue / sub-issues and `blocked_by` / `blocking` links to wire.
- **Assignee (Area Lead):** Auto-assign the matching **Area Lead** from `CONTRIBUTING.md` (assigning does **not** move the card to `In Progress`; creating a `<type>/<issue>-*` branch or opening a PR does). Until `@esthersrm32` is added as a repo collaborator, leave `area:group-leader` issues unassigned and add `Lead: @esthersrm32` in the issue body.
- **Project:** Always add every created issue to `VineMe 3.0` (Project `#8`) so no issue exists outside `VineMe 3.0`.

Wait for explicit user confirmation before creating the issue.

### 6. Publish, add to VineMe 3.0, and wire native relationships

Write the confirmed body to a temporary file (e.g. in `/tmp`) and create the issue. Pass **all** confirmed labels in the create call, not afterwards, because the `Issue Labels` workflow checks the labels the issue is opened with:

```bash
gh issue create --repo VineMe-App/vineme2.0 \
  --title "<title>" \
  --body-file /tmp/issue-body.md \
  --label "<label1>,<label2>" \
  [--assignee "<area-lead-login>"] \
  [--milestone "<milestone-title>"]
```

Add the created issue to `VineMe 3.0` (`Project #8`):

```bash
gh project item-add 8 --owner VineMe-App --url "<created-issue-url>"
```

If wiring native **Sub-issues** or **Blocking / Blocked by** links via `gh api`, always resolve the internal **database `id`** first (never pass the `#number`):

```bash
# Resolve internal database id for any issue number
gh api repos/VineMe-App/vineme2.0/issues/<number> --jq .id

# Attach a child issue to a parent issue
gh api --method POST repos/VineMe-App/vineme2.0/issues/<parent_number>/sub_issues \
  -F sub_issue_id=<child_db_id>

# Mark <blocked_number> as blocked by <blocker_number>
gh api --method POST repos/VineMe-App/vineme2.0/issues/<blocked_number>/dependencies/blocked_by \
  -F issue_id=<blocker_db_id>
```

Read the labels back and confirm they match the confirmed set exactly (a mistyped label can be dropped silently):

```bash
gh api repos/VineMe-App/vineme2.0/issues/<number> --jq '[.labels[].name] | join(",")'
```

Clean up any temporary body file, then report the created issue URL(s) and confirm every label, assignee, project addition, milestone, sub-issue, and blocking link applied.
