import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const script = resolve(import.meta.dirname, 'skip-migrations-on-dev.sh');

function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
}

// dev has migration A; the release head has A (unchanged) plus hotfix B.
function setupRepo() {
  const dir = mkdtempSync(join(tmpdir(), 'skip-mig-'));
  git(dir, 'init', '-q', '-b', 'dev');
  git(dir, 'config', 'user.email', 'test@example.com');
  git(dir, 'config', 'user.name', 'test');
  mkdirSync(join(dir, 'supabase/migrations'), { recursive: true });
  writeFileSync(join(dir, 'supabase/migrations/a.sql'), 'select 1;\n');
  git(dir, 'add', '.');
  git(dir, 'commit', '-q', '-m', 'dev');
  const dev = git(dir, 'rev-parse', 'HEAD');
  writeFileSync(join(dir, 'supabase/migrations/b.sql'), 'select 2;\n');
  git(dir, 'add', '.');
  git(dir, 'commit', '-q', '-m', 'hotfix');
  return { dir, dev, head: git(dir, 'rev-parse', 'HEAD') };
}

function run(dir, input, env) {
  return execFileSync('bash', [script], {
    cwd: dir,
    input,
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'ignore'],
    env: { ...process.env, ...env },
  });
}

const files =
  'supabase/migrations/a.sql\nsupabase/migrations/b.sql\nsupabase/tests/x.sql\n';

test('on main, drops migrations identical on dev and keeps the rest', () => {
  const { dir, dev, head } = setupRepo();
  const out = run(dir, files, {
    TARGET_BRANCH: 'main',
    HEAD_REF: head,
    DEV_REF: dev,
  });
  assert.equal(out, 'supabase/migrations/b.sql\nsupabase/tests/x.sql\n');
});

test('on main, keeps a migration that changed after it reached dev', () => {
  const { dir, dev } = setupRepo();
  writeFileSync(join(dir, 'supabase/migrations/a.sql'), 'select 3;\n');
  git(dir, 'commit', '-q', '-am', 'edit a');
  const head = git(dir, 'rev-parse', 'HEAD');
  const out = run(dir, 'supabase/migrations/a.sql\n', {
    TARGET_BRANCH: 'main',
    HEAD_REF: head,
    DEV_REF: dev,
  });
  assert.equal(out, 'supabase/migrations/a.sql\n');
});

test('other target branches pass everything through', () => {
  const { dir, dev, head } = setupRepo();
  const out = run(dir, files, {
    TARGET_BRANCH: 'dev',
    HEAD_REF: head,
    DEV_REF: dev,
  });
  assert.equal(out, files);
});
