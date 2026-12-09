---
name: cleanup-issues
description: >-
  Use when auditing, tidying, or triaging existing GitHub issues in VineMe
  (`VineMe-App/vineme2.0`). Aligns messy issues or `needs-triage` Quick Notes
  with `.github/ISSUE_TEMPLATE/*.yml`, preserves well-structured issues, splits
  oversized issues into native sub-issues, and wires native Blocking/Blocked-by
  dependencies after dry-run approval.
---

# Cleanup Issues

Audit open GitHub issues in `VineMe-App/vineme2.0` so every issue is clear, accurately labelled, aligned with VineMe's templates where needed, and linked via GitHub's native Sub-issues and Blocking/Blocked-by dependencies — without clobbering already-good issues or inventing requirements.

## Steps

### 1. Determine scope and load canonical inputs

Support both a **full-repo open-issue audit** and **scoped runs** (specific issue numbers, a label such as `needs-triage`, or a milestone).

- **Read live issue templates:** Inspect `.github/ISSUE_TEMPLATE/feature-spec.yml`, `bug-report.yml`, `decision-needed.yml`, and `quick-note.yml` as the single source of truth.
- **Read repo context:** Check `CONTRIBUTING.md` (Team and Area Ownership), `docs/guides/team-workflow.md` (label taxonomy, `VineMe 3.0` board, and right-sizing rules), `docs/glossary.md`, and `apps/web/docs/dashboard/glossary.md` when verifying ownership, labels, and terminology.
- **Check `VineMe 3.0` board coverage:** Verify every open issue lives in `VineMe 3.0` (`gh project item-list 8 --owner VineMe-App --limit 500 --format json`) and has matching `area:*` + scope (`mobile`/`web`/`db`/`integrations`) labels and Area Lead assignee from `CONTRIBUTING.md` (noting `Lead: @esthersrm32` in the body while she is outside the org collaborators).
- **Fetch GitHub state:**
  ```bash
  gh label list --repo VineMe-App/vineme2.0 --limit 100 --json name,description
  gh api repos/VineMe-App/vineme2.0/milestones --jq '.[] | {number, title}'
  gh issue list --repo VineMe-App/vineme2.0 --state open --limit 500 \
    --json number,title,body,labels,milestone,assignees,comments
  ```
  For issues under review, also check existing native links so you do not duplicate them:
  ```bash
  gh api repos/VineMe-App/vineme2.0/issues/<number>/sub_issues
  gh api repos/VineMe-App/vineme2.0/issues/<number>/dependencies/blocked_by
  gh api repos/VineMe-App/vineme2.0/issues/<number>/dependencies/blocking
  ```

### 2. Classify every issue into the 4-tier triage model

Assign each issue in scope to one of four tiers:

1. **Tier 1 — Keep as-is (body untouched):**
   - Already matches a template, OR is already clear and well-structured with obvious Why/What/Criteria (for example, clean migrated Clergy Dashboard issues such as `DEV-14` / `QW-11` and concise decision/proposal issues).
   - Only propose missing labels, milestone, native sub-issue links, or native `blocked_by`/`blocking` links. Prepend a short plain-English `### Summary` *only* if the opening is not immediately clear at a glance.
2. **Tier 2 — Restructure to template:**
   - Messy, unstructured, or `needs-triage` Quick Note issues whose intent is clear enough from the issue, comments, or codebase to map into `feature-spec.yml`, `bug-report.yml`, or `decision-needed.yml`.
   - Remove `needs-triage` once expanded and labelled.
   - Choose labels group by group as in step 4 of `.agents/skills/create-issue/SKILL.md`, and run `node scripts/check-issue-labels.mjs --labels "..."` on the proposed set before removing `needs-triage`.
3. **Tier 3 — Split into sub-issues:**
   - Oversized multi-part issues or large planning dumps spanning multiple PRs or workstreams.
   - Propose keeping a concise parent summary issue and creating scoped child sub-issues wired via GitHub's native Sub-issues API (or attaching existing standalone issues as sub-issues under a parent).
