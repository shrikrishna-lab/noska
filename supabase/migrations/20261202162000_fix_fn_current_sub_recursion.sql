-- Fix infinite recursion in public.fn_current_sub() when called from RLS policies
-- (e.g. identity_aliases_own_select calling fn_current_sub() which queries identity_aliases).
-- Also update public.pages RLS policies so Desktop GoTrue sessions (resolved via
-- identity_aliases) can read, insert, update, and delete their own pages.

CREATE OR REPLACE FUNCTION public.fn_current_sub()
 RETURNS text
 LANGUAGE sql
 STABLE
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  WITH raw_sub AS (
    SELECT COALESCE(NULLIF(auth.jwt() ->> 'sub', ''), (auth.uid())::text) AS sub
  )
  SELECT COALESCE(
    (
      SELECT a.canonical_user_id
      FROM public.identity_aliases a, raw_sub r
      WHERE a.alias_user_id = r.sub
      LIMIT 1
    ),
    (SELECT sub FROM raw_sub)
  );
$function$;

DROP POLICY IF EXISTS "pages_select_own_or_shared" ON public.pages;
CREATE POLICY "pages_select_own_or_shared" ON public.pages
  FOR SELECT TO public
  USING (
    (user_id = (auth.jwt() ->> 'sub'::text))
    OR (user_id = public.fn_current_sub())
    OR ((notification_private.my_canonical_id() IS NOT NULL) AND (user_id = (notification_private.my_canonical_id())::text))
    OR ((organization_id IS NOT NULL) AND (visibility = ANY (ARRAY['company'::text, 'team'::text])) AND fn_is_org_member(organization_id, public.fn_current_sub()))
    OR ((team_id IS NOT NULL) AND (visibility = 'team'::text) AND (EXISTS (
      SELECT 1
      FROM (company_team_members ctm
        JOIN company_teams ct ON ((ct.id = ctm.team_id)))
      WHERE ((ctm.team_id = pages.team_id)
        AND (ctm.organization_member_id IN (
          SELECT om.id FROM organization_members om
          WHERE ((om.user_id = public.fn_current_sub()) AND (om.organization_id = pages.organization_id))
        ))
        AND (ctm.left_at IS NULL))
    )))
    OR (EXISTS (
      SELECT 1 FROM page_permissions pp
      WHERE ((pp.page_id = pages.id) AND (pp.user_id = public.fn_current_sub()))
    ))
    OR (visibility = 'public'::text)
    OR ((workspace_id IS NOT NULL) AND (workspace_id <> ''::text) AND (EXISTS (
      SELECT 1 FROM (workspace_members m JOIN workspaces w ON ((w.id = m.workspace_id)))
      WHERE (((w.id)::text = pages.workspace_id) AND (m.user_id = public.fn_current_sub()))
    )))
  );

DROP POLICY IF EXISTS "pages_insert_own" ON public.pages;
CREATE POLICY "pages_insert_own" ON public.pages
  FOR INSERT TO public
  WITH CHECK ((user_id = (auth.jwt() ->> 'sub'::text)) OR (user_id = public.fn_current_sub()));

DROP POLICY IF EXISTS "pages_update_own_or_editor" ON public.pages;
CREATE POLICY "pages_update_own_or_editor" ON public.pages
  FOR UPDATE TO public
  USING (
    (user_id = (auth.jwt() ->> 'sub'::text))
    OR (user_id = public.fn_current_sub())
    OR (EXISTS (
      SELECT 1 FROM page_permissions perm
      WHERE ((perm.page_id = pages.id) AND (perm.user_id = public.fn_current_sub()) AND (perm.can_edit = true))
    ))
  )
  WITH CHECK (
    (user_id = (auth.jwt() ->> 'sub'::text))
    OR (user_id = public.fn_current_sub())
    OR (EXISTS (
      SELECT 1 FROM page_permissions perm
      WHERE ((perm.page_id = pages.id) AND (perm.user_id = public.fn_current_sub()) AND (perm.can_edit = true))
    ))
  );

DROP POLICY IF EXISTS "pages_delete_own" ON public.pages;
CREATE POLICY "pages_delete_own" ON public.pages
  FOR DELETE TO public
  USING ((user_id = (auth.jwt() ->> 'sub'::text)) OR (user_id = public.fn_current_sub()));
