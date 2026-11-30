import { z } from "zod";

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const KEBAB_CASE_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const ART_ANCHORS = [
  "top-left",
  "top",
  "top-right",
  "left-middle",
  "right-middle",
  "bottom-left",
  "bottom",
  "bottom-right",
] as const;

export type ArtAnchor = (typeof ART_ANCHORS)[number];

export const ThemePaletteSchema = z.object({
  bg0: z.string().regex(HEX_COLOR_RE, "bg0 must be #rrggbb"),
  bg1: z.string().regex(HEX_COLOR_RE, "bg1 must be #rrggbb"),
  surface: z.string().regex(HEX_COLOR_RE, "surface must be #rrggbb"),
  text: z.string().regex(HEX_COLOR_RE, "text must be #rrggbb"),
  muted: z.string().regex(HEX_COLOR_RE, "muted must be #rrggbb"),
  accent: z.string().regex(HEX_COLOR_RE, "accent must be #rrggbb"),
  link: z.string().regex(HEX_COLOR_RE, "link must be #rrggbb"),
  add: z.string().regex(HEX_COLOR_RE, "add must be #rrggbb"),
  remove: z.string().regex(HEX_COLOR_RE, "remove must be #rrggbb"),
});

export const ThemeArtLayerSchema = z.object({
  id: z.string().min(1),
  file: z.string().min(1),
  anchor: z.enum(ART_ANCHORS),
  size: z.string().regex(/^\d+(?:\.\d+)?%$/, "size must be a percentage like '34%'"),
  opacity: z.number().min(0).max(1),
  fade: z.number().min(0).max(120).default(16),
  blend: z.string().optional(),
  svg: z.string().optional(),
});

export const ThemeJsonSchema = z.object({
  name: z.string().min(1),
  slug: z.string().regex(KEBAB_CASE_RE, "slug must be kebab-case"),
  mode: z.enum(["light", "dark"]),
  palette: ThemePaletteSchema,
  background: z.object({
    type: z.enum(["linear-gradient", "radial-gradient"]),
    angle: z.number().min(0).max(360).optional(),
    stops: z.array(z.tuple([z.string(), z.number().min(0).max(100)])).min(2),
    grain: z.number().min(0).max(0.25).optional(),
  }),
  chrome: z.object({
    bubble: z.object({
      bg: z.string(),
      radius: z.number().min(0).max(32),
      border: z.string(),
      shadow: z.string().optional(),
    }),
    input: z.object({
      bg: z.string(),
      radius: z.number().min(0).max(32),
      border: z.string(),
    }),
    window: z.object({
      radius: z.number().min(0).max(32),
      titlebar: z.string(),
    }),
    font: z.object({
      ui: z.string(),
      mono: z.string(),
    }),
  }),
  art: z.array(ThemeArtLayerSchema).max(4),
  ansi: z.object({
    black: z.string().regex(HEX_COLOR_RE),
    red: z.string().regex(HEX_COLOR_RE),
    green: z.string().regex(HEX_COLOR_RE),
    yellow: z.string().regex(HEX_COLOR_RE),
    blue: z.string().regex(HEX_COLOR_RE),
    magenta: z.string().regex(HEX_COLOR_RE),
    cyan: z.string().regex(HEX_COLOR_RE),
    white: z.string().regex(HEX_COLOR_RE),
  }),
  ascii_banner: z.array(z.string()).min(1),
  animation: z
    .enum(["koi-mosaic", "honu-lagoon", "paper-garden", "emerald-pinboard", "midnight-koi", "tokyo-rain", "ambient"])
    .optional(),
  scope: z.enum(["ai_space", "workspace"]).optional(),
});

export type ThemePalette = z.infer<typeof ThemePaletteSchema>;
export type ThemeArtLayer = z.infer<typeof ThemeArtLayerSchema>;
export type ThemeJson = z.infer<typeof ThemeJsonSchema>;

export type ThemeSource = "project" | "user" | "builtin";

export interface ResolvedStudioTheme {
  theme: ThemeJson;
  source: ThemeSource;
}

export function sanitizeSvgMarkup(svg: string): { ok: boolean; sanitized: string; reason?: string } {
  const lower = svg.toLowerCase();
  if (lower.includes("<script")) {
    return { ok: false, sanitized: "", reason: "SVG contains forbidden <script> tag" };
  }
  if (/\bon[a-z]+\s*=/.test(lower)) {
    return { ok: false, sanitized: "", reason: "SVG contains forbidden inline event handler" };
  }
  if (lower.includes("javascript:")) {
    return { ok: false, sanitized: "", reason: "SVG contains forbidden javascript: URI" };
  }
  return { ok: true, sanitized: svg };
}

