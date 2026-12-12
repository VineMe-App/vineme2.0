-- Direct service-role-only lookup of an existing auth.users account by email (preferred)
-- or normalized phone number (auth.users.phone or raw_user_meta_data->>'phone') for the
-- create-referred-user Edge Function, replacing paginated auth.admin.listUsers scans.
-- Excludes soft-deleted accounts (deleted_at IS NOT NULL) to match GoTrue listUsers.

CREATE OR REPLACE FUNCTION public.find_auth_user_for_referral(
  p_email text,
  p_phone text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid;
  v_phone_digits text;
  v_normalized_phone text;
BEGIN
  -- 1. Match by email first and return immediately if found
  IF p_email IS NOT NULL AND p_email <> '' THEN
    SELECT u.id
    INTO v_user_id
    FROM auth.users u
    WHERE u.deleted_at IS NULL
      AND u.email = p_email
    LIMIT 1;

    IF v_user_id IS NOT NULL THEN
      RETURN v_user_id;
    END IF;
  END IF;

  -- 2. Fallback to normalized phone lookup matching normalizePhone in create-referred-user
  IF p_phone IS NOT NULL THEN
    v_phone_digits := regexp_replace(p_phone, '[^0-9]', '', 'g');

    IF v_phone_digits <> '' THEN
      v_normalized_phone := '+' || v_phone_digits;

      SELECT u.id
      INTO v_user_id
      FROM auth.users u
      WHERE u.deleted_at IS NULL
        AND (
          '+' || regexp_replace(coalesce(u.phone, ''), '[^0-9]', '', 'g') = v_normalized_phone
          OR '+' || regexp_replace(coalesce(u.raw_user_meta_data->>'phone', ''), '[^0-9]', '', 'g') = v_normalized_phone
        )
      LIMIT 1;

      IF v_user_id IS NOT NULL THEN
        RETURN v_user_id;
      END IF;
    END IF;
  END IF;

  RETURN NULL;
END;
$$;

-- This function accepts arbitrary emails and phone numbers and queries auth.users
-- directly. Restrict execution strictly to service_role (Edge Functions).
REVOKE EXECUTE ON FUNCTION public.find_auth_user_for_referral(text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.find_auth_user_for_referral(text, text)
  TO service_role;
