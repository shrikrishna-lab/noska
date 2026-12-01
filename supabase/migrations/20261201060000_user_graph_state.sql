-- ============================================================
-- Migration: Synced Thought Graph Layouts & Settings
-- Private per-user, per-workspace node positions and display/force/group
-- settings. Never stored on the pages table.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.user_graph_state (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  workspace_id text NOT NULL DEFAULT 'default',
  positions jsonb NOT NULL DEFAULT '{}'::jsonb,
  settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, workspace_id)
);

ALTER TABLE public.user_graph_state ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_graph_state_owner_select" ON public.user_graph_state;
CREATE POLICY "user_graph_state_owner_select" ON public.user_graph_state
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "user_graph_state_owner_insert" ON public.user_graph_state;
CREATE POLICY "user_graph_state_owner_insert" ON public.user_graph_state
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "user_graph_state_owner_update" ON public.user_graph_state;
CREATE POLICY "user_graph_state_owner_update" ON public.user_graph_state
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "user_graph_state_owner_delete" ON public.user_graph_state;
CREATE POLICY "user_graph_state_owner_delete" ON public.user_graph_state
  FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = user_id);
