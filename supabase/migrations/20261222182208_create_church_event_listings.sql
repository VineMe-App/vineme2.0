-- Free listings are independent of legacy events, attendees and tickets.
create table public.church_event_listings (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120 and title ~ '[^[:space:]]'),
  starts_at timestamptz not null check (isfinite(starts_at)),
  venue text not null check (char_length(venue) between 1 and 240 and venue ~ '[^[:space:]]'),
  capacity integer not null check (capacity > 0),
  audience text not null default 'church' check (audience in ('church', 'public')),
  is_published boolean not null default false,
  revision integer not null default 1,
  last_published_at timestamptz,
  last_published_by uuid references auth.users(id) on delete set null
);
create index church_event_listings_by_church
  on public.church_event_listings (church_id, starts_at);

alter table public.church_event_listings enable row level security;
revoke all on public.church_event_listings from public, anon, authenticated;
grant select, insert (church_id, title, starts_at, venue, capacity, audience),
  update (title, starts_at, venue, capacity, audience, is_published) on public.church_event_listings to authenticated;

-- Column privileges force new rows to start as drafts and lock the host.
create policy church_admin_manages_own_listings
  on public.church_event_listings for all to authenticated
  using (
    (select public.current_user_has_role('church_admin'))
    and church_id = (select public.current_user_church_id())
  )
  with check (
    (select public.current_user_has_role('church_admin'))
    and church_id = (select public.current_user_church_id())
  );

-- Unpublish before changing details. A review refers to one revision, even
-- when two administrators have the same draft open in different browsers.
create function public.guard_event_publication() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if (old.is_published or new.is_published)
    and (old.title, old.starts_at, old.venue, old.capacity, old.audience)
      is distinct from (new.title, new.starts_at, new.venue, new.capacity, new.audience) then
    raise exception 'Save changes as a draft before publishing' using errcode = '23514';
  end if;
  if new.is_published and not old.is_published then
    new.last_published_at := now();
    new.last_published_by := auth.uid();
  end if;
  new.revision := old.revision + 1;
  return new;
end;
$$;
revoke all on function public.guard_event_publication() from public, anon, authenticated;
create trigger guard_event_publication before update on public.church_event_listings
  for each row execute function public.guard_event_publication();

-- Read a single published invitation without granting guests access to
-- draft rows, capacity, church directories or administrator profiles.
create function public.get_event_invitation(event_id uuid)
returns table (title text, starts_at timestamptz, venue text, audience text, host_name text)
language sql stable security definer
set search_path = ''
as $$
  select e.title, e.starts_at, e.venue, e.audience, c.name
  from public.church_event_listings e
  join public.churches c on c.id = e.church_id
  where e.id = event_id and e.is_published
    and (e.audience = 'public' or (
      e.audience = 'church' and auth.uid() is not null
      and e.church_id = public.current_user_church_id()
    ));
$$;
revoke all on function public.get_event_invitation(uuid) from public, anon, authenticated;
grant execute on function public.get_event_invitation(uuid) to anon, authenticated;
