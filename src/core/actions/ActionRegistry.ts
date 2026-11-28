/**
 * Unified Action Registry for Noska.
 * UI buttons, keyboard shortcuts, Command Palette, MCP/API, and Voice all
 * execute through this single typed, permission-checked registry.
 */

import {
  getFocusStack,
  setLastAction,
  setPendingConfirmation,
  clearPendingConfirmation,
  type UndoToken,
} from "./focusStack";

export type ActionRiskTier =
  | "tier0_read_nav"
  | "tier1_reversible"
  | "tier2_destructive_outbound";

export type ConfirmPolicy =
  | "none"
  | "toast_with_undo"
  | "explicit_spoken_confirm"
  | "reauth_required";

export type ActionChannel = "ui" | "shortcut" | "voice" | "agent" | "mcp";

export interface ParamFieldSchema {
  type: "string" | "number" | "boolean" | "array" | "object";
  required?: boolean;
  description: string;
  enum?: readonly string[];
}

export interface ActionRuntimeContext {
  channel: ActionChannel;
  userId: string | null;
  workspaceId: string;
  isWorkspaceLocked?: boolean;
  /** Transcript confidence (0..1) when invoked by voice. */
  confidence?: number;
  /** True when user explicitly confirmed a Tier 2 prompt. */
  confirmed?: boolean;
  /** Timestamp (ms) of last user re-authentication for privileged actions. */
  lastAuthAt?: number;
  /** Granted scopes for the current caller (defaults to full user session in UI/voice). */
  scopes?: string[];
  onToast?: (message: string) => void;
}

export interface ActionResult<T = unknown> {
  ok: boolean;
  status: "executed" | "needs_confirmation" | "needs_disambiguation" | "denied" | "error";
  data?: T;
  message: string;
  confirmationPrompt?: string;
  undoToken?: UndoToken;
  latencyMs?: number;
}

export interface ActionDefinition<TParams = Record<string, unknown>, TResult = unknown> {
  name: string;
  category: "navigation" | "inbox" | "pages" | "tasks" | "search" | "comments" | "agents" | "system";
  description: string;
  examples?: string[];
  parameters: Record<string, ParamFieldSchema>;
  requiredScopes: string[];
  riskTier: ActionRiskTier;
  confirmPolicy: ConfirmPolicy;
  minConfidence?: number;
  availableOn: string[] | "*";
  supportsUndo: boolean;
  execute: (params: TParams, ctx: ActionRuntimeContext) => Promise<ActionResult<TResult>>;
  confirmPrompt?: (params: TParams) => string;
  undo?: (ctx: ActionRuntimeContext) => Promise<void>;
}

const DEFAULT_MIN_CONFIDENCE: Record<ActionRiskTier, number> = {
  tier0_read_nav: 0.45,
  tier1_reversible: 0.65,
  tier2_destructive_outbound: 0.85,
};

const REAUTH_MAX_AGE_MS = 5 * 60_000;

export type AuditSink = (entry: {
  userId: string | null;
  workspaceId: string;
  commandName: string;
  paramsHash: string;
  riskTier: ActionRiskTier;
  confidence?: number;
  confirmed: boolean;
  status: string;
  latencyMs: number;
}) => void;

async function hashParams(params: Record<string, unknown>): Promise<string> {
  try {
    const raw = JSON.stringify(params ?? {});
    if (typeof crypto !== "undefined" && crypto.subtle) {
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
      return Array.from(new Uint8Array(digest))
        .slice(0, 12)
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    }
  } catch {
    // ignore hash errors
  }
  return "unhashed";
}

function validateParams(
  schema: Record<string, ParamFieldSchema>,
  params: Record<string, unknown>,
): string | null {
  for (const [key, field] of Object.entries(schema)) {
    const val = params[key];
    if (field.required && (val === undefined || val === null || val === "")) {
      return `Missing required parameter: ${key}`;
    }
    if (val === undefined || val === null) continue;
    if (field.type === "string" && typeof val !== "string") return `${key} must be a string`;
    if (field.type === "number" && typeof val !== "number") return `${key} must be a number`;
    if (field.type === "boolean" && typeof val !== "boolean") return `${key} must be a boolean`;
    if (field.type === "array" && !Array.isArray(val)) return `${key} must be an array`;
    if (field.enum && typeof val === "string" && !field.enum.includes(val)) {
      return `${key} must be one of: ${field.enum.join(", ")}`;
    }
  }
  return null;
}

class Registry {
  private actions = new Map<string, ActionDefinition<any, any>>();
  private auditSink: AuditSink | null = null;

  setAuditSink(sink: AuditSink | null): void {
    this.auditSink = sink;
  }

  register<TParams = Record<string, unknown>, TResult = unknown>(
    def: ActionDefinition<TParams, TResult>,
  ): void {
    this.actions.set(def.name, def);
  }

  registerMany(defs: ActionDefinition<any, any>[]): void {
    for (const def of defs) this.register(def);
  }

  get(name: string): ActionDefinition<any, any> | undefined {
    return this.actions.get(name);
  }

