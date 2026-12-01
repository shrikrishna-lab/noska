begin;

-- 1. Remove collaboration_sessions & block_locks from supabase_realtime publication safely
do $$
begin
  if exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'collaboration_sessions'
  ) then
    alter publication supabase_realtime drop table public.collaboration_sessions;
  end if;
  if exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'block_locks'
  ) then
    alter publication supabase_realtime drop table public.block_locks;
  end if;
end $$;

-- 2. Drop triggers & helper functions tied to collaboration_sessions / block_locks
drop trigger if exists trg_admin_rt_collab on public.collaboration_sessions;
drop trigger if exists set_collab_sessions_updated_at on public.collaboration_sessions;
drop trigger if exists release_expired_locks_trigger on public.block_locks;

drop function if exists public.clean_stale_sessions();
drop function if exists public.release_expired_locks();

-- 3. Drop the DB-backed presence & lock tables (roster is pure Supabase Presence;
--    activity log stays in public.audit_events)
drop table if exists public.collaboration_sessions cascade;
drop table if exists public.block_locks cascade;

commit;