4. **Tier 4 — Needs Human Decision:**
   - Empty bodies, cryptic one-liners, suspected duplicates, stale or already-implemented issues, or items missing critical intent/decisions.
   - Provide a concrete recommendation (close, merge with `#X`, or clarify with `create-issue`) — **never auto-close and never invent requirements, acceptance criteria, or facts**.

#### Preservation and writing rules

- **Preserve dashboard ID prefixes in titles:** Always keep existing prefixes such as `DEV-14 ·`, `QW-11 ·`, `INS-5 ·`, `FU-4 ·`, `MEM-4 ·`, and `AUD-1 ·` so cross-references in issues, docs, and PRs never break.
- **Preserve meaningful original content:** Keep all screenshots/images (`<img>` or Markdown image URLs), `@mentions`, Notion/Figma/Sentry/PR links, and concrete constraints. Rely on GitHub's native edit history rather than appending noisy `<details>` original-body dumps.
- **Never fabricate facts or acceptance criteria:** If a required template detail is missing from the issue, comments, and codebase, write `_TODO: confirm ..._` or route the issue to Tier 4.
- **Humanize prose selectively:** Load `.agents/skills/humanizer/SKILL.md` (Embedded mode) and apply it only to human-facing prose you write or rewrite (`Summary`, `Goal`, `Context`). Keep EARS acceptance criteria (`WHEN ... THEN ... SHALL ...`), table/view/file names, RLS notes, and reproduction steps exact.
- **Public-repo safety:** If an existing issue contains personal data or secrets, stop and alert the user privately rather than repeating or propagating them.

### 3. Identify native Sub-issues and Blocking dependencies

- Scan issue titles, bodies, and comments for explicit cross-references (`AUD-1 (#365)`, `blocked by #...`, `depends on #...`, `after #...`, `Follows #...`).
- Check open `decision` issues and clear technical prerequisites (for example, a database/RLS issue or shared API required before a UI issue).
- Record every proposed parent/child relationship and `blocked_by` link explicitly in the dry-run report.

### 4. Present the dry-run triage report and get approval

Before modifying anything on GitHub, present a concise Markdown triage report grouped by the 4 tiers:

- For each issue: `#`, current title, tier/action, proposed label/milestone changes, proposed native sub-issue or `blocked_by` links, and (for Tier 4) the specific question or recommendation.
- **Never mutate any GitHub issue before the user approves the plan.**

### 5. Execute approved changes in safe batches

Apply approved changes in clear stages:

- **Metadata and native links batch** (labels, milestones, native sub-issues, native `blocked_by` links): can be applied together once approved.
- **Body rewrites and sub-issue splits:** preview the exact new bodies and apply in small batches of **5–10 issues at a time**, confirming each batch with the user before proceeding to the next.

Always resolve the internal **database `id`** via `gh api` before wiring Sub-issues or Blocking links (never pass `#number`):

```bash
# Resolve internal database id for an issue number
gh api repos/VineMe-App/vineme2.0/issues/<number> --jq .id

# Update body, title, or labels
gh issue edit <number> --repo VineMe-App/vineme2.0 \
  --body-file /tmp/issue-<number>.md \
  [--title "<title>"] \
  [--add-label "<l1>,<l2>"] \
  [--remove-label "needs-triage"]

# Attach a child issue to a parent issue
gh api --method POST repos/VineMe-App/vineme2.0/issues/<parent_number>/sub_issues \
  -F sub_issue_id=<child_db_id>

# Mark <blocked_number> as blocked by <blocker_number>
gh api --method POST repos/VineMe-App/vineme2.0/issues/<blocked_number>/dependencies/blocked_by \
  -F issue_id=<blocker_db_id>
```

When creating new child sub-issues during a Tier 3 split, assign the matching Area Lead (or leave unassigned with `Lead: @esthersrm32` for `area:group-leader` until added to collaborators), add them to `VineMe 3.0` (`gh project item-add 8 --owner VineMe-App --url <url>`), attach them to the parent via `/sub_issues`, and clean up any `/tmp/issue-*.md` files afterwards.

At the end of each batch, summarize every updated/created issue and remind the user of any remaining Tier 4 decisions.
