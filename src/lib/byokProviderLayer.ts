import { aiManager } from "../ai/AIManager";
import { getAllProviders, getProvider, registerCustomProvider, testProviderConnection, type AIProvider, type TokenUsageInfo } from "../ai/providers";
import { modelRegistry } from "../ai/models/ModelRegistry";
import { enforceModelChokepoint, type RunToolGuardrails } from "./modelChokepoint";
import {
  detectModelSupportsReasoning,
  translateReasoningEffort,
  type NativeReasoningParams,
  type ReasoningEffortBand,
} from "./harness/capabilities";

export type ModelTier = "small" | "mid" | "frontier";

export interface ModelProfile {
  id: string;
  provider: string;
  contextWindow: number;
  maxOutput: number;
  tier: ModelTier;
  supportsJsonMode: boolean;
  supportsTools: boolean;
  supportsReasoning: boolean;
  costs: {
    inputPer1M: number;
    outputPer1M: number;
  };
}

export interface ModelRoles {
  router: { providerId: string; modelId: string };
  worker: { providerId: string; modelId: string };
  critic: { providerId: string; modelId: string };
}

export interface AdapterCallOptions {
  system: string;
  messages: Array<{ role: string; content: string }>;
  maxTokens?: number;
  temperature?: number;
  reasoningEffort?: ReasoningEffortBand;
  nativeReasoningApplied?: (params: NativeReasoningParams) => void;
  toolGuardrails?: RunToolGuardrails;
  signal?: AbortSignal;
  onUsage?: (usage: TokenUsageInfo) => void;
}

export interface ModelAdapter {
  profile: ModelProfile;
  complete: (opts: AdapterCallOptions) => Promise<string>;
  stream: (opts: AdapterCallOptions & { onChunk?: (accumulated: string) => void }) => Promise<string>;
}

export function inferModelTier(modelId: string, contextWindow: number): ModelTier {
  const lower = modelId.toLowerCase();
  if (/(1\.7b|3b|4b|7b|8b|mini|nano|flash-lite|haiku|small)/i.test(lower)) return "small";
  if (/(opus|gpt-5|o1|o3|sonnet-4|gemini-2\.5-pro|gemini-3|405b|r1|70b|nemotron-3\.5-super)/i.test(lower)) {
    return "frontier";
  }
  return "mid";
}

export function buildModelProfile(providerId: string, modelId: string): ModelProfile {
  const reg = modelRegistry.getModel(modelId);
  const provider = getProvider(providerId);
  const pModel = provider?.models.find((m) => m.id === modelId);
  const contextWindow = reg?.contextWindow ?? pModel?.context ?? 128000;
  const maxOutput = reg?.maxOutputTokens ?? 8192;
  return {
    id: modelId,
    provider: providerId,
    contextWindow,
    maxOutput,
    tier: inferModelTier(modelId, contextWindow),
    supportsJsonMode: providerId !== "ollama",
    supportsTools: true,
    supportsReasoning: reg?.capabilities?.reasoning ?? detectModelSupportsReasoning(providerId, modelId),
    costs: {
      inputPer1M: reg?.pricing?.inputPer1M ?? 0,
      outputPer1M: reg?.pricing?.outputPer1M ?? 0,
    },
  };
}

