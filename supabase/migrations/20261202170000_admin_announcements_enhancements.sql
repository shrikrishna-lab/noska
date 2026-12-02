-- Noska Admin Announcements Enhancements:
-- 1) Optional CTA (action_label, action_url) on user_notifications + notifications
-- 2) Server-side segment/role/plan/organization targeting + preview count RPC
-- 3) Scheduled in-app announcements + cancel RPC + worker processor
-- 4) Extended overview status & targeting metadata

ALTER TABLE public.user_notifications
  ADD COLUMN IF NOT EXISTS action_label text,
  ADD COLUMN IF NOT EXISTS action_url text,
  ADD COLUMN IF NOT EXISTS target_filter jsonb,
  ADD COLUMN IF NOT EXISTS target_summary text,
  ADD COLUMN IF NOT EXISTS scheduled_at timestamptz,
  ADD COLUMN IF NOT EXISTS dispatched_at timestamptz,
  ADD COLUMN IF NOT EXISTS cancelled_at timestamptz;

ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS action_label text;

-- Helper: validate CTA URL (in-app relative path or https:// URL)
CREATE OR REPLACE FUNCTION notification_private.is_valid_action_url(p_url text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT p_url IS NULL
    OR btrim(p_url) = ''
    OR (left(btrim(p_url), 1) = '/' AND left(btrim(p_url), 2) <> '//')
    OR btrim(p_url) ~* '^https://[^\s/$.?#].[^\s]*$';
$$;

-- Helper: resolve target users server-side from verified user dimensions
CREATE OR REPLACE FUNCTION notification_private.resolve_target_users(p_filter jsonb)
RETURNS TABLE(user_id uuid)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_type text;
  v_value text;
BEGIN
  IF p_filter IS NULL OR jsonb_typeof(p_filter) <> 'object' THEN
    RETURN;
  END IF;

  v_type := lower(COALESCE(p_filter->>'type', ''));
  v_value := btrim(COALESCE(p_filter->>'value', ''));

  IF v_type = 'plan' AND v_value <> '' THEN
    IF lower(v_value) = 'free' THEN
      RETURN QUERY
      SELECT u.id
      FROM auth.users u
      WHERE NOT EXISTS (
        SELECT 1
        FROM public.billing_subscriptions bs
        JOIN public.billing_plans bp ON bp.id = bs.plan_id
        WHERE bs.status IN ('active', 'trialing')
          AND lower(bp.slug) <> 'free'
          AND notification_private.resolve_user(bs.user_id) = u.id
      );
    ELSE
      RETURN QUERY
      SELECT DISTINCT resolved.uid
      FROM public.billing_subscriptions bs
      JOIN public.billing_plans bp ON bp.id = bs.plan_id
      CROSS JOIN LATERAL (SELECT notification_private.resolve_user(bs.user_id) AS uid) resolved
      WHERE lower(bp.slug) = lower(v_value)
        AND bs.status IN ('active', 'trialing')
        AND resolved.uid IS NOT NULL;
    END IF;
    RETURN;
  END IF;

  IF v_type = 'role' AND v_value <> '' THEN
    RETURN QUERY
    SELECT DISTINCT resolved.uid
    FROM public.user_profiles up
    CROSS JOIN LATERAL (SELECT notification_private.resolve_user(up.user_id) AS uid) resolved
    WHERE lower(COALESCE(NULLIF(btrim(up.role), ''), 'user')) = lower(v_value)
      AND resolved.uid IS NOT NULL;
    RETURN;
  END IF;

  IF v_type = 'organization' AND v_value ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RETURN QUERY
    SELECT DISTINCT resolved.uid
    FROM public.organization_members om
    CROSS JOIN LATERAL (SELECT notification_private.resolve_user(om.user_id) AS uid) resolved
    WHERE om.organization_id = v_value::uuid
      AND om.status IN ('active', 'onboarding')
      AND resolved.uid IS NOT NULL;
    RETURN;
  END IF;
END;
$$;

-- Update source_event() trigger so scheduled user_notifications wait for their scheduled_at
CREATE OR REPLACE FUNCTION notification_private.source_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF tg_argv[0] = 'admin.sent' THEN
    IF new.cancelled_at IS NOT NULL THEN
      RETURN new;
    END IF;
    IF new.scheduled_at IS NOT NULL AND new.scheduled_at > now() THEN
      RETURN new;
    END IF;
    UPDATE public.user_notifications
      SET dispatched_at = COALESCE(dispatched_at, now())
      WHERE id = new.id;
  END IF;

  PERFORM notification_private.create_event(jsonb_build_object('type', tg_argv[0], 'source_id', new.id));
  RETURN new;
END;
$$;

-- Update create_event() to carry action_label/action_url and resolve target_filter for admin.sent
CREATE OR REPLACE FUNCTION notification_private.create_event(p_event jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_type text := p_event->>'type';
  v_source uuid := (p_event->>'source_id')::uuid;
  ids uuid[] := '{}';
  result uuid;
  c record;
  i record;
  rem record;
  legacy record;
  target uuid;
  recipient uuid;
  v_action_url text;
  v_action_label text;
BEGIN
  IF v_type = 'comment.created' THEN
    SELECT c2.id, c2.page_id, c2.author_id, c2.content, p.user_id AS page_owner, p.title AS page_title
    INTO c
    FROM public.page_comments c2
    JOIN public.pages p ON p.id = c2.page_id
    WHERE c2.id = v_source;
    IF NOT FOUND THEN RETURN jsonb_build_object('ids', '[]'::jsonb); END IF;
    FOR recipient IN
      SELECT DISTINCT u FROM (
        SELECT notification_private.resolve_user(c.page_owner) AS u
        UNION ALL
        SELECT notification_private.resolve_user(pp.user_id) FROM public.page_permissions pp WHERE pp.page_id = c.page_id
      ) q WHERE u IS NOT NULL AND u IS DISTINCT FROM notification_private.resolve_user(c.author_id)
    LOOP
      result := notification_private.emit(
        recipient,
        CASE WHEN c.content ~ '@[A-Za-z0-9._-]+' THEN 'mention' ELSE 'reply' END,
        'comment',
        COALESCE(c.page_title, 'New comment'),
        LEFT(c.content, 500),
        '/my-workspace/' || c.page_id::text,
        c.page_id,
        c.id,
        NULL,
        notification_private.resolve_user(c.author_id),
        'normal',
        'comment:' || c.id::text || ':' || recipient::text,
        jsonb_build_object('page_id', c.page_id)
      );
      IF result IS NOT NULL THEN ids := array_append(ids, result); END IF;
    END LOOP;
  ELSIF v_type = 'invite.created' THEN
    SELECT i2.*, p.title AS page_title INTO i
    FROM public.page_invites i2
    LEFT JOIN public.pages p ON p.id = i2.page_id
    WHERE i2.id = v_source;
    IF NOT FOUND THEN RETURN jsonb_build_object('ids', '[]'::jsonb); END IF;
    recipient := COALESCE(
      notification_private.resolve_user(i.invitee_id),
      (SELECT id FROM auth.users WHERE lower(email) = lower(i.invitee_email) LIMIT 1)
    );
    IF recipient IS NOT NULL THEN
      result := notification_private.emit(
        recipient,
        'invite',
        'invite',
        COALESCE(i.page_title, 'Page invitation'),
        'You were invited to collaborate on a page.',
        CASE WHEN i.page_id IS NOT NULL THEN '/my-workspace/' || i.page_id::text ELSE '/my-workspace' END,
        i.page_id,
        NULL,
        i.id,
        notification_private.resolve_user(i.inviter_id),
        'high',
        'invite:' || i.id::text,
        jsonb_build_object('token', i.token, 'role', i.role)
      );
      IF result IS NOT NULL THEN ids := array_append(ids, result); END IF;
    END IF;
  ELSIF v_type = 'reminder.due' THEN
    SELECT * INTO rem FROM public.reminders WHERE id = v_source AND status = 'pending';
    IF NOT FOUND THEN RETURN jsonb_build_object('ids', '[]'::jsonb); END IF;
    result := notification_private.emit(
      rem.user_id,
      'reminder',
      'reminder',
      rem.title,
      COALESCE(rem.body, ''),
      CASE WHEN rem.page_id IS NOT NULL THEN '/my-workspace/' || rem.page_id::text ELSE '/my-workspace' END,
      rem.page_id,
      NULL,
      NULL,
      NULL,
      'high',
      'reminder:' || rem.id::text,
      jsonb_build_object('remind_at', rem.remind_at)
    );
    UPDATE public.reminders SET status = 'sent', sent_at = now() WHERE id = rem.id;
    IF result IS NOT NULL THEN ids := array_append(ids, result); END IF;
  ELSIF v_type = 'admin.sent' THEN
    SELECT * INTO legacy FROM public.user_notifications WHERE id = v_source;
    IF NOT FOUND THEN RETURN jsonb_build_object('ids', '[]'::jsonb); END IF;
    IF legacy.cancelled_at IS NOT NULL THEN RETURN jsonb_build_object('ids', '[]'::jsonb); END IF;

    v_action_url := COALESCE(
      NULLIF(btrim(legacy.action_url), ''),
      CASE WHEN legacy.page_id IS NOT NULL THEN '/my-workspace/' || legacy.page_id::text ELSE '/my-workspace' END
    );
    v_action_label := NULLIF(btrim(legacy.action_label), '');

    FOR target IN
      SELECT u_id FROM (
        SELECT u.id AS u_id
        FROM auth.users u
        WHERE legacy.user_id IS NULL AND legacy.target_filter IS NULL
        UNION ALL
        SELECT r.user_id AS u_id
        FROM notification_private.resolve_target_users(legacy.target_filter) r
        WHERE legacy.user_id IS NULL AND legacy.target_filter IS NOT NULL
        UNION ALL
        SELECT legacy.user_id AS u_id
        WHERE legacy.user_id IS NOT NULL
      ) recipients
      WHERE u_id IS NOT NULL
    LOOP
      result := notification_private.emit(
        target,
        CASE WHEN legacy.category IN ('task','mention','ai','automation','invite','broadcast','system')
          THEN legacy.category ELSE 'system' END,
        CASE WHEN legacy.category IN ('task','mention','ai','automation','invite','broadcast','system')
          THEN legacy.category ELSE 'system' END,
        legacy.title,
        COALESCE(legacy.body, ''),
        v_action_url,
        legacy.page_id,
        NULL,
        NULL,
        legacy.created_by,
        CASE WHEN legacy.severity = 'critical' THEN 'urgent'
             WHEN legacy.severity = 'warning' THEN 'high'
             ELSE 'normal' END,
        'admin:' || legacy.id::text,
        jsonb_build_object(
          'is_test', legacy.is_test,
          'action_label', v_action_label,
          'action_url', NULLIF(btrim(legacy.action_url), ''),
          'user_notification_id', legacy.id
        )
      );
      IF result IS NOT NULL THEN
        UPDATE public.notifications
          SET severity = legacy.severity,
              action_label = v_action_label
          WHERE id = result
            AND (severity IS DISTINCT FROM legacy.severity OR action_label IS DISTINCT FROM v_action_label);
        ids := array_append(ids, result);
      END IF;
    END LOOP;
  ELSE
    RAISE EXCEPTION 'UNSUPPORTED_EVENT_TYPE' USING ERRCODE = '22023';
  END IF;

  RETURN jsonb_build_object('ids', COALESCE((SELECT jsonb_agg(DISTINCT v) FROM unnest(ids) v), '[]'::jsonb));
END;
$$;

-- Preview recipient count server-side (total + opt-in eligible) before sending
CREATE OR REPLACE FUNCTION public.admin_user_notification_preview_count(
  p_session_token text,
  p_broadcast boolean DEFAULT false,
  p_target_filter jsonb DEFAULT NULL,
  p_min_role text DEFAULT 'support'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
DECLARE
  v_total int := 0;
  v_eligible int := 0;
BEGIN
  PERFORM require_admin_role(p_session_token, p_min_role);

  IF p_broadcast THEN
    SELECT
      count(*)::int,
      count(*) FILTER (
        WHERE COALESCE(p.enabled, true) AND COALESCE(p.in_app_enabled, true)
      )::int
    INTO v_total, v_eligible
    FROM auth.users u
    LEFT JOIN public.notification_preferences p ON p.user_id = u.id;
  ELSIF p_target_filter IS NOT NULL THEN
    SELECT
      count(*)::int,
      count(*) FILTER (
        WHERE COALESCE(p.enabled, true) AND COALESCE(p.in_app_enabled, true)
      )::int
    INTO v_total, v_eligible
    FROM notification_private.resolve_target_users(p_target_filter) r
    LEFT JOIN public.notification_preferences p ON p.user_id = r.user_id;
  END IF;

  RETURN jsonb_build_object('total', COALESCE(v_total, 0), 'eligible', COALESCE(v_eligible, 0));
END;
$$;

REVOKE ALL ON FUNCTION public.admin_user_notification_preview_count(text, boolean, jsonb, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_user_notification_preview_count(text, boolean, jsonb, text) TO anon, authenticated, service_role;

-- Extend admin_user_notification_send with optional CTA, server-side target_filter, and scheduled_at
DROP FUNCTION IF EXISTS public.admin_user_notification_send(text, text, text, text, text, jsonb, boolean, text, boolean, text);

CREATE OR REPLACE FUNCTION public.admin_user_notification_send(
  p_session_token text,
  p_title text,
  p_body text DEFAULT '',
  p_category text DEFAULT 'broadcast',
  p_severity text DEFAULT 'info',
  p_user_ids jsonb DEFAULT NULL,
  p_broadcast boolean DEFAULT false,
  p_page_id text DEFAULT NULL,
  p_is_test boolean DEFAULT false,
  p_min_role text DEFAULT 'admin',
  p_action_label text DEFAULT NULL,
  p_action_url text DEFAULT NULL,
  p_target_filter jsonb DEFAULT NULL,
  p_scheduled_at timestamptz DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
DECLARE
  v_admin_id uuid;
  v_admin_email text;
  v_ids jsonb;
  v_count int;
  v_action_label text := NULLIF(btrim(COALESCE(p_action_label, '')), '');
  v_action_url text := NULLIF(btrim(COALESCE(p_action_url, '')), '');
  v_target_summary text := NULL;
  v_is_scheduled boolean := (p_scheduled_at IS NOT NULL AND p_scheduled_at > now());
BEGIN
  v_admin_id := require_admin_role(p_session_token, p_min_role);
  SELECT email INTO v_admin_email FROM admin_users WHERE id = v_admin_id;

  IF p_title IS NULL OR btrim(p_title) = '' THEN
    RAISE EXCEPTION 'TITLE_REQUIRED' USING ERRCODE = '22023';
  END IF;
  IF p_severity NOT IN ('info','success','warning','critical') THEN
    RAISE EXCEPTION 'INVALID_SEVERITY' USING ERRCODE = '22023';
  END IF;
  IF p_category NOT IN ('task','mention','ai','automation','invite','broadcast','system') THEN
    RAISE EXCEPTION 'INVALID_CATEGORY' USING ERRCODE = '22023';
  END IF;

  IF v_action_label IS NOT NULL AND char_length(v_action_label) > 40 THEN
    RAISE EXCEPTION 'ACTION_LABEL_TOO_LONG' USING ERRCODE = '22023';
  END IF;
  IF v_action_url IS NOT NULL AND NOT notification_private.is_valid_action_url(v_action_url) THEN
    RAISE EXCEPTION 'INVALID_ACTION_URL' USING ERRCODE = '22023';
  END IF;
  IF v_action_label IS NOT NULL AND v_action_url IS NULL THEN
    RAISE EXCEPTION 'ACTION_URL_REQUIRED' USING ERRCODE = '22023';
  END IF;

  IF p_is_test THEN
    IF p_broadcast OR p_target_filter IS NOT NULL OR p_scheduled_at IS NOT NULL
       OR p_user_ids IS NULL OR jsonb_typeof(p_user_ids) <> 'array'
       OR jsonb_array_length(p_user_ids) = 0 THEN
      RAISE EXCEPTION 'TEST_REQUIRES_EXPLICIT_TARGETS'
        USING HINT = 'Test notifications must target explicit user ids and cannot be broadcast, segmented, or scheduled.';
    END IF;
    IF LEFT(btrim(p_title), 6) <> '[TEST]' THEN
      p_title := '[TEST] ' || btrim(p_title);
    END IF;
  END IF;

  IF p_broadcast THEN
    v_target_summary := 'All users';
    WITH ins AS (
      INSERT INTO public.user_notifications
        (user_id, title, body, category, severity, page_id, is_test, created_by, created_by_email,
         action_label, action_url, target_filter, target_summary, scheduled_at)
      VALUES
        (NULL, LEFT(btrim(p_title), 200), LEFT(COALESCE(p_body, ''), 1000), p_category,
         p_severity, NULLIF(p_page_id, '')::uuid, p_is_test, v_admin_id, v_admin_email,
         v_action_label, v_action_url, NULL, v_target_summary, p_scheduled_at)
      RETURNING id
    )
    SELECT jsonb_agg(id), (SELECT count(*)::int FROM auth.users) INTO v_ids, v_count FROM ins;
  ELSIF p_target_filter IS NOT NULL THEN
    IF lower(COALESCE(p_target_filter->>'type', '')) = 'plan' THEN
      v_target_summary := 'Plan: ' || initcap(COALESCE(p_target_filter->>'value', ''));
    ELSIF lower(COALESCE(p_target_filter->>'type', '')) = 'role' THEN
      v_target_summary := 'Role: ' || initcap(COALESCE(p_target_filter->>'value', ''));
    ELSIF lower(COALESCE(p_target_filter->>'type', '')) = 'organization' THEN
      v_target_summary := 'Org: ' || COALESCE(
        (SELECT name FROM public.organizations WHERE id = (p_target_filter->>'value')::uuid),
        COALESCE(p_target_filter->>'value', '')
      );
    ELSE
      RAISE EXCEPTION 'INVALID_TARGET_FILTER' USING ERRCODE = '22023';
    END IF;

    SELECT count(*)::int INTO v_count
    FROM notification_private.resolve_target_users(p_target_filter);

    WITH ins AS (
      INSERT INTO public.user_notifications
        (user_id, title, body, category, severity, page_id, is_test, created_by, created_by_email,
         action_label, action_url, target_filter, target_summary, scheduled_at)
      VALUES
        (NULL, LEFT(btrim(p_title), 200), LEFT(COALESCE(p_body, ''), 1000), p_category,
         p_severity, NULLIF(p_page_id, '')::uuid, false, v_admin_id, v_admin_email,
         v_action_label, v_action_url, p_target_filter, v_target_summary, p_scheduled_at)
      RETURNING id
    )
    SELECT jsonb_agg(id) INTO v_ids FROM ins;
  ELSE
    WITH ins AS (
      INSERT INTO public.user_notifications
        (user_id, title, body, category, severity, page_id, is_test, created_by, created_by_email,
         action_label, action_url, scheduled_at)
      SELECT
        t.value::uuid, LEFT(btrim(p_title), 200), LEFT(COALESCE(p_body, ''), 1000), p_category,
        p_severity, NULLIF(p_page_id, '')::uuid, p_is_test, v_admin_id, v_admin_email,
        v_action_label, v_action_url, p_scheduled_at
      FROM (SELECT value FROM jsonb_array_elements_text(p_user_ids) LIMIT 500) t
      RETURNING id
    )
    SELECT COALESCE(jsonb_agg(id), '[]'::jsonb), count(*) INTO v_ids, v_count FROM ins;

    IF v_count = 0 THEN
      RAISE EXCEPTION 'NO_VALID_TARGETS' USING ERRCODE = '22023';
    END IF;
  END IF;

  PERFORM log_admin_action(
    v_admin_id,
    CASE WHEN p_is_test THEN 'test_user_notification'
         WHEN v_is_scheduled THEN 'schedule_user_notification'
         ELSE 'send_user_notification' END,
    'user_notification',
    (v_ids->>0),
    LEFT(btrim(p_title), 200),
    jsonb_build_object(
      'broadcast', p_broadcast,
      'severity', p_severity,
      'category', p_category,
      'is_test', p_is_test,
      'action_label', v_action_label,
      'action_url', v_action_url,
      'target_filter', p_target_filter,
      'scheduled_at', p_scheduled_at,
      'targets', COALESCE(v_target_summary, v_count::text)
    )
  );

  RETURN jsonb_build_object(
    'ids', v_ids,
    'count', v_count,
    'broadcast', p_broadcast,
    'scheduled', v_is_scheduled
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_user_notification_send(text, text, text, text, text, jsonb, boolean, text, boolean, text, text, text, jsonb, timestamptz) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_user_notification_send(text, text, text, text, text, jsonb, boolean, text, boolean, text, text, text, jsonb, timestamptz) TO anon, authenticated, service_role;

-- Cancel a pending scheduled announcement before it fires
CREATE OR REPLACE FUNCTION public.admin_user_notification_cancel(
  p_session_token text,
  p_notification_id uuid,
  p_min_role text DEFAULT 'admin'
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
DECLARE
  v_admin_id uuid;
  v_title text;
BEGIN
  v_admin_id := require_admin_role(p_session_token, p_min_role);

  UPDATE public.user_notifications
    SET cancelled_at = now()
    WHERE id = p_notification_id
      AND scheduled_at IS NOT NULL
      AND dispatched_at IS NULL
      AND cancelled_at IS NULL
    RETURNING title INTO v_title;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  PERFORM log_admin_action(
    v_admin_id,
    'cancel_user_notification',
    'user_notification',
    p_notification_id::text,
    v_title,
    jsonb_build_object('cancelled', true)
  );
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_user_notification_cancel(text, uuid, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_user_notification_cancel(text, uuid, text) TO anon, authenticated, service_role;

-- Worker processor for due scheduled announcements (called by notification-worker every 5m)
CREATE OR REPLACE FUNCTION public.notification_process_scheduled_announcements(p_limit integer DEFAULT 50)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  r record;
  affected integer := 0;
BEGIN
  FOR r IN
    SELECT id
    FROM public.user_notifications
    WHERE scheduled_at IS NOT NULL
      AND scheduled_at <= now()
      AND dispatched_at IS NULL
      AND cancelled_at IS NULL
    ORDER BY scheduled_at, id
    LIMIT LEAST(GREATEST(p_limit, 1), 200)
    FOR UPDATE SKIP LOCKED
  LOOP
    UPDATE public.user_notifications
      SET dispatched_at = now()
      WHERE id = r.id;
    PERFORM notification_private.create_event(jsonb_build_object('type', 'admin.sent', 'source_id', r.id));
    affected := affected + 1;
  END LOOP;
  RETURN affected;
END;
$$;

REVOKE ALL ON FUNCTION public.notification_process_scheduled_announcements(integer) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.notification_process_scheduled_announcements(integer) TO service_role;

-- Also extend test admin_notification_platform_send to accept optional CTA
DROP FUNCTION IF EXISTS public.admin_notification_platform_send(text, jsonb, text, text, text, boolean);

CREATE OR REPLACE FUNCTION public.admin_notification_platform_send(
  p_session_token text,
  p_user_ids jsonb,
  p_title text,
  p_body text DEFAULT '',
  p_category text DEFAULT 'system',
  p_is_test boolean DEFAULT true,
  p_action_label text DEFAULT NULL,
  p_action_url text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_admin uuid := public.require_admin_role(p_session_token, 'admin');
  v_raw text;
  v_uid uuid;
  v_id uuid;
  v_ids uuid[] := '{}';
  v_title text;
  v_action_label text := NULLIF(btrim(COALESCE(p_action_label, '')), '');
  v_action_url text := NULLIF(btrim(COALESCE(p_action_url, '')), '');
BEGIN
  IF NOT p_is_test THEN RAISE EXCEPTION 'TEST_ONLY_ENDPOINT' USING ERRCODE = '22023'; END IF;
  IF p_title IS NULL OR btrim(p_title) = '' THEN RAISE EXCEPTION 'TITLE_REQUIRED' USING ERRCODE = '22023'; END IF;
  IF p_category NOT IN ('task','mention','ai','automation','invite','broadcast','system') THEN
    RAISE EXCEPTION 'INVALID_CATEGORY' USING ERRCODE = '22023';
  END IF;
  IF v_action_label IS NOT NULL AND char_length(v_action_label) > 40 THEN
    RAISE EXCEPTION 'ACTION_LABEL_TOO_LONG' USING ERRCODE = '22023';
  END IF;
  IF v_action_url IS NOT NULL AND NOT notification_private.is_valid_action_url(v_action_url) THEN
    RAISE EXCEPTION 'INVALID_ACTION_URL' USING ERRCODE = '22023';
  END IF;
  IF p_user_ids IS NULL OR jsonb_typeof(p_user_ids) <> 'array' OR jsonb_array_length(p_user_ids) = 0 THEN
    RAISE EXCEPTION 'TEST_REQUIRES_EXPLICIT_TARGETS' USING ERRCODE = '22023';
  END IF;

  v_title := CASE WHEN left(btrim(p_title), 6) = '[TEST]' THEN btrim(p_title) ELSE '[TEST] ' || btrim(p_title) END;

  FOR v_raw IN SELECT value FROM jsonb_array_elements_text(p_user_ids) LIMIT 10 LOOP
    v_uid := notification_private.resolve_user(v_raw);
    IF v_uid IS NULL THEN CONTINUE; END IF;
    v_id := notification_private.emit(
      v_uid,
      p_category,
      p_category,
      left(v_title, 200),
      left(COALESCE(p_body, ''), 1000),
      COALESCE(v_action_url, '/my-workspace'),
      NULL,
      NULL,
      NULL,
      v_admin,
      'normal',
      'admin-test:' || gen_random_uuid()::text,
      jsonb_build_object('is_test', true, 'action_label', v_action_label, 'action_url', v_action_url)
    );
    IF v_id IS NOT NULL THEN
      UPDATE public.notifications
        SET action_label = v_action_label
        WHERE id = v_id AND action_label IS DISTINCT FROM v_action_label;
      v_ids := array_append(v_ids, v_id);
    END IF;
  END LOOP;

  IF COALESCE(array_length(v_ids, 1), 0) = 0 THEN RAISE EXCEPTION 'NO_VALID_TARGETS' USING ERRCODE = '22023'; END IF;

  PERFORM public.log_admin_action(
    v_admin,
    'test_notification_platform',
    'notification',
    v_ids[1]::text,
    v_title,
    jsonb_build_object('count', array_length(v_ids, 1), 'category', p_category, 'action_label', v_action_label, 'action_url', v_action_url)
  );
  RETURN jsonb_build_object('ids', to_jsonb(v_ids), 'count', array_length(v_ids, 1));
END;
$$;

REVOKE ALL ON FUNCTION public.admin_notification_platform_send(text, jsonb, text, text, text, boolean, text, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_notification_platform_send(text, jsonb, text, text, text, boolean, text, text) TO anon, authenticated, service_role;

-- Update overview RPC with targeting, CTA, recipient_count, and scheduled/cancelled status
CREATE OR REPLACE FUNCTION public.admin_user_notification_overview(p_session_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
DECLARE
  v_admin_id uuid;
  v_result jsonb;
BEGIN
  v_admin_id := require_admin_role(p_session_token, 'support');

  WITH s AS (
    SELECT
      CASE
        WHEN n.cancelled_at IS NOT NULL THEN 0
        WHEN n.scheduled_at IS NOT NULL AND n.dispatched_at IS NULL THEN 0
        WHEN n.user_id IS NULL AND n.target_filter IS NOT NULL THEN
          (SELECT count(*) FROM notification_private.resolve_target_users(n.target_filter))
        WHEN n.user_id IS NULL THEN (SELECT count(*) FROM auth.users)
        ELSE 1
      END AS recipients,
      (SELECT count(*) FROM public.user_notification_reads r WHERE r.notification_id = n.id) AS reads
    FROM public.user_notifications n
    WHERE n.created_at > now() - interval '30 days'
  )
  SELECT jsonb_build_object(
    'kpis', jsonb_build_object(
      'sent_30d', (SELECT count(*) FROM public.user_notifications WHERE created_at > now() - interval '30 days' AND cancelled_at IS NULL),
      'broadcasts_30d', (SELECT count(*) FROM public.user_notifications WHERE user_id IS NULL AND target_filter IS NULL AND created_at > now() - interval '30 days' AND cancelled_at IS NULL),
      'tests_30d', (SELECT count(*) FROM public.user_notifications WHERE is_test AND created_at > now() - interval '30 days'),
      'recipients_30d', COALESCE((SELECT SUM(recipients) FROM s), 0),
      'read_rate_30d', (
        SELECT CASE WHEN COALESCE(SUM(recipients), 0) = 0 THEN NULL
               ELSE ROUND(100.0 * SUM(reads) / SUM(recipients))::int END
        FROM s
      )
    ),
    'recent', COALESCE((
      SELECT jsonb_agg(row_to_json(x) ORDER BY x.created_at DESC)
      FROM (
        SELECT
          n.id,
          n.title,
          n.body,
          n.category,
          n.severity,
          n.is_test,
          n.created_by_email,
          n.created_at,
          (n.user_id IS NULL AND n.target_filter IS NULL) AS broadcast,
          COALESCE(
            n.target_summary,
            CASE WHEN n.user_id IS NULL THEN 'All users'
                 ELSE COALESCE((SELECT up.user_name FROM user_profiles up WHERE up.id = n.user_id), n.user_id::text) END
          ) AS target_label,
          (SELECT count(*) FROM public.user_notification_reads r WHERE r.notification_id = n.id) AS read_count,
          CASE
            WHEN n.user_id IS NULL AND n.target_filter IS NOT NULL THEN
              (SELECT count(*)::int FROM notification_private.resolve_target_users(n.target_filter))
            WHEN n.user_id IS NULL THEN (SELECT count(*)::int FROM auth.users)
            ELSE 1
          END AS recipient_count,
          n.action_label,
          n.action_url,
          n.target_filter,
          n.scheduled_at,
          n.dispatched_at,
          n.cancelled_at,
          CASE
            WHEN n.cancelled_at IS NOT NULL THEN 'cancelled'
            WHEN n.scheduled_at IS NOT NULL AND n.dispatched_at IS NULL THEN 'scheduled'
            ELSE 'sent'
          END AS status
        FROM public.user_notifications n
        ORDER BY n.created_at DESC
        LIMIT 50
      ) x
    ), '[]'::jsonb)
  ) INTO v_result;

  RETURN v_result;
END;
$$;
