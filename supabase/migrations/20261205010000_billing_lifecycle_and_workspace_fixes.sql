-- Billing lifecycle, entitlement shadowing, workspace quota/lock, and delete_user_data fixes
-- Covers: B3 (process_due_schedule + pg_cron), B6/S14 (non-free precedence in workspace_quota),
-- S1 (atomic increment_coupon_redemption), S16 ("canceled" -> "cancelled" normalisation),
-- S20 (deleted_at IS NULL in workspace_quota), S21 (is_workspace_locked + DB mutation guard),
-- S22 (delete_user_data billing, memberships, referrals, connections cleanup).

BEGIN;

-- ── 1. S16: Normalise legacy American "canceled" rows to British "cancelled" ─
WITH migrated AS (
  UPDATE public.billing_subscriptions
     SET status = 'cancelled',
         updated_at = now()
   WHERE status = 'canceled'
   RETURNING id, user_id
)
INSERT INTO public.billing_subscription_events (subscription_id, event_type, old_status, new_status, metadata)
SELECT id, 'status_normalized', 'canceled', 'cancelled', jsonb_build_object('migration', '20261205010000', 'reason', 'S16_spelling_normalization')
FROM migrated;

-- ── 2. S1: Atomic coupon redemption increment ────────────────────────────────
CREATE OR REPLACE FUNCTION public.increment_coupon_redemption(p_coupon_id uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  UPDATE public.billing_coupons
     SET redemption_count = COALESCE(redemption_count, 0) + 1
   WHERE id = p_coupon_id;
$$;

REVOKE ALL ON FUNCTION public.increment_coupon_redemption(uuid) FROM public, anon, authenticated;

-- ── 3. B3: Idempotent due-schedule processor + hourly pg_cron schedule ───────
CREATE OR REPLACE FUNCTION public.process_due_schedule()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now timestamptz := now();
  v_downgraded integer := 0;
  v_expired integer := 0;
  v_row record;
  v_next_end timestamptz;
BEGIN
  -- (a) Apply scheduled plan downgrades whose current period has ended.
  FOR v_row IN
    SELECT id, status, plan_id, scheduled_plan_id, billing_cycle, current_period_end
      FROM public.billing_subscriptions
     WHERE scheduled_plan_id IS NOT NULL
       AND status IN ('active', 'trialing', 'past_due', 'paused')
       AND current_period_end IS NOT NULL
       AND current_period_end <= v_now
       AND COALESCE(cancel_at_period_end, false) = false
     FOR UPDATE SKIP LOCKED
  LOOP
    v_next_end := v_row.current_period_end + CASE
      WHEN lower(COALESCE(v_row.billing_cycle, 'monthly')) = 'yearly' THEN interval '365 days'
      ELSE interval '30 days'
    END;

    UPDATE public.billing_subscriptions
       SET plan_id = v_row.scheduled_plan_id,
           scheduled_plan_id = NULL,
           status = 'active',
           current_period_start = v_row.current_period_end,
           current_period_end = v_next_end,
           updated_at = v_now
     WHERE id = v_row.id;

    INSERT INTO public.billing_subscription_events (
      subscription_id, event_type, old_status, new_status, metadata
    ) VALUES (
      v_row.id,
      'downgraded',
      v_row.status,
      'active',
      jsonb_build_object(
        'applied_by', 'process_due_schedule',
        'from_plan_id', v_row.plan_id,
        'to_plan_id', v_row.scheduled_plan_id,
        'effective_at', v_row.current_period_end
      )
    );
    v_downgraded := v_downgraded + 1;
  END LOOP;

  -- (b) Transition ended subscriptions & expired grants to 'expired' (idempotent).
  FOR v_row IN
    SELECT id, status
      FROM public.billing_subscriptions
     WHERE status <> 'expired'
       AND (
         (status = 'active' AND scheduled_plan_id IS NULL AND current_period_end IS NOT NULL AND current_period_end <= v_now)
         OR (status = 'trialing' AND COALESCE(trial_end, current_period_end) IS NOT NULL AND COALESCE(trial_end, current_period_end) <= v_now)
         OR (status = 'past_due' AND COALESCE(grace_period_until, current_period_end) IS NOT NULL AND COALESCE(grace_period_until, current_period_end) <= v_now)
         OR (status = 'paused' AND current_period_end IS NOT NULL AND current_period_end <= v_now)
         OR (status = 'cancelled' AND COALESCE(cancel_at_period_end, false) = true AND current_period_end IS NOT NULL AND current_period_end <= v_now)
       )
     FOR UPDATE SKIP LOCKED
  LOOP
    UPDATE public.billing_subscriptions
       SET status = 'expired',
           cancel_at_period_end = false,
           ended_at = COALESCE(ended_at, v_now),
           updated_at = v_now
     WHERE id = v_row.id;

    INSERT INTO public.billing_subscription_events (
      subscription_id, event_type, old_status, new_status, metadata
    ) VALUES (
      v_row.id,
      'expired',
      v_row.status,
      'expired',
      jsonb_build_object('applied_by', 'process_due_schedule')
    );
    v_expired := v_expired + 1;
  END LOOP;

  RETURN jsonb_build_object('downgraded', v_downgraded, 'expired', v_expired, 'ran_at', v_now);
END;
$$;

REVOKE ALL ON FUNCTION public.process_due_schedule() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.process_due_schedule() TO service_role;

DO $cron$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule('billing-due-schedule-hourly')
    WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'billing-due-schedule-hourly');

    PERFORM cron.schedule(
      'billing-due-schedule-hourly',
      '0 * * * *',
      'SELECT public.process_due_schedule();'
    );
  END IF;
