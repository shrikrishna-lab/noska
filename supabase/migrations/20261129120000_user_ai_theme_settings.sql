-- User-scoped settings table for persisting active AI-generated themes
-- across web and Tauri desktop sessions.

create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  ai_theme jsonb,
  updated_at timestamptz not null default now()
);

alter table public.user_settings enable row level security;

drop policy if exists "users_read_own_settings" on public.user_settings;
create policy "users_read_own_settings"
  on public.user_settings
  for select
  using (auth.uid() = user_id);

drop policy if exists "users_insert_own_settings" on public.user_settings;
create policy "users_insert_own_settings"
  on public.user_settings
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "users_update_own_settings" on public.user_settings;
create policy "users_update_own_settings"
  on public.user_settings
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "users_delete_own_settings" on public.user_settings;
create policy "users_delete_own_settings"
  on public.user_settings
  for delete
  using (auth.uid() = user_id);

drop trigger if exists set_updated_at on public.user_settings;
create trigger set_updated_at
  before update on public.user_settings
  for each row
  execute function public.update_updated_at();
