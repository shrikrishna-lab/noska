-- Calendar Events & Meetings tables with RLS for authenticated workspace users

CREATE TABLE IF NOT EXISTS public.calendar_events (
  id text PRIMARY KEY,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  workspace_id text,
  title text NOT NULL,
  description text DEFAULT '',
  start_time timestamptz NOT NULL,
  end_time timestamptz NOT NULL,
  color text NOT NULL DEFAULT 'blue',
  category text NOT NULL DEFAULT 'Tasks',
  status text NOT NULL DEFAULT 'confirmed',
  reminder boolean NOT NULL DEFAULT false,
  reminder_minutes integer NOT NULL DEFAULT 15,
  page_id text,
  meeting_id text,
  tags text[] DEFAULT '{}',
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS calendar_events_user_start_idx
  ON public.calendar_events (user_id, start_time);

ALTER TABLE public.calendar_events ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'calendar_events' AND policyname = 'calendar_events_own'
  ) THEN
    CREATE POLICY calendar_events_own ON public.calendar_events
      FOR ALL TO authenticated
      USING (user_id = auth.uid())
      WITH CHECK (user_id = auth.uid());
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.meetings (
  id text PRIMARY KEY,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  workspace_id text,
  title text NOT NULL,
  description text DEFAULT '',
  start_time timestamptz NOT NULL,
  end_time timestamptz NOT NULL,
  duration_minutes integer NOT NULL DEFAULT 30,
  platform text NOT NULL DEFAULT 'google_meet',
  meeting_url text DEFAULT '',
  status text NOT NULL DEFAULT 'scheduled',
  attendees text[] DEFAULT '{}',
  agenda text[] DEFAULT '{}',
  notes text DEFAULT '',
  summary text DEFAULT '',
  transcript jsonb DEFAULT '[]'::jsonb,
  action_items jsonb DEFAULT '[]'::jsonb,
  page_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS meetings_user_start_idx
  ON public.meetings (user_id, start_time);

ALTER TABLE public.meetings ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'meetings' AND policyname = 'meetings_own'
  ) THEN
    CREATE POLICY meetings_own ON public.meetings
      FOR ALL TO authenticated
      USING (user_id = auth.uid())
      WITH CHECK (user_id = auth.uid());
  END IF;
END $$;
