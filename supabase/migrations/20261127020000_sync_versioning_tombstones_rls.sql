-- ============================================================================
-- Migration 1: Sync versioning, soft-delete tombstones, idempotency log, RLS
-- Target: pages, workspaces, tasks, workspace_settings
-- ============================================================================

-- 1. Add sync columns to core synced tables
ALTER TABLE public.pages
  ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_op_id text;

ALTER TABLE public.workspaces
  ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_op_id text;

ALTER TABLE public.tasks
  ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_op_id text;

ALTER TABLE public.workspace_settings
  ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS user_id text,
  ADD COLUMN IF NOT EXISTS last_op_id text;

-- Backfill deleted_at for already-trashed pages so delta syncs see tombstones
UPDATE public.pages
SET deleted_at = COALESCE(updated_at, now())
WHERE trashed = true AND deleted_at IS NULL;

-- 2. Authoritative server-side version + updated_at trigger
CREATE OR REPLACE FUNCTION public.fn_sync_row_version()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  IF TG_OP = 'INSERT' THEN
    NEW.version := GREATEST(COALESCE(NEW.version, 1), 1);
  ELSE
    NEW.version := COALESCE(OLD.version, 0) + 1;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_version_pages ON public.pages;
CREATE TRIGGER trg_sync_version_pages
  BEFORE INSERT OR UPDATE ON public.pages
  FOR EACH ROW EXECUTE FUNCTION public.fn_sync_row_version();

DROP TRIGGER IF EXISTS trg_sync_version_workspaces ON public.workspaces;
CREATE TRIGGER trg_sync_version_workspaces
  BEFORE INSERT OR UPDATE ON public.workspaces
  FOR EACH ROW EXECUTE FUNCTION public.fn_sync_row_version();

DROP TRIGGER IF EXISTS trg_sync_version_tasks ON public.tasks;
CREATE TRIGGER trg_sync_version_tasks
  BEFORE INSERT OR UPDATE ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.fn_sync_row_version();

DROP TRIGGER IF EXISTS trg_sync_version_workspace_settings ON public.workspace_settings;
CREATE TRIGGER trg_sync_version_workspace_settings
  BEFORE INSERT OR UPDATE ON public.workspace_settings
  FOR EACH ROW EXECUTE FUNCTION public.fn_sync_row_version();

-- 3. Idempotency log for offline/retry deduplication
CREATE TABLE IF NOT EXISTS public.sync_mutations (
  user_id text NOT NULL,
  op_id text NOT NULL,
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  result_version integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, op_id)
);

ALTER TABLE public.sync_mutations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS sync_mutations_own_all ON public.sync_mutations;
CREATE POLICY sync_mutations_own_all
  ON public.sync_mutations
  FOR ALL
  TO authenticated
  USING (user_id = (SELECT public.fn_current_sub()))
  WITH CHECK (user_id = (SELECT public.fn_current_sub()));

CREATE INDEX IF NOT EXISTS idx_sync_mutations_created_at
  ON public.sync_mutations (created_at);

-- 4. Delta-fetch & tombstone indexes
CREATE INDEX IF NOT EXISTS idx_pages_user_updated_at
  ON public.pages (user_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_pages_workspace_deleted_at
  ON public.pages (workspace_id, deleted_at);

CREATE INDEX IF NOT EXISTS idx_workspaces_owner_updated_at
  ON public.workspaces (owner_id, updated_at DESC);

-- 5. Tighten workspace_settings RLS (remove anon/open qual=true policies)
DROP POLICY IF EXISTS workspace_settings_select_anon ON public.workspace_settings;
DROP POLICY IF EXISTS workspace_settings_upsert_anon ON public.workspace_settings;
DROP POLICY IF EXISTS workspace_settings_update_anon ON public.workspace_settings;
DROP POLICY IF EXISTS workspace_settings_delete_anon ON public.workspace_settings;
DROP POLICY IF EXISTS workspace_settings_select_auth ON public.workspace_settings;
DROP POLICY IF EXISTS workspace_settings_upsert_auth ON public.workspace_settings;
DROP POLICY IF EXISTS workspace_settings_update_auth ON public.workspace_settings;
DROP POLICY IF EXISTS workspace_settings_delete_auth ON public.workspace_settings;

CREATE POLICY workspace_settings_own_select
  ON public.workspace_settings
  FOR SELECT
  TO authenticated
  USING (user_id IS NULL OR user_id = (SELECT public.fn_current_sub()));

CREATE POLICY workspace_settings_own_insert
  ON public.workspace_settings
  FOR INSERT
  TO authenticated
  WITH CHECK (COALESCE(user_id, (SELECT public.fn_current_sub())) = (SELECT public.fn_current_sub()));

CREATE POLICY workspace_settings_own_update
  ON public.workspace_settings
  FOR UPDATE
  TO authenticated
  USING (user_id IS NULL OR user_id = (SELECT public.fn_current_sub()))
  WITH CHECK (COALESCE(user_id, (SELECT public.fn_current_sub())) = (SELECT public.fn_current_sub()));

CREATE POLICY workspace_settings_own_delete
  ON public.workspace_settings
  FOR DELETE
  TO authenticated
  USING (user_id = (SELECT public.fn_current_sub()));
