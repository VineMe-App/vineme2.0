-- The mobile app puts someone who requests a church that isn't on VineMe yet into this
-- placeholder church and service until the team sets theirs up. The IDs are fixed in
-- apps/mobile/src/components/onboarding/ChurchStep.tsx and OnboardingFlow.tsx.
-- visible = false keeps it out of the church list. Existing rows are left as they are.

insert into public.churches (id, name, location, visible)
values ('c7796e35-ebf2-460a-a2a3-9e1c053b4561', 'Requested church', '{}'::jsonb, false)
on conflict (id) do nothing;

insert into public.services (id, church_id, name, day_of_week, start_time, location)
select '49189600-7dd7-42bf-af05-4f12f2458493', c.id, 'Requested service', 'Sunday', '10:00', '{}'::jsonb
from public.churches c
where c.id = 'c7796e35-ebf2-460a-a2a3-9e1c053b4561'
on conflict (id) do nothing;
