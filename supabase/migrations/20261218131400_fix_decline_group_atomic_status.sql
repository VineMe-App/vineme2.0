-- Fix decline_group_atomic: it set groups.status = 'declined', which
-- groups_status_check rejects (allowed: pending, approved, denied, closed), so
-- every decline failed and the group stayed pending. The app and shared types
-- already use 'denied'. Only the status value changes; all checks are kept.
-- Issue #542.

CREATE OR REPLACE FUNCTION "public"."decline_group_atomic"("p_group_id" "uuid", "p_admin_id" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_caller_id uuid;
  v_caller_roles text[];
  v_caller_church_id uuid;
  v_group_status text;
  v_group_church_id uuid;
  v_created_by uuid;
  v_leader_membership_id uuid;
  v_result jsonb;
BEGIN
  -- Ensure caller is authenticated
  v_caller_id := auth.uid();
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;

  -- Verify the caller ID matches the admin ID (prevent impersonation)
  IF v_caller_id != p_admin_id THEN
    RAISE EXCEPTION 'Caller ID does not match admin ID' USING ERRCODE = '42501';
  END IF;

  -- Get caller's roles and church_id to verify permissions
  SELECT roles, church_id
  INTO v_caller_roles, v_caller_church_id
  FROM users
  WHERE id = v_caller_id;

  IF v_caller_roles IS NULL THEN
    RAISE EXCEPTION 'User not found' USING ERRCODE = 'P0001';
  END IF;

  -- Check if caller has church_admin or superadmin role
  IF NOT (
    'church_admin' = ANY(v_caller_roles) OR
    'superadmin' = ANY(v_caller_roles)
  ) THEN
    RAISE EXCEPTION 'Church admin role required for this action' USING ERRCODE = '42501';
  END IF;

  -- Verify the group exists and is pending
  SELECT status, created_by, church_id
  INTO v_group_status, v_created_by, v_group_church_id
  FROM groups
  WHERE id = p_group_id;

  IF v_group_status IS NULL THEN
    RAISE EXCEPTION 'Group not found';
  END IF;

  IF v_group_status != 'pending' THEN
    RAISE EXCEPTION 'Group is not pending approval';
  END IF;

  -- Verify caller can access this church's data
  -- Superadmins can access any church, church admins can only access their own church
  IF NOT (
    'superadmin' = ANY(v_caller_roles) OR
    (v_caller_church_id IS NOT NULL AND v_caller_church_id = v_group_church_id)
  ) THEN
    RAISE EXCEPTION 'Access denied to church data' USING ERRCODE = '42501';
  END IF;

  -- Deactivate or remove the creator's leader membership
  IF v_created_by IS NOT NULL THEN
    -- Find the leader membership
    SELECT id
    INTO v_leader_membership_id
    FROM group_memberships
    WHERE group_id = p_group_id
      AND user_id = v_created_by
      AND role = 'leader'
    LIMIT 1;

    -- If membership exists, delete it (cleaner than deactivating)
    -- This removes the stale membership entirely
    IF v_leader_membership_id IS NOT NULL THEN
      DELETE FROM group_memberships
      WHERE id = v_leader_membership_id;
    END IF;
  END IF;

  -- Update group status to denied (only after membership is cleaned up)
  UPDATE groups
  SET status = 'denied',
      updated_at = NOW()
  WHERE id = p_group_id;

  -- Return success result
  v_result := jsonb_build_object(
    'success', true,
    'group_id', p_group_id,
    'membership_removed', v_leader_membership_id IS NOT NULL
  );

  RETURN v_result;
EXCEPTION
  WHEN OTHERS THEN
    -- Rollback is automatic in PostgreSQL transactions
    -- Return error details
    RAISE EXCEPTION 'Failed to decline group: %', SQLERRM;
END;
$$;


ALTER FUNCTION "public"."decline_group_atomic"("p_group_id" "uuid", "p_admin_id" "uuid") OWNER TO "postgres";
