-- Universal categorized Admin Trash: snapshots any record deleted via admin_delete,
-- and exposes admin_trash, noska_dashboards, noska_templates to admin_select/admin_count/admin_update.

CREATE TABLE IF NOT EXISTS public.admin_trash (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category text NOT NULL,
  record_id text NOT NULL,
  title text,
  subtitle text,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  deleted_by_admin_id uuid,
  deleted_by_name text,
  deleted_at timestamptz NOT NULL DEFAULT now(),
  restored_at timestamptz,
  restored_by_admin_id uuid
);

CREATE INDEX IF NOT EXISTS idx_admin_trash_category_deleted_at
  ON public.admin_trash (category, deleted_at DESC);

ALTER TABLE public.admin_trash ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.admin_trash;
  END IF;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE OR REPLACE FUNCTION public.admin_delete(p_session_token text, p_table text, p_id uuid, p_min_role text DEFAULT 'support'::text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_admin_id uuid;
  v_admin_name text;
  v_row jsonb;
  v_title text;
  v_subtitle text;
  v_allowed_tables text[] := ARRAY[
    'info_cards', 'feature_flags', 'waitlist_entries', 'feedback', 'support_tickets',
    'webhook_endpoints', 'email_campaigns', 'admin_notifications', 'api_keys', 'admin_users',
    'changelog_entries', 'blog_posts', 'legal_pages', 'patch_notes', 'admin_broadcasts',
    'launch_settings', 'cta_buttons', 'landing_content', 'announcement_bar', 'seo_settings',
    'social_links', 'waitlist_settings', 'demo_requests', 'email_templates', 'email_branding',
    'email_segments', 'email_versions', 'email_history', 'newsletter_subscribers',
    'referral_rewards', 'workspaces', 'teams', 'roadmap_items', 'integrations',
    'webhook_deliveries', 'audit_events', 'ai_chats', 'roadmap_votes', 'admin_routes', 'pages',
    'noska_dashboards', 'noska_templates'
  ];
BEGIN
  IF p_table = 'notifications' THEN p_table := 'admin_notifications'; END IF;
  v_admin_id := require_admin_role(p_session_token, p_min_role);
  IF NOT (p_table = ANY(v_allowed_tables)) THEN
    RAISE EXCEPTION 'TABLE_NOT_ALLOWED' USING ERRCODE = '42501';
  END IF;

  SELECT name INTO v_admin_name FROM admin_users WHERE id = v_admin_id;
  EXECUTE format('SELECT row_to_json(t)::jsonb FROM %I t WHERE id = $1', p_table) INTO v_row USING p_id;
  IF v_row IS NULL THEN RETURN FALSE; END IF;

  EXECUTE format('DELETE FROM %I WHERE id = $1', p_table) USING p_id;
  IF FOUND THEN
    IF NOT (p_table = 'pages' AND COALESCE((v_row->>'trashed')::boolean, false) = true) THEN
      v_title := COALESCE(
        NULLIF(v_row->>'title', ''), NULLIF(v_row->>'name', ''), NULLIF(v_row->>'subject', ''),
        NULLIF(v_row->>'email', ''), NULLIF(v_row->>'label', ''), NULLIF(v_row->>'slug', ''),
        NULLIF(v_row->>'url', ''), NULLIF(v_row->>'key', ''), p_id::text
      );
      v_subtitle := COALESCE(
        NULLIF(v_row->>'email', ''), NULLIF(v_row->>'category', ''), NULLIF(v_row->>'status', ''),
        NULLIF(v_row->>'description', ''), p_table
      );
      INSERT INTO public.admin_trash (category, record_id, title, subtitle, data, deleted_by_admin_id, deleted_by_name)
      VALUES (p_table, p_id::text, v_title, left(v_subtitle, 200), v_row, v_admin_id, v_admin_name);
    END IF;
    PERFORM log_admin_action(v_admin_id, 'delete_' || p_table, 'record', p_id::text, NULL, NULL);
    RETURN TRUE;
  END IF;
  RETURN FALSE;
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_restore_trash_item(p_session_token text, p_trash_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_admin_id uuid;
  v_item public.admin_trash%ROWTYPE;
BEGIN
  v_admin_id := require_admin_role(p_session_token, 'admin');
  SELECT * INTO v_item FROM public.admin_trash WHERE id = p_trash_id AND restored_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'TRASH_ITEM_NOT_FOUND' USING ERRCODE = '42501'; END IF;
  EXECUTE format('INSERT INTO %I SELECT * FROM jsonb_populate_record(NULL::%I, $1) ON CONFLICT (id) DO NOTHING', v_item.category, v_item.category) USING v_item.data;
  UPDATE public.admin_trash SET restored_at = now(), restored_by_admin_id = v_admin_id WHERE id = p_trash_id;
  PERFORM log_admin_action(v_admin_id, 'restore_' || v_item.category, 'record', v_item.record_id, v_item.title, NULL);
  RETURN TRUE;
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_permanent_delete_trash_item(p_session_token text, p_trash_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_admin_id uuid;
  v_item public.admin_trash%ROWTYPE;
BEGIN
  v_admin_id := require_admin_role(p_session_token, 'admin');
  SELECT * INTO v_item FROM public.admin_trash WHERE id = p_trash_id;
  IF NOT FOUND THEN RETURN FALSE; END IF;
  DELETE FROM public.admin_trash WHERE id = p_trash_id;
  PERFORM log_admin_action(v_admin_id, 'permanent_delete_' || v_item.category, 'record', v_item.record_id, v_item.title, NULL);
  RETURN TRUE;
END;
$function$;

-- Capture user role when archiving into deleted_accounts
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
  SELECT user_id, user_name, email, role INTO v_user FROM user_profiles WHERE id = p_user_id::uuid;

  INSERT INTO deleted_accounts (original_id, account_type, name, email, role, deleted_by_admin_id, deleted_by_name, metadata)
  VALUES (v_user.user_id, 'user', v_user.user_name, v_user.email, COALESCE(v_user.role, 'user'), v_admin_id, v_admin_name, '{}'::jsonb);

  DELETE FROM collaboration_sessions WHERE user_id = v_user.user_id;
  DELETE FROM block_locks WHERE user_id = v_user.user_id;
  DELETE FROM page_permissions WHERE user_id = v_user.user_id;
  DELETE FROM page_versions WHERE user_id = v_user.user_id;
  DELETE FROM ai_chats WHERE user_id = v_user.user_id;
  DELETE FROM audit_events WHERE user_id = v_user.user_id;

  DELETE FROM payments
  WHERE subscription_id IN (SELECT id FROM subscriptions WHERE user_id = p_user_id::uuid);
  DELETE FROM subscriptions WHERE user_id = p_user_id::uuid;

  DELETE FROM pages WHERE user_id = v_user.user_id;
  DELETE FROM user_profiles WHERE id = p_user_id::uuid;

  RETURN TRUE;
END;
$function$;
