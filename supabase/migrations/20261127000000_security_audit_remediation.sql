-- ============================================================================
-- NOSKA SECURITY AUDIT REMEDIATION & HARDENING MIGRATION (2026-11-27)
-- Rollback script: supabase/migrations/rls/rollback_security_hardening_20261127.sql
-- ============================================================================

-- 1. Helper: current Clerk/Supabase authenticated subject
CREATE OR REPLACE FUNCTION public.fn_current_sub()
RETURNS text
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT COALESCE(NULLIF(auth.jwt() ->> 'sub', ''), (auth.uid())::text);
$$;

-- 2. CRITICAL: Lock down public.user_profiles (table grants, column grants, RLS, trigger)
REVOKE ALL ON TABLE public.user_profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.user_profiles TO authenticated;
GRANT UPDATE (
  user_name, email, avatar_url, onboarding_complete, use_case, workspace_name,
  preferences, updated_at, username, last_active_at, country, state, city,
  area, postal_code, latitude, longitude, ip_address, bio
) ON TABLE public.user_profiles TO authenticated;

DROP POLICY IF EXISTS "user_profiles_select_public" ON public.user_profiles;
DROP POLICY IF EXISTS "user_profiles_insert_all" ON public.user_profiles;
DROP POLICY IF EXISTS "user_profiles_update_all" ON public.user_profiles;
DROP POLICY IF EXISTS "user_profiles_select_own" ON public.user_profiles;
DROP POLICY IF EXISTS "user_profiles_insert_own" ON public.user_profiles;
DROP POLICY IF EXISTS "user_profiles_update_own" ON public.user_profiles;

CREATE POLICY "user_profiles_select_own"
  ON public.user_profiles FOR SELECT TO authenticated
  USING (user_id = (SELECT public.fn_current_sub()));

CREATE POLICY "user_profiles_insert_own"
  ON public.user_profiles FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT public.fn_current_sub())
    AND (role IS NULL OR role = 'user')
    AND COALESCE(bypass_waitlist, false) = false
  );

CREATE POLICY "user_profiles_update_own"
  ON public.user_profiles FOR UPDATE TO authenticated
  USING (user_id = (SELECT public.fn_current_sub()))
  WITH CHECK (user_id = (SELECT public.fn_current_sub()));

CREATE OR REPLACE FUNCTION public.protect_user_profiles_sensitive_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF current_setting('role', true) IN ('anon', 'authenticated') THEN
    NEW.user_id := OLD.user_id;
    NEW.role := OLD.role;
    NEW.bypass_waitlist := OLD.bypass_waitlist;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_user_profiles_sensitive_columns ON public.user_profiles;
CREATE TRIGGER trg_protect_user_profiles_sensitive_columns
  BEFORE UPDATE ON public.user_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_user_profiles_sensitive_columns();

