-- Fix: Allow deleting administrator accounts via admin_delete without FK violations,
-- while protecting against self-deletion and deleting the last super_admin.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'admin_audit_log' AND column_name = 'admin_id'
  ) THEN
    ALTER TABLE public.admin_audit_log ALTER COLUMN admin_id DROP NOT NULL;
  END IF;
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'launch_audit_log' AND column_name = 'admin_id'
  ) THEN
    ALTER TABLE public.launch_audit_log ALTER COLUMN admin_id DROP NOT NULL;
  END IF;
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
  v_target_role text;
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

  IF p_table = 'admin_users' THEN
    IF p_id = v_admin_id THEN
      RAISE EXCEPTION 'CANNOT_DELETE_SELF' USING ERRCODE = '42501';
    END IF;
    SELECT role INTO v_target_role FROM public.admin_users WHERE id = p_id;
    IF v_target_role = 'super_admin' AND NOT EXISTS (
      SELECT 1 FROM public.admin_users WHERE role = 'super_admin' AND id <> p_id
    ) THEN
      RAISE EXCEPTION 'CANNOT_DELETE_LAST_SUPER_ADMIN' USING ERRCODE = '42501';
    END IF;

    -- Clean up / nullify all foreign key references before deleting admin_users row
    DELETE FROM public.admin_sessions WHERE admin_id = p_id;
    UPDATE public.admin_audit_log SET admin_id = NULL WHERE admin_id = p_id;
    UPDATE public.launch_audit_log SET admin_id = NULL WHERE admin_id = p_id;
    UPDATE public.feature_flags SET updated_by = NULL WHERE updated_by = p_id;
    UPDATE public.email_campaigns SET created_by = NULL WHERE created_by = p_id;
    UPDATE public.support_tickets SET assigned_to = NULL WHERE assigned_to = p_id;
    UPDATE public.waitlist_entries SET
      rejected_by = CASE WHEN rejected_by = p_id THEN NULL ELSE rejected_by END,
      reviewed_by = CASE WHEN reviewed_by = p_id THEN NULL ELSE reviewed_by END,
      banned_by = CASE WHEN banned_by = p_id THEN NULL ELSE banned_by END,
      suspended_by = CASE WHEN suspended_by = p_id THEN NULL ELSE suspended_by END,
      approved_by = CASE WHEN approved_by = p_id THEN NULL ELSE approved_by END
    WHERE rejected_by = p_id OR reviewed_by = p_id OR banned_by = p_id OR suspended_by = p_id OR approved_by = p_id;
    UPDATE public.api_keys SET created_by = NULL WHERE created_by = p_id;
    UPDATE public.admin_broadcasts SET created_by = NULL WHERE created_by = p_id;
    UPDATE public.launch_settings SET updated_by = NULL WHERE updated_by = p_id;
    UPDATE public.landing_content SET updated_by = NULL WHERE updated_by = p_id;
    UPDATE public.approved_emails SET approved_by = NULL WHERE approved_by = p_id;
    UPDATE public.cta_buttons SET updated_by = NULL WHERE updated_by = p_id;
    UPDATE public.announcement_bar SET updated_by = NULL WHERE updated_by = p_id;
    UPDATE public.waitlist_settings SET updated_by = NULL WHERE updated_by = p_id;
    UPDATE public.seo_settings SET updated_by = NULL WHERE updated_by = p_id;
    UPDATE public.email_segments SET created_by = NULL WHERE created_by = p_id;
    UPDATE public.email_versions SET created_by = NULL WHERE created_by = p_id;
    UPDATE public.email_templates SET created_by = NULL WHERE created_by = p_id;
    UPDATE public.deleted_accounts SET
      deleted_by_admin_id = CASE WHEN deleted_by_admin_id = p_id THEN NULL ELSE deleted_by_admin_id END,
      restored_by_admin_id = CASE WHEN restored_by_admin_id = p_id THEN NULL ELSE restored_by_admin_id END
    WHERE deleted_by_admin_id = p_id OR restored_by_admin_id = p_id;
  END IF;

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
      IF EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'admin_trash'
      ) THEN
        INSERT INTO public.admin_trash (category, record_id, title, subtitle, data, deleted_by_admin_id, deleted_by_name)
        VALUES (p_table, p_id::text, v_title, left(v_subtitle, 200), v_row - 'password_hash', v_admin_id, v_admin_name);
      END IF;
    END IF;
    PERFORM log_admin_action(v_admin_id, 'delete_' || p_table, 'record', p_id::text, NULL, NULL);
    RETURN TRUE;
  END IF;
  RETURN FALSE;
END;
$function$;
