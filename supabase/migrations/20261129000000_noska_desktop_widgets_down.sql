-- DOWN migration for Noska Spaces desktop widgets
DROP TRIGGER IF EXISTS trg_noska_desktop_widgets_sync_version ON public.noska_desktop_widgets;
DROP TABLE IF EXISTS public.noska_desktop_widgets;