-- Harden search_user_directory: require authenticated caller, no email enumeration
CREATE OR REPLACE FUNCTION public.search_user_directory(p_query text, p_limit integer DEFAULT 6)
RETURNS TABLE(user_id text, user_name text, username text, avatar_url text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT up.user_id, up.user_name, up.username, up.avatar_url
  FROM public.user_profiles up
  WHERE public.fn_current_sub() IS NOT NULL
    AND up.username IS NOT NULL
    AND length(trim(p_query)) >= 1
    AND (
      up.username ILIKE '%' || regexp_replace(trim(p_query), '([%_\\])', '\\\1', 'g') || '%'
      OR up.user_name ILIKE '%' || regexp_replace(trim(p_query), '([%_\\])', '\\\1', 'g') || '%'
    )
  ORDER BY (up.username ILIKE regexp_replace(trim(p_query), '([%_\\])', '\\\1', 'g') || '%') DESC, up.username
  LIMIT least(greatest(coalesce(p_limit, 6), 1), 20);
$$;

REVOKE ALL ON FUNCTION public.search_user_directory(text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.search_user_directory(text, integer) TO authenticated;

-- 3. CRITICAL: Lock down admin internal tables exposed via broad policies
DROP POLICY IF EXISTS "admin_routes_select_all" ON public.admin_routes;
DROP POLICY IF EXISTS "admin_routes_insert_sa" ON public.admin_routes;
DROP POLICY IF EXISTS "admin_routes_update_sa" ON public.admin_routes;
DROP POLICY IF EXISTS "admin_routes_delete_sa" ON public.admin_routes;
REVOKE ALL ON TABLE public.admin_routes FROM PUBLIC, anon, authenticated;

DROP POLICY IF EXISTS "Allow anon to select by token" ON public.admin_password_reset_requests;
DROP POLICY IF EXISTS "Allow anon to insert reset requests" ON public.admin_password_reset_requests;
REVOKE ALL ON TABLE public.admin_password_reset_requests FROM PUBLIC, anon, authenticated;

DROP POLICY IF EXISTS "admin_realtime_outbox_select_all" ON public.admin_realtime_outbox;
REVOKE ALL ON TABLE public.admin_realtime_outbox FROM PUBLIC, anon, authenticated;

-- 4. CRITICAL: Replace broad public CRUD policies on tenant/user tables
-- 4a. agents
DROP POLICY IF EXISTS "agents_all" ON public.agents;
REVOKE ALL ON TABLE public.agents FROM PUBLIC, anon;
CREATE POLICY "agents_owner_or_ws_select" ON public.agents FOR SELECT TO authenticated
  USING (
    owner_id = (SELECT public.fn_current_sub())
    OR (workspace_id ~ '^[0-9a-f-]{36}$' AND public.fn_is_workspace_member(workspace_id::uuid, (SELECT public.fn_current_sub())))
  );
CREATE POLICY "agents_owner_insert" ON public.agents FOR INSERT TO authenticated
  WITH CHECK (owner_id = (SELECT public.fn_current_sub()));
CREATE POLICY "agents_owner_update" ON public.agents FOR UPDATE TO authenticated
  USING (owner_id = (SELECT public.fn_current_sub()))
  WITH CHECK (owner_id = (SELECT public.fn_current_sub()));
CREATE POLICY "agents_owner_delete" ON public.agents FOR DELETE TO authenticated
  USING (owner_id = (SELECT public.fn_current_sub()));

-- 4b. automations
DROP POLICY IF EXISTS "automations_all" ON public.automations;
REVOKE ALL ON TABLE public.automations FROM PUBLIC, anon;
CREATE POLICY "automations_owner_or_ws_select" ON public.automations FOR SELECT TO authenticated
  USING (
    owner_id = (SELECT public.fn_current_sub())
    OR (workspace_id ~ '^[0-9a-f-]{36}$' AND public.fn_is_workspace_member(workspace_id::uuid, (SELECT public.fn_current_sub())))
  );
CREATE POLICY "automations_owner_insert" ON public.automations FOR INSERT TO authenticated
  WITH CHECK (owner_id = (SELECT public.fn_current_sub()));
CREATE POLICY "automations_owner_update" ON public.automations FOR UPDATE TO authenticated
  USING (owner_id = (SELECT public.fn_current_sub()))
  WITH CHECK (owner_id = (SELECT public.fn_current_sub()));
CREATE POLICY "automations_owner_delete" ON public.automations FOR DELETE TO authenticated
  USING (owner_id = (SELECT public.fn_current_sub()));

-- 4c. automation_runs
DROP POLICY IF EXISTS "automation_runs_all" ON public.automation_runs;
REVOKE ALL ON TABLE public.automation_runs FROM PUBLIC, anon;
CREATE POLICY "automation_runs_owner_select" ON public.automation_runs FOR SELECT TO authenticated
  USING (
    owner_id = (SELECT public.fn_current_sub())
    OR EXISTS (
      SELECT 1 FROM public.automations a
      WHERE a.id = automation_runs.automation_id AND a.owner_id = (SELECT public.fn_current_sub())
    )
  );
CREATE POLICY "automation_runs_owner_insert" ON public.automation_runs FOR INSERT TO authenticated
  WITH CHECK (owner_id = (SELECT public.fn_current_sub()));
CREATE POLICY "automation_runs_owner_update" ON public.automation_runs FOR UPDATE TO authenticated
  USING (owner_id = (SELECT public.fn_current_sub()))
  WITH CHECK (owner_id = (SELECT public.fn_current_sub()));
CREATE POLICY "automation_runs_owner_delete" ON public.automation_runs FOR DELETE TO authenticated
  USING (owner_id = (SELECT public.fn_current_sub()));

-- 4d. user_ai_settings, user_activity_daily, user_streaks (strictly owner-scoped)
DROP POLICY IF EXISTS "user_ai_settings_all" ON public.user_ai_settings;
REVOKE ALL ON TABLE public.user_ai_settings FROM PUBLIC, anon;
CREATE POLICY "user_ai_settings_owner_all" ON public.user_ai_settings FOR ALL TO authenticated
  USING (user_id = (SELECT public.fn_current_sub()))
  WITH CHECK (user_id = (SELECT public.fn_current_sub()));

DROP POLICY IF EXISTS "user_activity_daily_all" ON public.user_activity_daily;
REVOKE ALL ON TABLE public.user_activity_daily FROM PUBLIC, anon;
CREATE POLICY "user_activity_daily_owner_all" ON public.user_activity_daily FOR ALL TO authenticated
  USING (user_id = (SELECT public.fn_current_sub()))
  WITH CHECK (user_id = (SELECT public.fn_current_sub()));

DROP POLICY IF EXISTS "user_streaks_all" ON public.user_streaks;
REVOKE ALL ON TABLE public.user_streaks FROM PUBLIC, anon;
CREATE POLICY "user_streaks_owner_all" ON public.user_streaks FOR ALL TO authenticated
  USING (user_id = (SELECT public.fn_current_sub()))
  WITH CHECK (user_id = (SELECT public.fn_current_sub()));

-- 4e. collab_activity & collaboration_sessions
DROP POLICY IF EXISTS "Allow all on collab_activity" ON public.collab_activity;
DROP POLICY IF EXISTS "collab_activity_insert" ON public.collab_activity;
REVOKE ALL ON TABLE public.collab_activity FROM PUBLIC, anon;
CREATE POLICY "collab_activity_member_select" ON public.collab_activity FOR SELECT TO authenticated
  USING (
    user_id = (SELECT public.fn_current_sub())
    OR EXISTS (
      SELECT 1 FROM public.pages p
      WHERE p.id = collab_activity.page_id
        AND (p.user_id = (SELECT public.fn_current_sub()) OR EXISTS (SELECT 1 FROM public.page_permissions pp WHERE pp.page_id = p.id AND pp.user_id = (SELECT public.fn_current_sub())))
    )
  );
CREATE POLICY "collab_activity_member_insert" ON public.collab_activity FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT public.fn_current_sub()));

