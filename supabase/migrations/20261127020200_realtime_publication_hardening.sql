-- ============================================================================
-- Migration 3: Realtime Publication Hardening & REPLICA IDENTITY FULL
-- Removes sensitive admin/billing/key tables from supabase_realtime while
-- keeping only client-synced tables.
-- ============================================================================

ALTER TABLE public.pages REPLICA IDENTITY FULL;
ALTER TABLE public.workspaces REPLICA IDENTITY FULL;

DO $$
DECLARE
  v_keep text[] := ARRAY[
    'pages',
    'page_permissions',
    'page_invites',
    'page_comments',
    'page_access_requests',
    'page_reviewers',
    'workspaces',
    'tasks',
    'block_locks',
    'collaboration_sessions',
    'collab_notifications',
    'user_notifications',
    'organizations',
    'organization_members',
    'company_teams',
    'company_team_members'
  ];
  v_tbl text;
BEGIN
  FOR v_tbl IN
    SELECT tablename
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND NOT (tablename = ANY(v_keep))
  LOOP
    EXECUTE format('ALTER PUBLICATION supabase_realtime DROP TABLE public.%I', v_tbl);
  END LOOP;

  FOREACH v_tbl IN ARRAY v_keep
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = v_tbl
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', v_tbl);
    END IF;
  END LOOP;
END;
$$;
