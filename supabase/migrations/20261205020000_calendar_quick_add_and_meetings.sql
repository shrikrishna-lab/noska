-- Calendar quick-add reminder priority & Meeting DB parity (folder_id + reminder_minutes)

ALTER TABLE public.reminders
  ADD COLUMN IF NOT EXISTS priority text NOT NULL DEFAULT 'medium';

ALTER TABLE public.meetings
  ADD COLUMN IF NOT EXISTS folder_id text,
  ADD COLUMN IF NOT EXISTS reminder_minutes integer NOT NULL DEFAULT 15;
