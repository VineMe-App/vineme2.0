import assert from 'node:assert/strict';
import test from 'node:test';

import { evaluateReviewerGate } from './reviewer-gate.mjs';

test('passes when nobody is requested and nobody requested changes', () => {
  const result = evaluateReviewerGate({ prAuthor: 'danleecreates' });
  assert.equal(result.passed, true);
  assert.equal(result.conclusion, 'success');
});

test('fails while a requested person has not reviewed', () => {
  const result = evaluateReviewerGate({
    prAuthor: 'danleecreates',
    requestedReviewers: [{ login: 'oyoule91' }],
  });
  assert.equal(result.passed, false);
  assert.deepEqual(result.pending, ['@oyoule91']);
  assert.match(result.summary, /@oyoule91/);
});

test('fails while a requested team has not reviewed', () => {
  const result = evaluateReviewerGate({
    prAuthor: 'danleecreates',
    requestedTeams: [{ slug: 'design' }],
  });
  assert.equal(result.passed, false);
  assert.deepEqual(result.pending, ['team design']);
});

test('passes once the requested reviewer has reviewed (GitHub drops the request)', () => {
  for (const state of ['APPROVED', 'COMMENTED']) {
    const result = evaluateReviewerGate({
      prAuthor: 'danleecreates',
      requestedReviewers: [],
      reviews: [{ user: { login: 'oyoule91' }, state }],
    });
    assert.equal(result.passed, true, `Expected ${state} to pass`);
  }
});

test('fails while the latest decisive review requests changes', () => {
  const result = evaluateReviewerGate({
    prAuthor: 'danleecreates',
    reviews: [
      { user: { login: 'oyoule91' }, state: 'APPROVED' },
      { user: { login: 'oyoule91' }, state: 'CHANGES_REQUESTED' },
      { user: { login: 'oyoule91' }, state: 'COMMENTED' },
    ],
  });
  assert.equal(result.passed, false);
  assert.deepEqual(result.changesRequested, ['@oyoule91']);
});

test('passes after changes requested is followed by an approval or a dismissal', () => {
  for (const state of ['APPROVED', 'DISMISSED']) {
    const result = evaluateReviewerGate({
      prAuthor: 'danleecreates',
      reviews: [
        { user: { login: 'OYoule91' }, state: 'CHANGES_REQUESTED' },
        { user: { login: 'oyoule91' }, state },
      ],
    });
    assert.equal(result.passed, true, `Expected ${state} to clear it`);
  }
});

test("ignores the author's own reviews", () => {
  const result = evaluateReviewerGate({
    prAuthor: 'danleecreates',
    reviews: [{ user: { login: 'DanLeeCreates' }, state: 'CHANGES_REQUESTED' }],
  });
  assert.equal(result.passed, true);
});

test('on high-risk PRs, auto-requested Code Owners are left to codeowner-gate', () => {
  const result = evaluateReviewerGate({
    prAuthor: 'danleecreates',
    requestedReviewers: [{ login: 'hugheshallettj' }, { login: 'TomOakley' }],
    codeownerLogins: new Set(['hugheshallettj', 'tomoakley']),
  });
  assert.equal(result.passed, true);

  const withOlly = evaluateReviewerGate({
    prAuthor: 'danleecreates',
    requestedReviewers: [{ login: 'tomoakley' }, { login: 'oyoule91' }],
    codeownerLogins: ['hugheshallettj', 'tomoakley'],
  });
  assert.equal(withOlly.passed, false);
  assert.deepEqual(withOlly.pending, ['@oyoule91']);
});

test('on standard PRs, a requested Code Owner still blocks', () => {
  const result = evaluateReviewerGate({
    prAuthor: 'danleecreates',
    requestedReviewers: [{ login: 'tomoakley' }],
  });
  assert.equal(result.passed, false);
});
