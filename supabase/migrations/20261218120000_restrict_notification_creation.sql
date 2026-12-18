-- Restrict notification creation to authorized server-side flows.
--
-- Previously, both the `insert_notifications_any_authenticated` RLS policy
-- (WITH CHECK (true)) and the `SECURITY DEFINER` RPC `public.app_create_notification`
-- allowed any signed-in user to insert notifications with arbitrary content and
-- `action_url` for any `user_id` across all churches.
--
-- This migration:
--   1. Drops `insert_notifications_any_authenticated` and revokes direct INSERT
--      on `public.notifications` from `anon` and `authenticated`.
--   2. Revokes EXECUTE on `public.app_create_notification` from `PUBLIC`, `anon`,
--      and `authenticated` (retaining `service_role`) and pins its `search_path`.
--   3. Moves cross-user notification creation into `SECURITY DEFINER` PostgreSQL
--      triggers on `friendships`, `groups`, `users`, and `group_memberships`,
--      preserving per-recipient `user_notification_settings` preferences and
--      strictly scoping church-admin notifications by `church_id` and `service_id`.

begin;

-- allow-breaking-migration: Revoking direct client INSERT on public.notifications to close cross-tenant notification spoofing; server-side triggers now create domain notifications.
drop policy if exists "insert_notifications_any_authenticated" on public.notifications;

revoke insert on table public.notifications from anon, authenticated;

-- Lock down app_create_notification to service_role only and pin search_path.
revoke all on function public.app_create_notification(
  uuid, text, text, text, jsonb, text, timestamp with time zone
) from public, anon, authenticated;

grant execute on function public.app_create_notification(
  uuid, text, text, text, jsonb, text, timestamp with time zone
) to service_role;

alter function public.app_create_notification(
  uuid, text, text, text, jsonb, text, timestamp with time zone
) set search_path = public, pg_temp;

-- ---------------------------------------------------------------------------
-- Internal helpers (not callable directly by client roles)
-- ---------------------------------------------------------------------------

create or replace function public.fn_user_display_name(
  p_user_id uuid,
  p_fallback text default 'A member'
)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_name text;
begin
  if p_user_id is null then
    return p_fallback;
  end if;

  select nullif(btrim(u.name), '')
    into v_name
  from public.users u
  where u.id = p_user_id;

  return coalesce(v_name, p_fallback);
end;
$$;

alter function public.fn_user_display_name(uuid, text) owner to postgres;
revoke all on function public.fn_user_display_name(uuid, text) from public, anon, authenticated;

