-- ============================================================================
-- Migration 2: Authoritative Optimistic-Concurrency & Delta-Fetch RPCs
-- ============================================================================

-- 1. rpc_upsert_page: optimistic concurrency + idempotent op_id
CREATE OR REPLACE FUNCTION public.rpc_upsert_page(
  p_page jsonb,
  p_expected_version integer DEFAULT NULL,
  p_op_id text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sub text := public.fn_current_sub();
  v_id text := NULLIF(p_page->>'id', '');
  v_existing public.pages%ROWTYPE;
  v_saved public.pages%ROWTYPE;
  v_can_edit boolean := false;
  v_prior_ver integer;
BEGIN
  IF v_sub IS NULL THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;
  IF v_id IS NULL THEN
    RAISE EXCEPTION 'Page id is required' USING ERRCODE = '22023';
  END IF;

  -- Idempotency check
  IF p_op_id IS NOT NULL THEN
    SELECT result_version INTO v_prior_ver
    FROM public.sync_mutations
    WHERE user_id = v_sub AND op_id = p_op_id;

    IF FOUND THEN
      SELECT * INTO v_saved FROM public.pages WHERE id = v_id;
      RETURN jsonb_build_object(
        'status', 'ok',
        'deduplicated', true,
        'row', to_jsonb(v_saved)
      );
    END IF;
  END IF;

  SELECT * INTO v_existing FROM public.pages WHERE id = v_id FOR UPDATE;

  IF NOT FOUND THEN
    INSERT INTO public.pages (
      id, user_id, title, icon, cover, parent_id, favorite, trashed, deleted_at,
      tags, hidden_from_recents, offline, is_encrypted, encrypted_blocks, iv, salt,
      is_locked, blocks, lineage, visibility, workspace_id, link_access, last_op_id
    ) VALUES (
      v_id,
      v_sub,
      COALESCE(NULLIF(p_page->>'title', ''), 'Untitled'),
      COALESCE(p_page->>'icon', '📝'),
      p_page->>'cover',
      NULLIF(p_page->>'parent_id', ''),
      COALESCE((p_page->>'favorite')::boolean, false),
      COALESCE((p_page->>'trashed')::boolean, false),
      CASE WHEN COALESCE((p_page->>'trashed')::boolean, false) THEN now() ELSE NULL END,
      COALESCE(p_page->'tags', '[]'::jsonb),
      COALESCE((p_page->>'hidden_from_recents')::boolean, false),
      COALESCE((p_page->>'offline')::boolean, false),
      COALESCE((p_page->>'is_encrypted')::boolean, false),
      p_page->>'encrypted_blocks',
      p_page->>'iv',
      p_page->>'salt',
      COALESCE((p_page->>'is_locked')::boolean, false),
      COALESCE(p_page->'blocks', '[]'::jsonb),
      COALESCE(p_page->'lineage', '[]'::jsonb),
      COALESCE(NULLIF(p_page->>'visibility', ''), 'private'),
      COALESCE(p_page->>'workspace_id', ''),
      COALESCE(NULLIF(p_page->>'link_access', ''), 'restricted'),
      p_op_id
    )
    RETURNING * INTO v_saved;
  ELSE
    v_can_edit := (v_existing.user_id = v_sub) OR EXISTS (
      SELECT 1 FROM public.page_permissions perm
      WHERE perm.page_id = v_id AND perm.user_id = v_sub AND perm.can_edit = true
    );
    IF NOT v_can_edit THEN
      RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
    END IF;

    IF p_expected_version IS NOT NULL AND v_existing.version <> p_expected_version THEN
      RETURN jsonb_build_object(
        'status', 'conflict',
        'server_row', to_jsonb(v_existing)
      );
    END IF;

    UPDATE public.pages
    SET
      title = CASE WHEN p_page ? 'title' THEN COALESCE(NULLIF(p_page->>'title', ''), v_existing.title) ELSE v_existing.title END,
      icon = CASE WHEN p_page ? 'icon' THEN COALESCE(p_page->>'icon', v_existing.icon) ELSE v_existing.icon END,
      cover = CASE WHEN p_page ? 'cover' THEN p_page->>'cover' ELSE v_existing.cover END,
      parent_id = CASE WHEN p_page ? 'parent_id' THEN NULLIF(p_page->>'parent_id', '') ELSE v_existing.parent_id END,
      favorite = CASE WHEN p_page ? 'favorite' THEN COALESCE((p_page->>'favorite')::boolean, v_existing.favorite) ELSE v_existing.favorite END,
      trashed = CASE WHEN p_page ? 'trashed' THEN COALESCE((p_page->>'trashed')::boolean, v_existing.trashed) ELSE v_existing.trashed END,
      deleted_at = CASE
        WHEN p_page ? 'trashed' AND (p_page->>'trashed')::boolean = true THEN COALESCE(v_existing.deleted_at, now())
        WHEN p_page ? 'trashed' AND (p_page->>'trashed')::boolean = false THEN NULL
        ELSE v_existing.deleted_at
      END,
      tags = CASE WHEN p_page ? 'tags' THEN COALESCE(p_page->'tags', v_existing.tags) ELSE v_existing.tags END,
      hidden_from_recents = CASE WHEN p_page ? 'hidden_from_recents' THEN COALESCE((p_page->>'hidden_from_recents')::boolean, v_existing.hidden_from_recents) ELSE v_existing.hidden_from_recents END,
      offline = CASE WHEN p_page ? 'offline' THEN COALESCE((p_page->>'offline')::boolean, v_existing.offline) ELSE v_existing.offline END,
      is_encrypted = CASE WHEN p_page ? 'is_encrypted' THEN COALESCE((p_page->>'is_encrypted')::boolean, v_existing.is_encrypted) ELSE v_existing.is_encrypted END,
      encrypted_blocks = CASE WHEN p_page ? 'encrypted_blocks' THEN p_page->>'encrypted_blocks' ELSE v_existing.encrypted_blocks END,
      iv = CASE WHEN p_page ? 'iv' THEN p_page->>'iv' ELSE v_existing.iv END,
      salt = CASE WHEN p_page ? 'salt' THEN p_page->>'salt' ELSE v_existing.salt END,
      is_locked = CASE WHEN p_page ? 'is_locked' THEN COALESCE((p_page->>'is_locked')::boolean, v_existing.is_locked) ELSE v_existing.is_locked END,
      blocks = CASE WHEN p_page ? 'blocks' THEN COALESCE(p_page->'blocks', v_existing.blocks) ELSE v_existing.blocks END,
      lineage = CASE WHEN p_page ? 'lineage' THEN COALESCE(p_page->'lineage', v_existing.lineage) ELSE v_existing.lineage END,
      visibility = CASE WHEN v_existing.user_id = v_sub AND p_page ? 'visibility' THEN COALESCE(NULLIF(p_page->>'visibility', ''), v_existing.visibility) ELSE v_existing.visibility END,
      workspace_id = CASE WHEN v_existing.user_id = v_sub AND p_page ? 'workspace_id' THEN COALESCE(p_page->>'workspace_id', v_existing.workspace_id) ELSE v_existing.workspace_id END,
      link_access = CASE WHEN v_existing.user_id = v_sub AND p_page ? 'link_access' THEN COALESCE(NULLIF(p_page->>'link_access', ''), v_existing.link_access) ELSE v_existing.link_access END,
      last_op_id = p_op_id
    WHERE id = v_id
    RETURNING * INTO v_saved;
  END IF;

  IF p_op_id IS NOT NULL THEN
    INSERT INTO public.sync_mutations (user_id, op_id, entity_type, entity_id, result_version)
    VALUES (v_sub, p_op_id, 'page', v_id, v_saved.version)
    ON CONFLICT (user_id, op_id) DO NOTHING;
  END IF;

  RETURN jsonb_build_object(
    'status', 'ok',
    'deduplicated', false,
    'row', to_jsonb(v_saved)
  );
END;
$$;

-- 2. rpc_trash_page_subtree: atomic soft-delete / restore for page + descendants
CREATE OR REPLACE FUNCTION public.rpc_trash_page_subtree(
  p_page_id text,
  p_trashed boolean,
  p_expected_version integer DEFAULT NULL,
  p_op_id text DEFAULT NULL,
  p_actor_sub text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sub text := COALESCE(public.fn_current_sub(), p_actor_sub);
  v_root public.pages%ROWTYPE;
  v_rows jsonb;
  v_prior_ver integer;
BEGIN
  IF v_sub IS NULL THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;

  IF p_op_id IS NOT NULL THEN
    SELECT result_version INTO v_prior_ver
    FROM public.sync_mutations WHERE user_id = v_sub AND op_id = p_op_id;
    IF FOUND THEN
      SELECT jsonb_agg(to_jsonb(p)) INTO v_rows FROM public.pages p WHERE id = p_page_id;
      RETURN jsonb_build_object('status', 'ok', 'deduplicated', true, 'rows', COALESCE(v_rows, '[]'::jsonb));
    END IF;
  END IF;

  SELECT * INTO v_root FROM public.pages WHERE id = p_page_id AND user_id = v_sub FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Page not found or forbidden' USING ERRCODE = '42501';
  END IF;

  IF p_expected_version IS NOT NULL AND v_root.version <> p_expected_version THEN
    RETURN jsonb_build_object('status', 'conflict', 'server_row', to_jsonb(v_root));
  END IF;

  WITH RECURSIVE subtree AS (
    SELECT id FROM public.pages WHERE id = p_page_id AND user_id = v_sub
    UNION ALL
    SELECT c.id FROM public.pages c JOIN subtree s ON c.parent_id = s.id WHERE c.user_id = v_sub
  ),
  updated AS (
    UPDATE public.pages p
    SET
      trashed = p_trashed,
      deleted_at = CASE WHEN p_trashed THEN COALESCE(p.deleted_at, now()) ELSE NULL END,
      parent_id = CASE
        WHEN NOT p_trashed AND p.id = p_page_id AND p.parent_id IS NOT NULL AND NOT EXISTS (
          SELECT 1 FROM public.pages par WHERE par.id = p.parent_id AND par.user_id = v_sub AND par.trashed = false
        ) THEN NULL
        ELSE p.parent_id
      END,
      last_op_id = p_op_id
    FROM subtree s
    WHERE p.id = s.id
    RETURNING p.*
  )
  SELECT jsonb_agg(to_jsonb(u)) INTO v_rows FROM updated u;

  IF p_op_id IS NOT NULL THEN
    INSERT INTO public.sync_mutations (user_id, op_id, entity_type, entity_id, result_version)
    VALUES (v_sub, p_op_id, 'page_subtree', p_page_id, v_root.version + 1)
    ON CONFLICT (user_id, op_id) DO NOTHING;
  END IF;

  RETURN jsonb_build_object('status', 'ok', 'deduplicated', false, 'rows', COALESCE(v_rows, '[]'::jsonb));
END;
$$;

-- 3. rpc_update_workspace: optimistic concurrency on workspaces
CREATE OR REPLACE FUNCTION public.rpc_update_workspace(
  p_workspace_id uuid,
  p_patch jsonb,
  p_expected_version integer DEFAULT NULL,
  p_op_id text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sub text := public.fn_current_sub();
  v_existing public.workspaces%ROWTYPE;
  v_saved public.workspaces%ROWTYPE;
  v_prior_ver integer;
BEGIN
  IF v_sub IS NULL THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;

  IF p_op_id IS NOT NULL THEN
    SELECT result_version INTO v_prior_ver
    FROM public.sync_mutations WHERE user_id = v_sub AND op_id = p_op_id;
    IF FOUND THEN
      SELECT * INTO v_saved FROM public.workspaces WHERE id = p_workspace_id;
      RETURN jsonb_build_object('status', 'ok', 'deduplicated', true, 'row', to_jsonb(v_saved));
    END IF;
  END IF;

  SELECT * INTO v_existing FROM public.workspaces WHERE id = p_workspace_id AND owner_id = v_sub FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Workspace not found or forbidden' USING ERRCODE = '42501';
  END IF;

  IF p_expected_version IS NOT NULL AND v_existing.version <> p_expected_version THEN
    RETURN jsonb_build_object('status', 'conflict', 'server_row', to_jsonb(v_existing));
  END IF;

  UPDATE public.workspaces
  SET
    name = CASE WHEN p_patch ? 'name' THEN COALESCE(NULLIF(trim(p_patch->>'name'), ''), v_existing.name) ELSE v_existing.name END,
    icon = CASE WHEN p_patch ? 'icon' THEN p_patch->>'icon' ELSE v_existing.icon END,
    color = CASE WHEN p_patch ? 'color' THEN p_patch->>'color' ELSE v_existing.color END,
    last_op_id = p_op_id
  WHERE id = p_workspace_id
  RETURNING * INTO v_saved;

  IF p_op_id IS NOT NULL THEN
    INSERT INTO public.sync_mutations (user_id, op_id, entity_type, entity_id, result_version)
    VALUES (v_sub, p_op_id, 'workspace', p_workspace_id::text, v_saved.version)
    ON CONFLICT (user_id, op_id) DO NOTHING;
  END IF;

  RETURN jsonb_build_object('status', 'ok', 'deduplicated', false, 'row', to_jsonb(v_saved));
END;
$$;

-- 4. rpc_fetch_pages_delta: delta fetch by server updated_at (including tombstones)
CREATE OR REPLACE FUNCTION public.rpc_fetch_pages_delta(
  p_since timestamptz DEFAULT NULL
)
RETURNS SETOF public.pages
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT p.*
  FROM public.pages p
  WHERE p.user_id = (SELECT public.fn_current_sub())
    AND (p_since IS NULL OR p.updated_at > p_since)
  ORDER BY p.updated_at ASC, p.id ASC;
$$;

GRANT EXECUTE ON FUNCTION public.rpc_upsert_page(jsonb, integer, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_trash_page_subtree(text, boolean, integer, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rpc_update_workspace(uuid, jsonb, integer, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_fetch_pages_delta(timestamptz) TO authenticated;
