-- ============================================================================
-- DOWN MIGRATION FOR 20261127010000_db_audit_phase2_hardening.sql
-- ============================================================================
DROP FUNCTION IF EXISTS public.cleanup_operational_logs();
DROP INDEX IF EXISTS public.idx_security_audit_log_created;
DROP INDEX IF EXISTS public.idx_admin_realtime_outbox_created;
DROP INDEX IF EXISTS public.idx_waitlist_entries_status_joined;
DROP INDEX IF EXISTS public.idx_admin_audit_log_created_id;
DROP TABLE IF EXISTS public.ai_kill_switches;
DROP FUNCTION IF EXISTS public.restore_workspace(uuid);
DROP FUNCTION IF EXISTS public.soft_delete_workspace(uuid);
ALTER TABLE public.workspaces DROP COLUMN IF EXISTS deleted_at;
DROP TABLE IF EXISTS public.admin_bulk_undo_log;
DROP TRIGGER IF EXISTS trg_security_audit_immutable ON public.security_audit_log;
DROP FUNCTION IF EXISTS public.prevent_audit_mutation();
DROP TABLE IF EXISTS public.security_audit_log;
DROP FUNCTION IF EXISTS public.create_team_atomic(text, text, text, text);
DROP FUNCTION IF EXISTS public.approve_waitlist_entry_atomic(uuid, text, text);
DROP TABLE IF EXISTS public.idempotency_keys;
DROP POLICY IF EXISTS "Authenticated users view own attachments" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users upload own voice" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users upload own exports" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users view own exports" ON storage.objects;
