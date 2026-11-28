-- DOWN migration for Voice Control v2 tables
DROP TABLE IF EXISTS public.voice_vocabulary;
DROP TABLE IF EXISTS public.voice_transcripts;
DROP TABLE IF EXISTS public.voice_command_audit;
DROP TABLE IF EXISTS public.voice_settings;
