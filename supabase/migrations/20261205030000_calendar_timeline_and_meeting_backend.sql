-- Fix meeting atomic RPCs for Clerk JWTs (avoid auth.uid() 22P02 cast error)
-- and add DB persistence tables for Timeline Projects and Meeting Folders.

CREATE OR REPLACE FUNCTION public.cancel_meeting_atomic(p_meeting_id text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := notification_private.current_user_id();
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
  v_uid uuid := notification_private.current_user_id();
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

-- Timeline Projects (Timelines tab in Calendar)
CREATE TABLE IF NOT EXISTS public.timeline_projects (
  id text PRIMARY KEY,
  user_id uuid NOT NULL DEFAULT notification_private.current_user_id(),
  workspace_id text,
  name text NOT NULL,
  kind text NOT NULL DEFAULT 'Product',
  lanes jsonb NOT NULL DEFAULT '[]'::jsonb,
  members jsonb NOT NULL DEFAULT '[]'::jsonb,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS timeline_projects_user_ws_idx
  ON public.timeline_projects (user_id, workspace_id, updated_at DESC);

ALTER TABLE public.timeline_projects ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS timeline_projects_own ON public.timeline_projects;
CREATE POLICY timeline_projects_own ON public.timeline_projects
  FOR ALL TO authenticated
  USING (user_id = notification_private.current_user_id())
  WITH CHECK (user_id = notification_private.current_user_id());

-- Meeting Folders (MeetingsHub sidebar folders)
CREATE TABLE IF NOT EXISTS public.meeting_folders (
  id text PRIMARY KEY,
  user_id uuid NOT NULL DEFAULT notification_private.current_user_id(),
  workspace_id text,
  name text NOT NULL,
  color text NOT NULL DEFAULT 'charcoal',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS meeting_folders_user_ws_idx
  ON public.meeting_folders (user_id, workspace_id);

ALTER TABLE public.meeting_folders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS meeting_folders_own ON public.meeting_folders;
CREATE POLICY meeting_folders_own ON public.meeting_folders
  FOR ALL TO authenticated
  USING (user_id = notification_private.current_user_id())
  WITH CHECK (user_id = notification_private.current_user_id());

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.timeline_projects;
EXCEPTION
  WHEN duplicate_object THEN NULL;
  WHEN undefined_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.meeting_folders;
EXCEPTION
  WHEN duplicate_object THEN NULL;
  WHEN undefined_object THEN NULL;
END $$;
