-- ============================================================================
-- NOSKA DB AUDIT PHASE 2-8: TRANSACTIONS, TRIGGERS, RECOVERY, PERF, AI & OPS
-- Rollback (DOWN): supabase/migrations/rls/rollback_db_audit_phase2_20261127.sql
-- ============================================================================

-- ─── 1. STORAGE HARDENING ────────────────────────────────────────────────────
UPDATE storage.buckets
SET file_size_limit = 10485760,
    allowed_mime_types = ARRAY['image/png','image/jpeg','image/webp','image/gif','image/svg+xml']
WHERE id = 'images';

DROP POLICY IF EXISTS "Members can view attachments" ON storage.objects;
DROP POLICY IF EXISTS "Members can view workspace assets" ON storage.objects;
DROP POLICY IF EXISTS "Users can create exports" ON storage.objects;
DROP POLICY IF EXISTS "Users can upload voice recordings" ON storage.objects;

CREATE POLICY "Authenticated users view own exports"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'exports' AND (storage.foldername(name))[1] = public.fn_current_sub());

CREATE POLICY "Authenticated users upload own exports"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'exports' AND (storage.foldername(name))[1] = public.fn_current_sub());

CREATE POLICY "Authenticated users upload own voice"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'voice' AND (storage.foldername(name))[1] = public.fn_current_sub());

CREATE POLICY "Authenticated users view own attachments"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'attachments' AND (storage.foldername(name))[1] = public.fn_current_sub());

-- ─── 2. IDEMPOTENCY KEYS & ATOMIC TRANSACTIONAL RPCs ─────────────────────────
CREATE TABLE IF NOT EXISTS public.idempotency_keys (
  key text NOT NULL,
  scope text NOT NULL,
  actor_id text NOT NULL,
  response jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (scope, key)
);
ALTER TABLE public.idempotency_keys ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.idempotency_keys FROM PUBLIC, anon, authenticated;

