-- ============================================================================
-- ROLLBACK SCRIPT FOR 20261127000000_security_audit_remediation.sql
-- Emergency recovery only. Reverts tightened RLS/grants to prior state.
-- ============================================================================
DROP TRIGGER IF EXISTS trg_protect_user_profiles_sensitive_columns ON public.user_profiles;
DROP FUNCTION IF EXISTS public.protect_user_profiles_sensitive_columns();
GRANT ALL ON TABLE public.user_profiles TO anon, authenticated;
CREATE POLICY "user_profiles_select_public" ON public.user_profiles FOR SELECT USING (true);
CREATE POLICY "user_profiles_insert_all" ON public.user_profiles FOR INSERT WITH CHECK (true);
CREATE POLICY "user_profiles_update_all" ON public.user_profiles FOR UPDATE USING (true) WITH CHECK (true);
GRANT EXECUTE ON FUNCTION public.search_user_directory(text, integer) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.accept_organization_invitation(uuid) TO anon, authenticated;
