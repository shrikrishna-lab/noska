-- Tighten team_daily_checkins RLS so authenticated users can only read check-ins
-- for workspaces they own or belong to (or their own personal check-ins where workspace_id IS NULL),
-- and can only write check-ins into workspaces they own or belong to.
--
-- Rollback:
--   DROP POLICY IF EXISTS team_daily_checkins_select_member ON public.team_daily_checkins;
--   DROP POLICY IF EXISTS team_daily_checkins_write_own ON public.team_daily_checkins;
--   CREATE POLICY team_daily_checkins_read_auth ON public.team_daily_checkins FOR SELECT TO authenticated USING (true);
--   CREATE POLICY team_daily_checkins_write_own ON public.team_daily_checkins FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE INDEX IF NOT EXISTS team_daily_checkins_workspace_date_idx
  ON public.team_daily_checkins (workspace_id, entry_date DESC, updated_at DESC);

DROP POLICY IF EXISTS team_daily_checkins_read_auth ON public.team_daily_checkins;
DROP POLICY IF EXISTS team_daily_checkins_write_own ON public.team_daily_checkins;

CREATE POLICY team_daily_checkins_select_member ON public.team_daily_checkins
  FOR SELECT TO authenticated
  USING (
    (workspace_id IS NULL AND (user_id = auth.uid() OR user_id::text = public.fn_current_sub()))
    OR (
      workspace_id IS NOT NULL AND workspace_id <> '' AND EXISTS (
        SELECT 1
        FROM public.workspaces w
        WHERE w.id::text = team_daily_checkins.workspace_id
          AND w.deleted_at IS NULL
          AND (
            w.owner_id = public.fn_current_sub()
            OR public.fn_is_workspace_member(w.id, public.fn_current_sub())
          )
      )
    )
  );

CREATE POLICY team_daily_checkins_write_own ON public.team_daily_checkins
  FOR ALL TO authenticated
  USING (user_id = auth.uid() OR user_id::text = public.fn_current_sub())
  WITH CHECK (
    (user_id = auth.uid() OR user_id::text = public.fn_current_sub())
    AND (
      workspace_id IS NULL
      OR (
        workspace_id <> '' AND EXISTS (
          SELECT 1
          FROM public.workspaces w
          WHERE w.id::text = team_daily_checkins.workspace_id
            AND w.deleted_at IS NULL
            AND (
              w.owner_id = public.fn_current_sub()
              OR public.fn_is_workspace_member(w.id, public.fn_current_sub())
            )
        )
      )
    )
  );
