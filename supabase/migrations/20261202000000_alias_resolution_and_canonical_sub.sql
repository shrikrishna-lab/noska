-- Link Desktop GoTrue shadow UUID -> Canonical Clerk ID and resolve aliases in fn_current_sub().

INSERT INTO public.identity_aliases (alias_user_id, canonical_user_id, email)
VALUES (
  '6f1d2c34-8a5b-4e9f-b2c7-1d3e5f7a9b0c',
  'user_3HEfstZbOU3nMqPLAMgXxyq8g8E',
  'krishnahandibag77@gmail.com'
)
ON CONFLICT (alias_user_id) DO UPDATE
SET canonical_user_id = EXCLUDED.canonical_user_id,
    email = EXCLUDED.email;

CREATE OR REPLACE FUNCTION public.fn_current_sub()
RETURNS text
LANGUAGE sql
STABLE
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
