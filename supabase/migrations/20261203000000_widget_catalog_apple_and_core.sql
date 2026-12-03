begin;

-- Phase 1 (Widgets): register existing-but-hidden registry widgets in widget_catalog
-- so they appear in WidgetPicker and apple-analog-clock auto-appears on fresh dashboards.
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
    'apple-analog-clock',
    'Precision Analog Clock',
    'Frosted Apple-style analog & digital timepiece.',
    'system',
    'enabled',
    100,
    true,
    'small',
    ARRAY['small','medium'],
    ARRAY['web','macos','windows','linux'],
    '1.0.0'
  ),
  (
    'planner-split-glass',
    'Planner & Clock',
    'Split frosted glass calendar, tasks, and live clock.',
    'productivity',
    'enabled',
    100,
    false,
    'medium',
    ARRAY['medium','large'],
    ARRAY['web','macos','windows','linux'],
    '1.0.0'
  ),
  (
    'habit-matrix',
    'Daily Habits',
    'Track essential daily micro-habits with spring bounce checkmarks.',
    'gamified',
    'enabled',
    100,
    false,
    'medium',
    ARRAY['small','medium','large'],
    ARRAY['web','macos','windows','linux'],
    '1.0.0'
  ),
  (
    'sticky-note',
    'Sticky Note',
    'Tactile pastel notepad for quick brain dumps with one-click page conversion.',
    'productivity',
    'enabled',
    100,
    false,
    'small',
    ARRAY['small','medium','large'],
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
