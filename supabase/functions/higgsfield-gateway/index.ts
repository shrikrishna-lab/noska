/**
 * Higgsfield Gateway Edge Function (server-side only).
 *
 * Uses @higgsfield/client + user's AES-GCM encrypted BYOK credentials
 * ("KEY_ID:KEY_SECRET") from connector_connections. Never returns secrets
 * to the browser and persists generated videos in Supabase Storage.
 */
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { config as hfConfig, higgsfield } from "npm:@higgsfield/client/v2";
import { db, decryptSecret, requireUserJwt, corsHeaders, json, errors } from "../_shared/core/runtime.ts";

const HF_API_BASE = "https://api.higgsfield.ai";
const STORAGE_BUCKET = "media";

function maskKeyMaterial(msg: string, rawCreds?: string): string {
  let out = msg.replace(/\b[A-Za-z0-9_-]{8,}:[A-Za-z0-9_-]{8,}\b/g, "[REDACTED_HF_KEY]");
  if (rawCreds) out = out.replaceAll(rawCreds, "[REDACTED_HF_KEY]");
  return out;
}

async function resolveUserHiggsfieldCredentials(userId: string): Promise<string> {
  const { data: connRow } = await db()
    .from("connectors")
    .select("id")
    .eq("slug", "higgsfield")
    .maybeSingle();

  if (connRow?.id) {
    const { data: userConn } = await db()
      .from("connector_connections")
      .select("access_token_encrypted, status")
      .eq("user_id", userId)
      .eq("connector_id", connRow.id)
      .eq("status", "connected")
      .order("connected_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (userConn?.access_token_encrypted) {
      const creds = (await decryptSecret(userConn.access_token_encrypted)).trim();
      if (/^[^:\s]+:[^:\s]+$/.test(creds)) return creds;
    }
  }

  throw errors.unauthorized("Higgsfield key missing or invalid — add it in Settings → Connectors");
}

function validateAllowedEndpoint(urlStr: string): string {
  const u = new URL(urlStr);
  if (u.protocol !== "https:" || (!u.hostname.endsWith("higgsfield.ai") && !u.hostname.endsWith("higgsfield.io"))) {
    throw errors.validation("Untrusted Higgsfield status/cancel URL host");
  }
  return u.toString();
}

