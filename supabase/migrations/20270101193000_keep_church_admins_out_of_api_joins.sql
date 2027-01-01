-- Give public.church_admins its own id as the primary key.
--
-- PostgREST treats a table whose primary key contains the foreign keys to two other
-- tables as a many-to-many join between them. With primary key (user_id, church_id),
-- church_admins became a second route from users to churches, next to
-- users.church_id. Every API request that embeds `churches` in `users` without naming
-- the foreign key then failed with PGRST201 ("more than one relationship was found").
-- App versions already in the stores send that request to load the signed-in profile,
-- so this is fixed here, not only in the app.
--
-- A user still has at most one row per church: the old key becomes a unique constraint,
-- so `on conflict (user_id, church_id)` keeps working.

begin;

alter table public.church_admins
  drop constraint church_admins_pkey,
  add column id uuid not null default gen_random_uuid(),
  add constraint church_admins_pkey primary key (id),
  add constraint church_admins_user_id_church_id_key unique (user_id, church_id);

comment on column public.church_admins.id is
  'Primary key. Keep it separate from (user_id, church_id), or PostgREST sees a second users-churches relationship and the app''s profile request fails.';

-- Make the API pick up the change straight away.
notify pgrst, 'reload schema';

commit;
