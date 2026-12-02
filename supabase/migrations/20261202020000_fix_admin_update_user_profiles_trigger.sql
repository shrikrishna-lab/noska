-- Allow trusted SECURITY DEFINER admin_update RPC to update protected columns
-- (user_id, role, bypass_waitlist) on user_profiles while still blocking direct
-- anon/authenticated updates from PostgREST clients.

CREATE OR REPLACE FUNCTION public.protect_user_profiles_sensitive_columns()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  IF current_setting('app.admin_override', true) = 'true' THEN
    RETURN NEW;
  END IF;

  IF current_setting('role', true) IN ('anon', 'authenticated') THEN
    NEW.user_id := OLD.user_id;
    NEW.role := OLD.role;
    NEW.bypass_waitlist := OLD.bypass_waitlist;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_update(
  p_session_token text,
  p_table text,
  p_id text,
  p_data jsonb,
  p_min_role text DEFAULT 'support'::text
)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_admin_id UUID;
  v_sets TEXT;
  v_result JSONB;
  v_allowed_tables TEXT[] := ARRAY[
    'info_cards',
    'admin_users', 'user_profiles', 'pages', 'audit_events', 'ai_chats',
    'feature_flags', 'waitlist_entries', 'feedback', 'feature_requests', 'demo_requests', 'support_tickets',
    'subscriptions', 'payments', 'email_campaigns', 'email_events', 'roadmap_items',
    'integrations', 'api_keys', 'admin_notifications', 'teams', 'workspace_settings',
    'webhook_endpoints', 'webhook_deliveries', 'collaboration_sessions',
    'banned_users', 'support_messages', 'platform_settings',
    'workspaces', 'noska_dashboards', 'noska_templates',
    'launch_settings', 'cta_buttons', 'landing_content',
    'announcement_bar', 'seo_settings', 'social_links',
    'waitlist_settings', 'launch_audit_log',
    'email_templates', 'email_branding', 'email_segments',
    'email_versions', 'email_history', 'newsletter_subscribers',
    'admin_broadcasts', 'referrals', 'referral_rewards', 'referral_tiers',
    'referral_codes', 'user_referrals',
    'changelog_entries', 'blog_posts', 'legal_pages',
    'patch_notes', 'admin_routes',
    'billing_plans','billing_plan_features','billing_feature_catalog',
    'billing_customers','billing_subscriptions','billing_subscription_items',
    'billing_invoices','billing_payments','billing_coupons',
    'billing_coupon_redemptions','billing_entitlement_overrides',
    'billing_usage_records','billing_webhook_events','billing_subscription_events',
    'billing_audit_logs','billing_trial_history','billing_config',
    'billing_topup_products','billing_topup_purchases','billing_plan_prices',
    'billing_tax_rates'
  ];
BEGIN
  v_admin_id := require_admin_role(p_session_token, p_min_role);
  IF NOT (p_table = ANY(v_allowed_tables)) THEN
    RAISE EXCEPTION 'TABLE_NOT_ALLOWED' USING ERRCODE = '42501';
  END IF;

  PERFORM set_config('app.admin_override', 'true', true);

  SELECT string_agg(
    quote_ident(key) || ' = ' ||
    CASE WHEN jsonb_typeof(value) = 'null' THEN 'NULL'
         ELSE quote_literal(value #>> '{}') END,
    ', '
  ) INTO v_sets
  FROM jsonb_each(p_data);

  EXECUTE 'UPDATE ' || quote_ident(p_table) || ' SET ' || v_sets
    || ' WHERE id = ' || quote_literal(p_id)
    || ' RETURNING row_to_json(' || quote_ident(p_table) || ')' INTO v_result;
  RETURN v_result;
END;
$function$;