async function storeVideoInSupabase(userId: string, requestId: string, remoteUrl: string, format = "mp4"): Promise<string> {
  const resp = await fetch(remoteUrl);
  if (!resp.ok) throw new Error(`Failed downloading generated video (${resp.status})`);
  const buf = new Uint8Array(await resp.arrayBuffer());
  const ext = format === "mov" ? "mov" : "mp4";
  const path = `higgsfield/${userId}/${requestId}.${ext}`;
  const contentType = ext === "mov" ? "video/quicktime" : "video/mp4";

  const { error: upErr } = await db().storage.from(STORAGE_BUCKET).upload(path, buf, {
    contentType,
    upsert: true,
  });
  if (upErr) throw new Error(`Storage upload failed: ${upErr.message}`);

  const { data: pub } = db().storage.from(STORAGE_BUCKET).getPublicUrl(path);
  return pub.publicUrl;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  let rawCreds = "";
  try {
    const userId = await requireUserJwt(req);
    const url = new URL(req.url);
    const action = url.pathname.replace(/\/higgsfield-gateway\/?/, "").replace(/^\//, "");
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

    rawCreds = await resolveUserHiggsfieldCredentials(userId);
    hfConfig({ credentials: rawCreds });

    if (action === "submit") {
      const model = String(body.model ?? "");
      const input = (body.input ?? {}) as Record<string, unknown>;
      const pageId = typeof body.page_id === "string" ? body.page_id : null;
      const blockId = typeof body.block_id === "string" ? body.block_id : null;
      const isDraft = body.is_draft !== false;
      if (!model) throw errors.validation("model is required");

      const submitRes = await (higgsfield as unknown as {
        queue?: { submit: (m: string, opts: { input: Record<string, unknown> }) => Promise<Record<string, unknown>> };
      }).queue?.submit(model, { input }).catch(async () => {
        const res = await fetch(`${HF_API_BASE}/${model}`, {
          method: "POST",
          headers: {
            Authorization: `Key ${rawCreds}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(input),
        });
        const data = await res.json().catch(() => ({}));
        if (res.status === 401 || res.status === 403) {
          throw errors.unauthorized("Higgsfield key missing or invalid — add it in Settings → Connectors");
        }
        if (!res.ok) throw new Error(String((data as { detail?: string; message?: string }).detail ?? (data as { message?: string }).message ?? `Higgsfield error (${res.status})`));
        return data as Record<string, unknown>;
      });

      const reqId = String(submitRes?.request_id ?? "");
      const statusUrl = typeof submitRes?.status_url === "string" ? submitRes.status_url : `${HF_API_BASE}/requests/${reqId}/status`;
      const cancelUrl = typeof submitRes?.cancel_url === "string" ? submitRes.cancel_url : `${HF_API_BASE}/requests/${reqId}/cancel`;

      await db().from("higgsfield_jobs").insert({
        user_id: userId,
        page_id: pageId,
        block_id: blockId,
        request_id: reqId,
        model,
        prompt: String(input.prompt ?? ""),
        duration_sec: Number(input.duration ?? 5),
        resolution: String(input.resolution ?? (isDraft ? "480p" : "1080p")),
        status: String(submitRes?.status ?? "queued"),
        is_draft: isDraft,
        status_url: statusUrl,
        cancel_url: cancelUrl,
      });

      return json({
        request_id: reqId,
        status: submitRes?.status ?? "queued",
        status_url: statusUrl,
        cancel_url: cancelUrl,
      });
    }

    if (action === "status") {
      const requestId = String(body.request_id ?? "");
      if (!requestId) throw errors.validation("request_id is required");

      const { data: job } = await db()
        .from("higgsfield_jobs")
        .select("*")
        .eq("user_id", userId)
        .eq("request_id", requestId)
        .maybeSingle();

      const statusUrl = validateAllowedEndpoint(
        String(body.status_url ?? job?.status_url ?? `${HF_API_BASE}/requests/${requestId}/status`),
      );

      const res = await fetch(statusUrl, {
        headers: { Authorization: `Key ${rawCreds}` },
      });
      if (res.status === 401 || res.status === 403) {
        throw errors.unauthorized("Higgsfield key missing or invalid — add it in Settings → Connectors");
      }
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      const status = String(data.status ?? "in_progress").toLowerCase();

      let storageUrl: string | null = job?.storage_url ?? null;
      const remoteVideoUrl = (data.video as { url?: string } | undefined)?.url;
      const costUsd = typeof data.cost_usd === "number" ? data.cost_usd : undefined;
      const creditsUsed = typeof data.credits === "number" ? data.credits : typeof data.cost === "number" ? data.cost : undefined;

      if (status === "completed" && remoteVideoUrl && !storageUrl) {
        storageUrl = await storeVideoInSupabase(userId, requestId, remoteVideoUrl);
      }

      await db()
        .from("higgsfield_jobs")
        .update({
          status,
          storage_url: storageUrl,
          cost_usd: costUsd ?? job?.cost_usd ?? null,
          credits_used: creditsUsed ?? job?.credits_used ?? null,
          poll_attempts: Number(job?.poll_attempts ?? 0) + 1,
          updated_at: new Date().toISOString(),
        })
        .eq("user_id", userId)
        .eq("request_id", requestId);

      return json({
        request_id: requestId,
        status,
        storage_url: storageUrl,
        cost_usd: costUsd,
        credits_used: creditsUsed,
      });
    }

    if (action === "cancel") {
      const requestId = String(body.request_id ?? "");
      if (!requestId) throw errors.validation("request_id is required");

      const { data: job } = await db()
        .from("higgsfield_jobs")
        .select("cancel_url")
        .eq("user_id", userId)
        .eq("request_id", requestId)
        .maybeSingle();

      const cancelUrl = validateAllowedEndpoint(
        String(body.cancel_url ?? job?.cancel_url ?? `${HF_API_BASE}/requests/${requestId}/cancel`),
      );

      const res = await fetch(cancelUrl, {
        method: "POST",
        headers: { Authorization: `Key ${rawCreds}` },
      });

      await db()
        .from("higgsfield_jobs")
        .update({ status: "cancelled", updated_at: new Date().toISOString() })
        .eq("user_id", userId)
        .eq("request_id", requestId);

      return json({ request_id: requestId, status: "cancelled", provider_ok: res.ok });
    }

    if (action === "finalize") {
      const draftId = String(body.draft_id ?? "");
      const model = String(body.model ?? "bytedance/seedance-2.5/finalize-draft");
      if (!draftId) throw errors.validation("draft_id is required");

      const payload =
        model === "bytedance/seedance-2.5/finalize-draft"
          ? { draft_id: draftId }
          : ((body.input ?? {}) as Record<string, unknown>);

      const res = await fetch(`${HF_API_BASE}/${model}`, {
        method: "POST",
        headers: {
          Authorization: `Key ${rawCreds}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });
      if (res.status === 401 || res.status === 403) {
        throw errors.unauthorized("Higgsfield key missing or invalid — add it in Settings → Connectors");
      }
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        throw new Error(String((data as { detail?: string; message?: string }).detail ?? (data as { message?: string }).message ?? `Finalize failed (${res.status})`));
      }

      const reqId = String(data.request_id ?? draftId);
      const statusUrl = typeof data.status_url === "string" ? data.status_url : `${HF_API_BASE}/requests/${reqId}/status`;
      const cancelUrl = typeof data.cancel_url === "string" ? data.cancel_url : `${HF_API_BASE}/requests/${reqId}/cancel`;

      await db().from("higgsfield_jobs").insert({
        user_id: userId,
        page_id: typeof body.page_id === "string" ? body.page_id : null,
        block_id: typeof body.block_id === "string" ? body.block_id : null,
        request_id: reqId,
        model,
        prompt: String(body.prompt ?? "Finalize 1080p"),
        duration_sec: Number(body.duration ?? 5),
        resolution: "1080p",
        status: String(data.status ?? "queued"),
        is_draft: false,
        status_url: statusUrl,
        cancel_url: cancelUrl,
      });

      return json({
        request_id: reqId,
        status: data.status ?? "queued",
        status_url: statusUrl,
        cancel_url: cancelUrl,
      });
    }

    return json({ error: `Unknown action: ${action}` }, 404);
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : "Higgsfield gateway error";
    const status = (err as { status?: number })?.status ?? 500;
    return json({ error: maskKeyMaterial(rawMsg, rawCreds) }, status);
  }
});
