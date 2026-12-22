-- Keep booking data outside the exposed API schemas. No changes to the
-- legacy events, tickets, profiles, grants or client-facing relationships.
create schema event_booking;
revoke all on schema event_booking from public, anon, authenticated;

create table event_booking.orders (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.church_event_listings(id) on delete cascade,
  buyer_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (listing_id, buyer_id)
);
create index orders_by_buyer on event_booking.orders (buyer_id);

create table event_booking.admissions (
  code uuid primary key default gen_random_uuid(),
  order_id uuid not null references event_booking.orders(id) on delete cascade,
  position smallint not null check (position between 1 and 4),
  unique (order_id, position)
);

-- Deliberately no client policies. Only the narrow functions below have access.
alter table event_booking.orders enable row level security;
alter table event_booking.admissions enable row level security;
revoke all on all tables in schema event_booking from public, anon, authenticated;

create function event_booking.issued(p_listing_id uuid)
returns integer language sql stable set search_path = '' as $$
  select count(*)::integer
  from event_booking.orders o join event_booking.admissions a on a.order_id = o.id
  where o.listing_id = p_listing_id;
$$;

-- Account ID is a session consistency check, never a source of authority.
create function public.my_church_event_calendar(p_account_id uuid)
returns table (
  listing_id uuid, title text, venue text, starts_at timestamptz,
  host_name text, audience text, remaining integer, ticket_codes uuid[]
)
language sql stable security definer set search_path = '' as $$
  select l.id, l.title, l.venue, l.starts_at, c.name, l.audience,
    l.capacity - event_booking.issued(l.id),
    array(select a.code from event_booking.admissions a
          where a.order_id = mine.id order by a.position)
  from public.church_event_listings l
  join public.churches c on c.id = l.church_id
  left join event_booking.orders mine
    on mine.listing_id = l.id and mine.buyer_id = (select auth.uid())
  where (select auth.uid()) = p_account_id and l.is_published
    and (l.church_id = (select public.current_user_church_id())
         or (l.audience = 'public' and mine.id is not null))
    and (l.starts_at > now() or (mine.id is not null and l.starts_at > now() - interval '1 day'))
  order by l.starts_at, l.id;
$$;

create function public.reserve_free_church_event(
  p_account_id uuid, p_listing_id uuid, p_quantity integer
) returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare
  buyer uuid := auth.uid();
  listing public.church_event_listings%rowtype;
  booking_id uuid;
  codes uuid[];
begin
  if buyer is null or p_account_id is distinct from buyer then
    raise exception 'Account changed' using errcode = '42501';
  end if;
  if p_quantity is null or p_quantity not between 1 and 4 then
    raise exception 'Invalid ticket quantity' using errcode = '22023';
  end if;

  -- Serialise purchases and host edits on one row. Count admissions in a
  -- separate statement after acquiring the lock so we see committed sales.
  select * into listing from public.church_event_listings l
    where l.id = p_listing_id and l.is_published
      and (l.audience = 'public' or l.church_id = public.current_user_church_id())
    for update;
  if not found or listing.starts_at <= clock_timestamp() then
    raise exception 'Event unavailable' using errcode = 'P0002';
  end if;

  select array_agg(a.code order by a.position) into codes
    from event_booking.orders o join event_booking.admissions a on a.order_id = o.id
    where o.listing_id = p_listing_id and o.buyer_id = buyer;
  if codes is not null then
    if cardinality(codes) <> p_quantity then
      raise exception 'Already booked' using errcode = '23505';
    end if;
    return codes;
  end if;
  if event_booking.issued(p_listing_id) + p_quantity > listing.capacity then
    raise exception 'Insufficient places' using errcode = 'P0001';
  end if;

  insert into event_booking.orders (listing_id, buyer_id)
    values (p_listing_id, buyer) returning id into booking_id;
  with issued as (
    insert into event_booking.admissions (order_id, position)
      select booking_id, n from generate_series(1, p_quantity) n
      returning code, position
  ) select array_agg(code order by position) into codes from issued;
  return codes;
end;
$$;

-- The existing dashboard can withdraw and republish a listing. Never
-- silently oversell or change which audience can retrieve issued tickets.
create function event_booking.guard_booked_listing() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  issued integer := event_booking.issued(old.id);
begin
  if new.capacity < issued or (issued > 0 and new.audience <> old.audience) then
    raise exception 'Existing reservations conflict with this change' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger guard_booked_listing before update of capacity, audience
  on public.church_event_listings for each row execute function event_booking.guard_booked_listing();

revoke all on all functions in schema event_booking from public, anon, authenticated;
revoke all on function public.my_church_event_calendar(uuid) from public, anon, authenticated;
revoke all on function public.reserve_free_church_event(uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.my_church_event_calendar(uuid) to authenticated;
grant execute on function public.reserve_free_church_event(uuid, uuid, integer) to authenticated;
