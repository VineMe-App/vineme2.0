-- The apps embed `churches` and `services` in `users` and `groups` without naming the
-- foreign key. PostgREST rejects that (PGRST201) when there is a second route between the
-- two tables, and it counts a table as a many-to-many route when its primary key contains
-- foreign keys to both. Live app versions depend on these requests, so no new table may
-- add such a route.
--
-- Runs via `supabase test db` (pgTAP).

begin;

select plan(4);

select is_empty(
  $$
    select j.relname, a.confrelid::regclass, b.confrelid::regclass
    from pg_index pk
    join pg_class j on j.oid = pk.indrelid
    join pg_constraint a on a.conrelid = j.oid and a.contype = 'f' and a.conkey <@ pk.indkey::int2[]
    join pg_constraint b on b.conrelid = j.oid and b.contype = 'f' and b.conkey <@ pk.indkey::int2[]
    where pk.indisprimary
      and j.relnamespace = 'public'::regnamespace
      and a.confrelid in ('public.users'::regclass, 'public.groups'::regclass)
      and b.confrelid in ('public.churches'::regclass, 'public.services'::regclass)
  $$,
  'no table is a many-to-many route from users or groups to churches or services'
);

select is_empty(
  $$
    select conrelid::regclass, confrelid::regclass, count(*)
    from pg_constraint
    where contype = 'f'
      and conrelid in ('public.users'::regclass, 'public.groups'::regclass)
      and confrelid in ('public.churches'::regclass, 'public.services'::regclass)
    group by 1, 2
    having count(*) > 1
  $$,
  'users and groups each have one foreign key to churches and one to services'
);

select col_is_pk('public', 'church_admins', 'id', 'church_admins has its own id as the primary key');

select col_is_unique(
  'public', 'church_admins', array['user_id', 'church_id'],
  'a user has at most one church_admins row per church'
);

select * from finish();

rollback;
