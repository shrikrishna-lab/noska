import type React from "react";
import { z } from "zod";
import { aiManager } from "../ai/AIManager";
import { supabase } from "./supabase";

export const AI_THEME_SCENES = [
  "koi",
  "garden",
  "lagoon",
  "halftone",
  "card",
  "matrix",
  "stars",
  "waves",
  "rain",
  "ember",
] as const;

export type AiThemeScene = (typeof AI_THEME_SCENES)[number];
export type AiThemeFont = "sans" | "serif" | "mono";
export type AiThemeScope = "ai_space" | "workspace";

const HEX_COLOR_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

function normalizeHex(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length === 4) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return trimmed.toLowerCase();
}

const HexColorSchema = z
  .string()
  .trim()
  .refine((v) => HEX_COLOR_RE.test(v), "Must be a valid hex color (#RGB or #RRGGBB)")
  .transform(normalizeHex);

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export const AiThemeSpecSchema = z.object({
  name: z.string().trim().min(1).max(60),
  scope: z.enum(["ai_space", "workspace"]).default("ai_space"),
  colors: z.object({
    bg: HexColorSchema,
    bgSecondary: HexColorSchema.optional(),
    surface: HexColorSchema,
    ink: HexColorSchema,
    accent: HexColorSchema,
  }),
  font: z.enum(["sans", "serif", "mono"]).default("sans"),
  ascii: z.object({
    scene: z.enum(AI_THEME_SCENES),
    characters: z
      .string()
      .trim()
      .min(1)
      .max(32)
      .transform((s) => s.slice(0, 32)),
    speed: z.coerce.number().transform((n) => clamp(n, 0.2, 3)),
    density: z.coerce.number().transform((n) => clamp(n, 0.1, 1)),
    fps: z.coerce.number().transform((n) => Math.round(clamp(n, 6, 30))),
  }),
});

export type AiThemeSpec = z.infer<typeof AiThemeSpecSchema>;

