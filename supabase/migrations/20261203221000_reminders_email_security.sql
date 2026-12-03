-- Reminder email security, opt-out persistence, shared claim/dedup, and per-account rate limit log.
--
-- Rollback:
--   DROP FUNCTION IF EXISTS public.claim_reminder_email(uuid, uuid, text);
--   DROP TABLE IF EXISTS public.reminder_email_log;
--   ALTER TABLE public.reminders DROP COLUMN IF EXISTS email_notify, DROP COLUMN IF EXISTS email_claim_token, DROP COLUMN IF EXISTS email_claimed_at;

ALTER TABLE public.reminders
  ADD COLUMN IF NOT EXISTS email_notify boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS email_claim_token text,
  ADD COLUMN IF NOT EXISTS email_claimed_at timestamptz;

CREATE TABLE IF NOT EXISTS public.reminder_email_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  reminder_id uuid NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS reminder_email_log_user_sent_idx
  ON public.reminder_email_log (user_id, sent_at DESC);

ALTER TABLE public.reminder_email_log ENABLE ROW LEVEL SECURITY;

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
  delivered_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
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
  RETURNING r.id, r.user_id, r.title, r.body, r.remind_at, r.status, r.email_notify, r.delivered_at;
END;
$$;
