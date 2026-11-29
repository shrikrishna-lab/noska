-- Fix admin notifications & user notifications platform
-- 1. Drop broken duplicate overload of admin_notification_platform_send (text[] + jsonb_typeof mismatch)
DROP FUNCTION IF EXISTS public.admin_notification_platform_send(
  text, text[], text, text, text, boolean, text, text
);

-- 2. Trigger function to populate public.admin_notifications on real system events
CREATE OR REPLACE FUNCTION public.notify_admin_on_system_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF TG_TABLE_NAME = 'user_profiles' THEN
    INSERT INTO public.admin_notifications (
      type, title, message, description, category, source, severity, status,
      entity_type, entity_id, action_url, metadata
    ) VALUES (
      'auth',
      'New user joined: ' || COALESCE(NULLIF(NEW.user_name, ''), NULLIF(NEW.username, ''), NULLIF(NEW.email, ''), NEW.id::text),
      COALESCE(NEW.email, NEW.user_id, NEW.id::text),
      'A new user profile was created.',
      'users',
      'auth',
      'info',
      'unread',
      'user_profile',
      NEW.id::text,
      '/users/' || NEW.id::text,
      jsonb_build_object('email', NEW.email, 'username', NEW.username, 'clerk_user_id', NEW.user_id)
    );
  ELSIF TG_TABLE_NAME = 'support_tickets' THEN
    INSERT INTO public.admin_notifications (
      type, title, message, description, category, source, severity, status,
      entity_type, entity_id, action_url, metadata
    ) VALUES (
      'system',
      'Support ticket' || COALESCE(' #' || NEW.ticket_number::text, '') || ': ' || COALESCE(NULLIF(NEW.subject, ''), 'New request'),
      COALESCE(LEFT(NEW.description, 240), COALESCE(NEW.email, '')),
      NEW.description,
      'support',
      'system',
      CASE WHEN lower(COALESCE(NEW.priority, '')) IN ('urgent', 'high') THEN 'warning' ELSE 'info' END,
      'unread',
      'support_ticket',
      NEW.id::text,
      '/support',
      jsonb_build_object('email', NEW.email, 'priority', NEW.priority, 'ticket_number', NEW.ticket_number)
    );
  ELSIF TG_TABLE_NAME = 'feedback' THEN
    INSERT INTO public.admin_notifications (
      type, title, message, description, category, source, severity, status,
      entity_type, entity_id, action_url, metadata
    ) VALUES (
      'feedback',
      'New feedback' || COALESCE(' (' || NEW.category || ')', ''),
      COALESCE(LEFT(NEW.message, 240), COALESCE(NEW.email, '')),
      NEW.message,
      'feedback',
      'system',
      CASE WHEN NEW.rating IS NOT NULL AND NEW.rating <= 2 THEN 'warning' ELSE 'info' END,
      'unread',
      'feedback',
      NEW.id::text,
      '/feedback',
      jsonb_build_object('email', NEW.email, 'rating', NEW.rating, 'category', NEW.category)
    );
  END IF;
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_admin_notify_user_signup ON public.user_profiles;
CREATE TRIGGER trg_admin_notify_user_signup
  AFTER INSERT ON public.user_profiles
  FOR EACH ROW EXECUTE FUNCTION public.notify_admin_on_system_event();

DROP TRIGGER IF EXISTS trg_admin_notify_support_ticket ON public.support_tickets;
CREATE TRIGGER trg_admin_notify_support_ticket
  AFTER INSERT ON public.support_tickets
  FOR EACH ROW EXECUTE FUNCTION public.notify_admin_on_system_event();

DROP TRIGGER IF EXISTS trg_admin_notify_feedback ON public.feedback;
CREATE TRIGGER trg_admin_notify_feedback
  AFTER INSERT ON public.feedback
  FOR EACH ROW EXECUTE FUNCTION public.notify_admin_on_system_event();

-- 3. Backfill recent real events into public.admin_notifications (idempotent)
INSERT INTO public.admin_notifications (
  type, title, message, description, category, source, severity, status,
  entity_type, entity_id, action_url, metadata, created_at
)
SELECT
  'auth',
  'New user joined: ' || COALESCE(NULLIF(u.user_name, ''), NULLIF(u.username, ''), NULLIF(u.email, ''), u.id::text),
  COALESCE(u.email, u.user_id, u.id::text),
  'A new user profile was created.',
  'users',
  'auth',
  'info',
  'unread',
  'user_profile',
  u.id::text,
  '/users/' || u.id::text,
  jsonb_build_object('email', u.email, 'username', u.username, 'clerk_user_id', u.user_id),
  COALESCE(u.created_at, now())
FROM public.user_profiles u
WHERE NOT EXISTS (
  SELECT 1 FROM public.admin_notifications a
  WHERE a.entity_type = 'user_profile' AND a.entity_id = u.id::text
)
ORDER BY u.created_at DESC NULLS LAST
LIMIT 10;

INSERT INTO public.admin_notifications (
  type, title, message, description, category, source, severity, status,
  entity_type, entity_id, action_url, metadata, created_at
)
SELECT
  'system',
  'Support ticket' || COALESCE(' #' || s.ticket_number::text, '') || ': ' || COALESCE(NULLIF(s.subject, ''), 'New request'),
  COALESCE(LEFT(s.description, 240), COALESCE(s.email, '')),
  s.description,
  'support',
  'system',
  CASE WHEN lower(COALESCE(s.priority, '')) IN ('urgent', 'high') THEN 'warning' ELSE 'info' END,
  'unread',
  'support_ticket',
  s.id::text,
  '/support',
  jsonb_build_object('email', s.email, 'priority', s.priority, 'ticket_number', s.ticket_number),
  COALESCE(s.created_at, now())
FROM public.support_tickets s
WHERE NOT EXISTS (
  SELECT 1 FROM public.admin_notifications a
  WHERE a.entity_type = 'support_ticket' AND a.entity_id = s.id::text
)
ORDER BY s.created_at DESC NULLS LAST
LIMIT 10;

INSERT INTO public.admin_notifications (
  type, title, message, description, category, source, severity, status,
  entity_type, entity_id, action_url, metadata, created_at
)
SELECT
  'feedback',
  'New feedback' || COALESCE(' (' || f.category || ')', ''),
  COALESCE(LEFT(f.message, 240), COALESCE(f.email, '')),
  f.message,
  'feedback',
  'system',
  CASE WHEN f.rating IS NOT NULL AND f.rating <= 2 THEN 'warning' ELSE 'info' END,
  'unread',
  'feedback',
  f.id::text,
  '/feedback',
  jsonb_build_object('email', f.email, 'rating', f.rating, 'category', f.category),
  COALESCE(f.created_at, now())
FROM public.feedback f
WHERE NOT EXISTS (
  SELECT 1 FROM public.admin_notifications a
  WHERE a.entity_type = 'feedback' AND a.entity_id = f.id::text
)
ORDER BY f.created_at DESC NULLS LAST
LIMIT 10;
