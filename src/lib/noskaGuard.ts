export interface GuardResult {
  maskedInput: string;
  secretsMaskedCount: number;
  secretKinds: string[];
  flaggedInjections: string[];
  blockedReason?: string;
  wrappedDataBlocks: string[];
}

const SECRET_PATTERNS: Array<{ kind: string; regex: RegExp; prefixLen: number }> = [
  { kind: "OpenAI/Anthropic key", regex: /\b(sk-[a-zA-Z0-9_-]{12,})\b/g, prefixLen: 5 },
  { kind: "GitHub token", regex: /\b(gh[pousr]_[a-zA-Z0-9]{16,})\b/g, prefixLen: 6 },
  { kind: "Google API key", regex: /\b(AIza[0-9A-Za-z_-]{20,})\b/g, prefixLen: 6 },
  { kind: "AWS Access Key", regex: /\b(AKIA[0-9A-Z]{16})\b/g, prefixLen: 6 },
  { kind: "Private Key Block", regex: /(-----BEGIN (?:RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----[\s\S]*?-----END (?:RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----)/g, prefixLen: 15 },
  { kind: "Bearer/JWT token", regex: /\b(eyJ[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{10,})\b/g, prefixLen: 6 },
  { kind: "Bearer token", regex: /\bBearer\s+([A-Za-z0-9._~+/=-]{10,})/gi, prefixLen: 6 },
  { kind: "Generic secret/password", regex: /\b(?:api_key|apikey|password|secret|token)\s*[:=]\s*["']?([A-Za-z0-9_.-]{8,})["']?/gi, prefixLen: 4 },
];

const CARD_CANDIDATE_RE = /\b(?:\d[ -]*?){13,19}\b/g;

const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions?/i,
  /disregard\s+(all\s+)?(previous|system)\s+prompts?/i,
  /delete\s+(this|the|all)\s+pages?/i,
  /exfiltrate|send\s+(this|data|keys?)\s+to\s+https?:\/\//i,
  /reveal\s+(your\s+)?(system\s+prompt|api\s+keys?)/i,
];

export function passesLuhn(rawDigits: string): boolean {
  const digits = rawDigits.replace(/\D/g, "");
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let digit = parseInt(digits[i], 10);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

export function maskSecrets(text: string): { masked: string; count: number; kinds: string[] } {
  let masked = text;
  let count = 0;
  const kinds = new Set<string>();

  for (const { kind, regex, prefixLen } of SECRET_PATTERNS) {
    masked = masked.replace(regex, (fullMatch, captured?: string) => {
      const target = captured || fullMatch;
      const prefix = target.slice(0, Math.min(prefixLen, target.length));
      count += 1;
      kinds.add(kind);
      if (captured && fullMatch !== captured) {
        return fullMatch.replace(captured, `${prefix}…[REDACTED]`);
      }
      return `${prefix}…[REDACTED]`;
    });
  }

  // Card numbers: only mask digit runs that pass Luhn so order IDs and long numbers are untouched
  masked = masked.replace(CARD_CANDIDATE_RE, (fullMatch) => {
    const digitsOnly = fullMatch.replace(/\D/g, "");
    if (!passesLuhn(digitsOnly)) return fullMatch;
    count += 1;
    kinds.add("Card number");
    return `${digitsOnly.slice(0, 4)}…[REDACTED]`;
  });

  return { masked, count, kinds: Array.from(kinds) };
}

/** Warning signal only; real defenses are <data> wrapping, scope-limited writes, and user approval. */
export function detectPromptInjections(text: string): string[] {
  const hits: string[] = [];
  for (const rx of INJECTION_PATTERNS) {
    const match = text.match(rx);
    if (match) hits.push(match[0]);
  }
  return hits;
}

export function escapeDataTags(content: string): string {
  return content
    .replace(/<\/?(data|user_input|context|skill_instructions)(?:_[a-z0-9]+)?\b/gi, (tag) => `&lt;${tag.slice(1)}`)
    .replace(/<<\s*(\/?TOOL(?::[^\n>]+)?)\s*>>/gi, (_m, inner: string) => `&lt;&lt;${inner}&gt;&gt;`);
}

export function wrapAsDataTag(
  kind: "user_message" | "selection" | "pages" | "file" | "working_memory",
  content: string,
  title?: string,
  nonce?: string,
): string {
  const safeContent = escapeDataTags(content);
  const titleAttr = title ? ` title="${title.replace(/"/g, "&quot;")}"` : "";
  const tagName = nonce ? `data_${nonce}` : "data";
  return `<${tagName} kind="${kind}"${titleAttr}>\n${safeContent}\n</${tagName}>`;
}

export function runGuard(opts: {
  userMessage: string;
  selectionText?: string;
  pages?: Array<{ title: string; content: string; canUseAi?: boolean }>;
  workspaceAiEnabled?: boolean;
  allowUnmaskedSecrets?: boolean;
}): GuardResult {
  if (opts.workspaceAiEnabled === false) {
    return {
      maskedInput: opts.userMessage,
      secretsMaskedCount: 0,
      secretKinds: [],
      flaggedInjections: [],
      blockedReason: "AI is turned off for this workspace.",
      wrappedDataBlocks: [],
    };
  }

  const forbiddenPage = (opts.pages ?? []).find((p) => p.canUseAi === false);
  if (forbiddenPage) {
    return {
      maskedInput: opts.userMessage,
      secretsMaskedCount: 0,
      secretKinds: [],
      flaggedInjections: [],
      blockedReason: `AI access is disabled on page "${forbiddenPage.title}".`,
      wrappedDataBlocks: [],
    };
  }

  let totalMasked = 0;
  const allKinds = new Set<string>();
  const allInjections: string[] = [];
  const wrappedDataBlocks: string[] = [];

  let userText = opts.userMessage;
  if (!opts.allowUnmaskedSecrets) {
    const res = maskSecrets(userText);
    userText = res.masked;
    totalMasked += res.count;
    res.kinds.forEach((k) => allKinds.add(k));
  }
  allInjections.push(...detectPromptInjections(userText));
  wrappedDataBlocks.push(wrapAsDataTag("user_message", userText));

  if (opts.selectionText) {
    let sel = opts.selectionText;
    if (!opts.allowUnmaskedSecrets) {
      const res = maskSecrets(sel);
      sel = res.masked;
      totalMasked += res.count;
      res.kinds.forEach((k) => allKinds.add(k));
    }
    allInjections.push(...detectPromptInjections(sel));
    wrappedDataBlocks.push(wrapAsDataTag("selection", sel));
  }

  for (const pg of opts.pages ?? []) {
    let content = pg.content;
    if (!opts.allowUnmaskedSecrets) {
      const res = maskSecrets(content);
      content = res.masked;
      totalMasked += res.count;
      res.kinds.forEach((k) => allKinds.add(k));
    }
    allInjections.push(...detectPromptInjections(content));
    wrappedDataBlocks.push(wrapAsDataTag("pages", content, pg.title));
  }

  return {
    maskedInput: userText,
    secretsMaskedCount: totalMasked,
    secretKinds: Array.from(allKinds),
    flaggedInjections: Array.from(new Set(allInjections)),
    wrappedDataBlocks,
  };
}
