-- Allow admin_select and admin_count to read MCP, Auth/Security, Sync, DevTools, Database Logs, and Agent tables.
CREATE OR REPLACE FUNCTION public.admin_select(p_session_token text, p_table text, p_select text DEFAULT '*'::text, p_order_col text DEFAULT NULL::text, p_order_dir text DEFAULT 'desc'::text, p_limit integer DEFAULT NULL::integer, p_eq_col text DEFAULT NULL::text, p_eq_val text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
    'banned_users', 'deleted_accounts', 'support_messages', 'platform_settings',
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
    'billing_tax_rates',
    -- Platform, MCP, Auth & Security, Sync, DevTools, and Agent Management tables
    'oauth_apps', 'oauth_tokens', 'connected_accounts', 'user_api_keys',
    'security_audit_log', 'admin_audit_log', 'ai_kill_switches',
    'sync_mutations', 'admin_realtime_outbox', 'desktop_auth_pairs',
    'automations', 'automation_runs', 'agent_runs', 'agent_run_events',
    'agent_memories', 'agent_execution_settings', 'agent_event_queue',
    'noska_webhook_endpoints', 'noska_webhook_deliveries', 'developer_audit_log',
    'plugin_installations', 'plugin_runs', 'plugin_manifests'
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
$function$;

CREATE OR REPLACE FUNCTION public.admin_count(p_session_token text, p_table text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_count integer;
  v_allowed text[] := ARRAY[
    'admin_users', 'user_profiles', 'pages', 'page_versions', 'audit_events', 'ai_chats',
    'feature_flags', 'waitlist_entries', 'feedback', 'support_tickets', 'support_messages',
    'subscriptions', 'payments', 'email_campaigns', 'email_events', 'roadmap_items',
    'integrations', 'api_keys', 'admin_notifications', 'teams', 'webhook_endpoints',
    'webhook_deliveries', 'collaboration_sessions', 'banned_users', 'deleted_accounts',
    'workspaces', 'demo_requests', 'oauth_apps', 'oauth_tokens', 'connected_accounts',
    'user_api_keys', 'security_audit_log', 'admin_audit_log', 'sync_mutations',
    'admin_realtime_outbox', 'automations', 'automation_runs', 'agent_runs',
    'agent_run_events', 'agent_memories', 'agent_event_queue', 'noska_webhook_endpoints',
    'noska_webhook_deliveries', 'developer_audit_log', 'plugin_installations', 'plugin_runs'
  ];
BEGIN
  IF p_table = 'notifications' THEN p_table := 'admin_notifications'; END IF;
  PERFORM require_admin_role(p_session_token, 'support');
  IF NOT (p_table = ANY(v_allowed)) THEN RAISE EXCEPTION 'TABLE_NOT_ALLOWED' USING ERRCODE = '42501'; END IF;
  EXECUTE 'SELECT count(*)::int FROM ' || quote_ident(p_table) INTO v_count;
  RETURN v_count;
END;
$function$;
