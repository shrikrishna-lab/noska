-- Phase 1: Upgrade public.calendar_events with multi-source dedup, attendees, recurrence,
-- timezone, range indexes, and Supabase Realtime publication.

ALTER TABLE public.calendar_events
  ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'noska',
  ADD COLUMN IF NOT EXISTS source_event_id text,
  ADD COLUMN IF NOT EXISTS source_calendar_id text,
  ADD COLUMN IF NOT EXISTS attendees jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS recurrence_rule text,
  ADD COLUMN IF NOT EXISTS timezone text NOT NULL DEFAULT 'UTC';

CREATE UNIQUE INDEX IF NOT EXISTS calendar_events_user_source_dedup_idx
  ON public.calendar_events (user_id, source, source_event_id)
  WHERE source_event_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS calendar_events_workspace_start_idx
  ON public.calendar_events (workspace_id, start_time);

CREATE INDEX IF NOT EXISTS calendar_events_source_event_idx
  ON public.calendar_events (source_event_id)
  WHERE source_event_id IS NOT NULL;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.calendar_events;
EXCEPTION
  WHEN duplicate_object THEN NULL;
  WHEN undefined_object THEN NULL;
END $$;
