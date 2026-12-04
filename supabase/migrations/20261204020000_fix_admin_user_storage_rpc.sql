-- ============================================================================
-- Fix admin_user_storage RPC: remove missing collaboration_sessions/block_locks
-- user_id queries that caused 42703 errors, and include identity_aliases +
-- user_api_keys + workspaces.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.admin_user_storage(p_session_token text, p_user_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_admin_id uuid;
  v_ids text[];
  v_pages_rows bigint := 0;      v_pages_bytes bigint := 0;
  v_chats_rows bigint := 0;      v_chats_bytes bigint := 0;
  v_audit_rows bigint := 0;      v_audit_bytes bigint := 0;
  v_versions_rows bigint := 0;   v_versions_bytes bigint := 0;
  v_perms_rows bigint := 0;      v_perms_bytes bigint := 0;
  v_keys_rows bigint := 0;       v_keys_bytes bigint := 0;
  v_ws_rows bigint := 0;         v_ws_bytes bigint := 0;
  v_profile_rows bigint := 0;    v_profile_bytes bigint := 0;
  v_total bigint := 0;
  v_tables jsonb;
BEGIN
  v_admin_id := require_admin_role(p_session_token, 'support');

  SELECT ARRAY(
    SELECT DISTINCT x FROM (
      SELECT p_user_id AS x
      UNION ALL
      SELECT alias_user_id FROM public.identity_aliases WHERE canonical_user_id = p_user_id
      UNION ALL
      SELECT canonical_user_id FROM public.identity_aliases WHERE alias_user_id = p_user_id
    ) s WHERE x IS NOT NULL AND x <> ''
  ) INTO v_ids;

  SELECT count(*), COALESCE(sum(
      coalesce(pg_column_size(blocks),0) + coalesce(pg_column_size(tags),0) + coalesce(pg_column_size(lineage),0) +
      coalesce(octet_length(encrypted_blocks),0) + coalesce(octet_length(title),0) +
      coalesce(octet_length(cover),0) + coalesce(octet_length(icon),0)),0)
    INTO v_pages_rows, v_pages_bytes
  FROM pages WHERE user_id = ANY(v_ids);

  SELECT count(*), COALESCE(sum(
      coalesce(pg_column_size(messages),0) + coalesce(pg_column_size(collaborators),0) +
      coalesce(octet_length(name),0) + coalesce(octet_length(page_title),0)),0)
    INTO v_chats_rows, v_chats_bytes
  FROM ai_chats WHERE user_id = ANY(v_ids);

  SELECT count(*), COALESCE(sum(
      coalesce(pg_column_size(content_before),0) + coalesce(pg_column_size(content_after),0) +
      coalesce(octet_length(detail),0) + coalesce(octet_length(block_type),0)),0)
    INTO v_audit_rows, v_audit_bytes
  FROM audit_events WHERE user_id = ANY(v_ids);

  SELECT count(*), COALESCE(sum(
      coalesce(pg_column_size(blocks),0) + coalesce(pg_column_size(page_snapshot),0) +
      coalesce(octet_length(title),0)),0)
    INTO v_versions_rows, v_versions_bytes
  FROM page_versions WHERE user_id = ANY(v_ids);

  SELECT count(*), COALESCE(sum(pg_column_size(p)),0)
    INTO v_perms_rows, v_perms_bytes
  FROM page_permissions p WHERE p.user_id = ANY(v_ids);

  SELECT count(*), COALESCE(sum(pg_column_size(k)),0)
    INTO v_keys_rows, v_keys_bytes
  FROM user_api_keys k WHERE k.user_id = ANY(v_ids);

  SELECT count(*), COALESCE(sum(pg_column_size(w)),0)
    INTO v_ws_rows, v_ws_bytes
  FROM workspaces w WHERE w.owner_id = ANY(v_ids);

  SELECT count(*), COALESCE(sum(pg_column_size(p)),0)
    INTO v_profile_rows, v_profile_bytes
  FROM user_profiles p WHERE p.user_id = ANY(v_ids);

  v_total := v_pages_bytes + v_chats_bytes + v_audit_bytes + v_versions_bytes +
             v_perms_bytes + v_keys_bytes + v_ws_bytes + v_profile_bytes;

  v_tables := jsonb_build_array(
    jsonb_build_object('table','pages','label','Pages','rows',v_pages_rows,'bytes',v_pages_bytes),
    jsonb_build_object('table','ai_chats','label','AI Chats','rows',v_chats_rows,'bytes',v_chats_bytes),
    jsonb_build_object('table','audit_events','label','Audit Events','rows',v_audit_rows,'bytes',v_audit_bytes),
    jsonb_build_object('table','page_versions','label','Page Versions','rows',v_versions_rows,'bytes',v_versions_bytes),
    jsonb_build_object('table','page_permissions','label','Permissions','rows',v_perms_rows,'bytes',v_perms_bytes),
    jsonb_build_object('table','user_api_keys','label','API Keys','rows',v_keys_rows,'bytes',v_keys_bytes),
    jsonb_build_object('table','workspaces','label','Workspaces','rows',v_ws_rows,'bytes',v_ws_bytes),
    jsonb_build_object('table','user_profiles','label','Profile Row','rows',v_profile_rows,'bytes',v_profile_bytes)
  );

  RETURN jsonb_build_object('total_bytes', v_total, 'tables', v_tables);
END;
$function$;
