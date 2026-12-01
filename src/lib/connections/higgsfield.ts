/**
 * Higgsfield AI Video Connector — Client Orchestration (BYOK, server-proxied).
 *
 * All API calls go through the `higgsfield-gateway` Supabase Edge Function.
 * Never embeds or logs API secrets in the browser bundle.
 */
import { supabase, currentAccessToken } from "../supabase";
import { escapeDataTags, maskSecrets } from "../noskaGuard";
import {
  resolveVideoModelByCapability,
  type VideoModelCapability,
} from "../harness/capabilities";
import {
  recordVideoJobInTrace,
  resolveVideoTierPolicy,
  type HarnessMode,
  type HarnessRunTrace,
} from "../noskaHarness";

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL ?? "https://yxgtmzksnyarlivgxujf.supabase.co").replace(/\/$/, "");
const GATEWAY_BASE = `${SUPABASE_URL}/functions/v1/higgsfield-gateway`;

export type LtxCameraMove =
  | "dolly_in"
  | "dolly_out"
  | "dolly_left"
  | "dolly_right"
  | "jib_up"
  | "jib_down"
  | "static"
  | "focus_shift";

export interface HiggsfieldSubmitResult {
  request_id: string;
  status: string;
  status_url: string;
  cancel_url: string;
}

export interface HiggsfieldPollResult {
  request_id: string;
  status: "completed" | "failed" | "cancelled" | "timed_out" | "in_progress" | "queued";
  storage_url?: string | null;
  cost_usd?: number;
  credits_used?: number;
  pollAttempts: number;
  message?: string;
}

export interface HiggsfieldTransport {
  post(action: "submit" | "status" | "cancel" | "finalize", body: Record<string, unknown>): Promise<Record<string, unknown>>;
}

