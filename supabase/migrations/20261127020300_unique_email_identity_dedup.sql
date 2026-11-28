-- ============================================================================
-- Migration 4: Single Profile Per Email + Identity Alias Table
-- Prevents duplicate user_profiles rows when a user signs in via different
-- providers/devices with the same verified email.
-- ============================================================================

-- 1. Alias mapping table so secondary auth subjects resolve to the canonical user_id
CREATE TABLE IF NOT EXISTS public.identity_aliases (
  alias_user_id text PRIMARY KEY,
  canonical_user_id text NOT NULL,
  email text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.identity_aliases ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS identity_aliases_own_select ON public.identity_aliases;
CREATE POLICY identity_aliases_own_select
  ON public.identity_aliases
  FOR SELECT
  TO authenticated
  USING (
    alias_user_id = (SELECT public.fn_current_sub())
    OR canonical_user_id = (SELECT public.fn_current_sub())
  );

-- 2. Normalize existing emails
UPDATE public.user_profiles
SET email = lower(trim(email))
WHERE email IS NOT NULL AND email <> lower(trim(email));

-- 3. Deduplicate any existing profiles sharing the same normalized email
DO $$
DECLARE
  v_rec RECORD;
  v_dup RECORD;
BEGIN
  FOR v_rec IN
    SELECT lower(trim(email)) AS norm_email
    FROM public.user_profiles
    WHERE email IS NOT NULL AND trim(email) <> ''
    GROUP BY lower(trim(email))
    HAVING count(*) > 1
  LOOP
    -- Pick canonical row: completed onboarding first, then oldest created_at
    SELECT user_id INTO v_dup
    FROM public.user_profiles
    WHERE lower(trim(email)) = v_rec.norm_email
    ORDER BY COALESCE(onboarding_complete, false) DESC, created_at ASC, id ASC
    LIMIT 1;

    -- Record aliases and merge owned pages/workspaces into the canonical user_id
    INSERT INTO public.identity_aliases (alias_user_id, canonical_user_id, email)
    SELECT p.user_id, v_dup.user_id, v_rec.norm_email
    FROM public.user_profiles p
    WHERE lower(trim(p.email)) = v_rec.norm_email
      AND p.user_id <> v_dup.user_id
    ON CONFLICT (alias_user_id) DO NOTHING;

    UPDATE public.pages
    SET user_id = v_dup.user_id
    WHERE user_id IN (
      SELECT user_id FROM public.user_profiles
      WHERE lower(trim(email)) = v_rec.norm_email AND user_id <> v_dup.user_id
    );

    UPDATE public.workspaces
    SET owner_id = v_dup.user_id
    WHERE owner_id IN (
      SELECT user_id FROM public.user_profiles
      WHERE lower(trim(email)) = v_rec.norm_email AND user_id <> v_dup.user_id
    );

    DELETE FROM public.user_profiles
    WHERE lower(trim(email)) = v_rec.norm_email
      AND user_id <> v_dup.user_id;
  END LOOP;
END;
$$;

-- 4. Enforce one profile per non-empty email (case-insensitive)
CREATE UNIQUE INDEX IF NOT EXISTS user_profiles_email_lower_uniq
  ON public.user_profiles (lower(trim(email)))
  WHERE email IS NOT NULL AND trim(email) <> '';
