-- Allow both Supabase/Desktop UUID auth.uid() and Web Clerk JWTs (resolved via
-- notification_private.current_user_id()) on calendar_events, meetings, and team_daily_checkins.
--
-- Rollback:
--   ALTER TABLE public.calendar_events ALTER COLUMN user_id SET DEFAULT auth.uid();
--   ALTER TABLE public.meetings ALTER COLUMN user_id SET DEFAULT auth.uid();
--   DROP POLICY IF EXISTS calendar_events_own ON public.calendar_events;
--   CREATE POLICY calendar_events_own ON public.calendar_events FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
--   DROP POLICY IF EXISTS meetings_own ON public.meetings;
--   CREATE POLICY meetings_own ON public.meetings FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

ALTER TABLE public.calendar_events
  ALTER COLUMN user_id SET DEFAULT COALESCE(auth.uid(), notification_private.current_user_id());

ALTER TABLE public.meetings
  ALTER COLUMN user_id SET DEFAULT COALESCE(auth.uid(), notification_private.current_user_id());

ALTER TABLE public.team_daily_checkins
  ALTER COLUMN user_id SET DEFAULT COALESCE(auth.uid(), notification_private.current_user_id());

DROP POLICY IF EXISTS calendar_events_own ON public.calendar_events;
CREATE POLICY calendar_events_own ON public.calendar_events
  FOR ALL TO authenticated
  USING (user_id = COALESCE(auth.uid(), notification_private.current_user_id()))
  WITH CHECK (user_id = COALESCE(auth.uid(), notification_private.current_user_id()));

DROP POLICY IF EXISTS meetings_own ON public.meetings;
CREATE POLICY meetings_own ON public.meetings
  FOR ALL TO authenticated
  USING (user_id = COALESCE(auth.uid(), notification_private.current_user_id()))
  WITH CHECK (user_id = COALESCE(auth.uid(), notification_private.current_user_id()));
