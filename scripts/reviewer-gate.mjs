#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { classifyFiles, parseCodeowners } from './classify-pr-risk.mjs';
import { parseCodeownersLogins } from './project-triage.mjs';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const CODEOWNERS_PATH = path.resolve(SCRIPT_DIR, '..', '.github', 'CODEOWNERS');

/**
 * Evaluates whether a pull request is waiting on a reviewer its author asked for.
 *
 * - No reviewers requested and no active Changes Requested review: passes. The
 *   author decides whether anyone needs to look; codeowner-gate still covers
 *   high-risk paths.
 * - A requested reviewer (person or team) who hasn't reviewed yet: fails.
 *   GitHub removes a person from the request list once they submit any review,
 *   and puts them back if the author re-requests them.
 * - On a high-risk PR, pass `codeownerLogins`: CODEOWNERS auto-requests every
 *   Code Owner, but codeowner-gate needs only one of them, so their pending
 *   requests are left to codeowner-gate.
 * - Someone's latest Approve / Request changes review is Request changes: fails
 *   until they approve, or the review is dismissed.
 *
 * @param {{
 *   prAuthor?: string | null,
 *   requestedReviewers?: Array<{ login?: string }>,
 *   requestedTeams?: Array<{ slug?: string, name?: string }>,
 *   reviews?: Array<{ user?: { login?: string }, state?: string }>,
 *   codeownerLogins?: Iterable<string>
 * }} params
 * @returns {{ passed: boolean, conclusion: 'success' | 'failure', pending: string[], changesRequested: string[], title: string, summary: string }}
 */
export function evaluateReviewerGate({
  prAuthor,
  requestedReviewers = [],
  requestedTeams = [],
  reviews = [],
  codeownerLogins = [],
}) {
  const authorLower = prAuthor ? String(prAuthor).trim().toLowerCase() : '';
  const leftToCodeownerGate = new Set(
    [...(codeownerLogins ?? [])].map((login) => String(login).toLowerCase())
  );

  const pending = [
    ...(requestedReviewers ?? [])
      .map((r) => r?.login?.trim())
      .filter(Boolean)
      .filter((login) => !leftToCodeownerGate.has(login.toLowerCase()))
      .map((login) => `@${login}`),
    ...(requestedTeams ?? [])
      .map((t) => t?.slug?.trim() || t?.name?.trim())
      .filter(Boolean)
      .map((team) => `team ${team}`),
  ];

  // Latest decisive review per person. Comment-only reviews don't change it.
  const latestByReviewer = new Map();
  for (const review of reviews ?? []) {
    const login = review?.user?.login?.trim();
    const state = review?.state?.toUpperCase();
    if (!login || !state) continue;
    if (authorLower && login.toLowerCase() === authorLower) continue;
    if (
      state === 'APPROVED' ||
      state === 'CHANGES_REQUESTED' ||
      state === 'DISMISSED'
    ) {
      latestByReviewer.set(login.toLowerCase(), { login, state });
    }
  }

  const changesRequested = [...latestByReviewer.values()]
    .filter((entry) => entry.state === 'CHANGES_REQUESTED')
    .map((entry) => `@${entry.login}`);

  if (pending.length === 0 && changesRequested.length === 0) {
    return {
      passed: true,
      conclusion: 'success',
      pending,
      changesRequested,
      title: 'No requested reviews outstanding',
      summary:
        'Nobody requested under **Reviewers** is still to review, and no review asks for changes.',
    };
  }

  const reasons = [];
  if (pending.length > 0) {
    reasons.push(
      `Waiting for a review from ${pending.join(', ')}. They were requested under **Reviewers**, so the PR waits for them. If they no longer need to review, remove them from **Reviewers**.`
    );
  }
  if (changesRequested.length > 0) {
    reasons.push(
      `${changesRequested.join(', ')} requested changes. Address them and ask for a re-review, or have the review dismissed.`
    );
  }

  return {
    passed: false,
    conclusion: 'failure',
    pending,
    changesRequested,
    title: 'Waiting on requested reviewers',
    summary: reasons.join('\n\n'),
  };
}

async function githubRequest(url, token) {
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'vineme-reviewer-gate',
    },
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    throw new Error(
      `GitHub API non-JSON response (${res.status}) for ${url}: ${text.slice(0, 200)}`
    );
  }
  if (!res.ok) {
    throw new Error(
      `GitHub API error (${res.status}) for ${url}: ${json?.message || text}`
    );
  }
  return json;
}

async function fetchPaginated(apiPath, token) {
  const results = [];
  for (let page = 1; ; page += 1) {
    const items = await githubRequest(
      `https://api.github.com${apiPath}?per_page=100&page=${page}`,
      token
    );
    if (!Array.isArray(items) || items.length === 0) break;
    results.push(...items);
    if (items.length < 100) break;
  }
  return results;
}

async function runCli() {
  const token = process.env.GITHUB_TOKEN?.trim();
  const eventPath = process.env.GITHUB_EVENT_PATH;
  const [owner, repo] = (
    process.env.GITHUB_REPOSITORY || 'VineMe-App/vineme2.0'
  ).split('/');

  if (!token || !eventPath || !owner || !repo) {
    console.error('[reviewer-gate] Missing required GitHub Actions env vars.');
    process.exitCode = 1;
    return;
  }

  const payload = JSON.parse(fs.readFileSync(eventPath, 'utf8'));
  const number = payload.pull_request?.number;
  if (!number) {
    console.log('[reviewer-gate] No pull_request in payload; skipping.');
    return;
  }

  // Read the live state, not the event payload: this run is re-run when
  // reviewers are requested or reviews are submitted.
  const [pr, reviews, files] = await Promise.all([
    githubRequest(
      `https://api.github.com/repos/${owner}/${repo}/pulls/${number}`,
      token
    ),
    fetchPaginated(`/repos/${owner}/${repo}/pulls/${number}/reviews`, token),
    fetchPaginated(`/repos/${owner}/${repo}/pulls/${number}/files`, token),
  ]);

  if (pr.state !== 'open') {
    console.log(`[reviewer-gate] PR #${number} is ${pr.state}; skipping.`);
    return;
  }

  const codeownersContent = fs.existsSync(CODEOWNERS_PATH)
    ? fs.readFileSync(CODEOWNERS_PATH, 'utf8')
    : '';
  const { tier } = classifyFiles(
    files.map((f) => f?.filename).filter(Boolean),
    parseCodeowners(codeownersContent)
  );

  const result = evaluateReviewerGate({
    codeownerLogins:
      tier === 'high' ? parseCodeownersLogins(codeownersContent) : [],
    prAuthor: pr.user?.login,
    requestedReviewers: pr.requested_reviewers,
    requestedTeams: pr.requested_teams,
    reviews,
  });

  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      `### ${result.title}\n\n${result.summary}\n`
    );
  }
  if (!result.passed) {
    console.error(`[reviewer-gate] ${result.summary}`);
    process.exitCode = 1;
  }
  console.log(
    `[reviewer-gate] PR #${number} (${pr.head.sha.slice(0, 7)}): ${result.conclusion} — ${result.title}`
  );
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  runCli().catch((err) => {
    console.error(`[reviewer-gate] ${err.stack || err.message}`);
    process.exitCode = 1;
  });
}
