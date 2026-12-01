import { getAllProviders, supportsImageGeneration } from "../../ai/providers";
import { aiManager } from "../../ai/AIManager";
import { modelRegistry } from "../../ai/models/ModelRegistry";

export type ReasoningEffortBand = "low" | "medium" | "high" | "deep";
export type HarnessCapability =
  | "chat"
  | "streaming"
  | "jsonMode"
  | "functionCalling"
  | "longContext"
  | "vision"
  | "imageGeneration"
  | "videoGeneration"
  | "embeddings"
  | "audio"
  | "reasoning";

export interface ProviderCapabilityEntry {
  providerId: string;
  modelId: string;
  contextWindow: number;
  capabilities: Record<HarnessCapability, boolean>;
  configured: boolean;
}

export interface NativeReasoningParams {
  effortBand: ReasoningEffortBand;
  applied: boolean;
  openaiReasoningEffort?: "low" | "medium" | "high";
  geminiThinkingBudget?: number;
  anthropicThinkingBudget?: number;
  ollamaNumPredictBoost?: number;
}

export function normalizeReasoningEffort(raw?: string | null): ReasoningEffortBand {
  const lower = (raw || "").trim().toLowerCase();
  if (lower === "low" || lower === "medium" || lower === "high" || lower === "deep") {
    return lower;
  }
  return "medium";
}

/**
 * Translates UI 4-band Reasoning Effort (`low | medium | high | deep`) into each
 * provider's native parameter while skipping safely on non-reasoning models.
 */
export function translateReasoningEffort(opts: {
  providerId: string;
  modelId: string;
  effort: ReasoningEffortBand;
  supportsReasoning: boolean;
}): NativeReasoningParams {
  if (!opts.supportsReasoning) {
    return { effortBand: opts.effort, applied: false };
  }
  const budgetTokens =
    opts.effort === "low" ? 1024 : opts.effort === "medium" ? 4096 : opts.effort === "high" ? 12000 : 24000;
  const openaiReasoningEffort: "low" | "medium" | "high" =
    opts.effort === "low" ? "low" : opts.effort === "medium" ? "medium" : "high";

  const pLower = opts.providerId.toLowerCase();
  if (pLower === "gemini" || opts.modelId.toLowerCase().includes("gemini")) {
    return {
      effortBand: opts.effort,
      applied: true,
      geminiThinkingBudget: budgetTokens,
      openaiReasoningEffort,
    };
  }
  if (pLower === "anthropic" || opts.modelId.toLowerCase().includes("claude")) {
    return {
      effortBand: opts.effort,
      applied: true,
      anthropicThinkingBudget: budgetTokens,
      openaiReasoningEffort,
    };
  }
  if (pLower === "ollama" || pLower === "lmstudio") {
    return {
      effortBand: opts.effort,
      applied: true,
      ollamaNumPredictBoost: opts.effort === "deep" ? 16384 : opts.effort === "high" ? 12000 : undefined,
      openaiReasoningEffort,
    };
  }
  return {
    effortBand: opts.effort,
    applied: true,
    openaiReasoningEffort,
  };
}

export function detectModelSupportsReasoning(providerId: string, modelId: string): boolean {
  const reg = modelRegistry.getModel(modelId);
  if (reg?.capabilities && typeof reg.capabilities.reasoning === "boolean") {
    return reg.capabilities.reasoning;
  }
  const lower = modelId.toLowerCase();
  if (/\b(o1|o3|o4|gpt-5|r1|deepseek-r1|thinking|reasoner|claude-3\.7|claude-4|sonnet-4|opus-4|gemini-2\.5|gemini-3|qwen3|qwq)\b/i.test(lower)) {
    return true;
  }
  return providerId === "anthropic" && /sonnet|opus/i.test(lower);
}

/**
 * Dynamic BYOK Capability Registry built at runtime from configured providers & discovered models.
 */
