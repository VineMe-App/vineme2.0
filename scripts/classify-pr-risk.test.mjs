import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { classifyFiles, parseCodeowners } from './classify-pr-risk.mjs';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const CODEOWNERS_PATH = path.resolve(SCRIPT_DIR, '../.github/CODEOWNERS');
const codeownersPatterns = parseCodeowners(
  fs.readFileSync(CODEOWNERS_PATH, 'utf8')
);

test('Standard tier: general docs, assets, tests, and standard app/package code classify as risk:standard', () => {
  const standardInputs = [
    'docs/README.md',
    'docs/getting-started.md',
    'docs/glossary.md',
    'docs/features/referrals/README.md',
    'docs/public/vineme-logo-email.png',
    'docs/.vitepress/config.mts',
    'apps/web/docs/dashboard/README.md',
    'apps/mobile/src/__tests__/groups.test.ts',
    'apps/mobile/src/services/groups.spec.tsx',
    'apps/web/components/dashboard/OverviewCard.tsx',
    'apps/mobile/src/components/ui/Button.tsx',
    'packages/shared/src/database.ts',
  ];

  const batchResult = classifyFiles(standardInputs, codeownersPatterns);
  assert.equal(batchResult.tier, 'standard');
  assert.equal(batchResult.label, 'risk:standard');
  assert.deepEqual(batchResult.matchedHighRisk, []);
  assert.equal(batchResult.totalFiles, standardInputs.length);

  for (const file of standardInputs) {
    const result = classifyFiles([file], codeownersPatterns);
    assert.equal(result.tier, 'standard', `Expected ${file} to be Standard`);
    assert.equal(result.label, 'risk:standard');
    assert.deepEqual(result.matchedHighRisk, []);
  }
});

test('Standard tier safe fallback when no files are provided', () => {
  const result = classifyFiles([], codeownersPatterns);
  assert.equal(result.tier, 'standard');
  assert.equal(result.label, 'risk:standard');
  assert.deepEqual(result.matchedHighRisk, []);
  assert.equal(result.totalFiles, 0);
});

test('High tier: all CODEOWNERS high-risk paths escalate to risk:high', () => {
  const highRiskFiles = [
    'supabase/migrations/20261124000000_add_test.sql',
    'supabase/functions/create-referred-user/index.ts',
    'supabase/config.toml',
    'supabase/seed.sql',
    '.github/workflows/test.yml',
    '.github/rulesets/dev-branch-ruleset.json',
    '.github/CODEOWNERS',
    'scripts/check-db-security.sql',
    'scripts/typecheck-mobile-gate.mjs',
    'scripts/mobile-typecheck-baseline.json',
    'scripts/classify-pr-risk.mjs',
    'scripts/classify-pr-risk.test.mjs',
    'apps/web/lib/supabase/server.ts',
    'apps/web/app/api/contact/route.ts',
    'apps/web/app/login/page.tsx',
    'apps/mobile/src/services/auth.ts',
    'apps/mobile/src/services/permissions.ts',
    'apps/mobile/src/services/supabase.ts',
    'docs/security/access-and-secrets.md',
    'SECURITY.md',
    'docs/decisions/0001-record-architecture-decisions.md',
    'docs/business-rules.md',
    'CONTRIBUTING.md',
    'AGENTS.md',
    'apps/web/AGENTS.md',
    'CLAUDE.md',
    'apps/mobile/CLAUDE.md',
    'GEMINI.md',
    '.agents/skills/create-issue/SKILL.md',
    '.claude/skills',
  ];

  for (const file of highRiskFiles) {
    const result = classifyFiles([file], codeownersPatterns);
    assert.equal(
      result.tier,
      'high',
      `Expected ${file} to match CODEOWNERS as High-risk`
    );
    assert.equal(result.label, 'risk:high');
    assert.deepEqual(result.matchedHighRisk, [file]);
  }
});

test('Mixed-tier PRs always escalate to risk:high when any CODEOWNERS file is touched', () => {
  const docsPlusAgents = classifyFiles(
    ['docs/README.md', 'AGENTS.md'],
    codeownersPatterns
  );
  assert.equal(docsPlusAgents.tier, 'high');
  assert.equal(docsPlusAgents.label, 'risk:high');
  assert.deepEqual(docsPlusAgents.matchedHighRisk, ['AGENTS.md']);

  const docsPlusSecurity = classifyFiles(
    ['docs/README.md', 'docs/security/safeguarding.md'],
    codeownersPatterns
  );
  assert.equal(docsPlusSecurity.tier, 'high');
  assert.equal(docsPlusSecurity.label, 'risk:high');
  assert.deepEqual(docsPlusSecurity.matchedHighRisk, [
    'docs/security/safeguarding.md',
  ]);

  const docsPlusMigration = classifyFiles(
    ['docs/README.md', 'supabase/migrations/20261124_rls.sql'],
    codeownersPatterns
  );
  assert.equal(docsPlusMigration.tier, 'high');
  assert.equal(docsPlusMigration.label, 'risk:high');
  assert.deepEqual(docsPlusMigration.matchedHighRisk, [
    'supabase/migrations/20261124_rls.sql',
  ]);
});
