-- Persist Noska Studio state (custom categories, custom/moved/ordered skills,
-- studio settings, orchestrator settings, project memory, style profile) per user.

alter table public.user_settings
  add column if not exists studio_state jsonb;