END
$cron$;

-- ── 4. S20 & B6/S14: Fix workspace_quota (deleted_at IS NULL + non-free precedence) ─
CREATE OR REPLACE FUNCTION notification_private.workspace_quota(p_owner_sub text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  canonical uuid;
  plan_slug text := 'free';
  max_allowed integer;
  owned integer;
  now_ts timestamptz := now();
  sub record;
  v_plan_id uuid;
  v_fallback_plan_id uuid;
  ov record;
BEGIN
  IF p_owner_sub IS NULL OR length(p_owner_sub) = 0 THEN
    RETURN jsonb_build_object('plan', 'free', 'limit', 1, 'used', 0);
  END IF;

  canonical := notification_private.resolve_user(p_owner_sub);

  FOR sub IN
    SELECT s.*, p.slug AS p_slug
      FROM public.billing_subscriptions s
      LEFT JOIN public.billing_plans p ON p.id = s.plan_id
     WHERE s.user_id = p_owner_sub OR (canonical IS NOT NULL AND s.user_id = canonical::text)
     ORDER BY s.created_at DESC
     LIMIT 10
  LOOP
    IF (sub.status = 'active' AND (sub.current_period_end IS NULL OR sub.current_period_end > now_ts))
      OR (sub.status = 'trialing' AND (sub.trial_end IS NULL OR sub.trial_end > now_ts))
      OR (sub.status = 'past_due' AND (sub.grace_period_until IS NULL OR sub.grace_period_until > now_ts))
      OR (sub.status = 'cancelled' AND COALESCE(sub.cancel_at_period_end, false)
        AND (sub.current_period_end IS NULL OR sub.current_period_end > now_ts))
      OR (sub.status = 'paused' AND (sub.current_period_end IS NULL OR sub.current_period_end > now_ts))
    THEN
      IF COALESCE(sub.p_slug, 'free') <> 'free' THEN
        v_plan_id := sub.plan_id;
        EXIT;
      ELSIF v_fallback_plan_id IS NULL THEN
        v_fallback_plan_id := sub.plan_id;
      END IF;
    END IF;
  END LOOP;

  IF v_plan_id IS NULL THEN
    v_plan_id := v_fallback_plan_id;
  END IF;
  IF v_plan_id IS NULL THEN
    SELECT id INTO v_plan_id FROM public.billing_plans WHERE slug = 'free' LIMIT 1;
  END IF;

  SELECT slug INTO plan_slug FROM public.billing_plans WHERE id = v_plan_id;
  IF plan_slug IS NULL THEN plan_slug := 'free'; END IF;

  SELECT * INTO ov
    FROM public.billing_entitlement_overrides o
   WHERE o.feature_key = 'max_workspaces'
     AND (o.user_id = p_owner_sub OR (canonical IS NOT NULL AND o.user_id = canonical::text))
     AND (o.expires_at IS NULL OR o.expires_at > now_ts)
   ORDER BY o.created_at DESC
   LIMIT 1;

  IF FOUND AND ov.limit_value IS NOT NULL THEN
    max_allowed := ov.limit_value;
  ELSE
    SELECT limit_value INTO max_allowed
      FROM public.billing_plan_features f
     WHERE f.plan_id = v_plan_id AND f.feature_key = 'max_workspaces'
     LIMIT 1;
  END IF;

  SELECT count(*) INTO owned
    FROM public.workspaces w
   WHERE (w.owner_id = p_owner_sub OR (canonical IS NOT NULL AND w.owner_id = canonical::text))
     AND w.deleted_at IS NULL;

  IF max_allowed IS NULL THEN
    RETURN jsonb_build_object('plan', plan_slug, 'limit', null, 'used', owned);
  END IF;
  IF max_allowed < 0 THEN max_allowed := 0; END IF;
  RETURN jsonb_build_object('plan', plan_slug, 'limit', max_allowed, 'used', owned);
END;
$$;

-- ── 5. S21: Server-side workspace lock helper & DB trigger ──────────────────
CREATE OR REPLACE FUNCTION public.is_workspace_locked(p_workspace_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_owner text;
  v_quota jsonb;
  v_limit integer;
  v_index integer;
BEGIN
  IF p_workspace_id IS NULL THEN
    RETURN false;
  END IF;
  SELECT owner_id INTO v_owner
    FROM public.workspaces
   WHERE id = p_workspace_id AND deleted_at IS NULL
   LIMIT 1;
  IF v_owner IS NULL THEN
    RETURN false;
  END IF;

  v_quota := notification_private.workspace_quota(v_owner);
  IF v_quota->>'limit' IS NULL THEN
    RETURN false;
  END IF;
  v_limit := (v_quota->>'limit')::integer;

  SELECT pos - 1 INTO v_index
    FROM (
      SELECT id, ROW_NUMBER() OVER (ORDER BY created_at ASC, id ASC) AS pos
        FROM public.workspaces
       WHERE owner_id = v_owner AND deleted_at IS NULL
    ) ordered
   WHERE id = p_workspace_id;

  IF v_index IS NULL THEN
    RETURN false;
  END IF;
  RETURN v_index >= v_limit;
END;
$$;

REVOKE ALL ON FUNCTION public.is_workspace_locked(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_workspace_locked(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.enforce_unlocked_workspace_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ws uuid;
BEGIN
  IF COALESCE(current_setting('role', true), '') = 'service_role' THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  v_ws := COALESCE(NEW.workspace_id, OLD.workspace_id);
  IF v_ws IS NOT NULL AND public.is_workspace_locked(v_ws) THEN
    RAISE EXCEPTION 'WORKSPACE_LOCKED' USING errcode = 'P0001';
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_pages_enforce_unlocked_workspace ON public.pages;
CREATE TRIGGER trg_pages_enforce_unlocked_workspace
  BEFORE INSERT OR UPDATE OR DELETE ON public.pages
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_unlocked_workspace_mutation();

-- ── 6. S22: Extend delete_user_data to cover billing, memberships, referrals, connections ─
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

  -- Legacy billing tables
  DELETE FROM payments
  WHERE subscription_id IN (
    SELECT id FROM subscriptions WHERE user_id::text IN (v_user.id::text, v_user.user_id)
  );
  DELETE FROM subscriptions WHERE user_id::text IN (v_user.id::text, v_user.user_id);

  -- Current billing tables
  DELETE FROM billing_payments WHERE user_id IN (v_user.id::text, v_user.user_id);
  DELETE FROM billing_invoices WHERE user_id IN (v_user.id::text, v_user.user_id);
  DELETE FROM billing_coupon_redemptions WHERE user_id IN (v_user.id::text, v_user.user_id);
  DELETE FROM billing_subscription_items
  WHERE subscription_id IN (
    SELECT id FROM billing_subscriptions WHERE user_id IN (v_user.id::text, v_user.user_id)
  );
  DELETE FROM billing_subscription_events
  WHERE subscription_id IN (
    SELECT id FROM billing_subscriptions WHERE user_id IN (v_user.id::text, v_user.user_id)
  );
  DELETE FROM billing_subscriptions WHERE user_id IN (v_user.id::text, v_user.user_id);
  DELETE FROM billing_customers WHERE user_id IN (v_user.id::text, v_user.user_id);
  DELETE FROM billing_entitlement_overrides WHERE user_id IN (v_user.id::text, v_user.user_id);

  -- Memberships, referrals, and external connections
  IF to_regclass('public.workspace_members') IS NOT NULL THEN
    EXECUTE 'DELETE FROM public.workspace_members WHERE user_id::text IN ($1, $2)' USING v_user.id::text, v_user.user_id;
  END IF;
  IF to_regclass('public.referrals') IS NOT NULL THEN
    EXECUTE 'DELETE FROM public.referrals WHERE referrer_id IN ($1, $2) OR referred_user_id IN ($1, $2)' USING v_user.id::text, v_user.user_id;
  END IF;
  IF to_regclass('public.referral_rewards') IS NOT NULL THEN
    EXECUTE 'DELETE FROM public.referral_rewards WHERE user_id IN ($1, $2)' USING v_user.id::text, v_user.user_id;
  END IF;
  IF to_regclass('public.user_connections') IS NOT NULL THEN
    EXECUTE 'DELETE FROM public.user_connections WHERE user_id::text IN ($1, $2)' USING v_user.id::text, v_user.user_id;
  END IF;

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

COMMIT;
