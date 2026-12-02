-- Disaster Recovery governance tables:
-- 1. dr_restore_requests: two-admin approval gate + resurrection guard report + typed confirmation audit
-- 2. dr_drill_history: monthly/on-demand restore drill log

CREATE TABLE IF NOT EXISTS public.dr_restore_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  snapshot_id text NOT NULL,
  snapshot_name text NOT NULL,
  target_env text NOT NULL CHECK (target_env IN ('staging', 'production')),
  status text NOT NULL DEFAULT 'pending_approval' CHECK (
    status IN ('pending_approval', 'approved', 'executed', 'rejected', 'failed', 'cancelled')
  ),
  requested_by_admin_id uuid REFERENCES public.admin_users(id),
  requested_by_email text NOT NULL,
  approved_by_admin_id uuid REFERENCES public.admin_users(id),
  approved_by_email text,
  approved_at timestamptz,
  executed_at timestamptz,
  resurrection_flagged jsonb NOT NULL DEFAULT '[]'::jsonb,
  resurrection_action text NOT NULL DEFAULT 'exclude' CHECK (resurrection_action IN ('exclude', 'review_halt')),
  tables_summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  staging_dry_run_id uuid,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_dr_restore_requests_created_at
  ON public.dr_restore_requests (created_at DESC);

ALTER TABLE public.dr_restore_requests ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.dr_drill_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  drill_type text NOT NULL DEFAULT 'manual' CHECK (drill_type IN ('manual', 'scheduled')),
  target_env text NOT NULL DEFAULT 'staging' CHECK (target_env IN ('staging', 'simulation')),
  snapshot_id text,
  snapshot_name text,
  status text NOT NULL CHECK (status IN ('passed', 'failed', 'blocked')),
  duration_ms integer NOT NULL DEFAULT 0,
  verified_tables jsonb NOT NULL DEFAULT '[]'::jsonb,
  resurrection_blocked_count integer NOT NULL DEFAULT 0,
  notes text,
  triggered_by_email text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_dr_drill_history_created_at
  ON public.dr_drill_history (created_at DESC);

ALTER TABLE public.dr_drill_history ENABLE ROW LEVEL SECURITY;
