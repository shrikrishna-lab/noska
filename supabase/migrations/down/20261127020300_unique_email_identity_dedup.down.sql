-- ============================================================================
-- DOWN Migration 4: Drop unique email index and identity_aliases
-- ============================================================================

DROP INDEX IF EXISTS public.user_profiles_email_lower_uniq;
DROP TABLE IF EXISTS public.identity_aliases;