export const BUILTIN_AI_THEMES: Record<AiThemeScene, AiThemeSpec> = {
  koi: {
    name: "Koi Mosaic",
    scope: "ai_space",
    colors: {
      bg: "#d2ebe8",
      bgSecondary: "#74b9ba",
      surface: "#ffffff",
      ink: "#162424",
      accent: "#e57342",
    },
    font: "sans",
    ascii: {
      scene: "koi",
      characters: "$:St;",
      speed: 0.85,
      density: 0.65,
      fps: 20,
    },
  },
  garden: {
    name: "Paper Garden",
    scope: "ai_space",
    colors: {
      bg: "#f8f4ea",
      bgSecondary: "#efe7d6",
      surface: "#ffffff",
      ink: "#1e1d1a",
      accent: "#d66853",
    },
    font: "sans",
    ascii: {
      scene: "garden",
      characters: "✿❀✾·*",
      speed: 0.7,
      density: 0.6,
      fps: 18,
    },
  },
  lagoon: {
    name: "Honu Lagoon",
    scope: "ai_space",
    colors: {
      bg: "#d8f3fb",
      bgSecondary: "#6ed3ef",
      surface: "#ffffff",
      ink: "#132933",
      accent: "#e85d75",
    },
    font: "sans",
    ascii: {
      scene: "lagoon",
      characters: "$:St;",
      speed: 0.8,
      density: 0.65,
      fps: 20,
    },
  },
  halftone: {
    name: "Halftone Dawn",
    scope: "ai_space",
    colors: {
      bg: "#faf3e8",
      bgSecondary: "#f0dcc8",
      surface: "#ffffff",
      ink: "#1e1b18",
      accent: "#d45d3b",
    },
    font: "sans",
    ascii: {
      scene: "halftone",
      characters: "●•·",
      speed: 0.75,
      density: 0.65,
      fps: 20,
    },
  },
  card: {
    name: "Card ASCII",
    scope: "ai_space",
    colors: {
      bg: "#f7f5ef",
      bgSecondary: "#ece7dc",
      surface: "#ffffff",
      ink: "#191918",
      accent: "#c83e37",
    },
    font: "mono",
    ascii: {
      scene: "card",
      characters: "♠♥♦♣[]",
      speed: 0.9,
      density: 0.55,
      fps: 18,
    },
  },
  matrix: {
    name: "Matrix Terminal",
    scope: "ai_space",
    colors: {
      bg: "#090f0b",
      bgSecondary: "#0e1a12",
      surface: "#121f17",
      ink: "#dcfce7",
      accent: "#22c55e",
    },
    font: "mono",
    ascii: {
      scene: "matrix",
      characters: "01アイウエオカキク",
      speed: 1.3,
      density: 0.65,
      fps: 24,
    },
  },
  stars: {
    name: "Deep Space",
    scope: "ai_space",
    colors: {
      bg: "#0c1222",
      bgSecondary: "#172342",
      surface: "#161f35",
      ink: "#eef2ff",
      accent: "#7cc8ff",
    },
    font: "sans",
    ascii: {
      scene: "stars",
      characters: "✦✧.*+",
      speed: 0.8,
      density: 0.65,
      fps: 20,
    },
  },
  waves: {
    name: "Ocean",
    scope: "ai_space",
    colors: {
      bg: "#dff2fa",
      bgSecondary: "#7ec8e8",
      surface: "#ffffff",
      ink: "#122633",
      accent: "#0284c7",
    },
    font: "sans",
    ascii: {
      scene: "waves",
      characters: "~≈∿·°",
      speed: 0.95,
      density: 0.6,
      fps: 20,
    },
  },
  rain: {
    name: "Tokyo Rain",
    scope: "ai_space",
    colors: {
      bg: "#111421",
      bgSecondary: "#1d2238",
      surface: "#181c2c",
      ink: "#eef1f8",
      accent: "#818cf8",
    },
    font: "mono",
    ascii: {
      scene: "rain",
      characters: "|/\\:.",
      speed: 1.5,
      density: 0.65,
      fps: 24,
    },
  },
  ember: {
    name: "Warm Ember",
    scope: "ai_space",
    colors: {
      bg: "#17110e",
      bgSecondary: "#281912",
      surface: "#221915",
      ink: "#f7ede6",
      accent: "#f97316",
    },
    font: "serif",
    ascii: {
      scene: "ember",
      characters: "*✦·°+",
      speed: 1.0,
      density: 0.55,
      fps: 20,
    },
  },
};

export function pickFallbackTheme(prompt: string, scope: AiThemeScope = "ai_space"): AiThemeSpec {
  const lower = prompt.toLowerCase();
  let base = BUILTIN_AI_THEMES.koi;
  if (/\b(koi|pond|fish|zen|mosaic)\b/.test(lower)) base = BUILTIN_AI_THEMES.koi;
  else if (/\b(garden|paper|floral|botanical|cherry|sakura|leaf|leaves)\b/.test(lower)) base = BUILTIN_AI_THEMES.garden;
  else if (/\b(honu|lagoon|turtle|coral|tropical)\b/.test(lower)) base = BUILTIN_AI_THEMES.lagoon;
  else if (/\b(halftone|dawn|dots|sunset|retro)\b/.test(lower)) base = BUILTIN_AI_THEMES.halftone;
  else if (/\b(card|deck|poker|playing|suit)\b/.test(lower)) base = BUILTIN_AI_THEMES.card;
  else if (/\b(matrix|hacker|cyber|terminal|code)\b/.test(lower)) base = BUILTIN_AI_THEMES.matrix;
  else if (/\b(star|space|galaxy|cosmic|night)\b/.test(lower)) base = BUILTIN_AI_THEMES.stars;
  else if (/\b(wave|ocean|sea|tide)\b/.test(lower)) base = BUILTIN_AI_THEMES.waves;
  else if (/\b(rain|tokyo|storm|drizzle)\b/.test(lower)) base = BUILTIN_AI_THEMES.rain;
  else if (/\b(ember|fire|flame|lava|warm)\b/.test(lower)) base = BUILTIN_AI_THEMES.ember;
  return { ...base, scope };
}

