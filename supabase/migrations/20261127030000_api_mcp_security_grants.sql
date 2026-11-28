-- ============================================================================
-- Migration: API + MCP Explicit Resource Grants, Token Hardening & Audit
-- Target: integration_resource_grants, user_api_keys, oauth_apps, developer_audit_log
-- ============================================================================

-- 1. Explicit per-resource access grants (least privilege for API keys & OAuth tokens)
CREATE TABLE IF NOT EXISTS public.integration_resource_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id text NOT NULL,
  subject_type text NOT NULL CHECK (subject_type IN ('api_key', 'oauth_app')),
  subject_id text NOT NULL,
  resource_type text NOT NULL CHECK (resource_type IN ('page', 'database', 'workspace')),
  resource_id text NOT NULL,
  can_read boolean NOT NULL DEFAULT true,
  can_write boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (subject_type, subject_id, resource_type, resource_id)
);

ALTER TABLE public.integration_resource_grants ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS integration_grants_own_all ON public.integration_resource_grants;
CREATE POLICY integration_grants_own_all
  ON public.integration_resource_grants
  FOR ALL
  TO authenticated
  USING (owner_user_id = (SELECT public.fn_current_sub()))
  WITH CHECK (owner_user_id = (SELECT public.fn_current_sub()));

CREATE INDEX IF NOT EXISTS idx_integration_grants_subject
  ON public.integration_resource_grants (subject_type, subject_id, resource_type, resource_id);

-- 2. API key hardening: grant scoping mode, per-token rate limit, rotation tracking
ALTER TABLE public.user_api_keys
  ADD COLUMN IF NOT EXISTS grant_mode text NOT NULL DEFAULT 'explicit' CHECK (grant_mode IN ('explicit', 'workspace')),
  ADD COLUMN IF NOT EXISTS rate_limit_per_min integer NOT NULL DEFAULT 60 CHECK (rate_limit_per_min BETWEEN 1 AND 600),
  ADD COLUMN IF NOT EXISTS rotated_from_id uuid;

-- 3. OAuth apps: require PKCE by default for public/MCP clients
ALTER TABLE public.oauth_apps
  ADD COLUMN IF NOT EXISTS require_pkce boolean NOT NULL DEFAULT true;

-- 4. Developer audit log indexes (never stores secrets or page content)
CREATE INDEX IF NOT EXISTS idx_developer_audit_user_created
  ON public.developer_audit_log (user_id, created_at DESC);