export function createModelAdapter(providerId: string, modelId: string): ModelAdapter {
  const profile = buildModelProfile(providerId, modelId);
  const provider: AIProvider | null = getProvider(providerId);
  const providerCfg = aiManager.config.providers[providerId] || {};
  const apiKey = getSessionProviderKey(providerId) || providerCfg.apiKey;
  const baseUrl = providerCfg.baseUrl || provider?.baseUrl;

  return {
    profile,
    async complete(opts) {
      const guarded = enforceModelChokepoint({
        system: opts.system,
        messages: opts.messages,
        toolGuardrails: opts.toolGuardrails,
      });
      const safeSystem = guarded.system ?? opts.system;
      const safeMessages = guarded.messages ?? opts.messages;
      const nativeParams = opts.reasoningEffort
        ? translateReasoningEffort({
            providerId,
            modelId,
            effort: opts.reasoningEffort,
            supportsReasoning: profile.supportsReasoning,
          })
        : undefined;
      if (nativeParams) opts.nativeReasoningApplied?.(nativeParams);
      const mappedEffort = nativeParams?.applied ? opts.reasoningEffort : undefined;
      if (!provider) {
        return aiManager.sendRaw({
          system: safeSystem,
          messages: safeMessages,
          maxTokens: opts.maxTokens ?? profile.maxOutput,
          effort: mappedEffort,
          temperature: opts.temperature,
          signal: opts.signal,
          onUsage: opts.onUsage,
        });
      }
      return provider.send({
        apiKey,
        baseUrl,
        model: modelId,
        system: safeSystem,
        messages: safeMessages,
        maxTokens: opts.maxTokens ?? profile.maxOutput,
        effort: mappedEffort,
        thinking: Boolean(nativeParams?.applied),
        temperature: opts.temperature,
        signal: opts.signal,
        onUsage: opts.onUsage,
      });
    },
    async stream(opts) {
      const guarded = enforceModelChokepoint({
        system: opts.system,
        messages: opts.messages,
        toolGuardrails: opts.toolGuardrails,
      });
      const safeSystem = guarded.system ?? opts.system;
      const safeMessages = guarded.messages ?? opts.messages;
      const nativeParams = opts.reasoningEffort
        ? translateReasoningEffort({
            providerId,
            modelId,
            effort: opts.reasoningEffort,
            supportsReasoning: profile.supportsReasoning,
          })
        : undefined;
      if (nativeParams) opts.nativeReasoningApplied?.(nativeParams);
      const mappedEffort = nativeParams?.applied ? opts.reasoningEffort : undefined;
      if (provider && typeof provider.stream === "function") {
        let full = "";
        for await (const chunk of provider.stream({
          apiKey,
          baseUrl,
          model: modelId,
          system: safeSystem,
          messages: safeMessages,
          maxTokens: opts.maxTokens ?? profile.maxOutput,
          effort: mappedEffort,
          thinking: Boolean(nativeParams?.applied),
          temperature: opts.temperature,
          signal: opts.signal,
          onUsage: opts.onUsage,
        })) {
          if (opts.signal?.aborted) break;
          full = chunk;
          opts.onChunk?.(full);
        }
        return full;
      }
      const res = await this.complete({ ...opts, system: safeSystem, messages: safeMessages });
      opts.onChunk?.(res);
      return res;
    },
  };
}

export function registerOpenAICompatibleEndpoint(opts: {
  id: string;
  name: string;
  baseUrl: string;
  apiKey?: string;
  defaultModel: string;
}): void {
  registerCustomProvider({
    id: opts.id,
    name: opts.name,
    baseUrl: opts.baseUrl,
    models: [{ id: opts.defaultModel, name: opts.defaultModel }],
  });
  if (opts.apiKey) {
    setSessionProviderKey(opts.id, opts.apiKey);
  }
  aiManager.setProviderConfig(opts.id, {
    baseUrl: opts.baseUrl,
    apiKey: opts.apiKey,
    enabled: true,
  });
}

// ─── Model Roles Persistence ──────────────────────────────────────────────────

const ROLES_KEY = "noska_byok_model_roles";

export function loadModelRoles(): ModelRoles {
  const activeProvider = aiManager.config.activeProvider || "openrouter";
  const activeModel = aiManager.config.activeModel || "openai/gpt-4o-mini";
  const fallback = { providerId: activeProvider, modelId: activeModel };
  try {
    if (typeof localStorage === "undefined") return { router: fallback, worker: fallback, critic: fallback };
    const raw = localStorage.getItem(ROLES_KEY);
    if (!raw) return { router: fallback, worker: fallback, critic: fallback };
    const parsed = JSON.parse(raw) as Partial<ModelRoles>;
    return {
      router: parsed.router?.providerId && parsed.router?.modelId ? parsed.router : fallback,
      worker: parsed.worker?.providerId && parsed.worker?.modelId ? parsed.worker : fallback,
      critic: parsed.critic?.providerId && parsed.critic?.modelId ? parsed.critic : fallback,
    };
  } catch {
    return { router: fallback, worker: fallback, critic: fallback };
  }
}

export function saveModelRoles(roles: ModelRoles): void {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(ROLES_KEY, JSON.stringify(roles));
  } catch {
    // ignore
  }
}

// ─── WebCrypto Key Storage (PBKDF2 + AES-GCM) & Session-Only Mode ────────────
// Desktop OS keychain via Tauri commands is NOT wired yet; web uses WebCrypto
// passphrase encryption or session-only memory. Never log or sync keys.

const LEGACY_VAULT_V1_KEY = "noska_byok_key_vault_v1";
const VAULT_V2_KEY = "noska_byok_key_vault_v2";
const PBKDF2_ITERATIONS = 150000;

interface VaultEntryV2 {
  v: 2;
  salt: string;
  iv: string;
  ct: string;
}

const sessionKeyMemory = new Map<string, string>();
let activePassphrase: string | null = null;
let sessionOnlyMode = false;

export function setKeyStorageSessionOnly(enabled: boolean): void {
  sessionOnlyMode = enabled;
}

export function isKeyStorageSessionOnly(): boolean {
  return sessionOnlyMode;
}

export function setSessionProviderKey(providerId: string, apiKey: string): void {
  const trimmed = apiKey.trim();
  if (!trimmed) sessionKeyMemory.delete(providerId);
  else sessionKeyMemory.set(providerId, trimmed);
}

export function getSessionProviderKey(providerId: string): string | undefined {
  return sessionKeyMemory.get(providerId);
}

