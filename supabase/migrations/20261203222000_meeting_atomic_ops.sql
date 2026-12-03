-- Atomic meeting cancel/delete RPCs so meeting rows and their linked calendar_events
-- copy are updated/removed in a single database transaction.
--
-- Rollback:
--   DROP FUNCTION IF EXISTS public.cancel_meeting_atomic(text);
--   DROP FUNCTION IF EXISTS public.delete_meeting_atomic(text);

CREATE OR REPLACE FUNCTION public.cancel_meeting_atomic(p_meeting_id text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := COALESCE(auth.uid(), notification_private.current_user_id());
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  UPDATE public.meetings
  SET status = 'cancelled', updated_at = now()
  WHERE id = p_meeting_id AND user_id = v_uid;

  DELETE FROM public.calendar_events
  WHERE user_id = v_uid
    AND (id = 'meeting-' || p_meeting_id OR meeting_id = p_meeting_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_meeting_atomic(p_meeting_id text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := COALESCE(auth.uid(), notification_private.current_user_id());
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  DELETE FROM public.meetings
  WHERE id = p_meeting_id AND user_id = v_uid;

  DELETE FROM public.calendar_events
  WHERE user_id = v_uid
    AND (id = 'meeting-' || p_meeting_id OR meeting_id = p_meeting_id);
END;
$$;
