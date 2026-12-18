-- Drop unused legacy group-approval RPCs and scope the INSERT RLS policy on
-- public.churchsuite_connections to the calling church admin's own church.
--
-- 1. public.approve_group(uuid) and public.deny_group(uuid) are SECURITY DEFINER
--    functions that only check fn_current_user_has_role('church_admin') without
--    verifying groups.church_id against current_user_church_id(). Neither RPC is
--    called by web, mobile, or Edge Functions; all callers use
--    public.approve_group_atomic(uuid, uuid) and
--    public.decline_group_atomic(uuid, uuid), which enforce caller identity,
--    pending status, and church ownership (or superadmin).
-- 2. The INSERT policy "Church admins can create new churchsuite connections" on
--    public.churchsuite_connections omitted admin.church_id = churchsuite_connections.church_id,
--    allowing any church_admin to insert a connection row for another church.

-- allow-breaking-migration: Drop unused legacy approve_group(uuid) and deny_group(uuid) RPCs lacking tenant checks; all clients use approve_group_atomic and decline_group_atomic
DROP FUNCTION IF EXISTS public.approve_group(uuid);

-- allow-breaking-migration: Drop unused legacy approve_group(uuid) and deny_group(uuid) RPCs lacking tenant checks; all clients use approve_group_atomic and decline_group_atomic
DROP FUNCTION IF EXISTS public.deny_group(uuid);

DROP POLICY IF EXISTS "Church admins can create new churchsuite connections"
  ON public.churchsuite_connections;

CREATE POLICY "Church admins can create new churchsuite connections"
  ON public.churchsuite_connections
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.users admin
      WHERE admin.id = auth.uid()
        AND admin.roles @> ARRAY['church_admin'::text]
        AND admin.church_id = churchsuite_connections.church_id
    )
  );
