#!/usr/bin/env node
// Requests the design reviewers on a PR that changes design tokens (#563).
//
// DESIGN.md is the source of truth for how VineMe looks, and a token change
// restyles every app at once, so every token change needs the design
// reviewers. This script requests them; reviewer-gate then blocks the merge
// until everyone requested has reviewed. It doesn't use CODEOWNERS: that would
// make these paths high risk and make the reviewers Code Owners of everything.
//
// Run by .github/workflows/design-review.yml. Needs GITHUB_TOKEN,
// GITHUB_REPOSITORY and PR_NUMBER. Writes `requested=true|false` to
// GITHUB_OUTPUT so the workflow knows whether to re-run reviewer-gate.

import { appendFileSync } from 'node:fs';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

/** Who reviews token changes. Everyone listed must review (minus the author). */
export const DESIGN_REVIEWERS = ['danleecreates', 'oyoule91'];

/**
 * Files that hold design tokens. A trailing slash means "anything inside".
 * When #472 adds generated token files, add them here.
 */
export const DESIGN_PATHS = [
  'DESIGN.md',
  'design/',
  'apps/mobile/src/theme/tokens/',
  'apps/web/app/globals.css',
  'apps/web/tailwind.config.ts',
];

export function isDesignFile(file) {
  return DESIGN_PATHS.some((p) =>
    p.endsWith('/') ? file.startsWith(p) : file === p
  );
}

/**
 * Who to request: the design reviewers, minus the PR author, anyone already
 * requested and anyone who has already reviewed (so a new push doesn't ask
 * them again; the author can re-request by hand).
 */
export function reviewersToRequest({
  files = [],
  author = '',
  requested = [],
  reviewed = [],
  reviewers = DESIGN_REVIEWERS,
}) {
  const designFiles = files.filter(isDesignFile);
  if (designFiles.length === 0) return { designFiles, toRequest: [] };
  const skip = new Set(
    [author, ...requested, ...reviewed]
      .filter(Boolean)
      .map((login) => login.toLowerCase())
  );
  const toRequest = reviewers.filter((login) => !skip.has(login.toLowerCase()));
  return { designFiles, toRequest };
}

async function github(path, { method = 'GET', body } = {}) {
  const response = await fetch(`https://api.github.com${path}`, {
    method,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
      'X-GitHub-Api-Version': '2022-11-28',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) {
    throw new Error(
      `${method} ${path}: ${response.status} ${await response.text()}`
    );
  }
  return response.status === 204 ? null : response.json();
}

async function paginate(path) {
  const items = [];
  for (let page = 1; ; page += 1) {
    const batch = await github(
      `${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${page}`
    );
    items.push(...batch);
    if (batch.length < 100) return items;
  }
}

function writeOutput(name, value) {
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `${name}=${value}\n`);
  }
}

function writeSummary(lines) {
  const text = `${lines.join('\n')}\n`;
  process.stdout.write(text);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, text);
  }
}

async function main() {
  const repo = process.env.GITHUB_REPOSITORY;
  const number = process.env.PR_NUMBER;
  const pr = await github(`/repos/${repo}/pulls/${number}`);
  const files = (await paginate(`/repos/${repo}/pulls/${number}/files`)).map(
    (f) => f.filename
  );
  const reviews = await paginate(`/repos/${repo}/pulls/${number}/reviews`);

  const { designFiles, toRequest } = reviewersToRequest({
    files,
    author: pr.user?.login,
    requested: (pr.requested_reviewers ?? []).map((r) => r.login),
    reviewed: reviews.map((r) => r.user?.login),
  });

  if (designFiles.length === 0) {
    writeSummary(['### Design review', '', 'No design token files changed.']);
    writeOutput('requested', 'false');
    return;
  }

  if (toRequest.length > 0) {
    await github(`/repos/${repo}/pulls/${number}/requested_reviewers`, {
      method: 'POST',
      body: { reviewers: toRequest },
    });
  }

  writeSummary([
    '### Design review',
    '',
    'This PR changes design tokens, so the design reviewers must review it.',
    '',
    toRequest.length
      ? `Requested: ${toRequest.map((l) => `@${l}`).join(', ')}`
      : 'The design reviewers are already requested or have reviewed.',
    '',
    'Design files changed:',
    ...designFiles.map((f) => `- \`${f}\``),
  ]);
  writeOutput('requested', toRequest.length > 0 ? 'true' : 'false');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
