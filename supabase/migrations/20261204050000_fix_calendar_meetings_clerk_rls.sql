-- Fix 22P02 ("invalid input syntax for type uuid: user_...") when Web Clerk
-- JWTs hit calendar_events, meetings, or team_daily_checkins.
-- auth.uid() casts auth.jwt()->>'sub' to uuid and throws on Clerk user_* IDs
-- before COALESCE can fall back; notification_private.current_user_id() safely
-- resolves both Supabase UUIDs and Clerk text IDs.

ALTER TABLE public.calendar_events
  ALTER COLUMN user_id SET DEFAULT notification_private.current_user_id();

ALTER TABLE public.meetings
  ALTER COLUMN user_id SET DEFAULT notification_private.current_user_id();

ALTER TABLE public.team_daily_checkins
  ALTER COLUMN user_id SET DEFAULT notification_private.current_user_id();

DROP POLICY IF EXISTS calendar_events_own ON public.calendar_events;
CREATE POLICY calendar_events_own ON public.calendar_events
  FOR ALL TO authenticated
  USING (user_id = notification_private.current_user_id())
  WITH CHECK (user_id = notification_private.current_user_id());

DROP POLICY IF EXISTS meetings_own ON public.meetings;
CREATE POLICY meetings_own ON public.meetings
  FOR ALL TO authenticated
  USING (user_id = notification_private.current_user_id())
  WITH CHECK (user_id = notification_private.current_user_id());
