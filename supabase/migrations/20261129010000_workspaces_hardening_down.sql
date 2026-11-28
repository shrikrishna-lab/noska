-- Down migration for 20261129010000_workspaces_hardening.sql
DROP TRIGGER IF EXISTS trg_workspaces_add_owner_member ON public.workspaces;
DROP FUNCTION IF EXISTS public.fn_workspaces_add_owner_member();
DROP TRIGGER IF EXISTS trg_workspaces_sync_version ON public.workspaces;
DROP INDEX IF EXISTS idx_workspaces_owner_active;
