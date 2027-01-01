-- Enforce host ownership on public.events write policies and guard immutable
-- columns against direct client updates.
--
-- 1. events INSERT: require authenticated callers with auth.uid() is not null
--    and host_id = auth.uid() so users cannot impersonate another host or
--    trigger cross-church profile visibility via public.can_view_user.
-- 2. events UPDATE: restrict to authenticated hosts with host_id = auth.uid()
--    in both USING and WITH CHECK.
-- 3. events BEFORE UPDATE trigger: reject client attempts (anon, authenticated)
--    to change id, host_id, or created_at with SQLSTATE 42501, while allowing
--    service_role, postgres, and SECURITY DEFINER routines to pass through.
--
-- allow-breaking-migration: Tighten events RLS write policies to enforce host_id = auth.uid() ownership while preserving all mobile EventService read flows

begin;

-- ---------------------------------------------------------------------------
-- 1. events: replace permissive INSERT and UPDATE policies
-- ---------------------------------------------------------------------------
drop policy if exists "Users can create events" on public.events;
create policy "Users can create events" on public.events
  for insert to authenticated
  with check (
    auth.uid() is not null
    and host_id = auth.uid()
  );

drop policy if exists "Hosts can update their events" on public.events;
create policy "Hosts can update their events" on public.events
  for update to authenticated
  using (host_id = auth.uid())
  with check (host_id = auth.uid());

-- ---------------------------------------------------------------------------
-- 2. events: BEFORE UPDATE immutability trigger
-- ---------------------------------------------------------------------------
create or replace function public.guard_events_immutable_columns()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  -- Only direct client requests are restricted. Service role, postgres, and
  -- SECURITY DEFINER functions (current_user = owner) pass through.
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;

  if new.id is distinct from old.id then
    raise exception 'id cannot be changed on events' using errcode = '42501';
  end if;
  if new.host_id is distinct from old.host_id then
    raise exception 'host_id cannot be changed on events' using errcode = '42501';
  end if;
  if new.created_at is distinct from old.created_at then
    raise exception 'created_at cannot be changed on events' using errcode = '42501';
  end if;

  return new;
end;
$$;

alter function public.guard_events_immutable_columns() owner to postgres;
revoke all on function public.guard_events_immutable_columns() from public, anon, authenticated;

drop trigger if exists trg_events_guard_immutable_columns on public.events;
create trigger trg_events_guard_immutable_columns
  before update on public.events
  for each row execute function public.guard_events_immutable_columns();

commit;

notify pgrst, 'reload schema';