function toBase64(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

function fromBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function deriveAesGcmKey(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
  const baseKey = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(passphrase),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: salt.buffer as ArrayBuffer,
      iterations: PBKDF2_ITERATIONS,
      hash: "SHA-256",
    },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

function getVaultV2Map(): Record<string, VaultEntryV2> {
  try {
    if (typeof localStorage === "undefined") return {};
    const raw = localStorage.getItem(VAULT_V2_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export async function saveKeyWithPassphrase(
  providerId: string,
  apiKey: string,
  passphrase: string,
): Promise<void> {
  const trimmed = apiKey.trim();
  setSessionProviderKey(providerId, trimmed);
  if (sessionOnlyMode || !passphrase) return;
  if (typeof localStorage === "undefined" || typeof crypto === "undefined" || !crypto.subtle) return;

  const vault = getVaultV2Map();
  if (!trimmed) {
    delete vault[providerId];
    localStorage.setItem(VAULT_V2_KEY, JSON.stringify(vault));
    return;
  }

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const aesKey = await deriveAesGcmKey(passphrase, salt);
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    aesKey,
    new TextEncoder().encode(trimmed),
  );

  vault[providerId] = {
    v: 2,
    salt: toBase64(salt),
    iv: toBase64(iv),
    ct: toBase64(new Uint8Array(encrypted)),
  };
  localStorage.setItem(VAULT_V2_KEY, JSON.stringify(vault));
  activePassphrase = passphrase;
}

export async function unlockKeysWithPassphrase(
  passphrase: string,
): Promise<{ ok: boolean; count: number; error?: string }> {
  if (!passphrase) {
    return { ok: false, count: 0, error: "Passphrase is required." };
  }
  const vault = getVaultV2Map();
  const entries = Object.entries(vault);
  if (entries.length === 0) {
    activePassphrase = passphrase;
    return { ok: true, count: 0 };
  }

  let unlockedCount = 0;
  for (const [providerId, entry] of entries) {
    if (!entry || entry.v !== 2) continue;
    try {
      const salt = fromBase64(entry.salt);
      const iv = fromBase64(entry.iv);
      const ct = fromBase64(entry.ct);
      const aesKey = await deriveAesGcmKey(passphrase, salt);
      const plainBuf = await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: iv.buffer as ArrayBuffer },
        aesKey,
        ct.buffer as ArrayBuffer,
      );
      const plain = new TextDecoder().decode(plainBuf);
      setSessionProviderKey(providerId, plain);
      aiManager.setProviderConfig(providerId, { apiKey: plain, enabled: true });
      unlockedCount += 1;
    } catch {
      return { ok: false, count: 0, error: "Incorrect passphrase. Could not unlock stored API keys." };
    }
  }
  activePassphrase = passphrase;
  return { ok: true, count: unlockedCount };
}

export async function migrateLegacyStoredKeys(passphrase?: string): Promise<number> {
  let migrated = 0;
  try {
    if (typeof localStorage !== "undefined") {
      // Remove legacy obfuscated v1 vault unconditionally
      localStorage.removeItem(LEGACY_VAULT_V1_KEY);
    }
    const targetPass = passphrase || activePassphrase;
    for (const p of getAllProviders()) {
      const cfg = aiManager.config.providers[p.id];
      if (cfg?.apiKey) {
        setSessionProviderKey(p.id, cfg.apiKey);
        if (targetPass && !sessionOnlyMode) {
          await saveKeyWithPassphrase(p.id, cfg.apiKey, targetPass);
          migrated += 1;
        }
      }
    }
  } catch {
    // ignore migration errors
  }
  return migrated;
}

export async function testModelConnection(
  providerId: string,
  modelId?: string,
): Promise<{ ok: boolean; category?: "bad_key" | "bad_model" | "rate_limit" | "network"; message: string }> {
  const cfg = aiManager.config.providers[providerId] || {};
  const apiKey = getSessionProviderKey(providerId) || cfg.apiKey;
  const res = await testProviderConnection(providerId, {
    apiKey,
    baseUrl: cfg.baseUrl,
    model: modelId,
  });

  if (res.ok) {
    return { ok: true, message: res.response || "Connected" };
  }

  const rawErr = res.error || "Connection failed";
  const msg = rawErr.toLowerCase();
  if (/401|403|invalid.*key|unauthorized|auth/.test(msg)) {
    return { ok: false, category: "bad_key", message: `Bad API key: ${rawErr}` };
  }
  if (/404|model.*not.*found|unknown model/.test(msg)) {
    return { ok: false, category: "bad_model", message: `Bad model: ${rawErr}` };
  }
  if (/429|rate limit|quota/.test(msg)) {
    return { ok: false, category: "rate_limit", message: `Rate limited: ${rawErr}` };
  }
  return { ok: false, category: "network", message: `Network error: ${rawErr}` };
}
