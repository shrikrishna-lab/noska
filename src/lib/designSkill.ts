import designSkillRaw from "../../.noska/skills/design-skill/SKILL.md?raw";
import defaultSettingsJson from "../../.noska/settings.json";

export interface DesignDials {
  variance: number;
  motion: number;
  density: number;
}

export interface DesignSettings {
  enabled: boolean;
  dials: DesignDials;
}

export const DESIGN_SUBCOMMANDS = [
  { name: "new", description: "Design and build a new UI from scratch (Discover -> Deliver)" },
  { name: "audit", description: "Read-only UI audit (P0/P1/P2 findings with file:line)" },
  { name: "critique", description: "Read-only UX & visual critique (hierarchy, clarity, cuts)" },
  { name: "polish", description: "Final-pass fixes: alignment, spacing, states, contrast" },
  { name: "normalize", description: "Align UI to existing design tokens; remove one-offs" },
  { name: "distill", description: "Simplify and remove unnecessary visual noise" },
  { name: "bolder", description: "Increase visual intensity (+2 dials) within usability" },
  { name: "quieter", description: "Lower visual intensity (-2 dials) for calmer UI" },
  { name: "colorize", description: "Refine color using semantic roles and contrast" },
  { name: "typeset", description: "Fix typography pairing, scale, measure, and rhythm" },
  { name: "layout", description: "Rework structure, spacing, and grid" },
  { name: "animate", description: "Add purposeful motion within the motion dial" },
  { name: "delight", description: "Add 1-2 memorable moments (empty/success states)" },
  { name: "adapt", description: "Adapt layout for mobile, tablet, TUI, or print" },
  { name: "harden", description: "Handle loading, error, empty, i18n, and overflow states" },
  { name: "a11y", description: "Accessibility audit and fixes to WCAG 2.2 AA" },
  { name: "extract", description: "Extract repeated patterns into tokens/components" },
  { name: "theme", description: "Hand off visual palette + art to theme-studio" },
  { name: "system", description: "Generate DESIGN.md and W3C tokens.json" },
] as const;

export type DesignSubcommand = (typeof DESIGN_SUBCOMMANDS)[number]["name"];

const SUBCOMMAND_SET = new Set<string>(DESIGN_SUBCOMMANDS.map((c) => c.name));
const STORAGE_KEY = "noska_design_skill_settings";

export const DEFAULT_DESIGN_SETTINGS: DesignSettings = {
  enabled: (defaultSettingsJson as { design?: { enabled?: boolean } })?.design?.enabled ?? true,
  dials: {
    variance: (defaultSettingsJson as { design?: { dials?: Partial<DesignDials> } })?.design?.dials?.variance ?? 6,
    motion: (defaultSettingsJson as { design?: { dials?: Partial<DesignDials> } })?.design?.dials?.motion ?? 4,
    density: (defaultSettingsJson as { design?: { dials?: Partial<DesignDials> } })?.design?.dials?.density ?? 4,
  },
};

function clampDial(n: number): number {
  return Math.max(1, Math.min(10, Math.round(n)));
}

export function loadDesignSettings(): DesignSettings {
  try {
    if (typeof localStorage === "undefined") return structuredClone(DEFAULT_DESIGN_SETTINGS);
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_DESIGN_SETTINGS);
    const parsed = JSON.parse(raw) as Partial<DesignSettings>;
    return {
      enabled: typeof parsed.enabled === "boolean" ? parsed.enabled : DEFAULT_DESIGN_SETTINGS.enabled,
      dials: {
        variance: clampDial(parsed.dials?.variance ?? DEFAULT_DESIGN_SETTINGS.dials.variance),
        motion: clampDial(parsed.dials?.motion ?? DEFAULT_DESIGN_SETTINGS.dials.motion),
        density: clampDial(parsed.dials?.density ?? DEFAULT_DESIGN_SETTINGS.dials.density),
      },
    };
  } catch {
    return structuredClone(DEFAULT_DESIGN_SETTINGS);
  }
}

