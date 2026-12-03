-- Journal Books (Notebookshelf) & Journal Entries (Two-Page Spreads & Memories)

CREATE TABLE IF NOT EXISTS public.journal_books (
  id text PRIMARY KEY,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  workspace_id text,
  title text NOT NULL,
  subtitle text DEFAULT '',
  quote text DEFAULT '',
  cover_style text NOT NULL DEFAULT 'landscape',
  cover_image text DEFAULT '',
  spine_color text NOT NULL DEFAULT '#18181b',
  accent_color text NOT NULL DEFAULT '#10b981',
  shelf_section text NOT NULL DEFAULT 'current',
  is_archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS journal_books_user_idx
  ON public.journal_books (user_id, updated_at DESC);

ALTER TABLE public.journal_books ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'journal_books' AND policyname = 'journal_books_own'
  ) THEN
    CREATE POLICY journal_books_own ON public.journal_books
      FOR ALL TO authenticated
      USING (user_id = auth.uid())
      WITH CHECK (user_id = auth.uid());
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.journal_entries (
  id text PRIMARY KEY,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  book_id text NOT NULL DEFAULT 'default_personal',
  entry_date text NOT NULL,
  mode text NOT NULL DEFAULT 'personal',
  title text DEFAULT '',
  reflection_text text NOT NULL DEFAULT '',
  mood text NOT NULL DEFAULT 'calm',
  location_tag text DEFAULT '',
  prompt_id text DEFAULT '',
  prompt_text text DEFAULT '',
  prompt_category text DEFAULT '',
  prompt_liked boolean NOT NULL DEFAULT false,
  cover_illustration text DEFAULT '',
  cover_caption text DEFAULT '',
  quote_text text DEFAULT '',
  quote_author text DEFAULT '',
  photos_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  palette_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  tasks_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS journal_entries_user_book_date_idx
  ON public.journal_entries (user_id, book_id, entry_date DESC);

ALTER TABLE public.journal_entries ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'journal_entries' AND policyname = 'journal_entries_own'
  ) THEN
    CREATE POLICY journal_entries_own ON public.journal_entries
      FOR ALL TO authenticated
      USING (user_id = auth.uid())
      WITH CHECK (user_id = auth.uid());
  END IF;
END $$;