-- 2a. Atomic waitlist approval (waitlist_entries + approved_emails in 1 txn)
CREATE OR REPLACE FUNCTION public.approve_waitlist_entry_atomic(
  p_entry_id uuid,
  p_session_token text,
  p_idempotency_key text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_admin_id uuid;
  v_entry RECORD;
  v_cached jsonb;
  v_res jsonb;
BEGIN
  v_admin_id := public.require_admin_role(p_session_token, 'admin');

  IF p_idempotency_key IS NOT NULL THEN
    SELECT response INTO v_cached FROM public.idempotency_keys
    WHERE scope = 'approve_waitlist' AND key = p_idempotency_key;
    IF FOUND THEN RETURN v_cached; END IF;
  END IF;

  SELECT * INTO v_entry FROM public.waitlist_entries
  WHERE id = p_entry_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'WAITLIST_ENTRY_NOT_FOUND';
  END IF;

  UPDATE public.waitlist_entries
  SET status = 'approved', approved_by = v_admin_id::text, approved_at = now()
  WHERE id = p_entry_id;

  INSERT INTO public.approved_emails (email, approved_by, approved_at)
  VALUES (lower(trim(v_entry.email)), v_admin_id::text, now())
  ON CONFLICT (email) DO NOTHING;

  v_res := jsonb_build_object('ok', true, 'id', p_entry_id, 'email', v_entry.email, 'status', 'approved');

  IF p_idempotency_key IS NOT NULL THEN
    INSERT INTO public.idempotency_keys (scope, key, actor_id, response)
    VALUES ('approve_waitlist', p_idempotency_key, v_admin_id::text, v_res)
    ON CONFLICT DO NOTHING;
  END IF;

  RETURN v_res;
END;
$$;
REVOKE ALL ON FUNCTION public.approve_waitlist_entry_atomic(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_waitlist_entry_atomic(uuid, text, text) TO authenticated;

-- 2b. Atomic team creation (teams + owner team_members in 1 txn)
CREATE OR REPLACE FUNCTION public.create_team_atomic(
  p_name text,
  p_description text DEFAULT NULL,
  p_icon text DEFAULT NULL,
  p_idempotency_key text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id text;
  v_team_id uuid;
  v_cached jsonb;
  v_res jsonb;
BEGIN
  v_user_id := public.fn_current_sub();
  IF v_user_id IS NULL OR v_user_id = '' THEN
    RAISE EXCEPTION 'UNAUTHORIZED' USING ERRCODE = '42501';
  END IF;

  IF p_idempotency_key IS NOT NULL THEN
    SELECT response INTO v_cached FROM public.idempotency_keys
    WHERE scope = 'create_team' AND key = p_idempotency_key AND actor_id = v_user_id;
    IF FOUND THEN RETURN v_cached; END IF;
  END IF;

  INSERT INTO public.teams (name, description, icon, created_by, member_count)
  VALUES (trim(p_name), p_description, p_icon, v_user_id, 1)
  RETURNING id INTO v_team_id;

  INSERT INTO public.team_members (team_id, user_id, role)
  VALUES (v_team_id, v_user_id, 'owner')
  ON CONFLICT DO NOTHING;

  v_res := jsonb_build_object('ok', true, 'team_id', v_team_id);
  IF p_idempotency_key IS NOT NULL THEN
    INSERT INTO public.idempotency_keys (scope, key, actor_id, response)
    VALUES ('create_team', p_idempotency_key, v_user_id, v_res)
    ON CONFLICT DO NOTHING;
  END IF;

  RETURN v_res;
END;
$$;
REVOKE ALL ON FUNCTION public.create_team_atomic(text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_team_atomic(text, text, text, text) TO authenticated;

-- ─── 3. IMMUTABLE SECURITY AUDIT LOG & ADMIN BULK UNDO ───────────────────────
CREATE TABLE IF NOT EXISTS public.security_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id text NOT NULL,
  actor_role text NOT NULL DEFAULT 'user',
  action text NOT NULL,
  target_table text NOT NULL,
  target_id text,
  request_id text,
  old_row jsonb,
  new_row jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.security_audit_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.security_audit_log FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.prevent_audit_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'security_audit_log is append-only' USING ERRCODE = '42501';
END;
$$;

DROP TRIGGER IF EXISTS trg_security_audit_immutable ON public.security_audit_log;
CREATE TRIGGER trg_security_audit_immutable
  BEFORE UPDATE OR DELETE ON public.security_audit_log
  FOR EACH ROW EXECUTE FUNCTION public.prevent_audit_mutation();

CREATE TABLE IF NOT EXISTS public.admin_bulk_undo_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid NOT NULL,
  action text NOT NULL,
  target_table text NOT NULL,
  before_rows jsonb NOT NULL,
  undone_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.admin_bulk_undo_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.admin_bulk_undo_log FROM PUBLIC, anon, authenticated;

-- ─── 4. WORKSPACE SOFT-DELETE & RESTORE ──────────────────────────────────────
ALTER TABLE public.workspaces ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

CREATE OR REPLACE FUNCTION public.soft_delete_workspace(p_workspace_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id text;
  v_count int;
BEGIN
  v_user_id := public.fn_current_sub();
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'UNAUTHORIZED' USING ERRCODE = '42501'; END IF;

  SELECT count(*) INTO v_count FROM public.workspaces
  WHERE owner_id = v_user_id AND deleted_at IS NULL;
  IF v_count <= 1 THEN
    RAISE EXCEPTION 'Cannot delete your only active workspace';
  END IF;

  UPDATE public.workspaces
  SET deleted_at = now()
  WHERE id = p_workspace_id AND owner_id = v_user_id AND deleted_at IS NULL;

  RETURN FOUND;
END;
$$;
REVOKE ALL ON FUNCTION public.soft_delete_workspace(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.soft_delete_workspace(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.restore_workspace(p_workspace_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id text;
BEGIN
  v_user_id := public.fn_current_sub();
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'UNAUTHORIZED' USING ERRCODE = '42501'; END IF;

  UPDATE public.workspaces
  SET deleted_at = NULL
  WHERE id = p_workspace_id AND owner_id = v_user_id AND deleted_at IS NOT NULL;

  RETURN FOUND;
END;
$$;
REVOKE ALL ON FUNCTION public.restore_workspace(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.restore_workspace(uuid) TO authenticated;

-- ─── 5. AI KILL SWITCH ───────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.ai_kill_switches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scope text NOT NULL, -- 'global' | 'provider' | 'model'
  provider text NOT NULL DEFAULT '*',
  model text NOT NULL DEFAULT '*',
  enabled boolean NOT NULL DEFAULT false,
  reason text,
  updated_by text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (scope, provider, model)
);
ALTER TABLE public.ai_kill_switches ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.ai_kill_switches FROM PUBLIC, anon;
CREATE POLICY "ai_kill_switches_auth_read" ON public.ai_kill_switches
  FOR SELECT TO authenticated USING (true);

-- ─── 6. PERFORMANCE INDEXES, DUPLICATE CLEANUP & LOG RETENTION ───────────────
DROP INDEX IF EXISTS public.unique_page_user_permission;
CREATE INDEX IF NOT EXISTS idx_admin_audit_log_created_id ON public.admin_audit_log (created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_waitlist_entries_status_joined ON public.waitlist_entries (status, joined_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_realtime_outbox_created ON public.admin_realtime_outbox (created_at);
CREATE INDEX IF NOT EXISTS idx_security_audit_log_created ON public.security_audit_log (created_at DESC, id DESC);

CREATE OR REPLACE FUNCTION public.cleanup_operational_logs()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_outbox int;
  v_idemp int;
  v_login int;
BEGIN
  DELETE FROM public.admin_realtime_outbox WHERE created_at < now() - interval '7 days';
  GET DIAGNOSTICS v_outbox = ROW_COUNT;

  DELETE FROM public.idempotency_keys WHERE created_at < now() - interval '7 days';
  GET DIAGNOSTICS v_idemp = ROW_COUNT;

  DELETE FROM public.admin_login_attempts WHERE attempted_at < now() - interval '90 days';
  GET DIAGNOSTICS v_login = ROW_COUNT;

  RETURN jsonb_build_object('outbox_deleted', v_outbox, 'idempotency_deleted', v_idemp, 'login_attempts_deleted', v_login);
END;
$$;
REVOKE ALL ON FUNCTION public.cleanup_operational_logs() FROM PUBLIC, anon, authenticated;

-- ─── 7. FIX admin_select ALLOWLIST (add admin_login_attempts, page_versions) ─
CREATE OR REPLACE FUNCTION public.admin_select(
  p_session_token text,
  p_table text,
  p_select text DEFAULT '*'::text,
  p_order_col text DEFAULT NULL::text,
  p_order_dir text DEFAULT 'desc'::text,
  p_limit integer DEFAULT NULL::integer,
  p_eq_col text DEFAULT NULL::text,
  p_eq_val text DEFAULT NULL::text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_admin_id uuid;
  v_sql text;
  v_result jsonb;
  v_allowed_tables text[] := ARRAY[
    'info_cards', 'admin_users', 'admin_login_attempts', 'user_profiles', 'pages',
    'page_versions', 'audit_events', 'ai_chats',
    'feature_flags', 'waitlist_entries', 'feedback', 'support_tickets',
    'subscriptions', 'payments', 'email_campaigns', 'email_events', 'roadmap_items',
    'integrations', 'api_keys', 'admin_notifications', 'teams', 'workspace_settings',
    'webhook_endpoints', 'webhook_deliveries', 'collaboration_sessions',
    'banned_users', 'support_messages', 'platform_settings',
    'workspaces', 'launch_settings', 'cta_buttons', 'landing_content',
    'announcement_bar', 'seo_settings', 'social_links',
    'waitlist_settings', 'launch_audit_log', 'demo_requests',
    'email_templates', 'email_branding', 'email_segments',
    'email_versions', 'email_history', 'newsletter_subscribers',
    'referral_codes', 'referral_rewards', 'user_referrals',
    'changelog_entries', 'blog_posts', 'legal_pages',
    'admin_broadcasts', 'roadmap_votes', 'admin_routes',
    'user_ai_usage_stats', 'connectors', 'user_connections_admin',
    'billing_plans', 'billing_plan_features', 'billing_feature_catalog',
    'billing_customers', 'billing_subscriptions', 'billing_subscription_items',
    'billing_invoices', 'billing_payments', 'billing_coupons',
    'billing_coupon_redemptions', 'billing_entitlement_overrides',
    'billing_usage_records', 'billing_webhook_events', 'billing_audit_logs',
    'billing_trial_history', 'billing_config',
    'billing_topup_products', 'billing_topup_purchases', 'billing_plan_prices',
    'billing_tax_rates'
  ];
BEGIN
  IF p_table = 'notifications' THEN p_table := 'admin_notifications'; END IF;
  v_admin_id := require_admin_role(p_session_token, 'support');
  IF NOT (p_table = ANY(v_allowed_tables)) THEN
    RAISE EXCEPTION 'TABLE_NOT_ALLOWED' USING ERRCODE = '42501';
  END IF;
  IF p_table = 'admin_users' AND p_select ~* '(^|,|\s)(\*|password_hash)(\s|,|$)' THEN
    p_select := 'id, name, email, role, avatar_url, last_login, created_at';
  END IF;
  PERFORM validate_select_columns(p_select);
  v_sql := 'SELECT COALESCE(jsonb_agg(row_to_json(t)), ''[]''::jsonb) FROM (SELECT ' || p_select || ' FROM ' || quote_ident(p_table) || ' WHERE true';
  IF p_eq_col IS NOT NULL AND p_eq_val IS NOT NULL THEN
    v_sql := v_sql || ' AND ' || quote_ident(p_eq_col) || ' = ' || quote_literal(p_eq_val);
  END IF;
  IF p_order_col IS NOT NULL THEN
    v_sql := v_sql || ' ORDER BY ' || quote_ident(p_order_col) || ' ' || CASE WHEN p_order_dir = 'asc' THEN 'ASC' ELSE 'DESC' END;
  END IF;
  IF p_limit IS NOT NULL THEN
    v_sql := v_sql || ' LIMIT ' || p_limit;
  END IF;
  v_sql := v_sql || ') t';
  EXECUTE v_sql INTO v_result;
  RETURN v_result;
END;
$$;
