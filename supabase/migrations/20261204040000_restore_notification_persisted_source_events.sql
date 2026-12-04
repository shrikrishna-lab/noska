-- ============================================================================
-- Restore integration.updated, automation.run.updated, and agent.run.updated
-- event handling in notification_private.create_event(jsonb) so triggers on
-- user_connections, automation_runs, and agent_runs do not raise
-- UNSUPPORTED_EVENT_TYPE (22023).
-- ============================================================================

CREATE OR REPLACE FUNCTION notification_private.create_event(p_event jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_type text := p_event->>'type';
  v_source uuid := (p_event->>'source_id')::uuid;
  ids uuid[] := '{}';
  result uuid;
  c record;
  i record;
  rem record;
  legacy record;
  uc record;
  ar record;
  ag record;
  target uuid;
  recipient uuid;
  v_action_url text;
  v_action_label text;
BEGIN
  IF v_type = 'integration.updated' THEN
    SELECT * INTO uc FROM public.user_connections WHERE id = v_source;
    IF NOT FOUND THEN RETURN jsonb_build_object('ids', '[]'::jsonb); END IF;
    recipient := notification_private.resolve_user(uc.user_id);
    IF recipient IS NULL OR uc.status NOT IN ('expired', 'revoked') THEN
      RETURN jsonb_build_object('ids', '[]'::jsonb);
    END IF;
    result := notification_private.emit(
      recipient,
      'system',
      'system',
      'Integration connection ' || uc.status,
      'Open Integrations to review or reconnect this service.',
      '/my-workspace',
      NULL,
      NULL,
      NULL,
      NULL,
      'high',
      'integration.updated:' || uc.id::text || ':' || uc.status,
      jsonb_build_object('connection_id', uc.id, 'status', uc.status)
    );
    IF result IS NOT NULL THEN ids := array_append(ids, result); END IF;

  ELSIF v_type = 'automation.run.updated' THEN
    SELECT * INTO ar FROM public.automation_runs WHERE id = v_source;
    IF NOT FOUND THEN RETURN jsonb_build_object('ids', '[]'::jsonb); END IF;
    recipient := notification_private.resolve_user(ar.owner_id);
    IF recipient IS NULL OR ar.status NOT IN ('completed', 'failed', 'timed_out', 'waiting_approval') THEN
      RETURN jsonb_build_object('ids', '[]'::jsonb);
    END IF;
    result := notification_private.emit(
      recipient,
      'automation',
      'automation',
      'Automation ' || replace(ar.status, '_', ' '),
      'Open Automations to review the latest run.',
      '/my-workspace',
      NULL,
      NULL,
      NULL,
      NULL,
      CASE WHEN ar.status IN ('failed', 'timed_out', 'waiting_approval') THEN 'high' ELSE 'normal' END,
      'automation.run.updated:' || ar.id::text || ':' || ar.status,
      jsonb_build_object('run_id', ar.id, 'status', ar.status)
    );
    IF result IS NOT NULL THEN ids := array_append(ids, result); END IF;

  ELSIF v_type = 'agent.run.updated' THEN
    SELECT * INTO ag FROM public.agent_runs WHERE id = v_source;
    IF NOT FOUND THEN RETURN jsonb_build_object('ids', '[]'::jsonb); END IF;
    recipient := notification_private.resolve_user(ag.user_id);
    IF recipient IS NULL OR ag.status NOT IN ('completed', 'failed', 'timed_out', 'waiting_approval') THEN
      RETURN jsonb_build_object('ids', '[]'::jsonb);
    END IF;
    result := notification_private.emit(
      recipient,
      'ai',
      'ai',
      'AI run ' || replace(ag.status, '_', ' '),
      'Open Agents to review the latest run.',
      '/my-workspace',
      NULL,
      NULL,
      NULL,
      NULL,
      CASE WHEN ag.status IN ('failed', 'timed_out', 'waiting_approval') THEN 'high' ELSE 'normal' END,
      'agent.run.updated:' || ag.id::text || ':' || ag.status,
      jsonb_build_object('run_id', ag.id, 'status', ag.status)
    );
    IF result IS NOT NULL THEN ids := array_append(ids, result); END IF;

  ELSIF v_type = 'comment.created' THEN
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
$function$;
