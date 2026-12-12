#!/usr/bin/env node
/**
 * Fails when a change adds or edits a migration that touches database security
 * (RLS policies, enabling or disabling RLS, GRANT/REVOKE, SECURITY DEFINER
 * functions, views without security_invoker) but adds or edits no pgTAP test
 * under supabase/tests/.
 *
 * Reads the changed file paths (added or modified) from stdin, one per line:
 *   git diff --name-only --diff-filter=AM BASE...HEAD | node scripts/check-migration-tests.mjs
 *
 * Escape hatch, for a migration whose security change is covered elsewhere or
 * can't be tested: a comment in the migration, which reviewers see in the diff:
 *   -- no-db-test: <reason of at least 10 characters>
 *
 * Run by .github/workflows/supabase-check.yml. See docs/guides/testing/README.md.
 */
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

import { extractStatements } from './check-migration-compat.mjs';

const MIN_REASON_LENGTH = 10;
const MIGRATION_RE = /^supabase\/migrations\/[^/]+\.sql$/;
const PGTAP_TEST_RE = /^supabase\/tests\/.+\.sql$/;
const NO_TEST_RE = /^\s*--\s*no-db-test\s*:(.*)$/im;

/** Statement patterns that change who can read or write what. */
export const SECURITY_RULES = [
  { rule: 'policy', re: /^(CREATE|ALTER|DROP)\s+POLICY\b/i },
  {
    rule: 'rls',
    re: /\b(ENABLE|DISABLE|FORCE|NO\s+FORCE)\s+ROW\s+LEVEL\s+SECURITY\b/i,
  },
  { rule: 'grant', re: /^(GRANT|REVOKE|ALTER\s+DEFAULT\s+PRIVILEGES)\b/i },
  { rule: 'security-definer', re: /\bSECURITY\s+DEFINER\b/i },
  { rule: 'view', re: /^CREATE\s+(OR\s+REPLACE\s+)?(MATERIALIZED\s+)?VIEW\b/i },
];

/**
 * @param {string} sql migration contents
 * @returns {{ rules: string[], line: number | null, skipReason: string | null, badSkip: boolean }}
 */
export function classifyMigration(sql) {
  const rules = new Set();
  let line = null;
  for (const stmt of extractStatements(sql)) {
    for (const { rule, re } of SECURITY_RULES) {
      if (re.test(stmt.sql.trim())) {
        rules.add(rule);
        line ??= stmt.line;
      }
    }
  }
  const match = sql.match(NO_TEST_RE);
  const reason = match ? match[1].trim() : null;
  const goodSkip =
    reason !== null && reason.replace(/\s/g, '').length >= MIN_REASON_LENGTH;
  return {
    rules: [...rules],
    line,
    skipReason: goodSkip ? reason : null,
    badSkip: reason !== null && !goodSkip,
  };
}

/**
 * @param {string[]} changedFiles repo-relative paths, added or modified
 * @param {(file: string) => string} readFile
 */
export function checkMigrationTests(changedFiles, readFile) {
  const files = changedFiles.map((f) => f.trim()).filter(Boolean);
  const hasTest = files.some((f) => PGTAP_TEST_RE.test(f));
  const needsTest = [];
  const skipped = [];
  const badSkips = [];

  for (const file of files.filter((f) => MIGRATION_RE.test(f))) {
    const result = classifyMigration(readFile(file));
    if (result.rules.length === 0) continue;
    if (result.badSkip) badSkips.push(file);
    if (result.skipReason) {
      skipped.push({ file, reason: result.skipReason });
    } else {
      needsTest.push({ file, line: result.line, rules: result.rules });
    }
  }

  return {
    ok: hasTest || needsTest.length === 0,
    hasTest,
    needsTest,
    skipped,
    badSkips,
  };
}

function main() {
  const input = fs.readFileSync(0, 'utf8');
  const result = checkMigrationTests(input.split('\n'), (f) =>
    fs.readFileSync(path.resolve(f), 'utf8')
  );

  for (const { file, reason } of result.skipped) {
    console.log(`[no-db-test] ${file}: ${reason}`);
  }
  for (const file of result.badSkips) {
    console.warn(
      `[ignored] ${file}: the no-db-test reason must be at least ${MIN_REASON_LENGTH} characters.`
    );
  }

  if (!result.ok) {
    for (const { file, line, rules } of result.needsTest) {
      console.error(
        `[needs-test] ${file}:${line} changes database security (${rules.join(', ')}).`
      );
    }
    console.error(
      '\nThis change alters RLS, grants, SECURITY DEFINER functions or views, but adds no pgTAP test.\n' +
        'Add or update a test in supabase/tests/ that proves who can and cannot read or write the data\n' +
        '(see docs/guides/testing/README.md). If a test really is not possible, add to the migration:\n' +
        `  -- no-db-test: <reason of at least ${MIN_REASON_LENGTH} characters>`
    );
    process.exitCode = 1;
    return;
  }

  const count = result.needsTest.length;
  console.log(
    count === 0
      ? 'No security-relevant migrations need a pgTAP test.'
      : `${count} security-relevant migration(s), covered by pgTAP changes in supabase/tests/.`
  );
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  main();
}
