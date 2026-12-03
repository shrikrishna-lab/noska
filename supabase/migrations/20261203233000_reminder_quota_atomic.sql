-- Atomic reminder email quota reservation inside claim_reminder_email + release helper,
-- plus narrowly authorized give_team_kudos RPC for workspace members.
--
-- Rollback:
--   DROP FUNCTION IF EXISTS public.give_team_kudos(text);
--   DROP FUNCTION IF EXISTS public.release_reminder_email_claim(uuid, text, uuid);
--   DROP FUNCTION IF EXISTS public.claim_reminder_email(uuid, uuid, text);

DROP FUNCTION IF EXISTS public.claim_reminder_email(uuid, uuid, text);

CREATE OR REPLACE FUNCTION public.claim_reminder_email(
  p_reminder_id uuid,
  p_user_id uuid,
  p_claim_token text
)
RETURNS TABLE (
  id uuid,
  user_id uuid,
  title text,
  body text,
  remind_at timestamptz,
  status text,
  email_notify boolean,
  delivered_at timestamptz,
  log_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_hour_count integer;
  v_day_count integer;
  v_log_id uuid;
  v_row record;
BEGIN
  -- Serialize quota checks + claim per user
  PERFORM pg_advisory_xact_lock(hashtext(p_user_id::text));

  SELECT count(*) INTO v_hour_count
  FROM public.reminder_email_log l
  WHERE l.user_id = p_user_id AND l.sent_at >= now() - interval '1 hour';

  IF v_hour_count >= 10 THEN
    RETURN;
  END IF;

  SELECT count(*) INTO v_day_count
  FROM public.reminder_email_log l
  WHERE l.user_id = p_user_id AND l.sent_at >= now() - interval '24 hours';

  IF v_day_count >= 30 THEN
    RETURN;
  END IF;

  UPDATE public.reminders r
  SET
    email_claim_token = p_claim_token,
    email_claimed_at = now(),
    updated_at = now()
  WHERE r.id = p_reminder_id
    AND r.user_id = p_user_id
    AND r.status = 'pending'
    AND r.delivered_at IS NULL
    AND r.email_notify = true
    AND (
      r.email_claim_token IS NULL
      OR r.email_claimed_at IS NULL
      OR r.email_claimed_at < now() - interval '2 minutes'
    )
  RETURNING r.id, r.user_id, r.title, r.body, r.remind_at, r.status, r.email_notify, r.delivered_at
  INTO v_row;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  INSERT INTO public.reminder_email_log (user_id, reminder_id, sent_at)
  VALUES (p_user_id, p_reminder_id, now())
  RETURNING reminder_email_log.id INTO v_log_id;

  RETURN QUERY SELECT v_row.id, v_row.user_id, v_row.title, v_row.body, v_row.remind_at, v_row.status, v_row.email_notify, v_row.delivered_at, v_log_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.release_reminder_email_claim(
  p_reminder_id uuid,
  p_claim_token text,
  p_log_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.reminders
  SET email_claim_token = NULL, email_claimed_at = NULL, updated_at = now()
  WHERE id = p_reminder_id AND email_claim_token = p_claim_token;

  IF p_log_id IS NOT NULL THEN
    DELETE FROM public.reminder_email_log WHERE id = p_log_id;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.give_team_kudos(p_checkin_id text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sub text := public.fn_current_sub();
  v_uid uuid := COALESCE(auth.uid(), notification_private.current_user_id());
  v_next integer;
BEGIN
  IF v_sub IS NULL AND v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  UPDATE public.team_daily_checkins c
  SET kudos_count = COALESCE(c.kudos_count, 0) + 1
  WHERE c.id = p_checkin_id
    AND (
      (c.workspace_id IS NULL AND (c.user_id = v_uid OR c.user_id::text = v_sub))
      OR (
        c.workspace_id IS NOT NULL AND c.workspace_id <> '' AND EXISTS (
          SELECT 1 FROM public.workspaces w
          WHERE w.id::text = c.workspace_id
            AND w.deleted_at IS NULL
            AND (w.owner_id = v_sub OR public.fn_is_workspace_member(w.id, v_sub))
        )
      )
    )
  RETURNING c.kudos_count INTO v_next;

  RETURN v_next;
END;
$$;
