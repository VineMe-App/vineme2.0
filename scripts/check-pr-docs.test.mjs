import assert from 'node:assert/strict';
import test from 'node:test';

import {
  evaluatePrDocs,
  formatSummary,
  isDocsFile,
  parseNameStatus,
} from './check-pr-docs.mjs';

const pr = (files, extra = {}) => ({
  baseRef: 'dev',
  labels: [],
  files: parseNameStatus(files.join('\n')),
  ...extra,
});

test('parses git name-status output', () => {
  assert.deepEqual(parseNameStatus('A\tdocs/a.md\nM\tapps/web/x.ts\n\n'), [
    { status: 'A', path: 'docs/a.md' },
    { status: 'M', path: 'apps/web/x.ts' },
  ]);
});

test('passes when nothing the docs describe changed', () => {
  const r = evaluatePrDocs(
    pr(['M\tapps/mobile/src/components/GroupCard.tsx', 'M\tapps/web/lib/x.ts'])
  );
  assert.equal(r.ok, true);
  assert.equal(r.triggered.length, 0);
});

test('fails on a migration with no docs change', () => {
  const r = evaluatePrDocs(
    pr([
      'A\tsupabase/migrations/20261212120000_restrict_friendships.sql',
      'A\tsupabase/tests/friendships.test.sql',
    ])
  );
  assert.equal(r.ok, false);
  assert.match(r.reason, /docs-not-needed/);
  assert.deepEqual(
    r.triggered.map((t) => t.rule.id),
    ['migration']
  );
});

test('passes on a migration with a docs change', () => {
  const r = evaluatePrDocs(
    pr([
      'A\tsupabase/migrations/20261212120000_x.sql',
      'M\tdocs/security/safeguarding.md',
    ])
  );
  assert.equal(r.ok, true);
});

test('docs-not-needed label lets it through, case-insensitive', () => {
  const r = evaluatePrDocs(
    pr(['A\tsupabase/migrations/20261212120000_x.sql'], {
      labels: ['Docs-Not-Needed'],
    })
  );
  assert.equal(r.ok, true);
});

test('Edge Function code triggers, its tests do not', () => {
  assert.equal(
    evaluatePrDocs(pr(['M\tsupabase/functions/push-notify/index.ts'])).ok,
    false
  );
  assert.equal(
    evaluatePrDocs(pr(['M\tsupabase/functions/push-notify/index.test.ts'])).ok,
    true
  );
});

test('env examples, CI and package.json trigger', () => {
  for (const file of [
    'M\tapps/web/.env.example',
    'M\t.env.local.example',
    'M\tapps/mobile/eas.json',
    'M\t.github/workflows/test.yml',
    'M\t.github/rulesets/dev-branch-ruleset.json',
    'M\tpackage.json',
    'M\tapps/mobile/package.json',
  ]) {
    assert.equal(evaluatePrDocs(pr([file])).ok, false, file);
  }
});

test('lockfile-only changes do not trigger', () => {
  assert.equal(evaluatePrDocs(pr(['M\tpackage-lock.json'])).ok, true);
});

test('only new or removed routes trigger', () => {
  assert.equal(
    evaluatePrDocs(pr(['M\tapps/mobile/src/app/(tabs)/index.tsx'])).ok,
    true
  );
  assert.equal(
    evaluatePrDocs(pr(['A\tapps/mobile/src/app/(tabs)/events.tsx'])).ok,
    false
  );
  assert.equal(
    evaluatePrDocs(pr(['M\tapps/web/app/dashboard/page.tsx'])).ok,
    true
  );
  assert.equal(
    evaluatePrDocs(pr(['D\tapps/web/app/dashboard/insights/page.tsx'])).ok,
    false
  );
  assert.equal(
    evaluatePrDocs(pr(['A\tapps/web/app/api/export/route.ts'])).ok,
    false
  );
  assert.equal(
    evaluatePrDocs(pr(['A\tapps/web/app/dashboard/components/Chart.tsx'])).ok,
    true
  );
});

test('any markdown file counts as docs', () => {
  assert.equal(isDocsFile('docs/architecture/backend.md'), true);
  assert.equal(isDocsFile('CONTRIBUTING.md'), true);
  assert.equal(isDocsFile('.agents/skills/implement-issue/SKILL.md'), true);
  assert.equal(isDocsFile('docs/public/screenshots/a.png'), true);
  assert.equal(isDocsFile('apps/web/app/page.tsx'), false);
});

test('bot PRs and PRs not targeting dev are skipped', () => {
  const files = ['M\tpackage.json'];
  assert.equal(evaluatePrDocs(pr(files, { authorType: 'Bot' })).ok, true);
  assert.equal(evaluatePrDocs(pr(files, { baseRef: 'main' })).ok, true);
});

test('summary names the changed files and where to look', () => {
  const r = evaluatePrDocs(pr(['M\tsupabase/functions/push-notify/index.ts']));
  const s = formatSummary(r);
  assert.match(s, /failed/);
  assert.match(s, /supabase\/functions\/push-notify\/index\.ts/);
  assert.match(s, /Edge Functions table/);
});
