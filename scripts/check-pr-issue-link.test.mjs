import assert from 'node:assert/strict';
import test from 'node:test';

import { evaluatePrIssueLink } from './check-pr-issue-link.mjs';

const base = {
  baseRef: 'dev',
  headRef: 'docs/tidy-readme',
  body: '',
  labels: [],
};

test('passes when the branch carries an issue number', () => {
  const r = evaluatePrIssueLink({
    ...base,
    headRef: 'fix/459-churchsuite-sync',
  });
  assert.equal(r.ok, true);
  assert.deepEqual(r.issues, [459]);
});

test('passes when the body has a closing keyword', () => {
  const r = evaluatePrIssueLink({
    ...base,
    body: '## Linked Issue\nCloses #12, fixes #7',
  });
  assert.equal(r.ok, true);
  assert.deepEqual(r.issues, [7, 12]);
});

test('fails with no branch number and no closing keyword', () => {
  const r = evaluatePrIssueLink({ ...base, body: 'Related to #12' });
  assert.equal(r.ok, false);
  assert.match(r.reason, /no-issue/);
});

test('fails on an empty template comment', () => {
  const r = evaluatePrIssueLink({
    ...base,
    body: '<!-- Use: Closes #<number> -->',
  });
  assert.equal(r.ok, false);
});

test('ignores closing keywords for other repos', () => {
  const r = evaluatePrIssueLink({ ...base, body: 'Closes someone/else#5' });
  assert.equal(r.ok, false);
});

test('no-issue label lets it through, case-insensitive', () => {
  const r = evaluatePrIssueLink({ ...base, labels: ['No-Issue'] });
  assert.equal(r.ok, true);
});

test('bot PRs are skipped', () => {
  const r = evaluatePrIssueLink({ ...base, authorType: 'Bot' });
  assert.equal(r.ok, true);
});

test('PRs not targeting dev are skipped', () => {
  const r = evaluatePrIssueLink({ ...base, baseRef: 'main' });
  assert.equal(r.ok, true);
});
