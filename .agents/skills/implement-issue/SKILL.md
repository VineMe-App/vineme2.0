---
name: implement-issue
description: >-
  Use when picking up a single GitHub issue to implement end-to-end in VineMe,
  from reading the issue and branching off dev through verification and opening a PR.
---

# Implement Issue

Execute one GitHub issue end-to-end on a clean branch off `dev`, strictly within scope and backed by verified checks.

## Steps

1. **Read the issue and constraints**
   - Fetch the issue: `gh issue view <number>` (dashboard issues moved from `VineMe-App/vineme-website` to `VineMe-App/vineme2.0`; old links redirect).
   - Read root `AGENTS.md` and the scoped `AGENTS.md` for every area you will touch (`apps/mobile/AGENTS.md`, `apps/web/AGENTS.md`, `supabase/AGENTS.md`).
   - For dashboard work, read `apps/web/docs/dashboard/glossary.md` and use its exact terminology.
   - **Stop on blockers:** If the issue depends on an open **"Decision needed"** item or an unmerged prerequisite issue, stop and ask the user before proceeding.

2. **Create a clean branch off `dev`**
   ```bash
   git fetch --prune origin
   git checkout dev
   git pull origin dev
   git checkout -b <type>/<number>-<short-slug>
   ```
   Use lowercase kebab-case with `<type>` in `feat`, `fix`, `chore`, `docs`, or `refactor`.

3. **Implement strictly in scope**
   - Follow the issue's acceptance criteria and active spec. Do not fix unrelated issues in the same branch—offer to open a separate issue instead.
   - Never fabricate data, fields, or metrics not in the database.
   - If schema, view, or RLS changes are needed, follow the `supabase-migration` skill (`npm run db:migration:new`, `security_invoker = true`, `npm run db:reset`, `npm run db:types`).

4. **Update the docs in the same branch**
   - Go through the "Update triggers" table in `docs/maintaining-docs.md` against `git diff --name-status origin/dev...HEAD` and update every doc it names. Fix anything already documented that this change makes wrong.
   - Draft a Proposed ADR if the change makes a significant technical decision or changes who can see whom.
   - Write down which docs you changed, or why none needed changing, for the PR's Docs section. Use the `docs-not-needed` label only when every doc really is still correct.

5. **Verify before presenting**
   - Follow the `pre-pr-verify` skill for every touched scope (`apps/web`, `apps/mobile`, `packages/shared`, `supabase/`).
   - Provide concise manual or browser verification steps tied directly to the issue's acceptance criteria.

6. **Commit and open PR (only when approved)**
   - Confirm with the user before committing, pushing, or opening a PR.
   - Target `dev` (merged via **Squash and merge**).
   - Format the PR title as `<type>(<scope>): <concise summary> (#<number>)`.
   - Fill out `.github/PULL_REQUEST_TEMPLATE.md`, including its Docs section, and include `Closes #<number>`. Add the `docs-not-needed` label if step 4 found nothing to change.

7. **See the PR through its checks (never merge)**
   - Required checks on `dev`: `test (20.x)`, `supabase-gate`, `codeowner-gate`, `issue-link`, `docs-check` and `reviewer-gate` (red until everyone requested under Reviewers has reviewed; that waits on people, so don't try to fix it). If one fails, read its log, fix the cause on the branch and push again. Never weaken a check, test or ruleset to get it green.
   - If `dev` has moved on, rebase with `git fetch origin && git rebase origin/dev` and push with `--force-with-lease`.
   - If the PR is labelled `risk:high`, tell the user it needs approval from `@hugheshallettj` or `@tomoakley` (unless one of them is the author).
   - Tell the user how to test it: for mobile changes, scan the QR code in the Expo bot's comment with the VineMe (Dev) app; for web, open the Vercel preview link. Sign in as a seeded user (🐞 → Users in the dev app). List the steps that cover each acceptance criterion.
   - Leave the merge to the user (Squash and merge). See `docs/guides/how-we-work.md` for what happens after.