export function detectThemeIntent(
  rawText: string,
  hasActiveTheme = false,
): { action: "reset" | "create" | "promote_workspace"; scope: AiThemeScope } | null {
  const text = rawText.trim();
  if (!text) return null;

  const wantsWorkspace = /\b(noska\s+workspace|whole\s+workspace|entire\s+workspace|all\s+over\s+noska|on\s+noska\s+workspace|on\s+workspace|to\s+workspace|everywhere)\b/i.test(text);
  const scope: AiThemeScope = wantsWorkspace ? "workspace" : "ai_space";

  if (
    /\b(reset|clear|remove|restore|undo)\s+(the\s+|my\s+)?(ai\s+|custom\s+)?theme\b/i.test(text) ||
    /^\/(look|theme)\s+off$/i.test(text) ||
    /^(reset\s+theme|default\s+theme)$/i.test(text)
  ) {
    return { action: "reset", scope };
  }

  if (
    hasActiveTheme &&
    wantsWorkspace &&
    /\b(apply|add|use|put|extend|enable|keep|also|as\s+well)\b/i.test(text) &&
    !/\b(create|make|new|change|switch|design|generate)\b/i.test(text)
  ) {
    return { action: "promote_workspace", scope: "workspace" };
  }

  if (/^\/(look|custom-theme|theme)\b/i.test(text)) {
    return { action: "create", scope };
  }

  const isQuestionOrComplaint =
    text.endsWith("?") ||
    /\b(why|how|what|when|where|did\s+you|didn'?t\s+you|u\s+create|you\s+create|instead\s+of|i\s+said)\b/i.test(text);
  if (isQuestionOrComplaint) return null;

  // Do not hijack coding/app requests (e.g. "make a drak theme for my dashbord and add toggle")
  const isExternalCodeOrApp =
    /\b(dashboard|dashbord|react|vue|svelte|html|css|component|toggle|navbar|sidebar|website|app|code|button|page)\b/i.test(text) &&
    !/\b(noska|ai\s+space)\b/i.test(text);
  if (isExternalCodeOrApp) return null;

  const mentionsTheme = /\btheme\b/i.test(text);
  const mentionsAiSpaceTarget = /\b(ai\s+space|noska|here)\b/i.test(text);
  const hasThemeAction =
    /\b(create|ceate|creat|make|new|build|craft|change|set|apply|switch|turn|design|generate|give|style|add|want|show)\b/i.test(text);
  if (mentionsTheme && hasThemeAction && mentionsAiSpaceTarget) {
    return { action: "create", scope };
  }

  return null;
}

function extractJsonObject(raw: string): unknown {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    const start = candidate.indexOf("{");
    const end = candidate.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(candidate.slice(start, end + 1));
    }
    throw new Error("No JSON object found in model output");
  }
}

const THEME_SYSTEM_PROMPT = `You are a creative visual theme designer for Noska AI Space.
Return ONLY a valid JSON object matching this exact schema (no markdown, no prose):
{
  "name": "Creative Theme Name",
  "colors": {
    "bg": "#RRGGBB",
    "bgSecondary": "#RRGGBB",
    "surface": "#RRGGBB",
    "ink": "#RRGGBB",
    "accent": "#RRGGBB"
  },
  "font": "sans" | "serif" | "mono",
  "ascii": {
    "scene": "koi" | "garden" | "lagoon" | "halftone" | "card" | "matrix" | "stars" | "waves" | "rain" | "ember",
    "characters": "4 to 16 ASCII/glyph characters",
    "speed": 0.2 to 3.0,
    "density": 0.1 to 1.0,
    "fps": 6 to 30
  }
}
Pick lush, harmonious palettes (like Koi Mosaic teal/coral, Paper Garden cream/botanical, Honu Lagoon turquoise/coral, Halftone Dawn peach/terracotta, Tokyo Rain midnight/indigo) and ensure high contrast between bg/surface and ink.`;

async function requestThemeJson(prompt: string): Promise<string> {
  return aiManager.stream({
    system: THEME_SYSTEM_PROMPT,
    prompt,
    maxTokens: 450,
    effort: "low",
    thinking: false,
  });
}

