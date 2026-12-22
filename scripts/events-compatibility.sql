-- Compare local databases before and after the Events migrations. No row data.
-- Run as the same role and PostgreSQL version in both, with psql -XqAt.
begin read only;
set local search_path = pg_catalog;

-- Ignore only the new Events relations. The legacy events and tickets
-- relations and their permissions must continue to match the release schema.
select c.relname, c.relkind, c.relrowsecurity, c.relforcerowsecurity, c.relacl,
       c.reloptions, case when c.relkind = 'v' then pg_get_viewdef(c.oid) end
from pg_class c
where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','p','v')
  and c.relname not in ('church_event_listings','event_publisher_churches')
order by 1;

select table_name, ordinal_position, column_name, data_type, udt_name,
       is_nullable, column_default, generation_expression
from information_schema.columns
where table_schema = 'public'
  and table_name not in ('church_event_listings','event_publisher_churches')
order by 1,2;

select tablename, policyname, permissive, roles, cmd, qual, with_check
from pg_policies
where schemaname = 'public'
  and tablename not in ('church_event_listings','event_publisher_churches')
order by 1,2;

select table_name, column_name, grantee, privilege_type, is_grantable
from information_schema.column_privileges
where table_schema = 'public'
  and table_name not in ('church_event_listings','event_publisher_churches')
order by 1,2,3,4,5;

select c.relname, k.conname, pg_get_constraintdef(k.oid)
from pg_constraint k join pg_class c on c.oid = k.conrelid
where c.relnamespace = 'public'::regnamespace
  and c.relname not in ('church_event_listings','event_publisher_churches')
order by 1,2;

-- The publishing migration adds one role-sync trigger on profiles.
select c.relname, t.tgname, t.tgenabled, pg_get_triggerdef(t.oid)
from pg_trigger t join pg_class c on c.oid = t.tgrelid
where c.relnamespace = 'public'::regnamespace and not t.tgisinternal
  and c.relname not in ('church_event_listings','event_publisher_churches')
  and not (c.relname = 'users' and t.tgname = 'sync_event_publisher_church')
order by 1,2;

select proname, pg_get_function_arguments(oid), pg_get_function_result(oid),
       proacl, prosecdef
from pg_proc
where pronamespace = 'public'::regnamespace
  and proname not in ('get_event_invitation','sync_event_publisher_church',
                      'guard_event_publication','my_church_event_calendar',
                      'reserve_free_church_event')
order by 1,2;
rollback;
