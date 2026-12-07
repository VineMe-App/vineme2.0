#!/usr/bin/env node
/**
 * Fails a PR to `dev` that doesn't link a GitHub issue, so the VineMe 3.0
 * board can move the issue automatically (see scripts/project-triage.mjs).
 *
 * A PR counts as linked when either:
 * - its branch is `<type>/<issue>-<slug>`, or
 * - its body has a closing keyword (`Closes #123`, `Fixes #123`, `Resolves #123`).
 *
 * Escape hatch: the `no-issue` label. Bot PRs (Dependabot etc.) are skipped.
 */
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

import {
  extractIssueNumberFromBranch,
  extractIssueNumbersFromText,
} from './project-triage.mjs';

export const NO_ISSUE_LABEL = 'no-issue';

/**
 * @param {{
 *   baseRef?: string | null,
 *   headRef?: string | null,
 *   body?: string | null,
 *   labels?: string[],
 *   authorType?: string | null,
 *   repoFullName?: string,
 * }} pr
 * @returns {{ ok: boolean, reason: string, issues: number[] }}
 */
export function evaluatePrIssueLink(pr) {
  const labels = (pr.labels ?? []).map((l) => String(l).toLowerCase());

  if (pr.baseRef !== 'dev') {
    return {
      ok: true,
      reason: `PR targets "${pr.baseRef}", not dev`,
      issues: [],
    };
  }
  if (pr.authorType === 'Bot') {
    return { ok: true, reason: 'Bot PR; no issue needed', issues: [] };
  }
  if (labels.includes(NO_ISSUE_LABEL)) {
    return {
      ok: true,
      reason: `Has the "${NO_ISSUE_LABEL}" label`,
      issues: [],
    };
  }

  const issues = new Set(
    extractIssueNumbersFromText(pr.body ?? '', pr.repoFullName)
  );
  const branchIssue = extractIssueNumberFromBranch(pr.headRef);
  if (branchIssue) issues.add(branchIssue);

  if (issues.size > 0) {
    const list = Array.from(issues).sort((a, b) => a - b);
    return {
      ok: true,
      reason: `Linked to ${list.map((n) => `#${n}`).join(', ')}`,
      issues: list,
    };
  }

  return {
    ok: false,
    reason:
      'This PR does not link an issue. Add "Closes #<number>" to the description, ' +
      'or name the branch <type>/<number>-<slug>. If there really is no issue ' +
      `(small docs or tooling fix), add the "${NO_ISSUE_LABEL}" label.`,
    issues: [],
  };
}

function runCli() {
  const eventPath = process.env.GITHUB_EVENT_PATH;
  if (!eventPath) {
    console.error('[pr-issue-link] GITHUB_EVENT_PATH is not set.');
    process.exit(1);
  }
  const payload = JSON.parse(fs.readFileSync(eventPath, 'utf8'));
  const pr = payload.pull_request;
  if (!pr) {
    console.log('[pr-issue-link] Not a pull_request event; skipping.');
    return;
  }

  const result = evaluatePrIssueLink({
    baseRef: pr.base?.ref,
    headRef: pr.head?.ref,
    body: pr.body,
    labels: (pr.labels ?? []).map((l) => l.name),
    authorType: pr.user?.type,
    repoFullName: process.env.GITHUB_REPOSITORY || 'VineMe-App/vineme2.0',
  });

  if (result.ok) {
    console.log(`[pr-issue-link] OK: ${result.reason}`);
    return;
  }
  console.log(`::error title=No linked issue::${result.reason}`);
  process.exit(1);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  runCli();
}
