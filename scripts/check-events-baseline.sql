-- Read-only preflight for the isolated Events deployment.
do $$
begin
  if (select count(*) from supabase_migrations.schema_migrations
      where version <= '20261222202918') < 53
     or not exists (select 1 from supabase_migrations.schema_migrations
                    where version = '20261122120200')
     or to_regclass('public.user_safeguarding') is null
     or to_regclass('public.church_event_listings') is null
     or to_regclass('event_booking.admissions') is null then
    raise exception 'Events bootstrap is incomplete. Check the migration history before deploying.';
  end if;
end $$;
