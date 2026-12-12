-- Guard protected columns (status, created_by) on public.groups during UPDATE.
--
-- Group creators are immediately inserted as active leaders by
-- trg_groups_creator_leader (fn_add_creator_as_pending_leader). Because the
-- "Group leaders can update their groups" RLS policy only checks
-- is_group_leader(id, auth.uid()), a member who creates a pending group could
-- otherwise self-approve it by updating status directly.
--
-- This BEFORE UPDATE trigger blocks direct anon/authenticated client changes
-- to status or created_by unless the caller is a church admin for old.id or a
-- superadmin. Privileged callers (postgres, service_role, and SECURITY DEFINER
-- functions such as approve_group_atomic / decline_group_atomic) pass through.

begin;

create or replace function public.guard_groups_protected_columns()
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

  if new.status is distinct from old.status then
    if not (
      public.is_church_admin_for_group(old.id, auth.uid())
      or public.fn_current_user_has_role('superadmin')
    ) then
      raise exception 'group status cannot be changed from the client'
        using errcode = '42501';
    end if;
  end if;

  if new.created_by is distinct from old.created_by then
    if not (
      public.is_church_admin_for_group(old.id, auth.uid())
      or public.fn_current_user_has_role('superadmin')
    ) then
      raise exception 'group created_by cannot be changed from the client'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

alter function public.guard_groups_protected_columns() owner to postgres;
revoke all on function public.guard_groups_protected_columns() from public, anon, authenticated;

drop trigger if exists trg_groups_guard_protected_columns on public.groups;
create trigger trg_groups_guard_protected_columns
  before update on public.groups
  for each row execute function public.guard_groups_protected_columns();

commit;

notify pgrst, 'reload schema';
