#!/usr/bin/env node
/**
 * Checks that a GitHub issue carries a complete set of labels, so the
 * VineMe 3.0 board views, Area Leads and sizing all work.
 *
 * Used two ways:
 * - Before creating an issue (the `create-issue` skill):
 *     node scripts/check-issue-labels.mjs --labels "enhancement,area:database,db,size:M"
 *   Exits 1 and lists what's missing. Also checks each label exists in the
 *   repo when `gh` is available.
 * - On `issues: opened` (.github/workflows/issue-labels.yml): reads the event
 *   payload and prints what's missing; the workflow then adds `needs-triage`.
 *
 * The groups mirror "Labels overview" in docs/guides/team-workflow.md.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

export const TYPE_LABELS = ['enhancement', 'bug', 'decision', 'question'];
export const SCOPE_LABELS = ['mobile', 'web', 'db'];
export const DASHBOARD_PAGE_LABELS = [
  'overview',
  'follow-ups',
  'groups',
  'members',
  'insights',
  'settings',
  'shared',
];
/** Labels that bots or reviewers set on PRs or closed issues, never on a new issue. */
export const NOT_FOR_NEW_ISSUES = [
  'risk:high',
  'risk:standard',
  'risk:low',
  'eas-build',
  'codex',
  'no-issue',
  'docs-not-needed',
  'wontfix',
];
/** Types that don't need a size: the work is a choice or an answer, not a build. */
const UNSIZED_TYPES = ['decision', 'question'];

/**
 * @param {string[]} rawLabels label names on the issue
 * @param {{ knownLabels?: string[] }} [opts] every label in the repo, if known
 * @returns {{ ok: boolean, problems: string[] }}
 */
export function evaluateIssueLabels(rawLabels, opts = {}) {
  const labels = rawLabels.map((l) => String(l).trim()).filter(Boolean);
  const problems = [];

  if (opts.knownLabels) {
    const known = new Set(opts.knownLabels.map((l) => l.toLowerCase()));
    const unknown = labels.filter((l) => !known.has(l.toLowerCase()));
    if (unknown.length > 0) {
      problems.push(
        `Unknown label(s): ${unknown.join(', ')}. Use an existing label; ` +
          'creating a new one is a separate decision.'
      );
    }
  }

  const lower = labels.map((l) => l.toLowerCase());
  const has = (name) => lower.includes(name);

  const types = TYPE_LABELS.filter(has);
  if (types.length !== 1) {
    problems.push(
      types.length === 0
        ? `Missing a type label: pick one of ${TYPE_LABELS.join(', ')}.`
        : `Pick exactly one type label, not ${types.join(' + ')}.`
    );
  }
  const type = types.length === 1 ? types[0] : null;

  const areas = lower.filter((l) => l.startsWith('area:'));
  if (areas.length === 0) {
    problems.push(
      'Missing an area label (area:*). It decides the Area Lead; see ' +
        '"Team and Area Ownership" in CONTRIBUTING.md.'
    );
  }

  const sizes = lower.filter((l) => l.startsWith('size:'));
  if (type && UNSIZED_TYPES.includes(type)) {
    if (sizes.length > 0) {
      problems.push(`A ${type} issue has no size; remove ${sizes.join(', ')}.`);
    }
  } else if (sizes.length !== 1) {
    problems.push(
      sizes.length === 0
        ? 'Missing a size label: size:S (under an hour), size:M (2 to 3 hours) or size:L (more than one session).'
        : `Pick exactly one size label, not ${sizes.join(' + ')}.`
    );
  }

  const scopes = SCOPE_LABELS.filter(has);
  const codeWork = type === 'enhancement' || type === 'bug';
  if (codeWork && scopes.length === 0 && !has('area:repo')) {
    problems.push(
      `Missing a code scope: add each of ${SCOPE_LABELS.join(', ')} that the work touches. ` +
        '(Only area:repo work, such as CI or docs, can have none.)'
    );
  }

  if (has('area:clergy-dashboard') && has('web')) {
    const pages = DASHBOARD_PAGE_LABELS.filter(has);
    if (pages.length === 0) {
      problems.push(
        `Clergy Dashboard work needs a page label: ${DASHBOARD_PAGE_LABELS.join(', ')} ` +
          '(shared = shared components or several pages).'
      );
    }
  }

  const misplaced = NOT_FOR_NEW_ISSUES.filter(has);
  if (misplaced.length > 0) {
    problems.push(
      `Not for new issues: ${misplaced.join(', ')} (set by bots on PRs, or when closing).`
    );
  }

  return { ok: problems.length === 0, problems };
}

function fetchKnownLabels(repo) {
  try {
    const out = execFileSync(
      'gh',
      ['api', `repos/${repo}/labels?per_page=100`, '--jq', '.[].name'],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }
    );
    return out.split('\n').filter(Boolean);
  } catch {
    console.warn(
      '[issue-labels] Could not list repo labels with gh; skipping the "label exists" check.'
    );
    return undefined;
  }
}

function runCli() {
  const repo = process.env.GITHUB_REPOSITORY || 'VineMe-App/vineme2.0';
  const flag = process.argv.indexOf('--labels');

  if (flag !== -1) {
    const labels = (process.argv[flag + 1] ?? '').split(',');
    const result = evaluateIssueLabels(labels, {
      knownLabels: fetchKnownLabels(repo),
    });
    if (result.ok) {
      console.log('[issue-labels] OK');
      return;
    }
    for (const p of result.problems) console.log(`- ${p}`);
    process.exit(1);
  }

  const eventPath = process.env.GITHUB_EVENT_PATH;
  if (!eventPath) {
    console.error(
      'Usage: node scripts/check-issue-labels.mjs --labels "<label1>,<label2>"'
    );
    process.exit(2);
  }
  const payload = JSON.parse(fs.readFileSync(eventPath, 'utf8'));
  const issue = payload.issue;
  if (!issue) {
    console.log('[issue-labels] Not an issues event; skipping.');
    return;
  }
  const result = evaluateIssueLabels((issue.labels ?? []).map((l) => l.name));
  // The workflow reads `ok` from GITHUB_OUTPUT; never fail the job itself.
  if (process.env.GITHUB_OUTPUT) {
    fs.appendFileSync(process.env.GITHUB_OUTPUT, `ok=${result.ok}\n`);
  }
  if (result.ok) {
    console.log('[issue-labels] OK');
    return;
  }
  for (const p of result.problems) {
    console.log(`::warning title=Issue #${issue.number} labels::${p}`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  runCli();
}
