// Run with: node --test supabase/functions/group-leader-reminder-notifications/index.test.ts
// Also runs under: deno test --allow-read --allow-env
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EDGE_FUNCTION_PATH = path.join(__dirname, 'index.ts');
const CONFIG_PATH = path.resolve(__dirname, '../../config.toml');
const MIGRATION_PATH = path.resolve(
  __dirname,
  '../../migrations/20261218120000_revoke_public_reminder_trigger_execute.sql'
);

test('group-leader-reminder-notifications restricts auth to secret keys only', () => {
  const source = fs.readFileSync(EDGE_FUNCTION_PATH, 'utf8');

  assert.match(
    source,
    /withSupabase\(\s*\{\s*auth:\s*\[\s*["']secret["']\s*\]\s*\}/,
    'withSupabase must restrict auth to ["secret"] only'
  );
  assert.equal(
    /["']publishable["']/.test(source),
    false,
    'group-leader-reminder-notifications must not allow publishable key auth'
  );
  assert.equal(
    /sb_publishable_|sb_secret_/.test(source),
    false,
    'Edge Function source and comments must not contain literal Supabase keys'
  );
});

test('group-leader-reminder-notifications strips PII and push tokens from queries and response', () => {
  const source = fs.readFileSync(EDGE_FUNCTION_PATH, 'utf8');

  assert.equal(
    /\.from\(\s*["']user_push_tokens["']\s*\)/.test(source),
    false,
    'must not query user_push_tokens'
  );
  assert.equal(
    /\.from\(\s*["']users["']\s*\)/.test(source),
    false,
    'must not query users table for member names'
  );
  assert.equal(
    /\bfirst_name\b|\blast_name\b|\bpush_token\b|\bleader_push_tokens\b/.test(
      source
    ),
    false,
    'must not reference member names or leader push tokens'
  );
  assert.match(
    source,
    /Response\.json\(\s*\{\s*groups_notified:\s*groupsNotified,\s*notifications_sent:\s*notificationRows\.length,?\s*\}\s*\)/,
    'must return aggregate counts only (groups_notified and notifications_sent)'
  );
});

test('supabase/config.toml documents secret-only auth for group-leader-reminder-notifications', () => {
  const config = fs.readFileSync(CONFIG_PATH, 'utf8');
  const sectionMatch = config.match(
    /\[functions\.group-leader-reminder-notifications\][\s\S]*?(?=\n\[functions\.|$)/
  );

  assert.ok(
    sectionMatch,
    'config.toml must define [functions.group-leader-reminder-notifications]'
  );
  assert.equal(
    sectionMatch[0].includes('publishable'),
    false,
    'config.toml comment must not claim publishable auth mode'
  );
  assert.match(
    sectionMatch[0],
    /"secret" auth mode/,
    'config.toml comment must document secret auth mode'
  );
});

test('migration revokes PUBLIC/anon/authenticated EXECUTE and grants only to postgres', () => {
  const sql = fs.readFileSync(MIGRATION_PATH, 'utf8');

  assert.match(
    sql,
    /REVOKE ALL ON FUNCTION public\.trigger_group_leader_reminder_notifications\(\)\s+FROM PUBLIC, anon, authenticated;/i
  );
  assert.match(
    sql,
    /GRANT EXECUTE ON FUNCTION public\.trigger_group_leader_reminder_notifications\(\)\s+TO postgres;/i
  );
  assert.match(
    sql,
    /REVOKE ALL ON FUNCTION public\.reschedule_group_leader_reminder_notifications\(\)\s+FROM PUBLIC, anon, authenticated;/i
  );
  assert.match(
    sql,
    /GRANT EXECUTE ON FUNCTION public\.reschedule_group_leader_reminder_notifications\(\)\s+TO postgres;/i
  );
});

test('a clergy note ticked "spoken to them" restarts the reminder wait', () => {
  const source = fs.readFileSync(EDGE_FUNCTION_PATH, 'utf8');

  assert.match(
    source,
    /\.or\(\s*["']note_type\.eq\.journey_status_change,spoken_to\.is\.true["']\s*\)/,
    'must read ticked clergy notes as well as stage changes'
  );
  assert.match(
    source,
    /Math\.max\(\s*new Date\(stageChangedAt\)\.getTime\(\),\s*spokenToAt \? new Date\(spokenToAt\)\.getTime\(\) : 0,?\s*\)/,
    'must wait from the later of the stage change and the ticked note'
  );
});
