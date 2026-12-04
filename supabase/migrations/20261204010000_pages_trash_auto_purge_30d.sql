-- ============================================================================
-- Auto-delete trashed pages after 30 days (DB trigger + purge fn + pg_cron)
-- ============================================================================

-- 1. Backfill deleted_at for any currently trashed pages missing it.
UPDATE public.pages
SET deleted_at = COALESCE(deleted_at, updated_at, created_at, now())
WHERE trashed = true
  AND deleted_at IS NULL;

-- 2. Keep pages.deleted_at automatically in sync whenever trashed changes.
CREATE OR REPLACE FUNCTION public.sync_pages_trashed_deleted_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.trashed IS TRUE THEN
    IF TG_OP = 'INSERT' OR OLD.trashed IS DISTINCT FROM TRUE OR NEW.deleted_at IS NULL THEN
      NEW.deleted_at := COALESCE(NEW.deleted_at, now());
    END IF;
  ELSE
    NEW.deleted_at := NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_pages_sync_trashed_deleted_at ON public.pages;
CREATE TRIGGER trg_pages_sync_trashed_deleted_at
  BEFORE INSERT OR UPDATE OF trashed, deleted_at ON public.pages
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_pages_trashed_deleted_at();

-- 3. Partial index for fast 30-day purge scans and admin trash sorting.
CREATE INDEX IF NOT EXISTS idx_pages_trashed_deleted_at
  ON public.pages (deleted_at)
  WHERE trashed = true;

-- 4. Purge function (deletes pages trashed >= p_retention_days ago, default 30).
CREATE OR REPLACE FUNCTION public.purge_expired_trashed_pages(p_retention_days integer DEFAULT 30)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_deleted integer := 0;
  v_days integer := GREATEST(COALESCE(p_retention_days, 30), 1);
BEGIN
  DELETE FROM public.pages
  WHERE trashed = true
    AND COALESCE(deleted_at, updated_at, created_at) < now() - make_interval(days => v_days);
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;

REVOKE ALL ON FUNCTION public.purge_expired_trashed_pages(integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.purge_expired_trashed_pages(integer) FROM anon;
REVOKE ALL ON FUNCTION public.purge_expired_trashed_pages(integer) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.purge_expired_trashed_pages(integer) TO service_role;

-- 5. Schedule daily pg_cron job at 03:15 UTC to purge trashed pages > 30 days.
DO $$
DECLARE
  v_job_id bigint;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    SELECT jobid INTO v_job_id FROM cron.job WHERE jobname = 'purge-expired-trashed-pages' LIMIT 1;
    IF v_job_id IS NOT NULL THEN
      PERFORM cron.unschedule(v_job_id);
    END IF;
    PERFORM cron.schedule(
      'purge-expired-trashed-pages',
      '15 3 * * *',
      'SELECT public.purge_expired_trashed_pages(30);'
    );
  END IF;
END;
$$;
