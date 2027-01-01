-- Keep a person's church and service fixed once they've finished onboarding.
--
-- Decided in #544: people choose their church and service while onboarding, and
-- after that only the VineMe team can move them. Both columns feed the church
-- and service scoping in RLS, so they belong with the other columns that
-- clients can't change (roles, churchsuite_id).
--
-- What changes, for direct anon/authenticated UPDATEs on public.users:
--   * church_id and service_id only change on your own row, before onboarding is
--     complete, and never for a church admin or superadmin. Someone who was
--     referred already has a church and service, but can still pick another one
--     while they onboard.
--   * onboarding_complete can't go back to false.
--
-- INSERT is unchanged: a new profile can still set its church and service. The
-- service role, postgres and SECURITY DEFINER functions still pass through.
--
-- Tested by supabase/tests/lock_church_and_service.test.sql.

begin;

create or replace function public.guard_users_protected_columns()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  existing_roles text[];
begin
  -- Only direct client requests are restricted. Service role, postgres and
  -- security definer functions (current_user = owner) pass through.
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    -- An upsert of an existing row fires this before the conflict check, so
    -- allow the roles the row already has.
    select u.roles into existing_roles from public.users u where u.id = new.id;
    if new.roles is distinct from coalesce(existing_roles, array['user']::text[]) then
      raise exception 'roles cannot be set from the client' using errcode = '42501';
    end if;
    if new.churchsuite_id is not null and existing_roles is null then
      raise exception 'churchsuite_id cannot be set from the client' using errcode = '42501';
    end if;
    return new;
  end if;

  -- UPDATE
  if new.roles is distinct from old.roles then
    raise exception 'roles cannot be changed from the client' using errcode = '42501';
  end if;
  if new.churchsuite_id is distinct from old.churchsuite_id then
    raise exception 'churchsuite_id cannot be changed from the client' using errcode = '42501';
  end if;
  if old.onboarding_complete and not new.onboarding_complete then
    raise exception 'onboarding_complete cannot be undone from the client' using errcode = '42501';
  end if;
  if (new.church_id is distinct from old.church_id
      or new.service_id is distinct from old.service_id)
    and (
      old.id is distinct from auth.uid()
      or old.onboarding_complete
      or old.roles && array['church_admin', 'superadmin']::text[]
    )
  then
    raise exception 'church and service cannot be changed from the client after onboarding'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

alter function public.guard_users_protected_columns() owner to postgres;
revoke all on function public.guard_users_protected_columns() from public, anon, authenticated;

commit;
