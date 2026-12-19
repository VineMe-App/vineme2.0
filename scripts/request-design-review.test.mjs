import assert from 'node:assert/strict';
import test from 'node:test';

import {
  DESIGN_REVIEWERS,
  isDesignFile,
  reviewersToRequest,
} from './request-design-review.mjs';

test('matches design token files and folders', () => {
  assert.equal(isDesignFile('DESIGN.md'), true);
  assert.equal(isDesignFile('design/components/button.html'), true);
  assert.equal(isDesignFile('apps/mobile/src/theme/tokens/colors.ts'), true);
  assert.equal(isDesignFile('apps/web/app/globals.css'), true);
  assert.equal(isDesignFile('apps/web/tailwind.config.ts'), true);
});

test('ignores other files, including look-alikes', () => {
  assert.equal(isDesignFile('apps/web/app/dashboard/DESIGN.md'), false);
  assert.equal(isDesignFile('docs/design/notes.md'), false);
  assert.equal(isDesignFile('apps/mobile/src/theme/README.md'), false);
  assert.equal(isDesignFile('designer.md'), false);
});

test('requests nobody when no design files changed', () => {
  const r = reviewersToRequest({ files: ['apps/mobile/src/app/index.tsx'] });
  assert.deepEqual(r, { designFiles: [], toRequest: [] });
});

test('requests both reviewers on a PR from someone else', () => {
  const r = reviewersToRequest({ files: ['DESIGN.md'], author: 'tomoakley' });
  assert.deepEqual(r.toRequest, DESIGN_REVIEWERS);
});

test('skips the author, case-insensitively', () => {
  const r = reviewersToRequest({
    files: ['DESIGN.md'],
    author: 'DanLeeCreates',
  });
  assert.deepEqual(r.toRequest, ['oyoule91']);
});

test('skips reviewers already requested or who have reviewed', () => {
  assert.deepEqual(
    reviewersToRequest({
      files: ['DESIGN.md'],
      author: 'tomoakley',
      requested: ['danleecreates'],
    }).toRequest,
    ['oyoule91']
  );
  assert.deepEqual(
    reviewersToRequest({
      files: ['DESIGN.md'],
      author: 'tomoakley',
      reviewed: ['oyoule91', undefined],
    }).toRequest,
    ['danleecreates']
  );
});