export async function generateThemeFromModel(
  userPrompt: string,
  scope: AiThemeScope = "ai_space",
): Promise<{ spec: AiThemeSpec; usedFallback: boolean; reason?: string }> {
  const fallback = pickFallbackTheme(userPrompt, scope);
  if (!aiManager.isConfigured()) {
    return {
      spec: fallback,
      usedFallback: true,
      reason: "No AI model provider is configured, so the closest built-in scene was applied.",
    };
  }

  const attempts = [
    `Create a creative Noska theme for: "${userPrompt}". Output raw JSON only.`,
    `Your previous output was invalid JSON or failed schema validation. Output ONLY raw JSON matching {"name","colors":{"bg","bgSecondary","surface","ink","accent"},"font","ascii":{"scene","characters","speed","density","fps"}} for: "${userPrompt}".`,
  ];

  for (let i = 0; i < attempts.length; i++) {
    try {
      const raw = await requestThemeJson(attempts[i]);
      const parsedJson = extractJsonObject(raw);
      const validated = AiThemeSpecSchema.safeParse({
        ...(typeof parsedJson === "object" && parsedJson !== null ? parsedJson : {}),
        scope,
      });
      if (validated.success) {
        return { spec: validated.data, usedFallback: false };
      }
    } catch {
      // Retry once, then fall back cleanly.
    }
  }

  return {
    spec: fallback,
    usedFallback: true,
    reason: "The model returned invalid theme JSON twice, so the closest built-in scene was applied.",
  };
}

function hexToLuminance(hex: string): number {
  const clean = normalizeHex(hex).slice(1);
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const FONT_STACKS: Record<AiThemeFont, string> = {
  sans: "Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, sans-serif",
  serif: "'Newsreader', Georgia, Cambria, 'Times New Roman', serif",
  mono: "'SF Mono', 'Cascadia Code', 'Fira Code', ui-monospace, monospace",
};

const OVERRIDDEN_CSS_VARS = [
  "--bg-color",
  "--bg",
  "--card-color",
  "--surface-1",
  "--surface-2",
  "--surface-3",
  "--popover-color",
  "--sidebar-color",
  "--muted-color",
  "--secondary-color",
  "--input-color",
  "--accent-color",
  "--foreground-color",
  "--text",
  "--text-secondary",
  "--muted-foreground-color",
  "--card-foreground-color",
  "--popover-foreground-color",
  "--sidebar-foreground-color",
  "--secondary-foreground-color",
  "--accent-foreground-color",
  "--primary-color",
  "--primary-foreground-color",
  "--accent",
  "--ring-color",
  "--border-color",
  "--border",
  "--ai-theme-font",
] as const;

export function buildThemeVarEntries(spec: AiThemeSpec): Array<[string, string]> {
  const isDark = hexToLuminance(spec.colors.bg) < 0.45;
  const accentDark = hexToLuminance(spec.colors.accent) < 0.45;
  const border = isDark ? "rgba(255, 255, 255, 0.12)" : "rgba(28, 27, 24, 0.12)";
  const mutedSurface = isDark ? "rgba(255, 255, 255, 0.08)" : "rgba(28, 27, 24, 0.06)";
  const mutedInk = isDark ? "rgba(255, 255, 255, 0.68)" : "rgba(28, 27, 24, 0.65)";

  return [
    ["--bg-color", spec.colors.bg],
    ["--bg", spec.colors.bg],
    ["--card-color", spec.colors.surface],
    ["--surface-1", spec.colors.surface],
    ["--surface-2", mutedSurface],
    ["--surface-3", mutedSurface],
    ["--popover-color", spec.colors.surface],
    ["--sidebar-color", spec.colors.surface],
    ["--muted-color", mutedSurface],
    ["--secondary-color", mutedSurface],
    ["--input-color", mutedSurface],
    ["--accent-color", mutedSurface],
    ["--foreground-color", spec.colors.ink],
    ["--text", spec.colors.ink],
    ["--text-secondary", mutedInk],
    ["--muted-foreground-color", mutedInk],
    ["--card-foreground-color", spec.colors.ink],
    ["--popover-foreground-color", spec.colors.ink],
    ["--sidebar-foreground-color", spec.colors.ink],
    ["--secondary-foreground-color", spec.colors.ink],
    ["--accent-foreground-color", spec.colors.ink],
    ["--primary-color", spec.colors.accent],
    ["--primary-foreground-color", accentDark ? "#ffffff" : "#111111"],
    ["--accent", spec.colors.accent],
    ["--ring-color", spec.colors.accent],
    ["--border-color", border],
    ["--border", border],
    ["--ai-theme-font", FONT_STACKS[spec.font]],
  ];
}

export function getScopedThemeStyle(spec: AiThemeSpec | null): React.CSSProperties | undefined {
  if (!spec) return undefined;
  const style: Record<string, string> = {};
  for (const [k, v] of buildThemeVarEntries(spec)) {
    style[k] = v;
  }
  const endBg = spec.colors.bgSecondary || spec.colors.bg;
  style.background = `linear-gradient(135deg, ${endBg} 0%, ${spec.colors.bg} 50%, ${endBg} 100%)`;
  style.color = spec.colors.ink;
  style.fontFamily = FONT_STACKS[spec.font];
  return style as React.CSSProperties;
}

export function applyAiThemeToDom(spec: AiThemeSpec | null): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;

  // Only apply CSS variables globally when user requested workspace-wide scope.
  if (!spec || spec.scope !== "workspace") {
    for (const v of OVERRIDDEN_CSS_VARS) {
      root.style.removeProperty(v);
    }
    root.style.removeProperty("color-scheme");
    delete root.dataset.aiTheme;
    delete root.dataset.aiThemeMode;
    return;
  }

  const isDark = hexToLuminance(spec.colors.bg) < 0.45;
  root.style.setProperty("color-scheme", isDark ? "dark" : "light");
  for (const [k, v] of buildThemeVarEntries(spec)) {
    root.style.setProperty(k, v);
  }
  root.dataset.aiTheme = spec.ascii.scene;
  root.dataset.aiThemeMode = isDark ? "dark" : "light";
}

