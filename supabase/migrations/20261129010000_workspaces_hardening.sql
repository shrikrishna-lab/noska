-- ============================================================================
-- Migration: Workspaces & Workspace Members Hardening
-- Fixes:
--   1. Ensures workspaces has deleted_at, version, color, icon, updated_at.
--   2. Uses Clerk JWT `sub` via public.fn_current_sub() across all policies.
--   3. Revokes PUBLIC/anon/authenticated default privileges and grants explicit
--      SELECT/INSERT/UPDATE/DELETE to authenticated only.
--   4. Excludes soft-deleted workspaces (deleted_at IS NOT NULL) from normal SELECT.
--   5. Auto-inserts the workspace owner into workspace_members on INSERT.
--   6. Allows workspace owners to UPDATE member roles in workspace_members.
-- ============================================================================

ALTER TABLE public.workspaces
  ADD COLUMN IF NOT EXISTS icon text NOT NULL DEFAULT '🗂️',
  ADD COLUMN IF NOT EXISTS color text,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz,
  ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 1;

CREATE INDEX IF NOT EXISTS idx_workspaces_owner_active
  ON public.workspaces (owner_id)
  WHERE deleted_at IS NULL;

DROP TRIGGER IF EXISTS trg_workspaces_sync_version ON public.workspaces;
CREATE TRIGGER trg_workspaces_sync_version
  BEFORE INSERT OR UPDATE ON public.workspaces
  FOR EACH ROW EXECUTE FUNCTION public.fn_sync_row_version();

-- Auto-add owner as 'owner' in workspace_members whenever a workspace is created
CREATE OR REPLACE FUNCTION public.fn_workspaces_add_owner_member()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.owner_id IS NOT NULL AND length(trim(NEW.owner_id)) > 0 THEN
    INSERT INTO public.workspace_members (workspace_id, user_id, role, added_by)
    VALUES (NEW.id, NEW.owner_id, 'owner', NEW.owner_id)
    ON CONFLICT (workspace_id, user_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_workspaces_add_owner_member ON public.workspaces;
CREATE TRIGGER trg_workspaces_add_owner_member
  AFTER INSERT ON public.workspaces
  FOR EACH ROW EXECUTE FUNCTION public.fn_workspaces_add_owner_member();

-- ── Workspaces RLS & Grants ──────────────────────────────────────────────────
ALTER TABLE public.workspaces ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.workspaces FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.workspaces TO authenticated;

DROP POLICY IF EXISTS workspaces_select_own ON public.workspaces;
DROP POLICY IF EXISTS workspaces_insert_own ON public.workspaces;
DROP POLICY IF EXISTS workspaces_update_own ON public.workspaces;
DROP POLICY IF EXISTS workspaces_delete_own ON public.workspaces;

CREATE POLICY workspaces_select_own ON public.workspaces
  FOR SELECT TO authenticated
  USING (
    deleted_at IS NULL
    AND (
      owner_id = public.fn_current_sub()
      OR public.fn_is_workspace_member(id, public.fn_current_sub())
    )
  );

CREATE POLICY workspaces_insert_own ON public.workspaces
  FOR INSERT TO authenticated
  WITH CHECK (owner_id = public.fn_current_sub());

CREATE POLICY workspaces_update_own ON public.workspaces
  FOR UPDATE TO authenticated
  USING (owner_id = public.fn_current_sub())
  WITH CHECK (owner_id = public.fn_current_sub());

CREATE POLICY workspaces_delete_own ON public.workspaces
  FOR DELETE TO authenticated
  USING (owner_id = public.fn_current_sub());

-- ── Workspace Members RLS & Grants ───────────────────────────────────────────
ALTER TABLE public.workspace_members ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.workspace_members FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.workspace_members TO authenticated;

DROP POLICY IF EXISTS workspace_members_select_own ON public.workspace_members;
DROP POLICY IF EXISTS workspace_members_insert_own ON public.workspace_members;
DROP POLICY IF EXISTS workspace_members_update_own ON public.workspace_members;
DROP POLICY IF EXISTS workspace_members_delete_own ON public.workspace_members;

CREATE POLICY workspace_members_select_own ON public.workspace_members
  FOR SELECT TO authenticated
  USING (
    user_id = public.fn_current_sub()
    OR public.fn_is_workspace_member(workspace_id, public.fn_current_sub())
    OR EXISTS (
      SELECT 1 FROM public.workspaces w
      WHERE w.id = workspace_id AND w.owner_id = public.fn_current_sub()
    )
  );

CREATE POLICY workspace_members_insert_own ON public.workspace_members
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.workspaces w
      WHERE w.id = workspace_id AND w.owner_id = public.fn_current_sub()
    )
  );

CREATE POLICY workspace_members_update_own ON public.workspace_members
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.workspaces w
      WHERE w.id = workspace_id AND w.owner_id = public.fn_current_sub()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.workspaces w
      WHERE w.id = workspace_id AND w.owner_id = public.fn_current_sub()
    )
  );

CREATE POLICY workspace_members_delete_own ON public.workspace_members
  FOR DELETE TO authenticated
  USING (
    user_id = public.fn_current_sub()
    OR EXISTS (
      SELECT 1 FROM public.workspaces w
      WHERE w.id = workspace_id AND w.owner_id = public.fn_current_sub()
    )
  );
