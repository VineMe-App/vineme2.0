import assert from 'node:assert/strict';
import test from 'node:test';

import { evaluateIssueLabels } from './check-issue-labels.mjs';

const ok = (labels, opts) => evaluateIssueLabels(labels, opts).ok;
const problems = (labels, opts) => evaluateIssueLabels(labels, opts).problems;

test('passes a fully labelled feature', () => {
  assert.equal(ok(['enhancement', 'area:database', 'db', 'size:M']), true);
});

test('fails the design issues that only had one label', () => {
  const p = problems(['design']);
  assert.equal(p.length, 3);
  assert.match(p[0], /type label/);
  assert.match(p[1], /area label/);
  assert.match(p[2], /size label/);
});

test('needs exactly one type', () => {
  assert.match(
    problems(['bug', 'enhancement', 'area:repo', 'size:S'])[0],
    /exactly one type/
  );
});

test('decision and question issues need no size, and must not have one', () => {
  assert.equal(ok(['decision', 'area:security']), true);
  assert.equal(ok(['question', 'area:repo']), true);
  assert.match(problems(['decision', 'area:security', 'size:S'])[0], /no size/);
});

test('code work needs a scope unless it is area:repo', () => {
  assert.match(
    problems(['bug', 'area:group-leader', 'size:S'])[0],
    /code scope/
  );
  assert.equal(ok(['enhancement', 'area:repo', 'size:S']), true);
});

test('Clergy Dashboard web work needs a page label', () => {
  assert.match(
    problems(['enhancement', 'area:clergy-dashboard', 'web', 'size:M'])[0],
    /page label/
  );
  assert.equal(
    ok(['enhancement', 'area:clergy-dashboard', 'web', 'members', 'size:M']),
    true
  );
});

test('rejects bot and PR-only labels', () => {
  assert.match(
    problems(['bug', 'area:repo', 'size:S', 'risk:high'])[0],
    /Not for new issues/
  );
});

test('rejects labels the repo does not have', () => {
  assert.match(
    problems(['bug', 'area:repo', 'size:S', 'docs'], {
      knownLabels: ['bug', 'area:repo', 'size:S'],
    })[0],
    /Unknown label/
  );
});
