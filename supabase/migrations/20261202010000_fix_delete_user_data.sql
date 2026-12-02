-- Harden delete_user_data RPC:
-- 1. Handle missing profile cleanly instead of inserting NULL original_id into deleted_accounts.
-- 2. Compare subscriptions.user_id::text against both profile id and user_id so text/uuid columns never fail.
-- 3. Clean up workspaces owned by the user and log the admin action.

CREATE OR REPLACE FUNCTION public.delete_user_data(p_user_id text, p_session_token text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_admin_id uuid;
  v_admin_name text;
  v_user RECORD;
BEGIN
  v_admin_id := require_admin_role(p_session_token, 'admin');
  SELECT name INTO v_admin_name FROM admin_users WHERE id = v_admin_id;
  SELECT id, user_id, user_name, email, role
    INTO v_user
    FROM user_profiles
   WHERE id::text = p_user_id OR user_id = p_user_id
   LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User profile not found: %', p_user_id;
  END IF;

  INSERT INTO deleted_accounts (original_id, account_type, name, email, role, deleted_by_admin_id, deleted_by_name, metadata)
  VALUES (
    v_user.user_id,
    'user',
    COALESCE(v_user.user_name, v_user.email, v_user.user_id),
    v_user.email,
    COALESCE(v_user.role, 'user'),
    v_admin_id,
    v_admin_name,
    '{}'::jsonb
  );

  IF to_regclass('public.collaboration_sessions') IS NOT NULL THEN
    EXECUTE 'DELETE FROM public.collaboration_sessions WHERE user_id = $1' USING v_user.user_id;
  END IF;
  IF to_regclass('public.block_locks') IS NOT NULL THEN
    EXECUTE 'DELETE FROM public.block_locks WHERE user_id = $1' USING v_user.user_id;
  END IF;
  DELETE FROM page_permissions WHERE user_id = v_user.user_id;
  DELETE FROM page_versions WHERE user_id = v_user.user_id;
  DELETE FROM ai_chats WHERE user_id = v_user.user_id;
  DELETE FROM audit_events WHERE user_id = v_user.user_id;

  DELETE FROM payments
  WHERE subscription_id IN (
    SELECT id FROM subscriptions WHERE user_id::text IN (v_user.id::text, v_user.user_id)
  );
  DELETE FROM subscriptions WHERE user_id::text IN (v_user.id::text, v_user.user_id);

  DELETE FROM pages WHERE user_id = v_user.user_id;
  DELETE FROM workspaces WHERE owner_id = v_user.user_id;
  DELETE FROM user_profiles WHERE id = v_user.id;

  PERFORM log_admin_action(
    v_admin_id,
    'delete_user_data',
    'user',
    v_user.id::text,
    COALESCE(v_user.user_name, v_user.email, v_user.user_id),
    NULL
  );

  RETURN TRUE;
END;
$function$;