const defaultTransport: HiggsfieldTransport = {
  async post(action, body) {
    let token = await currentAccessToken();
    if (!token) {
      const { data } = await supabase.auth.getSession();
      token = data?.session?.access_token ?? null;
    }
    if (!token) {
      throw new Error("Sign in to Noska to generate videos.");
    }
    const res = await fetch(`${GATEWAY_BASE}/${action}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      const msg = String(data.error ?? data.message ?? `Higgsfield gateway error (${res.status})`);
      const err = new Error(maskSecrets(msg).masked) as Error & { status?: number };
      err.status = res.status;
      throw err;
    }
    return data;
  },
};

export interface ImageToVideoRequest {
  pageId?: string;
  blockId?: string;
  imageUrl: string;
  endImageUrl?: string;
  middleImageUrls?: string[];
  prompt: string;
  durationSec?: number;
  resolution?: "720p" | "1080p";
  wantsAudio?: boolean;
  cameraMovement?: LtxCameraMove;
  tier?: HarnessMode;
  trace?: HarnessRunTrace;
  onTrace?: (next: HarnessRunTrace) => void;
}

function clampDuration(model: VideoModelCapability, requested?: number): number {
  const base = typeof requested === "number" && Number.isFinite(requested) ? Math.round(requested) : 5;
  return Math.max(model.minDurationSec, Math.min(model.maxDurationSec, base));
}

function sanitizePrompt(raw: string): string {
  return escapeDataTags(maskSecrets(raw.trim()).masked).slice(0, 1200);
}

/**
 * Flow A — Image-to-video from a page image (always starts as a DRAFT preview).
 */
export async function submitImageToVideoDraft(
  req: ImageToVideoRequest,
  transport: HiggsfieldTransport = defaultTransport,
): Promise<{ job: HiggsfieldSubmitResult; model: VideoModelCapability; durationSec: number; resolution: string }> {
  const tier = req.tier ?? "balanced";
  const model = resolveVideoModelByCapability({
    mode: "image-to-video",
    wantsAudio: req.wantsAudio,
    wantsCameraMove: Boolean(req.cameraMovement),
    preferCheapest: tier === "fast",
  });

  const safePrompt = sanitizePrompt(req.prompt);
  const durationSec = clampDuration(model, req.durationSec ?? (model.supportsDraftFlag ? 5 : 5));
  const draftResolution = model.supportsDraftFlag ? "480p" : "720p";

  const input: Record<string, unknown> = {
    image_url: req.imageUrl,
    prompt: safePrompt,
    duration: durationSec,
    resolution: draftResolution,
  };
  if (model.supportsDraftFlag) {
    input.draft = true;
    input.generate_audio = Boolean(req.wantsAudio);
    input.output_format = "mp4";
  }
  if (model.supportsCameraMove && req.cameraMovement) {
    input.camera_movement = req.cameraMovement;
    input.generate_audio = Boolean(req.wantsAudio);
  }
  if (model.modelId === "kling-video/v4.0/image-to-video") {
    if (req.endImageUrl) input.end_image_url = req.endImageUrl;
    if (req.middleImageUrls?.length) input.image_urls = req.middleImageUrls.slice(0, 8);
  }

  const raw = await transport.post("submit", {
    model: model.modelId,
    input,
    page_id: req.pageId,
    block_id: req.blockId,
    is_draft: true,
  });

  const job: HiggsfieldSubmitResult = {
    request_id: String(raw.request_id ?? ""),
    status: String(raw.status ?? "queued"),
    status_url: String(raw.status_url ?? ""),
    cancel_url: String(raw.cancel_url ?? ""),
  };

  if (req.trace && req.onTrace) {
    req.onTrace(
      recordVideoJobInTrace(req.trace, {
        requestId: job.request_id,
        prompt: safePrompt,
        model: model.modelId,
        durationSec,
        resolution: draftResolution,
        status: job.status,
        isDraft: true,
        pollAttempts: 0,
      }),
    );
  }

  return { job, model, durationSec, resolution: draftResolution };
}

export interface StoryboardScene {
  sceneIndex: number;
  title: string;
  prompt: string;
  durationSec: number;
  referenceImageUrls: string[];
}

/**
 * Extracts a multi-scene storyboard plan from a page's headings/outline blocks.
 */
export function planOutlineStoryboard(opts: {
  blocks: Array<{ type?: string; text?: string }>;
  referenceImageUrls: string[];
  maxScenes?: number;
}): StoryboardScene[] {
  const refs = opts.referenceImageUrls.slice(0, 10);
  const headings = opts.blocks
    .filter((b) => (b.type === "h1" || b.type === "h2" || b.type === "h3") && b.text?.trim())
    .map((b) => b.text!.trim());

  const seeds = headings.length > 0
    ? headings
    : opts.blocks
        .filter((b) => b.text?.trim())
        .map((b) => b.text!.trim())
        .slice(0, 3);

  const limit = Math.max(1, Math.min(opts.maxScenes ?? 4, seeds.length || 1));
  return seeds.slice(0, limit).map((title, idx) => ({
    sceneIndex: idx + 1,
    title,
    prompt: sanitizePrompt(`Scene ${idx + 1}: ${title}. Maintain consistent subject and lighting.`),
    durationSec: 5,
    referenceImageUrls: refs,
  }));
}

/**
 * Flow B — Submits one reference-to-video draft job per storyboard scene.
 */
export async function submitOutlineStoryboard(
  opts: {
    pageId?: string;
    blocks: Array<{ type?: string; text?: string }>;
    referenceImageUrls: string[];
    tier?: HarnessMode;
    variantsPerClip?: number;
    trace?: HarnessRunTrace;
    onTrace?: (next: HarnessRunTrace) => void;
  },
  transport: HiggsfieldTransport = defaultTransport,
): Promise<Array<{ scene: StoryboardScene; job: HiggsfieldSubmitResult; model: VideoModelCapability }>> {
  const tier = opts.tier ?? "balanced";
  const policy = resolveVideoTierPolicy(tier);
  if (!policy.allowStoryboard) {
    throw new Error("Storyboard multi-scene generation is disabled on Fast tier. Switch to Balanced or Max.");
  }
  if (opts.referenceImageUrls.length === 0) {
    throw new Error("At least one reference image is required for storyboard consistency.");
  }

  const model = resolveVideoModelByCapability({
    mode: "reference-to-video",
    preferCheapest: false,
  });
  const scenes = planOutlineStoryboard({
    blocks: opts.blocks,
    referenceImageUrls: opts.referenceImageUrls,
  });
  const variants = Math.min(policy.maxVariantsPerClip, Math.max(1, opts.variantsPerClip ?? 1));

  const results: Array<{ scene: StoryboardScene; job: HiggsfieldSubmitResult; model: VideoModelCapability }> = [];
  let latestTrace = opts.trace;

  for (const scene of scenes) {
    for (let v = 0; v < variants; v++) {
      const raw = await transport.post("submit", {
        model: model.modelId,
        input: {
          prompt: scene.prompt,
          image_urls: scene.referenceImageUrls,
          duration: clampDuration(model, scene.durationSec),
          aspect_ratio: "16:9",
        },
        page_id: opts.pageId,
        is_draft: true,
      });

      const job: HiggsfieldSubmitResult = {
        request_id: String(raw.request_id ?? ""),
        status: String(raw.status ?? "queued"),
        status_url: String(raw.status_url ?? ""),
        cancel_url: String(raw.cancel_url ?? ""),
      };

      if (latestTrace && opts.onTrace) {
        latestTrace = recordVideoJobInTrace(latestTrace, {
          requestId: job.request_id,
          prompt: scene.prompt,
          model: model.modelId,
          durationSec: scene.durationSec,
          resolution: "720p",
          status: job.status,
          isDraft: true,
          pollAttempts: 0,
        });
        opts.onTrace(latestTrace);
      }

      results.push({ scene, job, model });
    }
  }

  return results;
}

/**
 * Polls status_url via gateway with backoff and a hard Pillar 10D cap.
 * Never retries on auth errors (401/403) and never polls forever.
 */
export async function pollHiggsfieldJob(
  opts: {
    requestId: string;
    statusUrl?: string;
    tier?: HarnessMode;
    maxAttempts?: number;
    maxWallClockMs?: number;
    baseDelayMs?: number;
    sleep?: (ms: number) => Promise<void>;
    now?: () => number;
    trace?: HarnessRunTrace;
    onTrace?: (next: HarnessRunTrace) => void;
    model?: string;
    prompt?: string;
    durationSec?: number;
    resolution?: string;
    isDraft?: boolean;
  },
  transport: HiggsfieldTransport = defaultTransport,
): Promise<HiggsfieldPollResult> {
  const policy = resolveVideoTierPolicy(opts.tier ?? "balanced");
  const maxAttempts = opts.maxAttempts ?? policy.maxPollAttempts;
  const maxWallClockMs = opts.maxWallClockMs ?? policy.maxPollWallClockMs;
  const baseDelayMs = opts.baseDelayMs ?? 1500;
  const sleep = opts.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  const now = opts.now ?? (() => Date.now());
  const startedAt = now();

  let attempts = 0;
  while (attempts < maxAttempts && now() - startedAt < maxWallClockMs) {
    attempts++;
    const raw = await transport.post("status", {
      request_id: opts.requestId,
      status_url: opts.statusUrl,
    });
    const status = String(raw.status ?? "in_progress").toLowerCase();
    const storageUrl = typeof raw.storage_url === "string" ? raw.storage_url : null;
    const costUsd = typeof raw.cost_usd === "number" ? raw.cost_usd : undefined;
    const creditsUsed = typeof raw.credits_used === "number" ? raw.credits_used : undefined;

    if (status === "completed" || status === "failed" || status === "cancelled") {
      if (opts.trace && opts.onTrace) {
        opts.onTrace(
          recordVideoJobInTrace(opts.trace, {
            requestId: opts.requestId,
            prompt: opts.prompt ?? "",
            model: opts.model ?? "higgsfield",
            durationSec: opts.durationSec ?? 5,
            resolution: opts.resolution ?? "720p",
            status,
            isDraft: opts.isDraft ?? true,
            pollAttempts: attempts,
            costUsd,
            creditsUsed,
          }),
        );
      }
      return {
        request_id: opts.requestId,
        status,
        storage_url: storageUrl,
        cost_usd: costUsd,
        credits_used: creditsUsed,
        pollAttempts: attempts,
      };
    }

    const delay = Math.min(10_000, baseDelayMs * Math.pow(1.3, attempts - 1));
    await sleep(delay);
  }

  const minutes = Math.max(1, Math.round(maxWallClockMs / 60_000));
  return {
    request_id: opts.requestId,
    status: "timed_out",
    pollAttempts: attempts,
    message: `Still generating after ${minutes} minute${minutes > 1 ? "s" : ""} — check back or cancel.`,
  };
}

/**
 * Cancels a Higgsfield job via gateway (actually hits Higgsfield's cancel_url).
 */
export async function cancelHiggsfieldJob(
  opts: { requestId: string; cancelUrl?: string },
  transport: HiggsfieldTransport = defaultTransport,
): Promise<{ request_id: string; status: "cancelled" }> {
  await transport.post("cancel", {
    request_id: opts.requestId,
    cancel_url: opts.cancelUrl,
  });
  return { request_id: opts.requestId, status: "cancelled" };
}

/**
 * Pillar 5 staging gate: finalizes a DRAFT video at 1080p ONLY after explicit user approval.
 */
export async function approveAndFinalizeVideo(
  opts: {
    approved: boolean;
    draftRequestId: string;
    model: VideoModelCapability;
    imageUrl?: string;
    prompt: string;
    durationSec?: number;
    pageId?: string;
    blockId?: string;
    tier?: HarnessMode;
  },
  transport: HiggsfieldTransport = defaultTransport,
): Promise<HiggsfieldSubmitResult> {
  if (!opts.approved) {
    throw new Error("Video finalization blocked: explicit user approval is required.");
  }
  const policy = resolveVideoTierPolicy(opts.tier ?? "balanced");
  if (!policy.allowFinalize1080p) {
    throw new Error("Fast tier produces draft previews only. Switch to Balanced or Max to finalize at 1080p.");
  }

  const isSeedanceDraft = opts.model.finalizeEndpoint === "bytedance/seedance-2.5/finalize-draft";
  const raw = await transport.post("finalize", {
    draft_id: opts.draftRequestId,
    model: isSeedanceDraft ? opts.model.finalizeEndpoint : opts.model.modelId,
    page_id: opts.pageId,
    block_id: opts.blockId,
    prompt: sanitizePrompt(opts.prompt),
    duration: opts.durationSec ?? 5,
    input: isSeedanceDraft
      ? undefined
      : {
          image_url: opts.imageUrl,
          prompt: sanitizePrompt(opts.prompt),
          duration: clampDuration(opts.model, opts.durationSec),
          resolution: "1080p",
        },
  });

  return {
    request_id: String(raw.request_id ?? opts.draftRequestId),
    status: String(raw.status ?? "queued"),
    status_url: String(raw.status_url ?? ""),
    cancel_url: String(raw.cancel_url ?? ""),
  };
}