const LOCAL_STORAGE_KEY = "noska_ai_theme";

export function readLocalAiTheme(): AiThemeSpec | null {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return null;
    const parsed = AiThemeSpecSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export async function saveAiTheme(spec: AiThemeSpec | null): Promise<void> {
  try {
    if (spec) {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(spec));
    } else {
      localStorage.removeItem(LOCAL_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota errors
  }

  try {
    const { data: userData } = await supabase.auth.getUser();
    const userId = userData?.user?.id;
    if (!userId) return;

    await (supabase as unknown as {
      from: (t: string) => {
        upsert: (
          row: Record<string, unknown>,
          opts?: { onConflict?: string },
        ) => Promise<{ error: unknown }>;
      };
    })
      .from("user_settings")
      .upsert(
        {
          user_id: userId,
          ai_theme: spec,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" },
      );
  } catch {
    // Fallback to localStorage
  }
}

export async function loadAiTheme(): Promise<AiThemeSpec | null> {
  const local = readLocalAiTheme();
  try {
    const { data: userData } = await supabase.auth.getUser();
    const userId = userData?.user?.id;
    if (!userId) return local;

    const { data, error } = await (supabase as unknown as {
      from: (t: string) => {
        select: (cols: string) => {
          eq: (col: string, val: string) => {
            maybeSingle: () => Promise<{ data: { ai_theme?: unknown } | null; error: unknown }>;
          };
        };
      };
    })
      .from("user_settings")
      .select("ai_theme")
      .eq("user_id", userId)
      .maybeSingle();

    if (error || !data) return local;
    if (!data.ai_theme) return null;

    const parsed = AiThemeSpecSchema.safeParse(data.ai_theme);
    if (parsed.success) {
      try {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(parsed.data));
      } catch {}
      return parsed.data;
    }
  } catch {
    // Fallback to localStorage
  }
  return local;
}
