import { createClient } from "jsr:@supabase/supabase-js";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

export async function adminStorage(action: string, payload: Record<string, unknown>): Promise<unknown> {
  switch (action) {
    case "list_buckets": {
      const [{ data: buckets, error }, statsRes] = await Promise.all([
        supabase.storage.listBuckets(),
        supabase.rpc("get_storage_stats").then((r) => r, () => ({ data: null, error: null })),
      ]);
      if (error) throw new Error(`Failed to list buckets: ${error.message}`);

      const statsByBucket = new Map<string, { objects: number; bytes: number }>();
      const statsBuckets = (statsRes?.data as { buckets?: Array<{ name: string; objects: number; bytes: number }> } | null)?.buckets ?? [];
      for (const b of statsBuckets) {
        statsByBucket.set(b.name, { objects: Number(b.objects ?? 0), bytes: Number(b.bytes ?? 0) });
      }

      return {
        buckets: (buckets ?? []).map((b) => {
          const st = statsByBucket.get(b.name);
          return {
            id: b.id,
            name: b.name,
            public: b.public,
            created_at: b.created_at,
            objects: st?.objects ?? 0,
            bytes: st?.bytes ?? 0,
          };
        }),
        totalObjects: (statsRes?.data as { storageObjects?: number } | null)?.storageObjects ?? 0,
        totalBytes: (statsRes?.data as { storageBytes?: number } | null)?.storageBytes ?? 0,
      };
    }

    case "create_bucket": {
      const name = String(payload.name ?? "").trim();
      const isPublic = Boolean(payload.public);
      if (!name || !/^[a-z0-9][a-z0-9_-]{1,62}$/.test(name)) {
        throw new Error("Bucket name must be 2-63 lowercase letters, numbers, hyphens, or underscores.");
      }
      const { data, error } = await supabase.storage.createBucket(name, { public: isPublic });
      if (error) throw new Error(`Failed to create bucket: ${error.message}`);
      return { bucket: data };
    }

    case "list_files": {
      const bucket = String(payload.bucket ?? "").trim();
      const path = String(payload.path ?? "").trim();
      const limit = Math.min(Math.max(Number(payload.limit) || 100, 1), 500);
      if (!bucket) throw new Error("bucket is required");
      const { data, error } = await supabase.storage.from(bucket).list(path || undefined, {
        limit,
        sortBy: { column: "name", order: "asc" },
      });
      if (error) throw new Error(`Failed to list files: ${error.message}`);
      return { files: data ?? [] };
    }

    case "create_upload_url": {
      const bucket = String(payload.bucket ?? "").trim();
      const path = String(payload.path ?? "").trim();
      if (!bucket || !path) throw new Error("bucket and path are required");
      const { data, error } = await supabase.storage.from(bucket).createSignedUploadUrl(path, { upsert: true });
      if (error) throw new Error(`Failed to create upload URL: ${error.message}`);
      return data;
    }

    case "get_file_url": {
      const bucket = String(payload.bucket ?? "").trim();
      const path = String(payload.path ?? "").trim();
      if (!bucket || !path) throw new Error("bucket and path are required");
      const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 120);
      if (error) throw new Error(`Failed to create download URL: ${error.message}`);
      return { signedUrl: data.signedUrl };
    }

    case "delete_file": {
      const bucket = String(payload.bucket ?? "").trim();
      const path = String(payload.path ?? "").trim();
      if (!bucket || !path) throw new Error("bucket and path are required");
      const { error } = await supabase.storage.from(bucket).remove([path]);
      if (error) throw new Error(`Failed to delete file: ${error.message}`);
      return { deleted: true, bucket, path };
    }

    default:
      throw new Error(`Unknown storage action: ${action}`);
  }
}