  list(): ActionDefinition<any, any>[] {
    return Array.from(this.actions.values());
  }

  listForScreen(view: string): ActionDefinition<any, any>[] {
    return this.list().filter((a) => a.availableOn === "*" || a.availableOn.includes(view));
  }

  /** JSON-Schema tool specs for Smart Path LLM tool calling. */
  toToolSchemas(view?: string) {
    const list = view ? this.listForScreen(view) : this.list();
    return list.map((a) => ({
      name: a.name,
      description: `${a.description} [tier=${a.riskTier}]`,
      parameters: {
        type: "object",
        properties: Object.fromEntries(
          Object.entries(a.parameters).map(([k, v]) => [
            k,
            {
              type: v.type,
              description: v.description,
              ...(v.enum ? { enum: [...v.enum] } : {}),
            },
          ]),
        ),
        required: Object.entries(a.parameters)
          .filter(([, v]) => v.required)
          .map(([k]) => k),
      },
    }));
  }

  async execute<TResult = unknown>(
    name: string,
    params: Record<string, unknown>,
    ctx: ActionRuntimeContext,
  ): Promise<ActionResult<TResult>> {
    const started = typeof performance !== "undefined" ? performance.now() : Date.now();
    const def = this.actions.get(name);
    if (!def) {
      return { ok: false, status: "error", message: `Unknown action: ${name}` };
    }

    // 1. Scope check (when caller provides explicit scope list, e.g. API/MCP/agent)
    if (ctx.scopes && def.requiredScopes.length > 0) {
      const missing = def.requiredScopes.filter((s) => !ctx.scopes!.includes(s));
      if (missing.length > 0) {
        return {
          ok: false,
          status: "denied",
          message: `Missing required scope: ${missing.join(", ")}`,
        };
      }
    }

    // 2. Screen availability check
    const focus = getFocusStack();
    if (def.availableOn !== "*" && !def.availableOn.includes(focus.screen.view)) {
      return {
        ok: false,
        status: "denied",
        message: `${def.name} is not available on ${focus.screen.view}.`,
      };
    }

    // 3. Workspace lock guard for mutating actions
    if (ctx.isWorkspaceLocked && def.riskTier !== "tier0_read_nav") {
      return {
        ok: false,
        status: "denied",
        message: "This workspace is read-only under your current plan.",
      };
    }

    // 4. Parameter schema validation
    const validationError = validateParams(def.parameters, params);
    if (validationError) {
      return { ok: false, status: "error", message: validationError };
    }

    // 5. Voice confidence threshold gate (never guess on destructive/outbound!)
    if (ctx.channel === "voice" && typeof ctx.confidence === "number") {
      const minConf = def.minConfidence ?? DEFAULT_MIN_CONFIDENCE[def.riskTier];
      if (ctx.confidence < minConf) {
        return {
          ok: false,
          status: "denied",
          message: "I didn't catch that clearly enough. Please repeat or tap to confirm.",
        };
      }
    }

    // 6. Privileged re-auth gate
    if (def.confirmPolicy === "reauth_required") {
      const age = ctx.lastAuthAt ? Date.now() - ctx.lastAuthAt : Infinity;
      if (age > REAUTH_MAX_AGE_MS) {
        return {
          ok: false,
          status: "denied",
          message: "This privileged action requires recent re-authentication.",
        };
      }
    }

    // 7. Tier 2 explicit confirmation gate (voice & agent channels)
    if (
      (def.confirmPolicy === "explicit_spoken_confirm" || def.riskTier === "tier2_destructive_outbound") &&
      ctx.channel === "voice" &&
      !ctx.confirmed
    ) {
      const prompt = def.confirmPrompt
        ? def.confirmPrompt(params)
        : `Confirm ${def.description.toLowerCase()}? Say confirm or cancel.`;
      setPendingConfirmation(def.name, params, prompt);
      return {
        ok: false,
        status: "needs_confirmation",
        message: prompt,
        confirmationPrompt: prompt,
      };
    }

    if (ctx.confirmed) {
      clearPendingConfirmation();
    }

    // 8. Execute
    const result = await def.execute(params, ctx);
    const latencyMs = Math.round((typeof performance !== "undefined" ? performance.now() : Date.now()) - started);

    if (result.ok) {
      const undoToken =
        result.undoToken ??
        (def.supportsUndo && def.undo
          ? { actionName: def.name, label: def.description, undo: () => def.undo!(ctx) }
          : undefined);
      setLastAction(def.name, undoToken);
    }

    if (this.auditSink) {
      const paramsHash = await hashParams(params);
      this.auditSink({
        userId: ctx.userId,
        workspaceId: ctx.workspaceId,
        commandName: def.name,
        paramsHash,
        riskTier: def.riskTier,
        confidence: ctx.confidence,
        confirmed: Boolean(ctx.confirmed),
        status: result.status,
        latencyMs,
      });
    }

    return { ...result, latencyMs };
  }
}

export const actionRegistry = new Registry();
