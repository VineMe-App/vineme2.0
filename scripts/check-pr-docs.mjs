#!/usr/bin/env node
/**
 * Fails a PR to `dev` that changes something the docs describe but changes
 * no docs, so the docs stay in step with the code.
 *
 * The rules mirror the "Update triggers" table in docs/maintaining-docs.md.
 * They are a floor, not the whole table: the check can't tell whether the
 * right doc changed, only that some doc did. The PR template's Docs line and
 * the review cover the rest.
 *
 * Input: `git diff --name-status --no-renames` lines on stdin
 * ("A\tpath", "M\tpath", "D\tpath"). PR details come from GITHUB_EVENT_PATH.
 *
 * Escape hatch: the `docs-not-needed` label, for a change that really leaves
 * every doc correct. Bot PRs and PRs not targeting dev are skipped.
 */
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

export const DOCS_NOT_NEEDED_LABEL = 'docs-not-needed';

/**
 * Each rule: which changed files trigger it, and where to look.
 * `statuses` limits a rule to added (A) or deleted (D) files.
 */
export const RULES = [
  {
    id: 'migration',
    what: 'a database migration',
    match: (p) => /^supabase\/migrations\/[^/]+\.sql$/.test(p),
    docs: [
      'docs/architecture/backend.md (tables, statuses, RPCs, background jobs)',
      'docs/security/data-protection.md (new personal data)',
      'docs/security/safeguarding.md + an ADR (who can see whom)',
    ],
  },
  {
    id: 'edge-function',
    what: 'an Edge Function',
    match: (p) =>
      /^supabase\/functions\//.test(p) &&
      !/\.test\.ts$/.test(p) &&
      !/\/tests?\//.test(p),
    docs: [
      'docs/architecture/backend.md (Edge Functions table)',
      'docs/architecture/integrations.md (if it calls an external service)',
    ],
  },
  {
    id: 'supabase-config',
    what: 'supabase/config.toml',
    match: (p) => p === 'supabase/config.toml',
    docs: ['docs/architecture/backend.md', 'docs/guides/environment-setup.md'],
  },
  {
    id: 'env',
    what: 'env vars or build config',
    match: (p) =>
      /(^|\/)\.env(\.[\w-]+)?\.example$/.test(p) ||
      /^apps\/mobile\/(app\.config\.[jt]s|app\.json|eas\.json)$/.test(p),
    docs: [
      'docs/guides/environment-setup.md',
      'docs/security/access-and-secrets.md',
      'README.md (env section)',
    ],
  },
  {
    id: 'ci',
    what: 'CI, rulesets or code owners',
    match: (p) =>
      /^\.github\/(workflows|rulesets)\//.test(p) || p === '.github/CODEOWNERS',
    docs: ['CONTRIBUTING.md', 'docs/guides/how-we-work.md'],
  },
  {
    id: 'dependencies',
    what: 'a package.json (dependencies or scripts)',
    match: (p) => /^(apps\/[^/]+\/|packages\/[^/]+\/)?package\.json$/.test(p),
    docs: [
      'README.md or the relevant guide (new dev command)',
      'docs/decisions/ (an ADR for a new library or framework)',
    ],
  },
  {
    id: 'mobile-route',
    what: 'a new or removed mobile screen',
    statuses: ['A', 'D'],
    match: (p) => /^apps\/mobile\/src\/app\/.+\.tsx?$/.test(p),
    docs: ['docs/architecture/mobile.md'],
  },
  {
    id: 'web-route',
    what: 'a new or removed web page or route handler',
    statuses: ['A', 'D'],
    match: (p) => /^apps\/web\/app\/(.+\/)?(page|route|layout)\.tsx?$/.test(p),
    docs: ['docs/architecture/web.md'],
  },
];

/** Any markdown file counts as a docs change, plus anything under docs/. */
export function isDocsFile(path) {
  return /\.md$/i.test(path) || /^docs\//.test(path);
}

/**
 * @param {string} text output of `git diff --name-status --no-renames`
 * @returns {{ status: string, path: string }[]}
 */
export function parseNameStatus(text) {
  return String(text ?? '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [status, ...rest] = line.split('\t');
      return { status: status.charAt(0).toUpperCase(), path: rest.join('\t') };
    })
    .filter((f) => f.path);
}

/**
 * @param {{
 *   baseRef?: string | null,
 *   labels?: string[],
 *   authorType?: string | null,
 *   files: { status: string, path: string }[],
 * }} pr
 * @returns {{ ok: boolean, reason: string, triggered: { rule: typeof RULES[number], files: string[] }[] }}
 */
export function evaluatePrDocs(pr) {
  const labels = (pr.labels ?? []).map((l) => String(l).toLowerCase());

  if (pr.baseRef !== 'dev') {
    return {
      ok: true,
      reason: `PR targets "${pr.baseRef}", not dev`,
      triggered: [],
    };
  }
  if (pr.authorType === 'Bot') {
    return { ok: true, reason: 'Bot PR; no docs needed', triggered: [] };
  }

  const triggered = RULES.map((rule) => ({
    rule,
    files: pr.files
      .filter((f) => !rule.statuses || rule.statuses.includes(f.status))
      .filter((f) => rule.match(f.path))
      .map((f) => f.path),
  })).filter((t) => t.files.length > 0);

  if (triggered.length === 0) {
    return { ok: true, reason: 'No changes that the docs describe', triggered };
  }
  if (pr.files.some((f) => isDocsFile(f.path))) {
    return { ok: true, reason: 'Docs changed alongside the code', triggered };
  }
  if (labels.includes(DOCS_NOT_NEEDED_LABEL)) {
    return {
      ok: true,
      reason: `Has the "${DOCS_NOT_NEEDED_LABEL}" label`,
      triggered,
    };
  }

  return {
    ok: false,
    reason:
      'This PR changes things the docs describe but changes no docs. ' +
      'Check the "Update triggers" table in docs/maintaining-docs.md and update ' +
      "the docs in this PR. If every doc is still correct, say why in the PR's " +
      `Docs section and add the "${DOCS_NOT_NEEDED_LABEL}" label.`,
    triggered,
  };
}

/** Markdown summary for the job page. */
export function formatSummary(result) {
  const lines = [
    `**Docs check:** ${result.ok ? 'passed' : 'failed'}. ${result.reason}`,
  ];
  for (const { rule, files } of result.triggered) {
    lines.push(
      '',
      `**Changes ${rule.what}:** ${files.map((f) => `\`${f}\``).join(', ')}`
    );
    lines.push('Check:', ...rule.docs.map((d) => `- ${d}`));
  }
  return lines.join('\n');
}

function runCli() {
  const eventPath = process.env.GITHUB_EVENT_PATH;
  if (!eventPath) {
    console.error('[pr-docs] GITHUB_EVENT_PATH is not set.');
    process.exit(1);
  }
  const payload = JSON.parse(fs.readFileSync(eventPath, 'utf8'));
  const pr = payload.pull_request;
  if (!pr) {
    console.log('[pr-docs] Not a pull_request event; skipping.');
    return;
  }

  const result = evaluatePrDocs({
    baseRef: pr.base?.ref,
    labels: (pr.labels ?? []).map((l) => l.name),
    authorType: pr.user?.type,
    files: parseNameStatus(fs.readFileSync(0, 'utf8')),
  });

  const summary = formatSummary(result);
  console.log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`);
  }
  if (!result.ok) {
    console.log(`::error title=Docs not updated::${result.reason}`);
    process.exit(1);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  runCli();
}
