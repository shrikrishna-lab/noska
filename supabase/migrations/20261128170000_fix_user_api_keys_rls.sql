-- Allow Clerk JWT `sub` claims (text user IDs like `user_...`) as well as UUIDs
-- on public.user_api_keys, matching the RLS pattern used on public.pages.

DROP POLICY IF EXISTS user_api_keys_select_own ON public.user_api_keys;
DROP POLICY IF EXISTS user_api_keys_insert_own ON public.user_api_keys;
DROP POLICY IF EXISTS user_api_keys_update_own ON public.user_api_keys;
DROP POLICY IF EXISTS user_api_keys_delete_own ON public.user_api_keys;

CREATE POLICY user_api_keys_select_own ON public.user_api_keys
  FOR SELECT TO authenticated
  USING (user_id = (auth.jwt() ->> 'sub'::text));

CREATE POLICY user_api_keys_insert_own ON public.user_api_keys
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (auth.jwt() ->> 'sub'::text));

CREATE POLICY user_api_keys_update_own ON public.user_api_keys
  FOR UPDATE TO authenticated
  USING (user_id = (auth.jwt() ->> 'sub'::text))
  WITH CHECK (user_id = (auth.jwt() ->> 'sub'::text));

CREATE POLICY user_api_keys_delete_own ON public.user_api_keys
  FOR DELETE TO authenticated
  USING (user_id = (auth.jwt() ->> 'sub'::text));