export function buildCapabilityRegistry(): ProviderCapabilityEntry[] {
  const entries: ProviderCapabilityEntry[] = [];
  const providers = getAllProviders();
  const cfgMap = aiManager.config.providers || {};

  for (const p of providers) {
    const cfg = cfgMap[p.id];
    const configured = Boolean(p.type === "local" || (cfg?.enabled !== false && Boolean(cfg?.apiKey)));
    const regModels = modelRegistry.getModelsForProvider(p.id as never);
    const modelsToInspect = regModels.length > 0
      ? regModels.map((m) => ({
          id: m.id,
          ctx: m.contextWindow,
          caps: m.capabilities,
        }))
      : p.models.map((m) => ({
          id: m.id,
          ctx: m.context ?? 128000,
          caps: undefined,
        }));

    for (const m of modelsToInspect) {
      const idLower = m.id.toLowerCase();
      entries.push({
        providerId: p.id,
        modelId: m.id,
        contextWindow: m.ctx,
        configured,
        capabilities: {
          chat: true,
          streaming: typeof p.stream === "function",
          jsonMode: p.id !== "ollama" && p.id !== "lmstudio",
          functionCalling: true,
          longContext: m.ctx >= 100_000,
          vision: Boolean(m.caps?.vision || /vision|gpt-4o|gpt-5|gemini|claude|llava/i.test(idLower)),
          imageGeneration: supportsImageGeneration(p.id, m.id, m.caps?.imageGeneration),
          videoGeneration: false,
          embeddings: /embed|text-embedding/i.test(idLower),
          audio: Boolean(m.caps?.audio || /whisper|audio|realtime/i.test(idLower)),
          reasoning: Boolean(m.caps?.reasoning ?? detectModelSupportsReasoning(p.id, m.id)),
        },
      });
    }
  }
  return entries;
}

/**
 * Resolves a configured provider/model for a requested capability (never fabricates image capabilities).
 */
export function resolveCapabilityRoute(
  capability: HarnessCapability,
  overrideEntries?: ProviderCapabilityEntry[],
): { ok: true; entry: ProviderCapabilityEntry } | { ok: false; error: string } {
  const catalog = overrideEntries ?? buildCapabilityRegistry();
  const matches = catalog.filter((e) => e.configured && e.capabilities[capability]);
  if (matches.length === 0) {
    if (capability === "imageGeneration") {
      return {
        ok: false,
        error: "No image provider configured. Add an image-capable provider/model instead of fabricating image output.",
      };
    }
    if (capability === "videoGeneration") {
      return {
        ok: false,
        error: "Higgsfield key missing or invalid — add it in Settings → Connectors.",
      };
    }
    return {
      ok: false,
      error: `No configured provider supports required capability "${capability}".`,
    };
  }
  // Prefer local/cheapest for embeddings or simple tasks when available
  if (capability === "embeddings") {
    const local = matches.find((m) => m.providerId === "ollama" || m.providerId === "lmstudio");
    if (local) return { ok: true, entry: local };
  }
  return { ok: true, entry: matches[0] };
}

/**
 * Enforces max 1 automatic fallback per capability per run to prevent retry loops.
 */
export class CapabilityFallbackTracker {
  private used = new Set<HarnessCapability>();
  public readonly events: string[] = [];

  tryFallback(
    capability: HarnessCapability,
    failedProviderId: string,
    overrideEntries?: ProviderCapabilityEntry[],
  ): ProviderCapabilityEntry | null {
    if (this.used.has(capability)) return null;
    this.used.add(capability);

    const catalog = overrideEntries ?? buildCapabilityRegistry();
    const alt = catalog.find(
      (e) => e.configured && e.capabilities[capability] && e.providerId !== failedProviderId,
    );
    if (!alt) return null;
    this.events.push(`Fallback(${capability}): ${failedProviderId} -> ${alt.providerId}/${alt.modelId}`);
    return alt;
  }
}