DROP POLICY IF EXISTS "collaboration_sessions_read_all" ON public.collaboration_sessions;
DROP POLICY IF EXISTS "collab_sessions_update" ON public.collaboration_sessions;
REVOKE ALL ON TABLE public.collaboration_sessions FROM PUBLIC, anon;
CREATE POLICY "collab_sessions_scoped_select" ON public.collaboration_sessions FOR SELECT TO authenticated
  USING (
    user_id = (SELECT public.fn_current_sub())
    OR EXISTS (
      SELECT 1 FROM public.pages p
      WHERE p.id = collaboration_sessions.page_id
        AND (p.user_id = (SELECT public.fn_current_sub()) OR EXISTS (SELECT 1 FROM public.page_permissions pp WHERE pp.page_id = p.id AND pp.user_id = (SELECT public.fn_current_sub())))
    )
  );
CREATE POLICY "collab_sessions_owner_update" ON public.collaboration_sessions FOR UPDATE TO authenticated
  USING (user_id = (SELECT public.fn_current_sub()))
  WITH CHECK (user_id = (SELECT public.fn_current_sub()));

-- 4f. company_contests & company_standups
DROP POLICY IF EXISTS "company_contests_all" ON public.company_contests;
REVOKE ALL ON TABLE public.company_contests FROM PUBLIC, anon;
CREATE POLICY "company_contests_ws_select" ON public.company_contests FOR SELECT TO authenticated
  USING (
    creator_user_id = (SELECT public.fn_current_sub())
    OR (workspace_id ~ '^[0-9a-f-]{36}$' AND public.fn_is_workspace_member(workspace_id::uuid, (SELECT public.fn_current_sub())))
  );
