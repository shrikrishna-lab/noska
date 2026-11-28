-- Allow admin_insert on 'workspaces' and 'teams' (used by Admin Panel Workspaces & Teams pages)
CREATE OR REPLACE FUNCTION public.admin_insert(
  p_session_token text,
  p_table text,
  p_data jsonb,
  p_min_role text DEFAULT 'support'::text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_admin_id uuid;
  v_keys text;
  v_vals text;
  v_new_id uuid;
  v_allowed_tables text[] := ARRAY[
    'info_cards', 'feature_flags', 'webhook_endpoints', 'email_campaigns', 'admin_users', 'subscriptions', 'support_tickets', 'support_messages', 'changelog_entries', 'blog_posts', 'legal_pages', 'patch_notes', 'api_keys', 'referral_rewards', 'launch_settings', 'cta_buttons', 'landing_content', 'announcement_bar', 'seo_settings', 'social_links', 'waitlist_settings', 'demo_requests', 'email_templates', 'email_branding', 'email_segments', 'email_versions', 'email_history', 'newsletter_subscribers', 'roadmap_items', 'admin_broadcasts', 'integrations', 'webhook_deliveries', 'audit_events', 'ai_chats', 'roadmap_votes', 'admin_routes',
    'workspaces', 'teams',
    'billing_plans','billing_plan_features','billing_feature_catalog','billing_customers','billing_subscriptions','billing_subscription_items','billing_invoices','billing_payments','billing_coupons','billing_coupon_redemptions','billing_entitlement_overrides','billing_usage_records','billing_webhook_events','billing_subscription_events','billing_audit_logs','billing_trial_history','billing_config',
    'billing_topup_products','billing_topup_purchases','billing_plan_prices','billing_tax_rates'
  ];
BEGIN
  v_admin_id := require_admin_role(p_session_token, p_min_role);
  IF NOT (p_table = ANY(v_allowed_tables)) THEN
    RAISE EXCEPTION 'TABLE_NOT_ALLOWED' USING ERRCODE = '42501';
  END IF;
  v_new_id := gen_random_uuid();
  SELECT
    string_agg(quote_ident(key), ', '),
    string_agg(CASE WHEN value IS NULL THEN 'NULL' ELSE quote_literal(value::text) END, ', ')
  INTO v_keys, v_vals
  FROM jsonb_each_text(p_data);
  EXECUTE format('INSERT INTO %s (id, %s) VALUES (%L, %s) RETURNING id', quote_ident(p_table), v_keys, v_new_id, v_vals) INTO v_new_id;
  IF v_new_id IS NOT NULL THEN
    PERFORM log_admin_action(v_admin_id, 'create_' || p_table, 'record', v_new_id::text, NULL, jsonb_build_object('data', p_data));
  END IF;
  RETURN to_jsonb(v_new_id);
END;
$function$;
