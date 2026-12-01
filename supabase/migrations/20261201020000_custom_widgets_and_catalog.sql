begin;

-- 1. Remove fake/unconnected widgets from active catalog and register Step 2 widgets
update public.widget_catalog
set status = 'disabled', default_enabled = false
where id in ('weather', 'daily-quote');

insert into public.widget_catalog (id, name, description, category, status, rollout_percent, default_enabled, default_size, allowed_sizes, platforms, version)
values
  ('quick-capture', 'Quick Capture', 'Zero-friction inbox to capture quick notes or tasks anytime.', 'productivity', 'enabled', 100, false, 'medium', ARRAY['small','medium'], ARRAY['web','macos','windows','linux'], '1.0.0'),
  ('database-summary', 'Database Summary', 'Row counts and completion progress across your inline databases.', 'analytics', 'enabled', 100, false, 'medium', ARRAY['small','medium','large'], ARRAY['web','macos','windows','linux'], '1.0.0'),
  ('writing-stats', 'Writing & Word Count', 'Total word count, reading time, and top documents across your workspace.', 'analytics', 'enabled', 100, false, 'small', ARRAY['small','medium'], ARRAY['web','macos','windows','linux'], '1.0.0'),
  ('countdown', 'Countdown', 'Live countdown to your next due task or a custom milestone date.', 'productivity', 'enabled', 100, false, 'small', ARRAY['small','medium'], ARRAY['web','macos','windows','linux'], '1.0.0')
on conflict (id) do update set
  name = excluded.name,
  description = excluded.description,
  category = excluded.category,
  status = excluded.status,
  allowed_sizes = excluded.allowed_sizes,
  platforms = excluded.platforms;

-- 2. Declarative custom widgets table (no code execution, JSON config only)
create table if not exists public.user_widgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  workspace_id text not null default 'personal',
  name text not null check (char_length(trim(name)) between 1 and 80),
  description text not null default '' check (char_length(description) <= 240),
  data_source text not null check (data_source in ('pages', 'tasks', 'databases', 'focus', 'streaks', 'calendar')),
  visualization text not null check (visualization in ('metric', 'ring', 'chart', 'list', 'countdown')),
  default_size text not null default 'medium' check (default_size in ('small', 'medium', 'large', 'wide')),
  config jsonb not null default '{}'::jsonb check (jsonb_typeof(config) = 'object' and octet_length(config::text) <= 4096),
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists user_widgets_owner_idx on public.user_widgets(user_id, created_at desc);

alter table public.user_widgets enable row level security;

drop policy if exists user_widgets_own on public.user_widgets;
create policy user_widgets_own on public.user_widgets
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant select, insert, update, delete on public.user_widgets to authenticated;

-- 3. Custom widget CRUD RPCs (owner-scoped + plan limit + audit log)
create or replace function public.list_user_widgets(p_workspace_id text default null)
returns setof public.user_widgets
language sql stable security invoker set search_path = 'public' as $$
  select *
  from public.user_widgets
  where user_id = auth.uid()
    and (p_workspace_id is null or workspace_id = p_workspace_id)
  order by created_at desc;
$$;

