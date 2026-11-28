-- ============================================================================
-- DOWN Migration 1: Revert sync versioning, tombstones, sync_mutations
-- ============================================================================

DROP TRIGGER IF EXISTS trg_sync_version_pages ON public.pages;
DROP TRIGGER IF EXISTS trg_sync_version_workspaces ON public.workspaces;
DROP TRIGGER IF EXISTS trg_sync_version_tasks ON public.tasks;
DROP TRIGGER IF EXISTS trg_sync_version_workspace_settings ON public.workspace_settings;
DROP FUNCTION IF EXISTS public.fn_sync_row_version();

DROP TABLE IF EXISTS public.sync_mutations;

DROP INDEX IF EXISTS public.idx_pages_user_updated_at;
DROP INDEX IF EXISTS public.idx_pages_workspace_deleted_at;
DROP INDEX IF EXISTS public.idx_workspaces_owner_updated_at;

ALTER TABLE public.pages
  DROP COLUMN IF EXISTS version,
  DROP COLUMN IF EXISTS deleted_at,
  DROP COLUMN IF EXISTS last_op_id;

ALTER TABLE public.workspaces
  DROP COLUMN IF EXISTS version,
  DROP COLUMN IF EXISTS updated_at,
  DROP COLUMN IF EXISTS deleted_at,
  DROP COLUMN IF EXISTS last_op_id;

ALTER TABLE public.tasks
  DROP COLUMN IF EXISTS version,
  DROP COLUMN IF EXISTS updated_at,
  DROP COLUMN IF EXISTS deleted_at,
  DROP COLUMN IF EXISTS last_op_id;

ALTER TABLE public.workspace_settings
  DROP COLUMN IF EXISTS version,
  DROP COLUMN IF EXISTS user_id,
  DROP COLUMN IF EXISTS last_op_id;