create or replace function public.fn_create_notification_for_user(
  p_user_id uuid,
  p_type text,
  p_title text,
  p_body text,
  p_data jsonb default '{}'::jsonb,
  p_action_url text default null,
  p_setting_key text default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_enabled boolean;
begin
  if p_user_id is null then
    return;
  end if;

  if p_setting_key is not null then
    select case p_setting_key
      when 'friend_requests' then coalesce(s.friend_requests, true)
      when 'friend_request_accepted' then coalesce(s.friend_request_accepted, true)
      when 'group_requests' then coalesce(s.group_requests, true)
      when 'group_request_responses' then coalesce(s.group_request_responses, true)
      when 'join_requests' then coalesce(s.join_requests, true)
      when 'join_request_responses' then coalesce(s.join_request_responses, true)
      when 'referral_updates' then coalesce(s.referral_updates, true)
      else true
    end
      into v_enabled
    from public.user_notification_settings s
    where s.user_id = p_user_id;

    if found and not v_enabled then
      return;
    end if;
  end if;

  insert into public.notifications (
    user_id,
    type,
    title,
    body,
    data,
    action_url,
    read,
    created_at,
    updated_at
  ) values (
    p_user_id,
    p_type,
    p_title,
    p_body,
    coalesce(p_data, '{}'::jsonb),
    p_action_url,
    false,
    now(),
    now()
  );
end;
$$;

alter function public.fn_create_notification_for_user(
  uuid, text, text, text, jsonb, text, text
) owner to postgres;
revoke all on function public.fn_create_notification_for_user(
  uuid, text, text, text, jsonb, text, text
) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 1. Friendships notifications
-- ---------------------------------------------------------------------------

create or replace function public.notify_on_friendship_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor_name text;
begin
  if tg_op = 'INSERT' and new.status = 'pending' then
    v_actor_name := public.fn_user_display_name(new.user_id, 'A friend');

    perform public.fn_create_notification_for_user(
      new.friend_id,
      'friend_request_received',
      'New Friend Request',
      format('%s wants to be your friend', v_actor_name),
      jsonb_build_object(
        'fromUserId', new.user_id,
        'fromUserName', v_actor_name
      ),
      format('/user/%s?fromNotification=1', new.user_id),
      'friend_requests'
    );
  elsif tg_op = 'UPDATE'
    and old.status is distinct from 'accepted'
    and new.status = 'accepted'
  then
    v_actor_name := public.fn_user_display_name(new.friend_id, 'A friend');

    perform public.fn_create_notification_for_user(
      new.user_id,
      'friend_request_accepted',
      'Friend Request Accepted',
      format('%s accepted your friend request', v_actor_name),
      jsonb_build_object(
        'acceptedByUserId', new.friend_id,
        'acceptedByUserName', v_actor_name
      ),
      format('/user/%s?fromNotification=1', new.friend_id),
      'friend_request_accepted'
    );
  end if;

  return new;
end;
$$;

alter function public.notify_on_friendship_change() owner to postgres;
revoke all on function public.notify_on_friendship_change() from public, anon, authenticated;

drop trigger if exists trg_notify_on_friendship_change on public.friendships;
create trigger trg_notify_on_friendship_change
  after insert or update of status on public.friendships
  for each row execute function public.notify_on_friendship_change();

-- ---------------------------------------------------------------------------
-- 2. Group request lifecycle notifications (submitted, approved, denied)
-- ---------------------------------------------------------------------------

create or replace function public.notify_on_group_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor_name text;
  v_admin record;
begin
  if tg_op = 'INSERT'
    and new.status = 'pending'
    and new.church_id is not null
    and new.service_id is not null
  then
    v_actor_name := public.fn_user_display_name(new.created_by, 'A member');

    for v_admin in
      select u.id
      from public.users u
      where u.church_id = new.church_id
        and u.service_id = new.service_id
        and 'church_admin' = any(u.roles)
    loop
      perform public.fn_create_notification_for_user(
        v_admin.id,
        'group_request_submitted',
        'New Group Request',
        format('%s has requested to create "%s"', v_actor_name, new.title),
        jsonb_build_object(
          'groupId', new.id,
          'groupTitle', new.title,
          'creatorId', new.created_by,
          'creatorName', v_actor_name,
          'churchId', new.church_id
        ),
        format('/admin/manage-groups?groupId=%s', new.id),
        'group_requests'
      );
    end loop;

  elsif tg_op = 'UPDATE'
    and old.status = 'pending'
    and new.status = 'approved'
    and new.created_by is not null
  then
    v_actor_name := public.fn_user_display_name(auth.uid(), 'A church admin');

    perform public.fn_create_notification_for_user(
      new.created_by,
      'group_request_approved',
      'Group Request Approved',
      format('Your group "%s" has been approved by %s', new.title, v_actor_name),
      jsonb_build_object(
        'groupId', new.id,
        'groupTitle', new.title,
        'approvedByName', v_actor_name
      ),
      format('/group/%s', new.id),
      'group_request_responses'
    );

  elsif tg_op = 'UPDATE'
    and old.status = 'pending'
    and new.status = 'denied'
    and new.created_by is not null
  then
    v_actor_name := public.fn_user_display_name(auth.uid(), 'A church admin');

    perform public.fn_create_notification_for_user(
      new.created_by,
      'group_request_denied',
      'Group Request Declined',
      format('Your group "%s" was declined by %s', new.title, v_actor_name),
      jsonb_build_object(
        'groupId', new.id,
        'groupTitle', new.title,
        'deniedByName', v_actor_name
      ),
      '/(tabs)',
      'group_request_responses'
    );
  end if;

  return new;
end;
$$;

alter function public.notify_on_group_change() owner to postgres;
revoke all on function public.notify_on_group_change() from public, anon, authenticated;

drop trigger if exists trg_notify_on_group_change on public.groups;
create trigger trg_notify_on_group_change
  after insert or update of status on public.groups
  for each row execute function public.notify_on_group_change();

-- ---------------------------------------------------------------------------
-- 3. Cannot-find-group reported notifications (to scoped church admins)
-- ---------------------------------------------------------------------------

create or replace function public.notify_on_user_cannot_find_group()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_name text;
  v_admin record;
begin
  if coalesce(old.cannot_find_group, false) = false
    and new.cannot_find_group = true
    and new.church_id is not null
    and new.service_id is not null
  then
    v_user_name := public.fn_user_display_name(new.id, 'A member');

    for v_admin in
      select u.id
      from public.users u
      where u.church_id = new.church_id
        and u.service_id = new.service_id
        and 'church_admin' = any(u.roles)
    loop
      perform public.fn_create_notification_for_user(
        v_admin.id,
        'cannot_find_group_reported',
        'No Group Fits',
        format('%s reported that no group fits them.', v_user_name),
        jsonb_build_object(
          'userId', new.id,
          'userName', v_user_name,
          'churchId', new.church_id,
          'serviceId', new.service_id
        ),
        format('/admin/manage-users?tab=needs_help&userId=%s', new.id),
        'group_requests'
      );
    end loop;
  end if;

  return new;
end;
$$;

alter function public.notify_on_user_cannot_find_group() owner to postgres;
revoke all on function public.notify_on_user_cannot_find_group() from public, anon, authenticated;

drop trigger if exists trg_notify_on_user_cannot_find_group on public.users;
create trigger trg_notify_on_user_cannot_find_group
  after update of cannot_find_group on public.users
  for each row execute function public.notify_on_user_cannot_find_group();

-- ---------------------------------------------------------------------------
-- 4. Group membership join request & referral-joined-group notifications
-- ---------------------------------------------------------------------------

create or replace function public.notify_on_group_membership_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_group_title text;
  v_requester_name text;
  v_actor_name text;
  v_leader record;
  v_referrer_id uuid;
begin
  -- Join request submitted (direct join request; referrals are notified by
  -- the create-referred-user Edge Function with type 'referral_received').
  if (tg_op = 'INSERT' or (tg_op = 'UPDATE' and old.status is distinct from 'pending'))
    and new.status = 'pending'
    and new.role = 'member'
    and new.referral_id is null
  then
    select g.title into v_group_title from public.groups g where g.id = new.group_id;
    v_group_title := coalesce(v_group_title, 'your group');
    v_requester_name := public.fn_user_display_name(new.user_id, 'A member');

    for v_leader in
      select gm.user_id
      from public.group_memberships gm
      where gm.group_id = new.group_id
        and gm.role = 'leader'
        and gm.status = 'active'
        and gm.user_id is distinct from new.user_id
    loop
      perform public.fn_create_notification_for_user(
        v_leader.user_id,
        'join_request_received',
        'New Join Request',
        format('%s wants to join "%s"', v_requester_name, v_group_title),
        jsonb_build_object(
          'groupId', new.group_id,
          'groupTitle', v_group_title,
          'requesterId', new.user_id,
          'requesterName', v_requester_name
        ),
        format('/group-management/%s?tab=requests', new.group_id),
        'join_requests'
      );
    end loop;

    return new;
  end if;

  -- Join request approved (pending -> active)
  if tg_op = 'UPDATE'
    and old.status = 'pending'
    and new.status = 'active'
    and new.role = 'member'
  then
    select g.title into v_group_title from public.groups g where g.id = new.group_id;
    v_group_title := coalesce(v_group_title, 'your group');
    v_requester_name := public.fn_user_display_name(new.user_id, 'A member');
    v_actor_name := public.fn_user_display_name(auth.uid(), 'A group leader');

    perform public.fn_create_notification_for_user(
      new.user_id,
      'join_request_approved',
      'Join Request Approved',
      format('%s approved your request to join "%s"', v_actor_name, v_group_title),
      jsonb_build_object(
        'groupId', new.group_id,
        'groupTitle', v_group_title,
        'approvedByName', v_actor_name
      ),
      format('/group/%s', new.group_id),
      'join_request_responses'
    );

    -- Notify referrer if this membership came from a referral
    if new.referral_id is not null then
      select r.referred_by_user_id
        into v_referrer_id
      from public.referrals r
      where r.id = new.referral_id;
    end if;

    if v_referrer_id is null then
      select r.referred_by_user_id
        into v_referrer_id
      from public.referrals r
      where r.referred_user_id = new.user_id
        and r.group_id = new.group_id
      order by r.created_at desc
      limit 1;
    end if;

    if v_referrer_id is not null and v_referrer_id is distinct from new.user_id then
      perform public.fn_create_notification_for_user(
        v_referrer_id,
        'referral_joined_group',
        'Referral Joined Group',
        format('%s joined "%s" through your referral!', v_requester_name, v_group_title),
        jsonb_build_object(
          'referredUserId', new.user_id,
          'referredUserName', v_requester_name,
          'groupId', new.group_id,
          'groupTitle', v_group_title,
          'approvedByName', v_actor_name
        ),
        format('/group/%s', new.group_id),
        'referral_updates'
      );
    end if;

    return new;
  end if;

  -- Join request declined via archive (pending -> archived)
  if tg_op = 'UPDATE'
    and old.status = 'pending'
    and new.status = 'archived'
    and new.role = 'member'
  then
    select g.title into v_group_title from public.groups g where g.id = new.group_id;
    v_group_title := coalesce(v_group_title, 'the group');
    v_actor_name := public.fn_user_display_name(auth.uid(), 'A group leader');

    perform public.fn_create_notification_for_user(
      new.user_id,
      'join_request_denied',
      'Join Request Declined',
      format('%s declined your request to join "%s"', v_actor_name, v_group_title),
      jsonb_build_object(
        'groupId', new.group_id,
        'groupTitle', v_group_title,
        'deniedByName', v_actor_name
      ),
      format('/group/%s', new.group_id),
      'join_request_responses'
    );

    return new;
  end if;

  -- Join request declined via delete (by someone other than the requester)
  if tg_op = 'DELETE'
    and old.status = 'pending'
    and old.role = 'member'
    and auth.uid() is distinct from old.user_id
  then
    select g.title into v_group_title from public.groups g where g.id = old.group_id;
    v_group_title := coalesce(v_group_title, 'the group');
    v_actor_name := public.fn_user_display_name(auth.uid(), 'A group leader');

    perform public.fn_create_notification_for_user(
      old.user_id,
      'join_request_denied',
      'Join Request Declined',
      format('%s declined your request to join "%s"', v_actor_name, v_group_title),
      jsonb_build_object(
        'groupId', old.group_id,
        'groupTitle', v_group_title,
        'deniedByName', v_actor_name
      ),
      format('/group/%s', old.group_id),
      'join_request_responses'
    );

    return old;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

alter function public.notify_on_group_membership_change() owner to postgres;
revoke all on function public.notify_on_group_membership_change() from public, anon, authenticated;

drop trigger if exists trg_notify_on_group_membership_change on public.group_memberships;
create trigger trg_notify_on_group_membership_change
  after insert or update of status or delete on public.group_memberships
  for each row execute function public.notify_on_group_membership_change();

commit;

notify pgrst, 'reload schema';