CREATE POLICY "company_contests_owner_insert" ON public.company_contests FOR INSERT TO authenticated
  WITH CHECK (creator_user_id = (SELECT public.fn_current_sub()));
CREATE POLICY "company_contests_owner_update" ON public.company_contests FOR UPDATE TO authenticated
  USING (creator_user_id = (SELECT public.fn_current_sub()))
  WITH CHECK (creator_user_id = (SELECT public.fn_current_sub()));
CREATE POLICY "company_contests_owner_delete" ON public.company_contests FOR DELETE TO authenticated
  USING (creator_user_id = (SELECT public.fn_current_sub()));

DROP POLICY IF EXISTS "company_standups_all" ON public.company_standups;
REVOKE ALL ON TABLE public.company_standups FROM PUBLIC, anon;
CREATE POLICY "company_standups_owner_all" ON public.company_standups FOR ALL TO authenticated
  USING (user_id = (SELECT public.fn_current_sub()))
  WITH CHECK (user_id = (SELECT public.fn_current_sub()));

-- 4g. teams & team_members
DROP POLICY IF EXISTS "teams_select_all" ON public.teams;
DROP POLICY IF EXISTS "teams_insert_all" ON public.teams;
DROP POLICY IF EXISTS "teams_update_all" ON public.teams;
DROP POLICY IF EXISTS "teams_delete_all" ON public.teams;
REVOKE ALL ON TABLE public.teams FROM PUBLIC, anon;
CREATE POLICY "teams_member_select" ON public.teams FOR SELECT TO authenticated
  USING (
    created_by = (SELECT public.fn_current_sub())
    OR EXISTS (SELECT 1 FROM public.team_members tm WHERE tm.team_id = teams.id AND tm.user_id = (SELECT public.fn_current_sub()))
  );
CREATE POLICY "teams_creator_insert" ON public.teams FOR INSERT TO authenticated
  WITH CHECK (created_by = (SELECT public.fn_current_sub()));
CREATE POLICY "teams_creator_update" ON public.teams FOR UPDATE TO authenticated
  USING (created_by = (SELECT public.fn_current_sub()))
  WITH CHECK (created_by = (SELECT public.fn_current_sub()));
CREATE POLICY "teams_creator_delete" ON public.teams FOR DELETE TO authenticated
  USING (created_by = (SELECT public.fn_current_sub()));

DROP POLICY IF EXISTS "team_members_select_all" ON public.team_members;
DROP POLICY IF EXISTS "team_members_insert_all" ON public.team_members;
DROP POLICY IF EXISTS "team_members_update_all" ON public.team_members;
DROP POLICY IF EXISTS "team_members_delete_all" ON public.team_members;
REVOKE ALL ON TABLE public.team_members FROM PUBLIC, anon;
CREATE POLICY "team_members_scoped_select" ON public.team_members FOR SELECT TO authenticated
  USING (
    user_id = (SELECT public.fn_current_sub())
    OR EXISTS (SELECT 1 FROM public.teams t WHERE t.id = team_members.team_id AND t.created_by = (SELECT public.fn_current_sub()))
    OR EXISTS (SELECT 1 FROM public.team_members tm2 WHERE tm2.team_id = team_members.team_id AND tm2.user_id = (SELECT public.fn_current_sub()))
  );
CREATE POLICY "team_members_creator_insert" ON public.team_members FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.teams t WHERE t.id = team_members.team_id AND t.created_by = (SELECT public.fn_current_sub()))
  );
CREATE POLICY "team_members_creator_update" ON public.team_members FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.teams t WHERE t.id = team_members.team_id AND t.created_by = (SELECT public.fn_current_sub())))
  WITH CHECK (EXISTS (SELECT 1 FROM public.teams t WHERE t.id = team_members.team_id AND t.created_by = (SELECT public.fn_current_sub())));
