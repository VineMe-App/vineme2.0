-- Capture schema objects that exist in production but were never recorded in a
-- migration (they were created in the dashboard). Without this, `supabase db reset`,
-- a fresh dev project or a preview branch builds a database that is missing them.
--
-- Everything here is idempotent: on production it changes nothing.
--
-- Found by comparing production's catalog with a local `db reset` on 2026-12-07.
-- Deliberately left out: public.update_churchsuite_contact_links_updated_at() (no
-- trigger uses it) and production's push_notifications trigger (replaced by
-- 20261010120000_schedule_group_leader_reminder_notifications.sql).

-- 1. new_church_requests: requester_role and source are written by
-- apps/web/app/api/contact/route.ts; created exists in production with no default.
ALTER TABLE public.new_church_requests ADD COLUMN IF NOT EXISTS requester_role text;
ALTER TABLE public.new_church_requests ADD COLUMN IF NOT EXISTS source text;
ALTER TABLE public.new_church_requests ADD COLUMN IF NOT EXISTS created boolean;
ALTER TABLE public.new_church_requests ALTER COLUMN contact_name DROP NOT NULL;

-- 2. Storage buckets (all public in production)
INSERT INTO storage.buckets (id, name, public) VALUES
  ('profile-images', 'profile-images', true),
  ('group-images', 'group-images', true),
  ('event-images', 'event-images', true),
  ('placeholder-images', 'placeholder-images', true),
  ('.well-known', '.well-known', true)
ON CONFLICT (id) DO NOTHING;

-- 3. Storage policies, copied from production as they stand. Some overlap (older
-- "Group leaders can ..." policies alongside the newer "Group leaders and church
-- admins manage group-images ..." ones); tidying them is a separate change.
DO $do$
DECLARE
  p record;
BEGIN
  FOR p IN
    SELECT * FROM (VALUES
      ('Anyone can view event images', 'SELECT',
        $q$bucket_id = 'event-images'$q$, NULL),
      ('Anyone can view group images', 'SELECT',
        $q$bucket_id = 'group-images'$q$, NULL),
      ('Anyone can view profile images', 'SELECT',
        $q$bucket_id = 'profile-images'$q$, NULL),
      ('Public read access to group-images', 'SELECT',
        $q$bucket_id = 'group-images'$q$, NULL),
      ('Event hosts can upload event images', 'INSERT', NULL,
        $q$bucket_id = 'event-images' AND EXISTS (SELECT 1 FROM public.events e WHERE e.host_id = auth.uid() AND e.id::text = (storage.foldername(objects.name))[1])$q$),
      ('Event hosts can update event images', 'UPDATE',
        $q$bucket_id = 'event-images' AND EXISTS (SELECT 1 FROM public.events e WHERE e.host_id = auth.uid() AND e.id::text = (storage.foldername(objects.name))[1])$q$, NULL),
      ('Event hosts can delete event images', 'DELETE',
        $q$bucket_id = 'event-images' AND EXISTS (SELECT 1 FROM public.events e WHERE e.host_id = auth.uid() AND e.id::text = (storage.foldername(objects.name))[1])$q$, NULL),
      ('Group leaders can upload group images', 'INSERT', NULL,
        $q$bucket_id = 'group-images' AND EXISTS (SELECT 1 FROM public.group_memberships gm WHERE gm.user_id = auth.uid() AND gm.role = 'leader' AND gm.group_id::text = (storage.foldername(objects.name))[1])$q$),
      ('Group leaders can update group images', 'UPDATE',
        $q$bucket_id = 'group-images' AND EXISTS (SELECT 1 FROM public.group_memberships gm WHERE gm.user_id = auth.uid() AND gm.role = 'leader' AND gm.group_id::text = (storage.foldername(objects.name))[1])$q$, NULL),
      ('Group leaders can delete group images', 'DELETE',
        $q$bucket_id = 'group-images' AND EXISTS (SELECT 1 FROM public.group_memberships gm WHERE gm.user_id = auth.uid() AND gm.role = 'leader' AND gm.group_id::text = (storage.foldername(objects.name))[1])$q$, NULL),
      ('Users can upload their own profile image', 'INSERT', NULL,
        $q$bucket_id = 'profile-images' AND auth.uid()::text = (storage.foldername(name))[1]$q$),
      ('Users can update their own profile image', 'UPDATE',
        $q$bucket_id = 'profile-images' AND auth.uid()::text = (storage.foldername(name))[1]$q$, NULL),
      ('Users can delete their own profile image', 'DELETE',
        $q$bucket_id = 'profile-images' AND auth.uid()::text = (storage.foldername(name))[1]$q$, NULL)
    ) AS v(name, cmd, qual, chk)
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = p.name
    ) THEN
      EXECUTE format(
        'CREATE POLICY %I ON storage.objects FOR %s%s%s',
        p.name, p.cmd,
        CASE WHEN p.qual IS NOT NULL THEN ' USING (' || p.qual || ')' ELSE '' END,
        CASE WHEN p.chk IS NOT NULL THEN ' WITH CHECK (' || p.chk || ')' ELSE '' END
      );
    END IF;
  END LOOP;
END
$do$;

-- The three "manage group-images" policies share one condition: a leader/admin of the
-- group (or a church admin of its church) under groups/<group_id>/, or the uploader
-- under pending/<user_id>/.
DO $do$
DECLARE
  cond text := $q$bucket_id = 'group-images' AND (
    (split_part(name, '/', 1) = 'groups' AND EXISTS (
      SELECT 1 FROM public.groups g
      WHERE g.id::text = split_part(objects.name, '/', 2)
        AND (
          EXISTS (SELECT 1 FROM public.group_memberships gm
                  WHERE gm.group_id = g.id AND gm.user_id = auth.uid()
                    AND gm.status = 'active' AND gm.role = ANY (ARRAY['leader', 'admin']))
          OR EXISTS (SELECT 1 FROM public.users u
                     WHERE u.id = auth.uid() AND u.church_id = g.church_id
                       AND u.roles @> ARRAY['church_admin'])
        )))
    OR (split_part(name, '/', 1) = 'pending' AND split_part(name, '/', 2) = auth.uid()::text)
  )$q$;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects'
                 AND policyname = 'Group leaders and church admins manage group-images (insert)') THEN
    EXECUTE format('CREATE POLICY %I ON storage.objects FOR INSERT WITH CHECK (%s)',
      'Group leaders and church admins manage group-images (insert)', cond);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects'
                 AND policyname = 'Group leaders and church admins manage group-images (update)') THEN
    EXECUTE format('CREATE POLICY %I ON storage.objects FOR UPDATE USING (%s) WITH CHECK (%s)',
      'Group leaders and church admins manage group-images (update)', cond, cond);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects'
                 AND policyname = 'Group leaders and church admins manage group-images (delete)') THEN
    EXECUTE format('CREATE POLICY %I ON storage.objects FOR DELETE USING (%s)',
      'Group leaders and church admins manage group-images (delete)', cond);
  END IF;
END
$do$;