export interface VideoModelCapability {
  modelId:
    | "kling-video/v4.0/image-to-video"
    | "bytedance/seedance-2.5/image-to-video"
    | "kling-video/v4.0/reference-to-video"
    | "minimax/h3-lite/reference-to-video"
    | "lightricks/ltx-2.5/image-to-video/fast";
  providerId: "higgsfield";
  mode: "image-to-video" | "reference-to-video";
  supportsAudio: boolean;
  supportsCameraMove: boolean;
  supportsDraftFlag: boolean;
  finalizeEndpoint?: "bytedance/seedance-2.5/finalize-draft";
  minDurationSec: number;
  maxDurationSec: number;
  resolutions: Array<"480p" | "720p" | "1080p">;
  /** Estimated USD/sec from open.higgsfield.ai list pricing; runtime API cost wins when reported. */
  estimatedUsdPerSec?: number;
}

export const VIDEO_GENERATION_CATALOG: VideoModelCapability[] = [
  {
    modelId: "kling-video/v4.0/image-to-video",
    providerId: "higgsfield",
    mode: "image-to-video",
    supportsAudio: false,
    supportsCameraMove: false,
    supportsDraftFlag: false,
    minDurationSec: 3,
    maxDurationSec: 30,
    resolutions: ["720p", "1080p"],
    estimatedUsdPerSec: 0.063,
  },
  {
    modelId: "bytedance/seedance-2.5/image-to-video",
    providerId: "higgsfield",
    mode: "image-to-video",
    supportsAudio: true,
    supportsCameraMove: false,
    supportsDraftFlag: true,
    finalizeEndpoint: "bytedance/seedance-2.5/finalize-draft",
    minDurationSec: 4,
    maxDurationSec: 30,
    resolutions: ["480p", "720p", "1080p"],
    estimatedUsdPerSec: 0.118,
  },
  {
    modelId: "lightricks/ltx-2.5/image-to-video/fast",
    providerId: "higgsfield",
    mode: "image-to-video",
    supportsAudio: true,
    supportsCameraMove: true,
    supportsDraftFlag: false,
    minDurationSec: 6,
    maxDurationSec: 10,
    resolutions: ["720p", "1080p"],
  },
  {
    modelId: "kling-video/v4.0/reference-to-video",
    providerId: "higgsfield",
    mode: "reference-to-video",
    supportsAudio: false,
    supportsCameraMove: false,
    supportsDraftFlag: false,
    minDurationSec: 3,
    maxDurationSec: 30,
    resolutions: ["720p", "1080p"],
    estimatedUsdPerSec: 0.063,
  },
  {
    modelId: "minimax/h3-lite/reference-to-video",
    providerId: "higgsfield",
    mode: "reference-to-video",
    supportsAudio: false,
    supportsCameraMove: false,
    supportsDraftFlag: false,
    minDurationSec: 4,
    maxDurationSec: 15,
    resolutions: ["480p", "720p"],
  },
];

/**
 * Routes a video-generation request by capability (never hardcoded model names in callers).
 */
export function resolveVideoModelByCapability(opts: {
  mode: "image-to-video" | "reference-to-video";
  wantsAudio?: boolean;
  wantsCameraMove?: boolean;
  preferCheapest?: boolean;
}): VideoModelCapability {
  const candidates = VIDEO_GENERATION_CATALOG.filter((m) => m.mode === opts.mode);
  if (opts.mode === "image-to-video") {
    if (opts.wantsCameraMove) {
      const cam = candidates.find((m) => m.supportsCameraMove);
      if (cam) return cam;
    }
    if (opts.wantsAudio) {
      const audio = candidates.find((m) => m.supportsAudio && m.supportsDraftFlag) ?? candidates.find((m) => m.supportsAudio);
      if (audio) return audio;
    }
    if (opts.preferCheapest) {
      const sorted = [...candidates].sort((a, b) => (a.estimatedUsdPerSec ?? 99) - (b.estimatedUsdPerSec ?? 99));
      if (sorted[0]) return sorted[0];
    }
    return candidates[0];
  }
  if (opts.preferCheapest) {
    const lite = candidates.find((m) => m.modelId === "minimax/h3-lite/reference-to-video");
    if (lite) return lite;
  }
  return candidates[0];
}