export function saveDesignSettings(next: DesignSettings): void {
  try {
    if (typeof localStorage === "undefined") return;
    const normalized: DesignSettings = {
      enabled: next.enabled,
      dials: {
        variance: clampDial(next.dials.variance),
        motion: clampDial(next.dials.motion),
        density: clampDial(next.dials.density),
      },
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // ignore storage errors
  }
}

export function getDesignSkillFrontmatterSummary(): string {
  const fmMatch = designSkillRaw.match(/^---\s*\r?\n([\s\S]*?)\r?\n---/);
  if (!fmMatch) {
    return "name: design-skill\ndescription: Design and build distinctive, accessible interfaces.";
  }
  return fmMatch[1].trim();
}

export function getDesignSkillFullBody(): string {
  return designSkillRaw;
}

export interface ParsedDesignCommand {
  subcommand: DesignSubcommand;
  brief: string;
  dials: DesignDials;
  readOnly: boolean;
  handoffTheme: boolean;
}

export function parseDialOverrides(text: string, base: DesignDials): { dials: DesignDials; cleaned: string } {
  let variance = base.variance;
  let motion = base.motion;
  let density = base.density;

  const cleaned = text
    .replace(/\bvariance\s*=\s*(\d+)\b/gi, (_, v) => {
      variance = clampDial(Number(v));
      return "";
    })
    .replace(/\bmotion\s*=\s*(\d+)\b/gi, (_, v) => {
      motion = clampDial(Number(v));
      return "";
    })
    .replace(/\bdensity\s*=\s*(\d+)\b/gi, (_, v) => {
      density = clampDial(Number(v));
      return "";
    })
    .replace(/\s+/g, " ")
    .trim();

  return {
    dials: { variance, motion, density },
    cleaned,
  };
}

export function parseDesignCommand(input: string, baseDials?: DesignDials): ParsedDesignCommand | null {
  const trimmed = input.trim();
  if (!/^\/design(?:\s|$)/i.test(trimmed)) return null;

  const defaults = baseDials ?? loadDesignSettings().dials;
  const rest = trimmed.replace(/^\/design\s*/i, "").trim();
  const { dials, cleaned } = parseDialOverrides(rest, defaults);

  const firstWordMatch = cleaned.match(/^([a-z0-9-]+)(?:\s+([\s\S]*))?$/i);
  let subcommand: DesignSubcommand = "polish";
  let brief = cleaned;

  if (firstWordMatch && SUBCOMMAND_SET.has(firstWordMatch[1].toLowerCase())) {
    subcommand = firstWordMatch[1].toLowerCase() as DesignSubcommand;
    brief = (firstWordMatch[2] ?? "").trim();
  } else if (cleaned) {
    subcommand = "new";
    brief = cleaned;
  }

  brief = brief.replace(/^["']|["']$/g, "").trim();

  let effectiveDials = { ...dials };
  if (subcommand === "bolder") {
    effectiveDials = {
      variance: clampDial(dials.variance + 2),
      motion: clampDial(dials.motion + 2),
      density: dials.density,
    };
  } else if (subcommand === "quieter") {
    effectiveDials = {
      variance: clampDial(dials.variance - 2),
      motion: clampDial(dials.motion - 2),
      density: dials.density,
    };
  }

  return {
    subcommand,
    brief,
    dials: effectiveDials,
    readOnly: subcommand === "audit" || subcommand === "critique",
    handoffTheme: subcommand === "theme",
  };
}

const UI_FILE_EXT_RE = /\.(tsx|jsx|vue|svelte|html|css|scss|sass|swift)$/i;
const UI_PHRASE_RE =
  /\b(design|redesign|restyle|style|polish|critique|audit|make it look better|premium|modern|less generic|landing page|dashboard|ui|ux|component|layout|typography|color palette|contrast|wireframe|design system|tokens\.json|design\.md)\b/i;
const VISUAL_CHANGE_RE =
  /\b(visual|layout|style|look|feel|theme|spacing|font|color|card|hero|button|modal|sidebar|header|responsive|animation|motion)\b/i;
const PURE_BACKEND_RE =
  /\b(sql|migration|postgres|rls|database|schema|endpoint|api route|webhook|cron|auth token|jwt|oauth|unit test|jest|vitest|cargo|tauri rust|backend)\b/i;

export function shouldTriggerDesignSkill(input: string, targetFiles: string[] = []): boolean {
  if (/^\/design(?:\s|$)/i.test(input.trim())) return true;
  const hasUiFile = targetFiles.some((f) => UI_FILE_EXT_RE.test(f));
  if (hasUiFile && VISUAL_CHANGE_RE.test(input)) return true;
  if (UI_PHRASE_RE.test(input)) {
    // Avoid false-positive on pure backend queries unless explicitly UI-focused
    if (PURE_BACKEND_RE.test(input) && !/\b(ui|page|dashboard|component|design|redesign|layout|style)\b/i.test(input)) {
      return false;
    }
    return true;
  }
  return false;
}

export function buildDesignSkillSystemSection(options: {
  input: string;
  targetFiles?: string[];
  settings?: DesignSettings;
}): { triggered: boolean; command: ParsedDesignCommand | null; promptSection: string } {
  const settings = options.settings ?? loadDesignSettings();
  const command = parseDesignCommand(options.input, settings.dials);
  const triggered = settings.enabled && shouldTriggerDesignSkill(options.input, options.targetFiles);

  if (!triggered) {
    return { triggered: false, command: null, promptSection: "" };
  }

  const activeDials = command?.dials ?? settings.dials;
  const directives: string[] = [
    `## Active Skill: design-skill`,
    `Dials: DESIGN_VARIANCE=${activeDials.variance}, MOTION_INTENSITY=${activeDials.motion}, VISUAL_DENSITY=${activeDials.density}.`,
    `Workflow: Discover (read existing tokens/components/DESIGN.md first) -> Direction (3-line Design Thesis + named aesthetic) -> Tokens (DESIGN.md + tokens.json) -> Structure -> Build -> Critique (10-row rubric >= 4/5 + anti-slop scan) -> Deliver (<= 12 lines).`,
  ];

  if (command) {
    directives.push(`Subcommand: /design ${command.subcommand}${command.brief ? ` ("${command.brief}")` : ""}.`);
    if (command.readOnly) {
      directives.push(
        `READ-ONLY MODE (${command.subcommand}): Do NOT modify, create, or overwrite any files. Output findings/critique only.`,
      );
    }
  }

  directives.push(getDesignSkillFullBody());

  return {
    triggered: true,
    command,
    promptSection: directives.join("\n\n"),
  };
}
