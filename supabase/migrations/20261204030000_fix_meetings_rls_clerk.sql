-- ============================================================================
-- Fix meetings_own RLS policy: avoid auth.uid() crashing with 22P02 on Clerk
-- non-UUID JWT subjects (e.g. "user_3HE..."). Use notification_private.current_user_id()
-- which safely resolves both GoTrue UUIDs and Clerk user IDs.
-- ============================================================================

DROP POLICY IF EXISTS meetings_own ON public.meetings;
CREATE POLICY meetings_own ON public.meetings
  FOR ALL
  USING (user_id = notification_private.current_user_id())
  WITH CHECK (user_id = notification_private.current_user_id());
