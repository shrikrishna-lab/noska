import { escapeDataTags, maskSecrets } from "./noskaGuard";

export interface RunToolGuardrails {
  allowedTools: string[];
  allowedScopeLabel: string;
  allowDelete: boolean;
  allowMove: boolean;
  allowExternalContact: boolean;
  plainLanguageRules: string[];
}

/**
 * Derives a minimal per-run tool allow-list and plain-language safety guardrails
 * from the mounted skill(s) so the worker only sees & calls permitted tools.
 */
export function buildRunToolGuardrails(opts: {
  skillTools: string[];
  allowedScopeLabel?: string;
  allowDelete?: boolean;
  allowMove?: boolean;
  allowExternalContact?: boolean;
}): RunToolGuardrails {
  const allowDelete = Boolean(opts.allowDelete);
  const allowMove = Boolean(opts.allowMove);
  const allowExternalContact = Boolean(opts.allowExternalContact);
  const filteredTools = Array.from(new Set(opts.skillTools)).filter((tool) => {
    const lower = tool.toLowerCase();
    if (!allowDelete && /delete|trash|remove|drop/.test(lower)) return false;
    if (!allowMove && /\bmove\b/.test(lower)) return false;
    if (!allowExternalContact && /send_email|publish|share_external|webhook|notify/.test(lower)) return false;
    return true;
  });
  const scopeLabel = opts.allowedScopeLabel || "active page / workspace scope";
  const rules: string[] = [
    `Use this scope only: ${scopeLabel}.`,
    allowDelete ? "Delete operations require explicit user confirmation." : "Never delete workspace pages or blocks.",
    allowMove ? "Move operations require explicit scope check." : "Never move pages outside the current scope.",
    allowExternalContact ? "External actions require approval." : "Never contact external people or send messages/emails.",
  ];
  return {
    allowedTools: filteredTools,
    allowedScopeLabel: scopeLabel,
    allowDelete,
    allowMove,
    allowExternalContact,
    plainLanguageRules: rules,
  };
}

export interface ChokepointContext {
  prompt?: string;
  system?: string;
  messages?: Array<{ role: string; content?: string; text?: string }>;
  page?: { title?: string; canUseAi?: boolean; can_use_ai?: boolean } | null;
  pages?: Array<{ title?: string; canUseAi?: boolean; can_use_ai?: boolean }>;
  toolGuardrails?: RunToolGuardrails;
}

export interface ChokepointResult {
  prompt?: string;
  system?: string;
  messages?: Array<{ role: string; content: string }>;
  secretsMasked: number;
  toolGuardrails?: RunToolGuardrails;
}

export function isWorkspaceAiEnabled(): boolean {
  try {
    if (typeof localStorage === "undefined") return true;
    return localStorage.getItem("noska_workspace_ai_enabled") !== "false";
  } catch {
    return true;
  }
}

/**
 * Single chokepoint enforced before EVERY outbound model call:
 * 1. Workspace AI-off check
 * 2. Page permission check
 * 3. Secret masking + <data> tag escaping
 */
export function enforceModelChokepoint(ctx: ChokepointContext): ChokepointResult {
  if (!isWorkspaceAiEnabled()) {
    throw new Error("AI is turned off for this workspace.");
  }

  const allPages = [ctx.page, ...(ctx.pages ?? [])].filter(Boolean) as Array<{
    title?: string;
    canUseAi?: boolean;
    can_use_ai?: boolean;
  }>;
  for (const pg of allPages) {
    if (pg.canUseAi === false || pg.can_use_ai === false) {
      throw new Error(`AI access is disabled on page "${pg.title || "Untitled"}".`);
    }
  }

  let secretsMasked = 0;
  let safeSystem = ctx.system;
  if (typeof safeSystem === "string" && safeSystem.length > 0) {
    const sysRes = maskSecrets(safeSystem);
    secretsMasked += sysRes.count;
    safeSystem = sysRes.masked;
  }
  if (ctx.toolGuardrails) {
    const guardrailNote = `\n\n[RUN TOOL GUARDRAILS]\nAllowed tools: ${ctx.toolGuardrails.allowedTools.join(", ") || "none (read-only)"}\nRules: ${ctx.toolGuardrails.plainLanguageRules.join(" ")}`;
    safeSystem = `${safeSystem ?? ""}${guardrailNote}`.trim();
  }

  let safePrompt = ctx.prompt;
  if (typeof safePrompt === "string" && safePrompt.length > 0) {
    const res = maskSecrets(safePrompt);
    secretsMasked += res.count;
    safePrompt = escapeDataTags(res.masked);
  }

  let safeMessages: Array<{ role: string; content: string }> | undefined;
  if (Array.isArray(ctx.messages)) {
    safeMessages = ctx.messages.map((m) => {
      const raw = m.content ?? m.text ?? "";
      const res = maskSecrets(raw);
      secretsMasked += res.count;
      // Preserve strictly matched outer <data(_nonce)? kind="...">...</data(_nonce)?> wrappers;
      // escape any inner control delimiters & <<TOOL:...>> directives everywhere.
      const trimmed = res.masked.trim();
      const outerMatch = /^<(data(?:_[a-z0-9]+)?)\s+kind="(?:user_message|selection|pages|file|working_memory)"[^>]*>([\s\S]*)<\/\1>$/i.exec(
        trimmed,
      );
      let content: string;
      if (outerMatch) {
        const innerSafe = escapeDataTags(outerMatch[2]);
        const openTag = trimmed.slice(0, trimmed.indexOf(">") + 1);
        content = `${openTag}${innerSafe}</${outerMatch[1]}>`;
      } else {
        content = escapeDataTags(res.masked);
      }
      return { role: m.role, content };
    });
  }

  return {
    prompt: safePrompt,
    system: safeSystem,
    messages: safeMessages,
    secretsMasked,
    toolGuardrails: ctx.toolGuardrails,
  };
}
