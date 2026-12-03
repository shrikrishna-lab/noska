begin;

-- Phase 3 (Widgets): register Today and Noska Island in widget_catalog
insert into public.widget_catalog (
  id,
  name,
  description,
  category,
  status,
  rollout_percent,
  default_enabled,
  default_size,
  allowed_sizes,
  platforms,
  version
)
values
  (
    'today',
    'Today',
    'Native daily agenda combining today''s due tasks, overdue items, and calendar events.',
    'productivity',
    'enabled',
    100,
    false,
    'medium',
    ARRAY['small','medium','large'],
    ARRAY['web','macos','windows','linux'],
    '1.0.0'
  ),
  (
    'noska-island',
    'Noska Island',
    'Expandable Dynamic Island pill for agenda, focus timer, quick capture, and sync status.',
    'system',
    'enabled',
    100,
    false,
    'small',
    ARRAY['small','medium'],
    ARRAY['web','macos','windows','linux'],
    '1.0.0'
  )
on conflict (id) do update set
  name = excluded.name,
  description = excluded.description,
  category = excluded.category,
  status = excluded.status,
  rollout_percent = excluded.rollout_percent,
  default_enabled = excluded.default_enabled,
  default_size = excluded.default_size,
  allowed_sizes = excluded.allowed_sizes,
  platforms = excluded.platforms;

commit;
