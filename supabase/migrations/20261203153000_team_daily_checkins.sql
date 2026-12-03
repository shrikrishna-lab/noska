-- Team Daily Check-ins table with RLS for authenticated workspace members

CREATE TABLE IF NOT EXISTS public.team_daily_checkins (
  id text PRIMARY KEY,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  workspace_id text,
  entry_date text NOT NULL,
  user_name text NOT NULL DEFAULT 'Team Member',
  working_on text NOT NULL DEFAULT '',
  blocked_on text DEFAULT '',
  blocker_resolved boolean NOT NULL DEFAULT false,
  mood text NOT NULL DEFAULT 'Focused',
  kudos_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS team_daily_checkins_date_idx
  ON public.team_daily_checkins (entry_date DESC, updated_at DESC);

ALTER TABLE public.team_daily_checkins ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'team_daily_checkins' AND policyname = 'team_daily_checkins_read_auth'
  ) THEN
    CREATE POLICY team_daily_checkins_read_auth ON public.team_daily_checkins
      FOR SELECT TO authenticated
      USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'team_daily_checkins' AND policyname = 'team_daily_checkins_write_own'
  ) THEN
    CREATE POLICY team_daily_checkins_write_own ON public.team_daily_checkins
      FOR ALL TO authenticated
      USING (user_id = auth.uid())
      WITH CHECK (user_id = auth.uid());
  END IF;
END $$;