export function relativeLuminance(hex: string): number {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function contrastRatio(hex1: string, hex2: string): number {
  const l1 = relativeLuminance(hex1);
  const l2 = relativeLuminance(hex2);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function validateThemeContrastAndMode(theme: ThemeJson): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  const bg0Lum = relativeLuminance(theme.palette.bg0);
  if (theme.mode === "light" && bg0Lum <= 0.35) {
    errors.push(`mode is 'light' but bg0 luminance is ${bg0Lum.toFixed(3)} (must be > 0.35)`);
  }
  if (theme.mode === "dark" && bg0Lum > 0.35) {
    errors.push(`mode is 'dark' but bg0 luminance is ${bg0Lum.toFixed(3)} (must be <= 0.35)`);
  }

  const checks: Array<[string, string, string, number]> = [
    ["text on bg0", theme.palette.text, theme.palette.bg0, 4.5],
    ["text on bg1", theme.palette.text, theme.palette.bg1, 4.5],
    ["text on surface", theme.palette.text, theme.palette.surface, 4.5],
    ["muted on surface", theme.palette.muted, theme.palette.surface, 3.0],
    ["add on surface", theme.palette.add, theme.palette.surface, 3.0],
    ["remove on surface", theme.palette.remove, theme.palette.surface, 3.0],
  ];

  for (const [label, fg, bg, minRatio] of checks) {
    const ratio = contrastRatio(fg, bg);
    if (ratio < minRatio) {
      errors.push(`Contrast ${label} is ${ratio.toFixed(2)}:1 (minimum ${minRatio.toFixed(1)}:1)`);
    }
  }

  for (const layer of theme.art) {
    if (layer.svg) {
      const check = sanitizeSvgMarkup(layer.svg);
      if (!check.ok && check.reason) {
        errors.push(`${layer.id}: ${check.reason}`);
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

export function parseAndValidateTheme(raw: unknown): { ok: true; theme: ThemeJson } | { ok: false; errors: string[] } {
  const parsed = ThemeJsonSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map((i) => `${i.path.join(".") || "root"}: ${i.message}`),
    };
  }
  const semantic = validateThemeContrastAndMode(parsed.data);
  if (!semantic.valid) {
    return { ok: false, errors: semantic.errors };
  }
  return { ok: true, theme: parsed.data };
}

export interface SafeZoneLayout {
  leftPct: number;
  topPct: number;
  widthPct: number;
  opacity: number;
  shifted: boolean;
  clampedOpacity: boolean;
}

/**
 * Keep decorative art out of the central 60% reading column ([20%, 80%]) above 0.15 opacity.
 */
export function clampArtLayerToSafeZone(layer: ThemeArtLayer): SafeZoneLayout {
  const rawPct = parseFloat(layer.size.replace("%", "")) || 20;
  const widthPct = Math.max(4, Math.min(48, rawPct));
  const safeLeft = 20;
  const safeRight = 80;

  let leftPct = 0;
  let topPct = 0;

  switch (layer.anchor) {
    case "top-left":
      leftPct = 0;
      topPct = 0;
      break;
    case "top":
      leftPct = 50 - widthPct / 2;
      topPct = 0;
      break;
    case "top-right":
      leftPct = 100 - widthPct;
      topPct = 0;
      break;
    case "left-middle":
      leftPct = 0;
      topPct = 36;
      break;
    case "right-middle":
      leftPct = 100 - widthPct;
      topPct = 36;
      break;
    case "bottom-left":
      leftPct = 0;
      topPct = 100 - widthPct;
      break;
    case "bottom":
      leftPct = 50 - widthPct / 2;
      topPct = 100 - widthPct;
      break;
    case "bottom-right":
      leftPct = 100 - widthPct;
      topPct = 100 - widthPct;
      break;
  }

  let shifted = false;
  let clampedOpacity = false;
  let opacity = layer.opacity;

  const intersectsCenter = leftPct < safeRight && leftPct + widthPct > safeLeft;
  if (intersectsCenter && opacity > 0.15) {
    const distToLeftMargin = leftPct + widthPct / 2;
    const preferRight = distToLeftMargin >= 50;
    const rawCandidate = preferRight ? safeRight : safeLeft - widthPct;
    const clampedCandidate = Math.max(0, Math.min(100 - widthPct, rawCandidate));
    const stillIntersects = clampedCandidate < safeRight && clampedCandidate + widthPct > safeLeft;

    if (!stillIntersects) {
      leftPct = clampedCandidate;
      shifted = true;
    } else {
      leftPct = clampedCandidate;
      opacity = 0.15;
      clampedOpacity = true;
    }
  }

  return {
    leftPct: Math.max(0, Math.min(100 - widthPct, leftPct)),
    topPct: Math.max(0, Math.min(88, topPct)),
    widthPct,
    opacity,
    shifted,
    clampedOpacity,
  };
}

function resolvePaletteRef(value: string, palette: ThemePalette): string {
  if (value in palette) {
    return palette[value as keyof ThemePalette];
  }
  return value;
}

export function mapThemeToNkTokens(theme: ThemeJson): Record<string, string> {
  const { palette, background, chrome } = theme;
  const stopsCss = background.stops
    .map(([colorRef, pct]) => `${resolvePaletteRef(colorRef, palette)} ${pct}%`)
    .join(", ");
  const gradientCss =
    background.type === "radial-gradient"
      ? `radial-gradient(circle at 30% 20%, ${stopsCss})`
      : `linear-gradient(${background.angle ?? 160}deg, ${stopsCss})`;

  return {
    "--nk-bg0": palette.bg0,
    "--nk-bg1": palette.bg1,
    "--nk-surface": palette.surface,
    "--nk-text": palette.text,
    "--nk-muted": palette.muted,
    "--nk-accent": palette.accent,
    "--nk-link": palette.link,
    "--nk-add": palette.add,
    "--nk-remove": palette.remove,
    "--nk-gradient": gradientCss,
    "--nk-bubble-bg": resolvePaletteRef(chrome.bubble.bg, palette),
    "--nk-bubble-radius": `${chrome.bubble.radius}px`,
    "--nk-bubble-border": chrome.bubble.border,
    "--nk-bubble-shadow": chrome.bubble.shadow ?? "0 1px 3px rgba(0,0,0,0.08)",
    "--nk-input-bg": resolvePaletteRef(chrome.input.bg, palette),
    "--nk-input-radius": `${chrome.input.radius}px`,
    "--nk-input-border": chrome.input.border,
    "--nk-window-radius": `${chrome.window.radius}px`,
    "--nk-font-ui": chrome.font.ui,
    "--nk-font-mono": chrome.font.mono,
  };
}

export const BUILTIN_STUDIO_THEMES: ThemeJson[] = [
  {
    name: "Koi Mosaic",
    slug: "koi-mosaic",
    mode: "light",
    animation: "koi-mosaic",
    scope: "ai_space",
    palette: {
      bg0: "#c6ebe4",
      bg1: "#5aa4a1",
      surface: "#ffffff",
      text: "#152b2a",
      muted: "#3b5f5c",
      accent: "#e36d33",
      link: "#2e7e8c",
      add: "#3e8e5c",
      remove: "#d45922",
    },
    background: {
      type: "linear-gradient",
      angle: 135,
      stops: [
        ["#c6ebe4", 0],
        ["#9fd7d0", 52],
        ["#5aa4a1", 100],
      ],
      grain: 0.03,
    },
    chrome: {
      bubble: {
        bg: "rgba(255,255,255,0.94)",
        radius: 14,
        border: "rgba(21,43,42,0.12)",
        shadow: "0 8px 20px rgba(21,43,42,0.08)",
      },
      input: {
        bg: "rgba(255,255,255,0.95)",
        radius: 18,
        border: "rgba(21,43,42,0.14)",
      },
      window: { radius: 22, titlebar: "rgba(255,255,255,0.78)" },
      font: { ui: "Inter, system-ui, sans-serif", mono: "JetBrains Mono, monospace" },
    },
    art: [],
    ansi: {
      black: "#152b2a",
      red: "#e36d33",
      green: "#3e8e5c",
      yellow: "#d99b26",
      blue: "#2e7e8c",
      magenta: "#c26c8c",
      cyan: "#5aa4a1",
      white: "#ffffff",
    },
    ascii_banner: [
      "  s t s : ;   KOI MOSAIC",
      " s $ $ t s    calm teal tile pond",
    ],
  },
  {
    name: "Honu Lagoon",
    slug: "honu-lagoon",
    mode: "light",
    animation: "honu-lagoon",
    scope: "ai_space",
    palette: {
      bg0: "#b3eaf3",
      bg1: "#48a7cc",
      surface: "#ffffff",
      text: "#102836",
      muted: "#2f576c",
      accent: "#e25d7b",
      link: "#2f89b8",
      add: "#3b9d8b",
      remove: "#c94664",
    },
    background: {
      type: "linear-gradient",
      angle: 120,
      stops: [
        ["#b3eaf3", 0],
        ["#7fd3e6", 50],
        ["#48a7cc", 100],
      ],
      grain: 0.02,
    },
    chrome: {
      bubble: {
        bg: "rgba(255,255,255,0.93)",
        radius: 16,
        border: "rgba(16,40,54,0.12)",
        shadow: "0 8px 22px rgba(16,40,54,0.09)",
      },
      input: {
        bg: "rgba(255,255,255,0.95)",
        radius: 18,
        border: "rgba(16,40,54,0.14)",
      },
      window: { radius: 22, titlebar: "rgba(255,255,255,0.82)" },
      font: { ui: "Inter, system-ui, sans-serif", mono: "JetBrains Mono, monospace" },
    },
    art: [],
    ansi: {
      black: "#102836",
      red: "#e25d7b",
      green: "#3b9d8b",
      yellow: "#e5c14b",
      blue: "#2f89b8",
      magenta: "#d46c93",
      cyan: "#48a7cc",
      white: "#ffffff",
    },
    ascii_banner: [
      "   $ S $ X    HONU LAGOON",
      "  t t S s ;   coral turtle reef",
    ],
  },
  {
    name: "Paper Garden",
    slug: "paper-garden",
    mode: "light",
    animation: "paper-garden",
    scope: "ai_space",
    palette: {
      bg0: "#fcfaf5",
      bg1: "#efe9dc",
      surface: "#ffffff",
      text: "#22211d",
      muted: "#6d695f",
      accent: "#5e8b5a",
      link: "#4d7c8a",
      add: "#5e8b5a",
      remove: "#d86b56",
    },
    background: {
      type: "linear-gradient",
      angle: 160,
      stops: [
        ["#fcfaf5", 0],
        ["#f6f2e8", 60],
        ["#efe9dc", 100],
      ],
      grain: 0.04,
    },
    chrome: {
      bubble: {
        bg: "rgba(255,255,255,0.94)",
        radius: 14,
        border: "rgba(34,33,29,0.10)",
        shadow: "0 4px 14px rgba(34,33,29,0.06)",
      },
      input: {
        bg: "rgba(255,255,255,0.96)",
        radius: 18,
        border: "rgba(34,33,29,0.12)",
      },
      window: { radius: 22, titlebar: "rgba(250,247,240,0.88)" },
      font: { ui: "Inter, system-ui, sans-serif", mono: "JetBrains Mono, monospace" },
    },
    art: [],
    ansi: {
      black: "#22211d",
      red: "#d86b56",
      green: "#5e8b5a",
      yellow: "#c9973e",
      blue: "#4d7c8a",
      magenta: "#b86b77",
      cyan: "#6d9886",
      white: "#faf7f0",
    },
    ascii_banner: [
      "   \\|/        PAPER GARDEN",
      "  --*--       warm botanical leaves",
    ],
  },
  {
    name: "Emerald Pinboard",
    slug: "emerald-pinboard",
    mode: "light",
    animation: "emerald-pinboard",
    scope: "ai_space",
    palette: {
      bg0: "#f7f3e8",
      bg1: "#e5decb",
      surface: "#ffffff",
      text: "#18241d",
      muted: "#58685e",
      accent: "#0f6848",
      link: "#3c88c2",
      add: "#0f6848",
      remove: "#e2673a",
    },
    background: {
      type: "linear-gradient",
      angle: 145,
      stops: [
        ["#f7f3e8", 0],
        ["#efe9d9", 65],
        ["#e5decb", 100],
      ],
      grain: 0.03,
    },
    chrome: {
      bubble: {
        bg: "rgba(255,255,255,0.96)",
        radius: 14,
        border: "rgba(15,104,72,0.18)",
        shadow: "0 6px 16px rgba(15,104,72,0.08)",
      },
      input: {
        bg: "rgba(255,255,255,0.98)",
        radius: 18,
        border: "rgba(15,104,72,0.20)",
      },
      window: { radius: 22, titlebar: "rgba(245,241,230,0.9)" },
      font: { ui: "Inter, system-ui, sans-serif", mono: "JetBrains Mono, monospace" },
    },
    art: [],
    ansi: {
      black: "#18241d",
      red: "#e2673a",
      green: "#0f6848",
      yellow: "#e5b93d",
      blue: "#3c88c2",
      magenta: "#d283b8",
      cyan: "#2c997c",
      white: "#ffffff",
    },
    ascii_banner: [
      "  [note]      EMERALD PINBOARD",
      "  +----+      grid paper & studio notes",
    ],
  },
  {
    name: "Midnight Koi",
    slug: "midnight-koi",
    mode: "dark",
    animation: "midnight-koi",
    scope: "ai_space",
    palette: {
      bg0: "#0c1a1f",
      bg1: "#17343d",
      surface: "#182f37",
      text: "#eef5f4",
      muted: "#95b4b6",
      accent: "#e5834a",
      link: "#66c2bc",
      add: "#5ea882",
      remove: "#df5f4b",
    },
    background: {
      type: "linear-gradient",
      angle: 140,
      stops: [
        ["#0c1a1f", 0],
        ["#12272f", 55],
        ["#17343d", 100],
      ],
      grain: 0.04,
    },
    chrome: {
      bubble: {
        bg: "rgba(24,47,55,0.92)",
        radius: 14,
        border: "rgba(238,245,244,0.12)",
        shadow: "0 10px 24px rgba(0,0,0,0.32)",
      },
      input: {
        bg: "rgba(20,40,47,0.94)",
        radius: 18,
        border: "rgba(238,245,244,0.14)",
      },
      window: { radius: 22, titlebar: "rgba(12,26,31,0.88)" },
      font: { ui: "Inter, system-ui, sans-serif", mono: "JetBrains Mono, monospace" },
    },
    art: [],
    ansi: {
      black: "#0c1a1f",
      red: "#e5834a",
      green: "#5ea882",
      yellow: "#e5b85c",
      blue: "#5ea5be",
      magenta: "#c67ea2",
      cyan: "#66c2bc",
      white: "#eef5f4",
    },
    ascii_banner: [
      "  s t s : ;   MIDNIGHT KOI",
      " *  s $ $ t   lantern-lit night pond",
    ],
  },
  {
    name: "Tokyo Rain",
    slug: "tokyo-rain",
    mode: "dark",
    animation: "tokyo-rain",
    scope: "ai_space",
    palette: {
      bg0: "#0f131b",
      bg1: "#1b2331",
      surface: "#1c2330",
      text: "#eef1f6",
      muted: "#959eb0",
      accent: "#e39b56",
      link: "#6fa4d8",
      add: "#6db58e",
      remove: "#df6f68",
    },
    background: {
      type: "linear-gradient",
      angle: 165,
      stops: [
        ["#0f131b", 0],
        ["#151b26", 55],
        ["#1b2331", 100],
      ],
      grain: 0.04,
    },
    chrome: {
      bubble: {
        bg: "rgba(28,35,48,0.92)",
        radius: 14,
        border: "rgba(238,241,246,0.11)",
        shadow: "0 10px 24px rgba(0,0,0,0.34)",
      },
      input: {
        bg: "rgba(23,29,40,0.94)",
        radius: 18,
        border: "rgba(238,241,246,0.13)",
      },
      window: { radius: 22, titlebar: "rgba(15,19,27,0.9)" },
      font: { ui: "Inter, system-ui, sans-serif", mono: "JetBrains Mono, monospace" },
    },
    art: [],
    ansi: {
      black: "#0f131b",
      red: "#df6f68",
      green: "#6db58e",
      yellow: "#e39b56",
      blue: "#6fa4d8",
      magenta: "#b882c8",
      cyan: "#6ec0c4",
      white: "#eef1f6",
    },
    ascii_banner: [
      "  |  :  |  .  TOKYO RAIN",
      "  .  |  :  |  warm lantern rain",
    ],
  },
];

export function resolveThemeList(sources?: {
  projectThemes?: ThemeJson[];
  userThemes?: ThemeJson[];
  builtinThemes?: ThemeJson[];
}): ResolvedStudioTheme[] {
  const bySlug = new Map<string, ResolvedStudioTheme>();
  const builtins = sources?.builtinThemes ?? BUILTIN_STUDIO_THEMES;
  const users = sources?.userThemes ?? loadStoredThemes("user");
  const projects = sources?.projectThemes ?? loadStoredThemes("project");

  for (const t of builtins) bySlug.set(t.slug, { theme: t, source: "builtin" });
  for (const t of users) bySlug.set(t.slug, { theme: t, source: "user" });
  for (const t of projects) bySlug.set(t.slug, { theme: t, source: "project" });

  return Array.from(bySlug.values());
}

export function findThemeBySlug(
  slug: string,
  sources?: { projectThemes?: ThemeJson[]; userThemes?: ThemeJson[]; builtinThemes?: ThemeJson[] },
): ResolvedStudioTheme | null {
  const normalized = slug.trim().toLowerCase();
  return resolveThemeList(sources).find((item) => item.theme.slug === normalized) ?? null;
}

export function checkModeCompatibility(theme: ThemeJson, windowMode: "light" | "dark"): {
  matches: boolean;
  message?: string;
} {
  if (theme.mode === windowMode) return { matches: true };
  return {
    matches: false,
    message: `Made for ${theme.mode} windows.`,
  };
}

const STORAGE_PROJECT_KEY = "noska_studio_themes_project";
const STORAGE_USER_KEY = "noska_studio_themes_user";
const STORAGE_ACTIVE_SLUG_KEY = "noska_studio_theme_active";

export function loadStoredThemes(scope: "project" | "user"): ThemeJson[] {
  try {
    if (typeof localStorage === "undefined") return [];
    const raw = localStorage.getItem(scope === "project" ? STORAGE_PROJECT_KEY : STORAGE_USER_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    const valid: ThemeJson[] = [];
    for (const item of arr) {
      const check = parseAndValidateTheme(item);
      if (check.ok) valid.push(check.theme);
    }
    return valid;
  } catch {
    return [];
  }
}

export function saveStoredTheme(theme: ThemeJson, scope: "project" | "user" = "project"): void {
  try {
    if (typeof localStorage === "undefined") return;
    const key = scope === "project" ? STORAGE_PROJECT_KEY : STORAGE_USER_KEY;
    const current = loadStoredThemes(scope).filter((t) => t.slug !== theme.slug);
    current.push(theme);
    localStorage.setItem(key, JSON.stringify(current));
  } catch {
    // ignore storage quota errors
  }
}

export function removeStoredTheme(slug: string, scope: "project" | "user" = "project"): boolean {
  try {
    if (typeof localStorage === "undefined") return false;
    const key = scope === "project" ? STORAGE_PROJECT_KEY : STORAGE_USER_KEY;
    const current = loadStoredThemes(scope);
    const next = current.filter((t) => t.slug !== slug);
    if (next.length === current.length) return false;
    localStorage.setItem(key, JSON.stringify(next));
    return true;
  } catch {
    return false;
  }
}

export function saveActiveStudioSlug(slug: string | null): void {
  try {
    if (typeof localStorage === "undefined") return;
    if (!slug) {
      localStorage.removeItem(STORAGE_ACTIVE_SLUG_KEY);
    } else {
      localStorage.setItem(STORAGE_ACTIVE_SLUG_KEY, slug);
    }
  } catch {
    // ignore
  }
}

export function loadActiveStudioSlug(): string | null {
  try {
    if (typeof localStorage === "undefined") return null;
    return localStorage.getItem(STORAGE_ACTIVE_SLUG_KEY);
  } catch {
    return null;
  }
}

export type CustomThemeCommand =
  | { action: "list" }
  | { action: "reset" }
  | { action: "preview"; slug: string }
  | { action: "remove"; slug: string; confirmed: boolean }
  | { action: "new"; brief: string }
  | { action: "apply"; slug: string };

export function parseCustomThemeCommand(input: string): CustomThemeCommand | null {
  const trimmed = input.trim();
  if (!/^\/custom-theme(?:\s|$)/i.test(trimmed)) return null;

  const rest = trimmed.replace(/^\/custom-theme\s*/i, "").trim();
  if (!rest || /^list$/i.test(rest)) return { action: "list" };
  if (/^reset$/i.test(rest)) return { action: "reset" };

  const previewMatch = rest.match(/^preview\s+([a-z0-9-]+)$/i);
  if (previewMatch) return { action: "preview", slug: previewMatch[1].toLowerCase() };

  const removeMatch = rest.match(/^remove\s+([a-z0-9-]+)(?:\s+(--confirm|confirm))?$/i);
  if (removeMatch) {
    return {
      action: "remove",
      slug: removeMatch[1].toLowerCase(),
      confirmed: Boolean(removeMatch[2]),
    };
  }

  const newQuotedMatch = rest.match(/^new\s+["'](.+)["']$/i);
  if (newQuotedMatch) return { action: "new", brief: newQuotedMatch[1].trim() };

  const newPlainMatch = rest.match(/^new\s+(.+)$/i);
  if (newPlainMatch) return { action: "new", brief: newPlainMatch[1].trim() };

  const slugMatch = rest.match(/^([a-z0-9-]+)$/i);
  if (slugMatch) return { action: "apply", slug: slugMatch[1].toLowerCase() };

  return { action: "new", brief: rest };
}

function buildProceduralHalftoneSvg(color1: string, color2: string): string {
  const circles: string[] = [];
  for (let y = 20; y <= 260; y += 20) {
    for (let x = 20; x <= 260; x += 20) {
      const dist = Math.hypot(x - 160, y - 160) / 180;
      if (dist > 1) continue;
      const r = Math.max(1.2, (1 - dist) * 6.8).toFixed(1);
      const fill = dist < 0.6 ? color1 : color2;
      const op = Math.max(0.2, 0.85 - dist * 0.5).toFixed(2);
      circles.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" fill-opacity="${op}" />`);
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 280" width="280" height="280">${circles.join("")}</svg>`;
}

function buildProceduralAsciiSvg(color1: string, color2: string, briefLower: string): string {
  const isGta = briefLower.includes("gta") || briefLower.includes("vice") || briefLower.includes("miami");
  const lines = isGta
    ? [
        "   _____ _______  _     __   ",
        "  / ____|__   __|/ \\   / /_  ",
        " | |  __   | |  / _ \\ | '_ \\ ",
        " | | |_ |  | | / ___ \\| (_) |",
        "  \\_____|  |_|/_/   \\_\\___/  ",
        "  ~ VICE SUNSET // ASCII ~   ",
      ]
    : [
        "  +-----------------------+  ",
        "  |  [:: NOSKA ASCII ::]  |  ",
        "  |   *  .  +  *  .  +    |  ",
        "  |  ==================   |  ",
        "  +-----------------------+  ",
      ];
  const texts = lines
    .map(
      (line, i) =>
        `<text x="12" y="${36 + i * 24}" font-family="ui-monospace, monospace" font-size="13" fill="${
          i % 2 === 0 ? color1 : color2
        }" fill-opacity="0.88">${line.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</text>`,
    )
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200" width="320" height="200">${texts}</svg>`;
}

function buildProceduralSakuraSvg(accent: string, soft: string): string {
  const petals = [
    [60, 50, -20, 1],
    [125, 35, 18, 0.85],
    [195, 70, -35, 1.1],
    [245, 45, 25, 0.9],
    [95, 120, 12, 0.8],
    [175, 145, -15, 1],
    [235, 130, 32, 0.85],
    [140, 210, -28, 0.95],
    [220, 220, 15, 1.05],
  ]
    .map(
      ([x, y, rot, s]) =>
        `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})">` +
        `<path d="M0,-14 C8,-12 12,-4 6,6 C2,11 -2,11 -6,6 C-12,-4 -8,-12 0,-14 Z" fill="${accent}" fill-opacity="0.78"/>` +
        `<circle cx="0" cy="-2" r="2.2" fill="${soft}" fill-opacity="0.9"/>` +
        `</g>`,
    )
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 280" width="280" height="280">${petals}</svg>`;
}

export function buildStudioThemeFromBrief(brief: string, preferredMode: "light" | "dark" = "light"): ThemeJson {
  const lower = brief.toLowerCase();
  const strippedBrief = lower
    .replace(/\b(please|can you|could you|create|ceate|creat|make|generate|design|build|craft|apply|set|give me|new|a|an|the|theme|style|for|ai space|noska|workspace|and|here|this|now|it|only|in)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  const slugSource = strippedBrief || lower;
  const slugBase = slugSource
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 28) || "custom-studio";

  const isDark =
    lower.includes("dark") ||
    lower.includes("drak") ||
    lower.includes("night") ||
    lower.includes("space") ||
    lower.includes("midnight") ||
    lower.includes("neon") ||
    lower.includes("gta") ||
    lower.includes("cyber") ||
    (preferredMode === "dark" && !lower.includes("light") && !lower.includes("paper") && !lower.includes("sakura"));

  const isSakura = lower.includes("sakura") || lower.includes("cherry") || lower.includes("blossom");
  const isAscii = lower.includes("ascii") || lower.includes("gta") || lower.includes("terminal") || lower.includes("retro");
  const isOcean = lower.includes("ocean") || lower.includes("lagoon") || lower.includes("sea") || lower.includes("koi");
  const isGarden = lower.includes("garden") || lower.includes("matcha") || lower.includes("forest") || lower.includes("paper");
  const isSunset = lower.includes("sunset") || lower.includes("dawn") || lower.includes("coral") || lower.includes("terracotta") || lower.includes("gta");

  const palette: ThemePalette = isDark
    ? {
        bg0: "#0d1321",
        bg1: "#1d2d44",
        surface: "#152033",
        text: "#edf2f4",
        muted: "#9db2c9",
        accent: isSunset ? "#f4845f" : isGarden ? "#52b788" : "#38bdf8",
        link: "#7dd3fc",
        add: "#4ade80",
        remove: "#f87171",
      }
    : isSakura
    ? {
        bg0: "#fff3f6",
        bg1: "#f7cad8",
        surface: "#ffffff",
        text: "#2b141e",
        muted: "#704958",
        accent: "#d94f7a",
        link: "#a8325a",
        add: "#1e7e45",
        remove: "#c93b33",
      }
    : isOcean
    ? {
        bg0: "#d6f2f6",
        bg1: "#82cad6",
        surface: "#ffffff",
        text: "#102a33",
        muted: "#426670",
        accent: "#e8743b",
        link: "#165e76",
        add: "#1e7e45",
        remove: "#c93b33",
      }
    : isGarden
    ? {
        bg0: "#f4f1e6",
        bg1: "#dfe6d5",
        surface: "#ffffff",
        text: "#1d261b",
        muted: "#546350",
        accent: "#4d8b55",
        link: "#2d6a4f",
        add: "#1e7e45",
        remove: "#c93b33",
      }
    : {
        bg0: "#fbf5eb",
        bg1: "#f0dfcb",
        surface: "#ffffff",
        text: "#1f1a17",
        muted: "#635950",
        accent: "#d9623b",
        link: "#9a3e22",
        add: "#1e7e45",
        remove: "#c93b33",
      };

  const title = slugBase
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");

  return {
    name: title,
    slug: slugBase,
    mode: isDark ? "dark" : "light",
    palette,
    background: {
      type: "linear-gradient",
      angle: 160,
      stops: [
        ["bg0", 0],
        ["bg1", 100],
      ],
      grain: 0.03,
    },
    chrome: {
      bubble: {
        bg: "surface",
        radius: 14,
        border: isDark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.09)",
        shadow: isDark ? "0 2px 8px rgba(0,0,0,0.35)" : "0 1px 3px rgba(0,0,0,0.08)",
      },
      input: {
        bg: "surface",
        radius: 14,
        border: isDark ? "rgba(255,255,255,0.16)" : "rgba(0,0,0,0.13)",
      },
      window: {
        radius: 18,
        titlebar: "translucent",
      },
      font: {
        ui: "system-ui",
        mono: "ui-monospace",
      },
    },
    art: [
      {
        id: isSakura ? "sakura-petals" : isAscii ? "margin-ascii" : "margin-halftone",
        file: isSakura ? "art/sakura-petals.svg" : isAscii ? "art/margin-ascii.svg" : "art/margin-halftone.svg",
        anchor: "bottom-right",
        size: isAscii ? "32%" : "30%",
        opacity: 0.88,
        fade: 22,
        svg: isSakura
          ? buildProceduralSakuraSvg(palette.accent, palette.bg0)
          : isAscii
          ? buildProceduralAsciiSvg(palette.accent, palette.link, lower)
          : buildProceduralHalftoneSvg(palette.accent, palette.link),
      },
    ],
    ansi: {
      black: isDark ? "#0d1321" : palette.text,
      red: palette.remove,
      green: palette.add,
      yellow: "#e0a526",
      blue: palette.link,
      magenta: palette.accent,
      cyan: "#3aa6a6",
      white: isDark ? palette.text : "#ffffff",
    },
    ascii_banner: [`  *:: ${title.toUpperCase()} ::*`, `  ${brief.slice(0, 48)}`],
    scope: "ai_space",
  };
}

export async function generateStudioThemeWithAI(
  brief: string,
  preferredMode: "light" | "dark",
  callModel: (system: string, userPrompt: string) => Promise<string>,
): Promise<{ theme: ThemeJson; usedFallback: boolean }> {
  const system = `You are a visual theme designer for Noska AI Space.
Return ONLY a raw JSON object (no markdown fences) matching this exact ThemeJson structure:
{
  "name": "Short 2-3 Word Theme Name",
  "slug": "kebab-case-slug",
  "mode": "light" or "dark",
  "palette": {
    "bg0": "#rrggbb", "bg1": "#rrggbb", "surface": "#rrggbb",
    "text": "#rrggbb", "muted": "#rrggbb", "accent": "#rrggbb",
    "link": "#rrggbb", "add": "#1e7e45", "remove": "#c93b33"
  },
  "background": { "type": "linear-gradient", "angle": 160, "stops": [["bg0", 0], ["bg1", 100]], "grain": 0.03 },
  "chrome": {
    "bubble": { "bg": "surface", "radius": 14, "border": "rgba(0,0,0,0.09)", "shadow": "0 1px 3px rgba(0,0,0,0.08)" },
    "input": { "bg": "surface", "radius": 14, "border": "rgba(0,0,0,0.14)" },
    "window": { "radius": 18, "titlebar": "translucent" },
    "font": { "ui": "system-ui", "mono": "ui-monospace" }
  },
  "art": [
    {
      "id": "margin-art-1",
      "file": "art/margin-art-1.svg",
      "anchor": "bottom-right",
      "size": "28%",
      "opacity": 0.9,
      "fade": 20,
      "svg": "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 280 280' width='280' height='280'>...rich vector shapes matching the theme...</svg>"
    }
  ],
  "ansi": { "black": "#111111", "red": "#c93b33", "green": "#1e7e45", "yellow": "#e0a526", "blue": "#165e76", "magenta": "#c9548a", "cyan": "#3aa6a6", "white": "#ffffff" },
  "ascii_banner": ["  THEME NAME  "]
}
Rules:
- Ensure text on bg0, bg1, and surface has >= 4.5:1 WCAG contrast.
- For light mode, bg0 must be light (luminance > 0.35). For dark mode, bg0 must be dark (luminance <= 0.35).
- Art SVG must be clean vector/SVG (NO <script>, NO onclick/onload, NO javascript:). Make the SVG genuinely depict the requested theme (e.g. sakura petals/branches, neon city, ocean waves, etc.).`;

  try {
    const raw = await callModel(system, `Design a ${preferredMode} theme for: ${brief}`);
    const cleaned = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
    const jsonStart = cleaned.indexOf("{");
    const jsonEnd = cleaned.lastIndexOf("}");
    if (jsonStart >= 0 && jsonEnd > jsonStart) {
      const parsed = JSON.parse(cleaned.slice(jsonStart, jsonEnd + 1));
      const check = parseAndValidateTheme(parsed);
      if (check.ok) {
        return { theme: check.theme, usedFallback: false };
      }
    }
  } catch {
    // fallback below
  }

  return { theme: buildStudioThemeFromBrief(brief, preferredMode), usedFallback: true };
}
