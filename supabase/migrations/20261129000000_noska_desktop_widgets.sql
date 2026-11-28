-- Noska Spaces: per-device floating desktop widget layouts & preferences
-- Auth uses Clerk JWT `sub` via public.fn_current_sub() (never auth.uid()).
-- NOTE: Intentionally NOT added to supabase_realtime publication (layouts are local-first per-device).

CREATE TABLE IF NOT EXISTS public.noska_desktop_widgets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL DEFAULT public.fn_current_sub(),
  device_id TEXT NOT NULL CHECK (char_length(device_id) BETWEEN 1 AND 128),
  widget_type TEXT NOT NULL CHECK (widget_type IN ('tasks', 'notes', 'calendar', 'focus', 'goals', 'ai')),
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  enabled BOOLEAN NOT NULL DEFAULT true,
  position_x INTEGER NOT NULL,
  position_y INTEGER NOT NULL,
  width INTEGER NOT NULL CHECK (width BETWEEN 200 AND 1200),
  height INTEGER NOT NULL CHECK (height BETWEEN 160 AND 1200),
  monitor_info JSONB NOT NULL DEFAULT '{}'::jsonb,
  always_on_top BOOLEAN NOT NULL DEFAULT false,
  opacity REAL NOT NULL DEFAULT 1.0 CHECK (opacity >= 0.2 AND opacity <= 1.0),
  settings JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (pg_column_size(settings) <= 8192),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  version INTEGER NOT NULL DEFAULT 1,
  deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_noska_desktop_widgets_user_device
  ON public.noska_desktop_widgets (user_id, device_id)
  WHERE deleted_at IS NULL;

DROP TRIGGER IF EXISTS trg_noska_desktop_widgets_sync_version ON public.noska_desktop_widgets;
CREATE TRIGGER trg_noska_desktop_widgets_sync_version
  BEFORE INSERT OR UPDATE ON public.noska_desktop_widgets
  FOR EACH ROW EXECUTE FUNCTION public.fn_sync_row_version();

ALTER TABLE public.noska_desktop_widgets ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.noska_desktop_widgets FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.noska_desktop_widgets TO authenticated;

CREATE POLICY noska_desktop_widgets_select_own ON public.noska_desktop_widgets
  FOR SELECT TO authenticated USING (user_id = public.fn_current_sub());
CREATE POLICY noska_desktop_widgets_insert_own ON public.noska_desktop_widgets
  FOR INSERT TO authenticated WITH CHECK (user_id = public.fn_current_sub());
CREATE POLICY noska_desktop_widgets_update_own ON public.noska_desktop_widgets
  FOR UPDATE TO authenticated USING (user_id = public.fn_current_sub()) WITH CHECK (user_id = public.fn_current_sub());
CREATE POLICY noska_desktop_widgets_delete_own ON public.noska_desktop_widgets
  FOR DELETE TO authenticated USING (user_id = public.fn_current_sub());
