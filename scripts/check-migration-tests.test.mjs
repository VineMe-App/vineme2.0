import assert from 'node:assert/strict';
import test from 'node:test';

import {
  checkMigrationTests,
  classifyMigration,
} from './check-migration-tests.mjs';

const read = (files) => (f) => {
  if (!(f in files)) throw new Error(`unexpected read ${f}`);
  return files[f];
};

test('flags policies, RLS, grants, SECURITY DEFINER and views', () => {
  const sql = `
    CREATE POLICY p ON public.groups FOR SELECT USING (true);
    ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;
    GRANT SELECT ON public.groups TO authenticated;
    CREATE OR REPLACE FUNCTION public.f() RETURNS void LANGUAGE sql SECURITY DEFINER AS $$ select 1 $$;
    CREATE OR REPLACE VIEW public.v WITH (security_invoker = true) AS SELECT 1;
  `;
  assert.deepEqual(classifyMigration(sql).rules.sort(), [
    'grant',
    'policy',
    'rls',
    'security-definer',
    'view',
  ]);
});

test('flags ALTER DEFAULT PRIVILEGES', () => {
  const sql =
    'ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon;';
  assert.deepEqual(classifyMigration(sql).rules, ['grant']);
});

test('ignores plain DDL, comments and function bodies', () => {
  const sql = `
    -- CREATE POLICY in a comment
    ALTER TABLE public.groups ADD COLUMN note text;
    CREATE INDEX groups_note_idx ON public.groups (note);
    CREATE FUNCTION public.g() RETURNS void LANGUAGE plpgsql AS $$
    BEGIN EXECUTE 'GRANT SELECT ON t TO anon'; END $$;
  `;
  assert.deepEqual(classifyMigration(sql).rules, []);
});

test('fails a security migration with no pgTAP change', () => {
  const files = {
    'supabase/migrations/1_p.sql': 'DROP POLICY p ON public.groups;',
  };
  const result = checkMigrationTests(
    ['supabase/migrations/1_p.sql'],
    read(files)
  );
  assert.equal(result.ok, false);
  assert.equal(result.needsTest[0].file, 'supabase/migrations/1_p.sql');
  assert.deepEqual(result.needsTest[0].rules, ['policy']);
});

test('passes when a pgTAP test changes too', () => {
  const files = {
    'supabase/migrations/1_p.sql': 'DROP POLICY p ON public.groups;',
  };
  const result = checkMigrationTests(
    ['supabase/migrations/1_p.sql', 'supabase/tests/groups_rls.test.sql'],
    read(files)
  );
  assert.equal(result.ok, true);
});

test('passes a migration with no security change', () => {
  const files = {
    'supabase/migrations/1_c.sql':
      'ALTER TABLE public.groups ADD COLUMN x int;',
  };
  assert.equal(
    checkMigrationTests(['supabase/migrations/1_c.sql'], read(files)).ok,
    true
  );
});

test('ignores files outside supabase/migrations', () => {
  const result = checkMigrationTests(
    ['apps/web/x.sql', 'supabase/seed.sql', ''],
    read({})
  );
  assert.equal(result.ok, true);
});

test('no-db-test with a reason skips the migration', () => {
  const files = {
    'supabase/migrations/1_g.sql':
      '-- no-db-test: grant mirrors production, covered by check-db-security\nGRANT USAGE ON SCHEMA x TO anon;',
  };
  const result = checkMigrationTests(
    ['supabase/migrations/1_g.sql'],
    read(files)
  );
  assert.equal(result.ok, true);
  assert.equal(result.skipped.length, 1);
});

test('no-db-test with a short reason is ignored', () => {
  const files = {
    'supabase/migrations/1_g.sql':
      '-- no-db-test: meh\nGRANT USAGE ON SCHEMA x TO anon;',
  };
  const result = checkMigrationTests(
    ['supabase/migrations/1_g.sql'],
    read(files)
  );
  assert.equal(result.ok, false);
  assert.deepEqual(result.badSkips, ['supabase/migrations/1_g.sql']);
});