create or replace function public.create_user_widget(
  p_name text,
  p_description text default '',
  p_data_source text default 'tasks',
  p_visualization text default 'metric',
  p_default_size text default 'medium',
  p_config jsonb default '{}'::jsonb,
  p_workspace_id text default 'personal'
)
returns public.user_widgets
language plpgsql security definer set search_path = 'public' as $$
declare
  v_uid uuid := auth.uid();
  v_count integer;
  v_row public.user_widgets%rowtype;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;
  if p_data_source not in ('pages', 'tasks', 'databases', 'focus', 'streaks', 'calendar') then
    raise exception 'INVALID_DATA_SOURCE' using errcode = '22023';
  end if;
  if p_visualization not in ('metric', 'ring', 'chart', 'list', 'countdown') then
    raise exception 'INVALID_VISUALIZATION' using errcode = '22023';
  end if;
  if p_default_size not in ('small', 'medium', 'large', 'wide') then
    raise exception 'INVALID_SIZE' using errcode = '22023';
  end if;

  select count(*) into v_count from public.user_widgets where user_id = v_uid;
  if v_count >= 30 then
    raise exception 'CUSTOM_WIDGET_LIMIT_REACHED' using errcode = 'P0001';
  end if;

  insert into public.user_widgets (user_id, workspace_id, name, description, data_source, visualization, default_size, config)
  values (
    v_uid,
    coalesce(nullif(trim(p_workspace_id), ''), 'personal'),
    left(trim(p_name), 80),
    left(coalesce(p_description, ''), 240),
    p_data_source,
    p_visualization,
    p_default_size,
    coalesce(p_config, '{}'::jsonb)
  )
  returning * into v_row;

  insert into public.widget_audit_log (actor_id, widget_id, action, after_state)
  values (v_uid, 'custom:' || v_row.id::text, 'custom_widget_created', to_jsonb(v_row));

  return v_row;
end;
$$;

create or replace function public.update_user_widget(
  p_id uuid,
  p_name text default null,
  p_description text default null,
  p_data_source text default null,
  p_visualization text default null,
  p_default_size text default null,
  p_config jsonb default null
)
returns public.user_widgets
language plpgsql security definer set search_path = 'public' as $$
declare
  v_uid uuid := auth.uid();
  v_before public.user_widgets%rowtype;
  v_after public.user_widgets%rowtype;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;

  select * into v_before from public.user_widgets where id = p_id and user_id = v_uid for update;
  if not found then
    raise exception 'WIDGET_NOT_FOUND' using errcode = 'P0002';
  end if;

  if p_data_source is not null and p_data_source not in ('pages', 'tasks', 'databases', 'focus', 'streaks', 'calendar') then
    raise exception 'INVALID_DATA_SOURCE' using errcode = '22023';
  end if;
  if p_visualization is not null and p_visualization not in ('metric', 'ring', 'chart', 'list', 'countdown') then
    raise exception 'INVALID_VISUALIZATION' using errcode = '22023';
  end if;
  if p_default_size is not null and p_default_size not in ('small', 'medium', 'large', 'wide') then
    raise exception 'INVALID_SIZE' using errcode = '22023';
  end if;

  update public.user_widgets set
    name = coalesce(nullif(left(trim(p_name), 80), ''), name),
    description = coalesce(left(p_description, 240), description),
    data_source = coalesce(p_data_source, data_source),
    visualization = coalesce(p_visualization, visualization),
    default_size = coalesce(p_default_size, default_size),
    config = coalesce(p_config, config),
    version = version + 1,
    updated_at = now()
  where id = p_id and user_id = v_uid
  returning * into v_after;

  insert into public.widget_audit_log (actor_id, widget_id, action, before_state, after_state)
  values (v_uid, 'custom:' || v_after.id::text, 'custom_widget_updated', to_jsonb(v_before), to_jsonb(v_after));

  return v_after;
end;
$$;

create or replace function public.delete_user_widget(p_id uuid)
returns boolean
language plpgsql security definer set search_path = 'public' as $$
declare
  v_uid uuid := auth.uid();
  v_before public.user_widgets%rowtype;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;
  delete from public.user_widgets where id = p_id and user_id = v_uid returning * into v_before;
  if not found then
    return false;
  end if;
  insert into public.widget_audit_log (actor_id, widget_id, action, before_state)
  values (v_uid, 'custom:' || p_id::text, 'custom_widget_deleted', to_jsonb(v_before));
  return true;
end;
$$;

grant execute on function public.list_user_widgets(text) to authenticated;
grant execute on function public.create_user_widget(text, text, text, text, text, jsonb, text) to authenticated;
grant execute on function public.update_user_widget(uuid, text, text, text, text, text, jsonb) to authenticated;
grant execute on function public.delete_user_widget(uuid) to authenticated;

commit;
