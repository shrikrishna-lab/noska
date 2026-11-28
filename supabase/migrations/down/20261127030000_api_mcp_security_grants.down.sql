-- ============================================================================
-- DOWN Migration: Revert integration_resource_grants and key/oauth columns
-- ============================================================================

DROP TABLE IF EXISTS public.integration_resource_grants;

ALTER TABLE public.user_api_keys
  DROP COLUMN IF EXISTS grant_mode,
  DROP COLUMN IF EXISTS rate_limit_per_min,
  DROP COLUMN IF EXISTS rotated_from_id;

ALTER TABLE public.oauth_apps
  DROP COLUMN IF EXISTS require_pkce;

DROP INDEX IF EXISTS public.idx_developer_audit_user_created;
