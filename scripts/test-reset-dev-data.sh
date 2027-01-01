#!/usr/bin/env bash
# Checks scripts/reset-dev-data.sql against a freshly reset LOCAL database:
#   supabase db reset && scripts/test-reset-dev-data.sh "$DB_URL"
# It messes the data up, resets it twice and expects the same rows `db reset` gives,
# with the (invented) team logins kept. It leaves those logins in the local database.
set -euo pipefail

DB_URL="${1:?usage: test-reset-dev-data.sh <local database url>}"
case "$DB_URL" in
  *@127.0.0.1:* | *@localhost:*) ;;
  *) echo "Refusing to run: this test is only for a local database." >&2; exit 1 ;;
esac

RESET="$(cd "$(dirname "$0")" && pwd)/reset-dev-data.sql"
TEAM="('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002')"
sql() { psql "$DB_URL" -v ON_ERROR_STOP=1 -qAt -c "$1"; }
fail() { echo "FAIL: $1" >&2; exit 1; }

# Rows per table, leaving out the team logins' own rows.
counts() {
  sql "select t.schemaname || '.' || t.tablename || '=' || (xpath('/row/c/text()', query_to_xml(format(
         'select count(*) c from %I.%I x where not exists (select 1 from (select to_jsonb(x) j) q
            where coalesce(j->>''user_id'', case when %L = ''users'' then j->>''id'' end) in %s)',
         schemaname, tablename, tablename, \$t\$$TEAM\$t\$), false, true, '')))[1]
       from pg_tables t where schemaname in ('public', 'focus_festival') order by 1"
}

before="$(counts)"

# Two people who signed in (one with a profile, one without) and one who never did.
sql "insert into auth.users (instance_id, id, aud, role, email, last_sign_in_at, created_at, updated_at)
     select '00000000-0000-0000-0000-000000000000', ('00000000-0000-4000-8000-00000000000' || n)::uuid,
            'authenticated', 'authenticated', 'reset-test-' || n || '@example.com',
            case when n < 3 then now() end, now(), now()
     from generate_series(1, 3) n;
     insert into public.users (id, first_name, roles, onboarding_complete)
     values ('00000000-0000-4000-8000-000000000001', 'Kept', '{user,church_admin}', false);"

mess_up() {
  sql "update public.users u set church_id = s.church_id, service_id = s.id, onboarding_complete = true
         from public.services s, auth.users a
        where a.id = u.id and a.phone = '447700900006' and s.name = 'Requested service';
       delete from public.group_membership_notes;
       update public.groups set title = 'Changed while testing';
       insert into public.churches (name, location) values ('Made while testing', '{}');"
}

for run in 1 2; do
  mess_up
  psql "$DB_URL" -X -f "$RESET"
  after="$(counts)"
  [ "$before" = "$after" ] || { diff <(echo "$before") <(echo "$after") || true
    fail "run $run: rows differ from a fresh db reset. If a migration inserts rows, include it in reset-dev-data.sql."; }
  [ "$(sql "select count(*) from public.groups where title = 'Changed while testing'")" = 0 ] || fail "run $run: groups not reset"
  [ "$(sql "select string_agg(u.first_name || u.roles::text || c.name || u.onboarding_complete, ';' order by u.id)
              from public.users u join public.churches c on c.id = u.church_id where u.id in $TEAM")" \
    = "Kept{user,church_admin}St Aidan's Church (Demo)true;Team{user}St Aidan's Church (Demo)true" ] || fail "run $run: team logins not put back"
  if [ -n "$(sql "select to_regclass('public.church_admins')")" ]; then
    [ "$(sql "select count(*) from public.users u full join public.church_admins c on c.user_id = u.id
                where (coalesce('church_admin' = any (u.roles), false)) <> (c.user_id is not null)
                   or (c.user_id is not null and (c.church_id, c.service_id) is distinct from (u.church_id, u.service_id))")" = 0 ] \
      || fail "run $run: a church admin lost their admin access"
  fi
  [ "$(sql "select count(*) from auth.users where raw_app_meta_data->>'seed' is distinct from 'true'")" = 2 ] || fail "run $run: wrong accounts kept"
  [ "$(sql "select count(*) from pg_trigger where tgenabled = 'D' and not tgisinternal")" = 0 ] || fail "run $run: a trigger was left off"
done

# Any other database must be refused, and left alone.
set_url() { sql "select vault.update_secret(id, '$1') from vault.secrets where name = 'edge_functions_base_url'" >/dev/null; }
mess_up
local_url="$(sql "select decrypted_secret from vault.decrypted_secrets where name = 'edge_functions_base_url'")"
set_url 'https://another-project.supabase.co/functions/v1'
trap 'set_url "$local_url"' EXIT
if out="$(psql "$DB_URL" -X -f "$RESET" 2>&1)"; then fail "ran against another project"; fi
grep -q 'not the dev database' <<<"$out" || fail "stopped for the wrong reason: $out"
[ "$(sql "select count(*) from public.churches where name = 'Made while testing'")" = 1 ] || fail "a refused run changed data"
set_url "$local_url"
psql "$DB_URL" -X -f "$RESET" >/dev/null

echo "reset-dev-data: all checks passed"