CREATE POLICY "team_members_creator_or_self_delete" ON public.team_members FOR DELETE TO authenticated
  USING (
    user_id = (SELECT public.fn_current_sub())
    OR EXISTS (SELECT 1 FROM public.teams t WHERE t.id = team_members.team_id AND t.created_by = (SELECT public.fn_current_sub()))
  );

-- 4h. workspace_settings (stop anon & arbitrary authenticated writes)
DROP POLICY IF EXISTS "workspace_settings_delete_anon" ON public.workspace_settings;
DROP POLICY IF EXISTS "workspace_settings_delete_auth" ON public.workspace_settings;
DROP POLICY IF EXISTS "workspace_settings_select_anon" ON public.workspace_settings;
DROP POLICY IF EXISTS "workspace_settings_select_auth" ON public.workspace_settings;
DROP POLICY IF EXISTS "workspace_settings_update_anon" ON public.workspace_settings;
DROP POLICY IF EXISTS "workspace_settings_update_auth" ON public.workspace_settings;
DROP POLICY IF EXISTS "workspace_settings_upsert_anon" ON public.workspace_settings;
DROP POLICY IF EXISTS "workspace_settings_upsert_auth" ON public.workspace_settings;
REVOKE ALL ON TABLE public.workspace_settings FROM PUBLIC, anon;
CREATE POLICY "workspace_settings_auth_read" ON public.workspace_settings FOR SELECT TO authenticated
  USING (true);

-- 5. CRITICAL: Harden accept_organization_invitation (verify auth + email match + prevent duplicates)
CREATE OR REPLACE FUNCTION public.accept_organization_invitation(p_invite_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_invite RECORD;
  v_user_id text;
  v_user_email text;
BEGIN
  v_user_id := public.fn_current_sub();
  IF v_user_id IS NULL OR v_user_id = '' THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_invite FROM public.organization_invitations
  WHERE id = p_invite_id AND status = 'pending' AND expires_at > now()
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid or expired invitation';
  END IF;

  v_user_email := lower(trim(COALESCE(auth.jwt() ->> 'email', '')));
  IF v_user_email = '' THEN
    SELECT lower(trim(COALESCE(email, ''))) INTO v_user_email
    FROM public.user_profiles WHERE user_id = v_user_id LIMIT 1;
  END IF;

  IF v_invite.email IS NOT NULL AND trim(v_invite.email) <> '' THEN
    IF v_user_email IS NULL OR v_user_email = '' OR lower(trim(v_invite.email)) <> v_user_email THEN
      RAISE EXCEPTION 'Invitation email does not match authenticated user' USING ERRCODE = '42501';
    END IF;
  END IF;

  INSERT INTO public.organization_members (organization_id, user_id, job_title, status)
  VALUES (v_invite.organization_id, v_user_id, v_invite.job_title, 'active')
  ON CONFLICT DO NOTHING;

  UPDATE public.organization_invitations
  SET status = 'accepted', accepted_at = now()
  WHERE id = p_invite_id;

  INSERT INTO public.audit_logs (organization_id, actor_id, action, target_resource, details)
  VALUES (v_invite.organization_id, v_user_id, 'member.joined', 'member',
    jsonb_build_object('via', 'invitation'));

  RETURN v_invite.organization_id;
END;
$$;

REVOKE ALL ON FUNCTION public.accept_organization_invitation(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_organization_invitation(uuid) TO authenticated;

-- 6. Lock down setup_first_admin & move pg_trgm out of public
REVOKE ALL ON FUNCTION public.setup_first_admin(text, text, text) FROM PUBLIC, anon, authenticated;
CREATE SCHEMA IF NOT EXISTS extensions;
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_extension e
    JOIN pg_namespace n ON n.oid = e.extnamespace
    WHERE e.extname = 'pg_trgm' AND n.nspname = 'public'
  ) THEN
    ALTER EXTENSION pg_trgm SET SCHEMA extensions;
  END IF;
END $$;
