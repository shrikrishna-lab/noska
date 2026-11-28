-- ============================================================================
-- DOWN Migration 2: Drop sync RPCs
-- ============================================================================

DROP FUNCTION IF EXISTS public.rpc_upsert_page(jsonb, integer, text);
DROP FUNCTION IF EXISTS public.rpc_trash_page_subtree(text, boolean, integer, text, text);
DROP FUNCTION IF EXISTS public.rpc_update_workspace(uuid, jsonb, integer, text);
DROP FUNCTION IF EXISTS public.rpc_fetch_pages_delta(timestamptz);
