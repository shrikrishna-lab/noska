-- Persist dismissal of the desktop "Choose your username" prompt so
-- skipping it never re-prompts on subsequent launches or app updates.
ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS username_prompt_dismissed_at timestamptz NULL;
