#!/usr/bin/env node
// Lists the Edge Functions to deploy to production for a set of changed files.
//
// Usage: git diff --name-only A B | node scripts/changed-edge-functions.mjs [--all]
// Prints one function name per line.
//
// Names come from supabase/config.toml ([functions.<name>] with its entrypoint
// folder) plus any folder under supabase/functions/ that no config entry points
// at. So the push-notify folder deploys as push-notify-2, its name on production.
// A change under supabase/functions/_shared/ or to supabase/config.toml counts
// for every function.
// dev-impersonate-user is never listed: it must never run on production.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const NEVER_DEPLOY = new Set(['dev-impersonate-user']);

export function parseFunctionsConfig(toml) {
  const fns = new Map();
  let current = null;
  for (const raw of toml.split('\n')) {
    const line = raw.trim();
    const section = line.match(/^\[functions\.([A-Za-z0-9_-]+)\]$/);
    if (section) {
      current = { name: section[1], dir: section[1], enabled: true };
      fns.set(current.name, current);
      continue;
    }
    if (line.startsWith('[')) {
      current = null;
      continue;
    }
    if (!current) continue;
    const entry = line.match(/^entrypoint\s*=\s*"\.\/functions\/([^/"]+)\//);
    if (entry) current.dir = entry[1];
    const enabled = line.match(/^enabled\s*=\s*(true|false)/);
    if (enabled) current.enabled = enabled[1] === 'true';
  }
  return [...fns.values()];
}

/** @returns {{name: string, dir: string}[]} every deployable function */
export function listFunctions(configToml, folders) {
  const configured = parseFunctionsConfig(configToml);
  const claimed = new Set(configured.map((f) => f.dir));
  const all = configured
    .filter((f) => f.enabled)
    .map(({ name, dir }) => ({ name, dir }));
  for (const dir of folders) {
    if (dir.startsWith('_') || claimed.has(dir)) continue;
    all.push({ name: dir, dir });
  }
  return all.filter(
    (f) => !NEVER_DEPLOY.has(f.name) && !NEVER_DEPLOY.has(f.dir)
  );
}

export function changedFunctions(
  functions,
  changedFiles,
  { all = false } = {}
) {
  const files = changedFiles.filter(Boolean);
  // _shared code and config.toml (verify_jwt, entrypoints, import maps) affect every function.
  const shared = files.some(
    (f) =>
      f.startsWith('supabase/functions/_shared/') ||
      f === 'supabase/config.toml'
  );
  return functions
    .filter(
      (fn) =>
        all ||
        shared ||
        files.some((f) => f.startsWith(`supabase/functions/${fn.dir}/`))
    )
    .map((fn) => fn.name)
    .sort();
}

function main() {
  const root = resolve(fileURLToPath(import.meta.url), '../..');
  const toml = readFileSync(join(root, 'supabase/config.toml'), 'utf8');
  const fnRoot = join(root, 'supabase/functions');
  const folders = readdirSync(fnRoot, { withFileTypes: true })
    .filter(
      (d) => d.isDirectory() && existsSync(join(fnRoot, d.name, 'index.ts'))
    )
    .map((d) => d.name);
  const input = process.argv.includes('--all') ? '' : readFileSync(0, 'utf8');
  const names = changedFunctions(
    listFunctions(toml, folders),
    input.split('\n'),
    {
      all: process.argv.includes('--all'),
    }
  );
  if (names.length) process.stdout.write(`${names.join('\n')}\n`);
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main();
}
