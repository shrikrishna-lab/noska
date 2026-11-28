-- Voice Control v2: Settings, Metadata-Only Audit Log, Opt-In Transcripts, Custom Vocabulary
-- Auth uses Clerk JWT `sub` via public.fn_current_sub() (never auth.uid()).

CREATE TABLE IF NOT EXISTS public.voice_settings (
  user_id TEXT PRIMARY KEY DEFAULT public.fn_current_sub(),
  activation_mode TEXT NOT NULL DEFAULT 'push_to_talk' CHECK (activation_mode IN ('push_to_talk', 'toggle', 'wake_word')),
  language TEXT NOT NULL DEFAULT 'auto',
  model_tier TEXT NOT NULL DEFAULT 'auto' CHECK (model_tier IN ('auto', 'always_local', 'always_cloud')),
  tts_enabled BOOLEAN NOT NULL DEFAULT true,
  store_transcripts BOOLEAN NOT NULL DEFAULT false,
  mute_on_blur BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.voice_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY voice_settings_select_own ON public.voice_settings
  FOR SELECT TO authenticated USING (user_id = public.fn_current_sub());
CREATE POLICY voice_settings_insert_own ON public.voice_settings
  FOR INSERT TO authenticated WITH CHECK (user_id = public.fn_current_sub());
CREATE POLICY voice_settings_update_own ON public.voice_settings
  FOR UPDATE TO authenticated USING (user_id = public.fn_current_sub()) WITH CHECK (user_id = public.fn_current_sub());
CREATE POLICY voice_settings_delete_own ON public.voice_settings
  FOR DELETE TO authenticated USING (user_id = public.fn_current_sub());

CREATE TABLE IF NOT EXISTS public.voice_command_audit (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL DEFAULT public.fn_current_sub(),
  workspace_id TEXT,
  command_name TEXT NOT NULL,
  params_hash TEXT NOT NULL,
  risk_tier TEXT NOT NULL CHECK (risk_tier IN ('tier0_read_nav', 'tier1_reversible', 'tier2_destructive_outbound')),
  confidence REAL,
  confirmed BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL,
  latency_ms INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_voice_command_audit_user_created
  ON public.voice_command_audit (user_id, created_at DESC);

ALTER TABLE public.voice_command_audit ENABLE ROW LEVEL SECURITY;

CREATE POLICY voice_command_audit_select_own ON public.voice_command_audit
  FOR SELECT TO authenticated USING (user_id = public.fn_current_sub());
CREATE POLICY voice_command_audit_insert_own ON public.voice_command_audit
  FOR INSERT TO authenticated WITH CHECK (user_id = public.fn_current_sub());

CREATE TABLE IF NOT EXISTS public.voice_transcripts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL DEFAULT public.fn_current_sub(),
  transcript TEXT NOT NULL,
  parsed_action TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_voice_transcripts_user_created
  ON public.voice_transcripts (user_id, created_at DESC);

ALTER TABLE public.voice_transcripts ENABLE ROW LEVEL SECURITY;

CREATE POLICY voice_transcripts_select_own ON public.voice_transcripts
  FOR SELECT TO authenticated USING (user_id = public.fn_current_sub());
CREATE POLICY voice_transcripts_insert_own ON public.voice_transcripts
  FOR INSERT TO authenticated WITH CHECK (
    user_id = public.fn_current_sub()
    AND EXISTS (
      SELECT 1 FROM public.voice_settings vs
      WHERE vs.user_id = public.fn_current_sub() AND vs.store_transcripts = true
    )
  );
CREATE POLICY voice_transcripts_delete_own ON public.voice_transcripts
  FOR DELETE TO authenticated USING (user_id = public.fn_current_sub());

CREATE TABLE IF NOT EXISTS public.voice_vocabulary (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL DEFAULT public.fn_current_sub(),
  term TEXT NOT NULL,
  phonetic_hint TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_voice_vocabulary_user
  ON public.voice_vocabulary (user_id);

ALTER TABLE public.voice_vocabulary ENABLE ROW LEVEL SECURITY;

CREATE POLICY voice_vocabulary_select_own ON public.voice_vocabulary
  FOR SELECT TO authenticated USING (user_id = public.fn_current_sub());
CREATE POLICY voice_vocabulary_insert_own ON public.voice_vocabulary
  FOR INSERT TO authenticated WITH CHECK (user_id = public.fn_current_sub());
CREATE POLICY voice_vocabulary_delete_own ON public.voice_vocabulary
  FOR DELETE TO authenticated USING (user_id = public.fn_current_sub());
