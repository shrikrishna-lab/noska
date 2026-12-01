-- Seed Higgsfield BYOK connector in connector-gateway catalog + persist async video jobs.

INSERT INTO public.connectors (slug, name, description, publisher, mcp_server_url, auth_modes, default_scopes, call_rate_limit)
VALUES (
  'higgsfield',
  'Higgsfield',
  'BYOK AI video generation (Kling 4.0, Seedance 2.5, LTX-2.5)',
  'Higgsfield AI',
  'https://api.higgsfield.ai',
  ARRAY['token'],
  ARRAY['video:generate'],
  30
)
ON CONFLICT (slug) DO UPDATE
SET name = EXCLUDED.name,
    description = EXCLUDED.description,
    auth_modes = EXCLUDED.auth_modes;

CREATE TABLE IF NOT EXISTS public.higgsfield_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  page_id text,
  block_id text,
  request_id text NOT NULL,
  model text NOT NULL,
  prompt text NOT NULL,
  duration_sec integer NOT NULL,
  resolution text NOT NULL,
  status text NOT NULL DEFAULT 'queued',
  is_draft boolean NOT NULL DEFAULT true,
  status_url text,
  cancel_url text,
  storage_url text,
  cost_usd numeric,
  credits_used numeric,
  poll_attempts integer NOT NULL DEFAULT 0,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_higgsfield_jobs_user_req
  ON public.higgsfield_jobs (user_id, request_id);

ALTER TABLE public.higgsfield_jobs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "higgsfield_jobs_owner_all" ON public.higgsfield_jobs;
CREATE POLICY "higgsfield_jobs_owner_all"
  ON public.higgsfield_jobs
  FOR ALL
  USING (user_id = auth.uid()::text)
  WITH CHECK (user_id = auth.uid()::text);
