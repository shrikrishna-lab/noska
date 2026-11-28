-- ============================================================================
-- DOWN Migration 3: Revert REPLICA IDENTITY FULL
-- ============================================================================

ALTER TABLE public.pages REPLICA IDENTITY DEFAULT;
ALTER TABLE public.workspaces REPLICA IDENTITY DEFAULT;
