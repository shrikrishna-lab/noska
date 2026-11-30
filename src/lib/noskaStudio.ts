import protocolText from "../../.noska/studio/protocol.md?raw";
import defaultStudioJson from "../../.noska/studio.json";
import { scheduleStudioDbSync } from "./studioDbSync";

const rawSkillModules = import.meta.glob("../../.noska/studio/skills/*/SKILL.md", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

const rawSkillContextFiles = import.meta.glob("../../.noska/studio/skills/*/*.md", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

export function loadSkillContextResources(skillName: string): Record<string, string> {
  const resources: Record<string, string> = {};
  const needle = `/skills/${skillName}/`;
  for (const [filePath, raw] of Object.entries(rawSkillContextFiles)) {
    const normalized = filePath.replace(/\\/g, "/");
    if (!normalized.includes(needle)) continue;
    const base = normalized.split("/").pop() || "";
    if (base.toUpperCase() === "SKILL.MD") continue;
    resources[base] = String(raw || "").trim();
  }
  return resources;
}

export interface SkillMeta {
  name: string;
  studio: string;
  description: string;
  inputs: string[];
  outputs: string[];
  dependencies: string[];
  triggers?: string[];
  tags?: string[];
  tools?: string[];
  stub: boolean;
  custom?: boolean;
  frontmatterRaw: string;
  body: string;
}

export interface StudioCatalogEntry {
  id: string;
  skills: SkillMeta[];
  fullCount: number;
  stubCount: number;
}

export interface StudioRegistry {
  skills: Map<string, SkillMeta>;
  studios: Map<string, StudioCatalogEntry>;
}

export interface StudioSettings {
  default: string; // "auto" | studio-id
  maxSecondary: number;
  maxSkills: number;
  confirmBeforeRun: boolean;
}

export const DEFAULT_STUDIO_SETTINGS: StudioSettings = {
  default: (defaultStudioJson as Partial<StudioSettings>)?.default ?? "auto",
  maxSecondary: (defaultStudioJson as Partial<StudioSettings>)?.maxSecondary ?? 2,
  maxSkills: (defaultStudioJson as Partial<StudioSettings>)?.maxSkills ?? 4,
  confirmBeforeRun: (defaultStudioJson as Partial<StudioSettings>)?.confirmBeforeRun ?? false,
};

const STUDIO_SETTINGS_KEY = "noska_studio_settings";

export function loadStudioSettings(): StudioSettings {
  try {
    if (typeof localStorage === "undefined") return { ...DEFAULT_STUDIO_SETTINGS };
    const raw = localStorage.getItem(STUDIO_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_STUDIO_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<StudioSettings>;
    return {
      default: typeof parsed.default === "string" && parsed.default ? parsed.default : DEFAULT_STUDIO_SETTINGS.default,
      maxSecondary: typeof parsed.maxSecondary === "number" ? Math.max(0, Math.min(2, parsed.maxSecondary)) : DEFAULT_STUDIO_SETTINGS.maxSecondary,
      maxSkills: typeof parsed.maxSkills === "number" ? Math.max(1, Math.min(8, parsed.maxSkills)) : DEFAULT_STUDIO_SETTINGS.maxSkills,
      confirmBeforeRun: typeof parsed.confirmBeforeRun === "boolean" ? parsed.confirmBeforeRun : DEFAULT_STUDIO_SETTINGS.confirmBeforeRun,
    };
  } catch {
    return { ...DEFAULT_STUDIO_SETTINGS };
  }
}

export function saveStudioSettings(next: StudioSettings): void {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(STUDIO_SETTINGS_KEY, JSON.stringify(next));
    scheduleStudioDbSync();
  } catch {
    // ignore storage errors
  }
}

function parseStringArrayField(val: string | string[] | undefined): string[] {
  if (!val) return [];
  if (Array.isArray(val)) return val.map((v) => String(v).trim()).filter(Boolean);
  const trimmed = val.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith("[")) {
    try {
      const arr = JSON.parse(trimmed);
      return Array.isArray(arr) ? arr.map((v) => String(v).trim()).filter(Boolean) : [];
    } catch {
      return trimmed
        .slice(1, -1)
        .split(",")
        .map((s) => s.trim().replace(/^["']|["']$/g, ""))
        .filter(Boolean);
    }
  }
  return trimmed
    .split(",")
    .map((s) => s.trim().replace(/^["']|["']$/g, ""))
    .filter(Boolean);
}

function parseYamlFrontmatter(fm: string): { scalars: Record<string, string>; lists: Record<string, string[]> } {
  const scalars: Record<string, string> = {};
  const lists: Record<string, string[]> = {};
  const lines = fm.split(/\r?\n/);

  let activeKey: string | null = null;
  let blockScalarMode: "fold" | "literal" | null = null;
  let blockBuffer: string[] = [];

  const flushBlock = () => {
    if (activeKey && blockScalarMode) {
      scalars[activeKey] = blockBuffer.join(blockScalarMode === "literal" ? "\n" : " ").replace(/\s+/g, " ").trim();
    }
    blockScalarMode = null;
    blockBuffer = [];
  };

  for (const rawLine of lines) {
    if (blockScalarMode && (/^\s+/.test(rawLine) || rawLine.trim() === "")) {
      blockBuffer.push(rawLine.trim());
      continue;
    }
    flushBlock();

    const listMatch = rawLine.match(/^\s*-\s+(.+)$/);
    if (listMatch && activeKey) {
      lists[activeKey] = lists[activeKey] ?? [];
      lists[activeKey].push(listMatch[1].trim().replace(/^["']|["']$/g, ""));
      continue;
    }

    const idx = rawLine.indexOf(":");
    if (idx <= 0) continue;
    const key = rawLine.slice(0, idx).trim();
    const rawVal = rawLine.slice(idx + 1).trim();
    activeKey = key;

    if (rawVal === ">" || rawVal === ">-" || rawVal === "|" || rawVal === "|-") {
      blockScalarMode = rawVal.startsWith("|") ? "literal" : "fold";
      blockBuffer = [];
      continue;
    }

    scalars[key] = rawVal.replace(/^["']|["']$/g, "");
  }
  flushBlock();

  return { scalars, lists };
}

export function parseSkillFile(raw: string, fallbackStudio?: string): SkillMeta | null {
  const match = raw.match(/^---\s*\r?\n([\s\S]*?)\r?\n---\s*\r?\n?([\s\S]*)$/);
  if (!match) return null;
  const fm = match[1];
  const body = match[2].trim();
  const { scalars: fields, lists } = parseYamlFrontmatter(fm);
  const resolvedStudio = fields.studio || fields.category || fallbackStudio;
  if (!fields.name || !resolvedStudio) return null;
  const triggers = parseStringArrayField(lists.triggers ?? fields.triggers);
  const tags = parseStringArrayField(lists.tags ?? fields.tags);
  const tools = parseStringArrayField(lists.tools ?? fields.tools);
  return {
    name: fields.name,
    studio: resolvedStudio,
    description: fields.description || "",
    inputs: parseStringArrayField(lists.inputs ?? fields.inputs),
    outputs: parseStringArrayField(lists.outputs ?? fields.outputs),
    dependencies: parseStringArrayField(lists.dependencies ?? fields.dependencies),
    ...(triggers.length > 0 ? { triggers } : {}),
    ...(tags.length > 0 ? { tags } : {}),
    ...(tools.length > 0 ? { tools } : {}),
    stub: fields.stub === "true",
    frontmatterRaw: fm.trim(),
    body,
  };
}

const CUSTOM_SKILLS_KEY = "noska_studio_custom_skills";
const CUSTOM_CATEGORIES_KEY = "noska_studio_custom_categories";
const CATEGORY_ORDER_KEY = "noska_studio_category_order";
const SKILL_ORDER_KEY = "noska_studio_skill_order";
const SKILL_MOVES_KEY = "noska_studio_skill_moves";
const CATEGORY_RENAMES_KEY = "noska_studio_category_renames";
const HIDDEN_CATEGORIES_KEY = "noska_studio_hidden_categories";

let registryVersion = 0;
const registryListeners = new Set<() => void>();

export function getStudioRegistryVersion(): number {
  return registryVersion;
}

export function subscribeStudioRegistry(listener: () => void): () => void {
  registryListeners.add(listener);
  return () => {
    registryListeners.delete(listener);
  };
}

function readJsonStorage<T>(key: string, fallback: T): T {
  try {
    if (typeof localStorage === "undefined") return fallback;
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJsonStorage(key: string, value: unknown): void {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(key, JSON.stringify(value));
    scheduleStudioDbSync();
  } catch {
    // ignore
  }
}

export function invalidateStudioRegistryCache(): void {
  cachedRegistry = null;
  registryVersion += 1;
  registryListeners.forEach((fn) => fn());
}

export interface CustomSkillInput {
  name: string;
  studio: string;
  description: string;
  body: string;
  dependencies?: string[];
  triggers?: string[];
  tags?: string[];
  tools?: string[];
}

function normalizeSlug(raw: string, fallback = "custom"): string {
  return raw.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "") || fallback;
}

export function loadCustomCategories(): string[] {
  try {
    if (typeof localStorage === "undefined") return [];
    const raw = localStorage.getItem(CUSTOM_CATEGORIES_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return Array.from(new Set(arr.map((c) => normalizeSlug(String(c || ""))).filter(Boolean)));
  } catch {
    return [];
  }
}

export function addCustomCategory(name: string): string {
  const normalized = normalizeSlug(name, "custom");
  const existing = loadCustomCategories();
  if (!existing.includes(normalized)) {
    writeJsonStorage(CUSTOM_CATEGORIES_KEY, [...existing, normalized]);
  }
  const hidden = readJsonStorage<string[]>(HIDDEN_CATEGORIES_KEY, []);
  if (hidden.includes(normalized)) {
    writeJsonStorage(HIDDEN_CATEGORIES_KEY, hidden.filter((h) => h !== normalized));
  }
  invalidateStudioRegistryCache();
  return normalized;
}

export function parseUploadedSkillFile(
  filename: string,
  raw: string,
  fallbackStudio: string,
): CustomSkillInput {
  const trimmed = raw.trim();
  const baseName = filename.replace(/\.(md|txt|json)$/i, "");
  const defaultStudio = normalizeSlug(fallbackStudio, "design");

  if (filename.toLowerCase().endsWith(".json") || trimmed.startsWith("{")) {
    try {
      const obj = JSON.parse(trimmed) as Record<string, unknown>;
      const manifest = (obj.manifest && typeof obj.manifest === "object"
        ? (obj.manifest as Record<string, unknown>)
        : undefined);
      const rawName = String(manifest?.id || manifest?.name || obj.id || obj.name || baseName);
      const name = normalizeSlug(rawName, "uploaded-skill");
      const rawStudio = String(obj.studio || obj.category || manifest?.category || defaultStudio);
      const studio = normalizeSlug(rawStudio === "custom" ? defaultStudio : rawStudio, defaultStudio);
      const description = String(manifest?.description || obj.description || `Uploaded skill ${name}`).trim();
      const body = String(obj.instructions || obj.body || `# ${name}\n\n${description}`).trim();
      const dependencies = Array.isArray(obj.dependencies) ? obj.dependencies.map(String) : [];
      const rawTriggers = manifest?.triggers ?? obj.triggers;
      const triggers = Array.isArray(rawTriggers) ? rawTriggers.map(String) : [];
      const rawTags = manifest?.tags ?? obj.tags;
      const tags = Array.isArray(rawTags) ? rawTags.map(String) : [];
      const rawTools = manifest?.tools ?? obj.tools;
      const tools = Array.isArray(rawTools) ? rawTools.map(String) : [];
      return {
        name,
        studio,
        description,
        body,
        dependencies,
        ...(triggers.length > 0 ? { triggers } : {}),
        ...(tags.length > 0 ? { tags } : {}),
        ...(tools.length > 0 ? { tools } : {}),
      };
    } catch {
      // fall through to markdown handling
    }
  }

  const parsed = parseSkillFile(raw, defaultStudio);
  if (parsed) {
    return {
      name: normalizeSlug(parsed.name, normalizeSlug(baseName, "uploaded-skill")),
      studio: parsed.studio === "general" ? defaultStudio : normalizeSlug(parsed.studio, defaultStudio),
      description: parsed.description,
      body: parsed.body,
      dependencies: parsed.dependencies,
      ...(parsed.triggers ? { triggers: parsed.triggers } : {}),
      ...(parsed.tags ? { tags: parsed.tags } : {}),
      ...(parsed.tools ? { tools: parsed.tools } : {}),
    };
  }

  const firstLine = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => l && !l.startsWith("#")) || `Uploaded skill from ${filename}`;
  return {
    name: normalizeSlug(baseName, "uploaded-skill"),
    studio: defaultStudio,
    description: firstLine.slice(0, 160),
    body: trimmed || `# ${baseName}`,
    dependencies: [],
  };
}

export function loadCustomSkills(): SkillMeta[] {
  try {
    if (typeof localStorage === "undefined") return [];
    const raw = localStorage.getItem(CUSTOM_SKILLS_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr
      .filter((item): item is CustomSkillInput => Boolean(item && item.name && item.studio))
      .map((item) => ({
        name: String(item.name).trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-"),
        studio: String(item.studio).trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-"),
        description: String(item.description || "Custom user skill"),
        inputs: [],
        outputs: [],
        dependencies: Array.isArray(item.dependencies) ? item.dependencies.map(String) : [],
        ...(Array.isArray(item.triggers) && item.triggers.length > 0 ? { triggers: item.triggers.map(String) } : {}),
        ...(Array.isArray(item.tags) && item.tags.length > 0 ? { tags: item.tags.map(String) } : {}),
        ...(Array.isArray(item.tools) && item.tools.length > 0 ? { tools: item.tools.map(String) } : {}),
        stub: false,
        custom: true,
        frontmatterRaw: `name: ${item.name}\nstudio: ${item.studio}\ndescription: ${item.description || ""}`,
        body: String(item.body || ""),
      }));
  } catch {
    return [];
  }
}

export function addCustomSkill(input: CustomSkillInput): SkillMeta {
  const normalizedName = input.name.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "") || "custom-skill";
  const normalizedStudio = input.studio.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "") || "coding";
  const existing = loadCustomSkills().filter((s) => s.name !== normalizedName);
  const nextItem: CustomSkillInput = {
    name: normalizedName,
    studio: normalizedStudio,
    description: input.description.trim() || `Custom skill for ${normalizedStudio}`,
    body: input.body.trim() || `# ${normalizedName}\n\n${input.description.trim()}`,
    dependencies: input.dependencies ?? [],
    ...(input.triggers && input.triggers.length > 0 ? { triggers: input.triggers } : {}),
    ...(input.tags && input.tags.length > 0 ? { tags: input.tags } : {}),
    ...(input.tools && input.tools.length > 0 ? { tools: input.tools } : {}),
  };
  writeJsonStorage(CUSTOM_SKILLS_KEY, [...existing, nextItem]);
  invalidateStudioRegistryCache();
  return {
    name: nextItem.name,
    studio: nextItem.studio,
    description: nextItem.description,
    inputs: [],
    outputs: [],
    dependencies: nextItem.dependencies ?? [],
    ...(nextItem.triggers ? { triggers: nextItem.triggers } : {}),
    ...(nextItem.tags ? { tags: nextItem.tags } : {}),
    ...(nextItem.tools ? { tools: nextItem.tools } : {}),
    stub: false,
    custom: true,
    frontmatterRaw: `name: ${nextItem.name}\nstudio: ${nextItem.studio}\ndescription: ${nextItem.description}`,
    body: nextItem.body,
  };
}

export function removeCustomSkill(name: string): void {
  const next = loadCustomSkills().filter((s) => s.name !== name);
  writeJsonStorage(CUSTOM_SKILLS_KEY, next);
  invalidateStudioRegistryCache();
}

export function loadCategoryOrder(): string[] {
  const arr = readJsonStorage<string[]>(CATEGORY_ORDER_KEY, []);
  return Array.isArray(arr) ? arr.map((s) => normalizeSlug(String(s))) : [];
}

export function moveCategoryOrder(categoryId: string, dir: -1 | 1, allIds: string[]): string[] {
  const base = loadCategoryOrder();
  const merged = [...base.filter((id) => allIds.includes(id)), ...allIds.filter((id) => !base.includes(id))];
  const idx = merged.indexOf(categoryId);
  if (idx < 0) return merged;
  const target = idx + dir;
  if (target < 0 || target >= merged.length) return merged;
  [merged[idx], merged[target]] = [merged[target], merged[idx]];
  writeJsonStorage(CATEGORY_ORDER_KEY, merged);
  invalidateStudioRegistryCache();
  return merged;
}

export function moveSkillToCategory(skillName: string, targetStudio: string): void {
  const target = normalizeSlug(targetStudio, "design");
  const custom = loadCustomSkills();
  const customIdx = custom.findIndex((s) => s.name === skillName);
  if (customIdx >= 0) {
    const updated: CustomSkillInput[] = custom.map((s) => ({
      name: s.name,
      studio: s.name === skillName ? target : s.studio,
      description: s.description,
      body: s.body,
      dependencies: s.dependencies,
      ...(s.triggers ? { triggers: s.triggers } : {}),
      ...(s.tags ? { tags: s.tags } : {}),
      ...(s.tools ? { tools: s.tools } : {}),
    }));
    writeJsonStorage(CUSTOM_SKILLS_KEY, updated);
  } else {
    const moves = readJsonStorage<Record<string, string>>(SKILL_MOVES_KEY, {});
    moves[skillName] = target;
    writeJsonStorage(SKILL_MOVES_KEY, moves);
  }
  const customCats = loadCustomCategories();
  if (!customCats.includes(target)) {
    writeJsonStorage(CUSTOM_CATEGORIES_KEY, [...customCats, target]);
  }
  invalidateStudioRegistryCache();
}

export function moveSkillOrder(studioId: string, skillName: string, dir: -1 | 1, currentSkillNames: string[]): string[] {
  const allOrders = readJsonStorage<Record<string, string[]>>(SKILL_ORDER_KEY, {});
  const base = Array.isArray(allOrders[studioId]) ? allOrders[studioId] : [];
  const merged = [
    ...base.filter((n) => currentSkillNames.includes(n)),
    ...currentSkillNames.filter((n) => !base.includes(n)),
  ];
  const idx = merged.indexOf(skillName);
  if (idx < 0) return merged;
  const target = idx + dir;
  if (target < 0 || target >= merged.length) return merged;
  [merged[idx], merged[target]] = [merged[target], merged[idx]];
  allOrders[studioId] = merged;
  writeJsonStorage(SKILL_ORDER_KEY, allOrders);
  invalidateStudioRegistryCache();
  return merged;
}

export function renameCategory(oldId: string, newName: string): string {
  const nextId = normalizeSlug(newName, oldId);
  if (!nextId || nextId === oldId) return oldId;
  const renames = readJsonStorage<Record<string, string>>(CATEGORY_RENAMES_KEY, {});
  renames[oldId] = nextId;
  writeJsonStorage(CATEGORY_RENAMES_KEY, renames);

  const customCats = loadCustomCategories().map((c) => (c === oldId ? nextId : c));
  if (!customCats.includes(nextId)) customCats.push(nextId);
  writeJsonStorage(CUSTOM_CATEGORIES_KEY, Array.from(new Set(customCats)));

  const customSkills: CustomSkillInput[] = loadCustomSkills().map((s) => ({
    name: s.name,
    studio: s.studio === oldId ? nextId : s.studio,
    description: s.description,
    body: s.body,
    dependencies: s.dependencies,
    ...(s.triggers ? { triggers: s.triggers } : {}),
    ...(s.tags ? { tags: s.tags } : {}),
    ...(s.tools ? { tools: s.tools } : {}),
  }));
  writeJsonStorage(CUSTOM_SKILLS_KEY, customSkills);

  const moves = readJsonStorage<Record<string, string>>(SKILL_MOVES_KEY, {});
  for (const [k, v] of Object.entries(moves)) {
    if (v === oldId) moves[k] = nextId;
  }
  writeJsonStorage(SKILL_MOVES_KEY, moves);
  invalidateStudioRegistryCache();
  return nextId;
}

export function removeCategory(id: string): void {
  const customCats = loadCustomCategories().filter((c) => c !== id);
  writeJsonStorage(CUSTOM_CATEGORIES_KEY, customCats);
  const customSkills = loadCustomSkills().filter((s) => s.studio !== id);
  writeJsonStorage(CUSTOM_SKILLS_KEY, customSkills);
  const hidden = readJsonStorage<string[]>(HIDDEN_CATEGORIES_KEY, []);
  if (!hidden.includes(id)) {
    writeJsonStorage(HIDDEN_CATEGORIES_KEY, [...hidden, id]);
  }
  invalidateStudioRegistryCache();
}

let cachedRegistry: StudioRegistry | null = null;

export function loadStudioRegistry(): StudioRegistry {
  if (cachedRegistry) return cachedRegistry;
  const skills = new Map<string, SkillMeta>();
  const studios = new Map<string, StudioCatalogEntry>();
  const skillMoves = readJsonStorage<Record<string, string>>(SKILL_MOVES_KEY, {});
  const categoryRenames = readJsonStorage<Record<string, string>>(CATEGORY_RENAMES_KEY, {});
  const hiddenCategories = new Set(readJsonStorage<string[]>(HIDDEN_CATEGORIES_KEY, []));
  const skillOrders = readJsonStorage<Record<string, string[]>>(SKILL_ORDER_KEY, {});

  const resolveStudio = (rawStudio: string, skillName: string) => {
    const moved = skillMoves[skillName] || rawStudio;
    return categoryRenames[moved] || moved;
  };

  const registerSkill = (parsed: SkillMeta) => {
    const targetStudio = resolveStudio(parsed.studio, parsed.name);
    if (hiddenCategories.has(targetStudio)) return;
    const effective: SkillMeta = targetStudio === parsed.studio ? parsed : { ...parsed, studio: targetStudio };
    skills.set(effective.name, effective);
    let entry = studios.get(targetStudio);
    if (!entry) {
      entry = { id: targetStudio, skills: [], fullCount: 0, stubCount: 0 };
      studios.set(targetStudio, entry);
    }
    const existingIdx = entry.skills.findIndex((s) => s.name === effective.name);
    if (existingIdx >= 0) {
      entry.skills[existingIdx] = effective;
    } else {
      entry.skills.push(effective);
      if (effective.stub) entry.stubCount += 1;
      else entry.fullCount += 1;
    }
  };

  for (const raw of Object.values(rawSkillModules)) {
    const parsed = parseSkillFile(raw);
    if (parsed) registerSkill(parsed);
  }
  for (const custom of loadCustomSkills()) {
    registerSkill(custom);
  }
  for (const cat of loadCustomCategories()) {
    const resolvedCat = categoryRenames[cat] || cat;
    if (!hiddenCategories.has(resolvedCat) && !studios.has(resolvedCat)) {
      studios.set(resolvedCat, { id: resolvedCat, skills: [], fullCount: 0, stubCount: 0 });
    }
  }
  for (const entry of studios.values()) {
    const order = skillOrders[entry.id];
    if (Array.isArray(order) && order.length > 0) {
      entry.skills.sort((a, b) => {
        const ia = order.indexOf(a.name);
        const ib = order.indexOf(b.name);
        if (ia >= 0 && ib >= 0) return ia - ib;
        if (ia >= 0) return -1;
        if (ib >= 0) return 1;
        return 0;
      });
    }
  }

  cachedRegistry = { skills, studios };
  return cachedRegistry;
}

export function getStudioProtocol(): string {
  return protocolText.trim();
}

export interface RouteSkillRef {
  studio: string;
  skill: string;
  reason: string;
}

export interface StudioRouteDecision {
  skip: boolean;
  usedLlm: boolean;
  inherited?: boolean;
  clarifyingQuestion?: string;
  requirement: {
    intent: string;
    domain: string;
    constraints: string[];
    artifacts: string[];
    mode: "create" | "modify" | "analyze" | "audit" | "fix";
  };
  routing: {
    primary: string;
    secondary: string[];
    skills: RouteSkillRef[];
  };
  plan: string[];
  questions: string[];
}

const TRIVIAL_RE = /^(?:hi|hello|hey|yo|sup|thanks|thank you|thx|ok|okay|good morning|good evening|namaste|hey[,!.\s]+(?:bhai|bro|man|there)[,!.\s]*(?:kaise\s+ho|kya\s+haal(?:\s+hai)?|how\s+are\s+you)?|hi[,!.\s]+what can you do|what can you do)[!.,?\s]*$/i;
const FOLLOWUP_RE = /^(make it|darker|lighter|bolder|quieter|more |less |continue|keep going|same but|also |and also|try again|undo|shorter|longer)\b/i;

const STUDIO_PATTERNS: Array<{ studio: string; pattern: RegExp; defaultSkills: string[] }> = [
  {
    studio: "design",
    pattern: /\b(look|feel|theme|dark\s+theme|light\s+theme|colors?|palette|fonts?|typography|logo|animations?|animated|motion|ascii|particles?|effects?|beautiful|ui|ux|a11y|wcag|contrast|polish|redesign)\b/i,
    defaultSkills: ["design-skill", "theme-studio"],
  },
  {
    studio: "coding",
    pattern: /\b(python|typescript|javascript|react|vue|svelte|script|function|regex|sql|bug|error|500|stack\s*trace|crash|fix|refactor|unit\s*test|parse|logs?|endpoint\s+returns|code|component|toggle|sidebar|dashboard|persist\s+state)\b/i,
    defaultSkills: ["code-gen"],
  },
  {
    studio: "engineering",
    pattern: /\b(url\s+shortener|system\s+design|architecture|scale|10m|throughput|latency|api\s+spec|backend\s+service|database\s+schema|adr|microservice|monolith)\b/i,
    defaultSkills: ["solutions-architect"],
  },
  {
    studio: "security",
    pattern: /\b(threat|vulnerab|jwt|authz|csrf|xss|ssrf|compliance|gdpr|soc2|crypto|pentest)\b/i,
    defaultSkills: ["threat-model"],
  },
  {
    studio: "docs",
    pattern: /\b(api\s+docs|changelog|runbook|user\s+guide|tutorial|release\s+notes|faq)\b/i,
    defaultSkills: ["api-reference"],
  },
  {
    studio: "devops",
    pattern: /\b(ci\/cd|docker|kubernetes|k8s|terraform|deploy|github\s+actions)\b/i,
    defaultSkills: ["ci-cd"],
  },
  {
    studio: "qa",
    pattern: /\b(test\s+plan|e2e|load\s+test|flaky|playwright|cypress)\b/i,
    defaultSkills: ["test-strategy"],
  },
  {
    studio: "research",
    pattern: /\b(market\s+sizing|competitors?|literature\s+review|trends?|deep\s+research)\b/i,
    defaultSkills: ["deep-research"],
  },
  {
    studio: "writing",
    pattern: /\b(append|summary|summarize|paragraph|rewrite|meeting|transcript|blog\s+post|copywriting|ghostwrit|translat|localiz)\b/i,
    defaultSkills: ["long-form"],
  },
  {
    studio: "data",
    pattern: /\b(csv|pandas|etl|a\/b\s+test|stats|data\s+cleaning)\b/i,
    defaultSkills: ["pandas"],
  },
  {
    studio: "product",
    pattern: /\b(prd|roadmap|prioritiz|okr|pricing\s+strategy)\b/i,
    defaultSkills: ["prd-writer"],
  },
];

const MULTI_DOMAIN_CONNECTIVE_RE = /\b(and\s+add|and\s+test|and\s+deploy|and\s+build|then\s+|plus\s+)\b|\+/i;

export function inferMode(text: string): "create" | "modify" | "analyze" | "audit" | "fix" {
  if (/\b(fix|bug|500|error|crash|broken|fails?)\b/i.test(text)) return "fix";
  if (/\b(audit|review|check|inspect)\b/i.test(text)) return "audit";
  if (/\b(analyze|compare|estimate|research)\b/i.test(text)) return "analyze";
  if (/\b(update|change|modify|refactor|darker|lighter|improve)\b/i.test(text)) return "modify";
  return "create";
}

export function validateRoutingJson(
  candidate: unknown,
  registry: StudioRegistry,
  settings: StudioSettings,
): { ok: true; decision: StudioRouteDecision } | { ok: false; error: string } {
  if (!candidate || typeof candidate !== "object") {
    return { ok: false, error: "Router output must be a JSON object." };
  }
  const obj = candidate as Record<string, unknown>;
  const routing = obj.routing as Record<string, unknown> | undefined;
  if (!routing || typeof routing.primary !== "string") {
    return { ok: false, error: "routing.primary studio is required." };
  }
  if (!registry.studios.has(routing.primary)) {
    return { ok: false, error: `Unknown primary studio '${routing.primary}'.` };
  }
  const secondary = Array.isArray(routing.secondary)
    ? routing.secondary.map(String).filter((s) => s !== routing.primary)
    : [];
  for (const sec of secondary) {
    if (!registry.studios.has(sec)) {
      return { ok: false, error: `Unknown secondary studio '${sec}'.` };
    }
  }
  if (secondary.length > settings.maxSecondary) {
    return { ok: false, error: `Too many secondary studios (max ${settings.maxSecondary}).` };
  }

  const rawSkills = Array.isArray(routing.skills) ? routing.skills : [];
  const skills: RouteSkillRef[] = [];
  for (const item of rawSkills) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    const skillName = String(r.skill || "");
    const studioName = String(r.studio || "");
    const meta = registry.skills.get(skillName);
    if (!meta) {
      return { ok: false, error: `Unknown skill '${skillName}'.` };
    }
    if (meta.studio !== studioName) {
      return {
        ok: false,
        error: `Skill '${skillName}' belongs to studio '${meta.studio}', not '${studioName}'.`,
      };
    }
    skills.push({
      studio: studioName,
      skill: skillName,
      reason: String(r.reason || "Selected by router"),
    });
  }
  if (skills.length === 0) {
    return { ok: false, error: "At least one valid skill must be selected." };
  }
  if (skills.length > settings.maxSkills) {
    return { ok: false, error: `Too many skills selected (max ${settings.maxSkills}).` };
  }

  const req = (obj.requirement as Record<string, unknown>) || {};
  return {
    ok: true,
    decision: {
      skip: false,
      usedLlm: true,
      requirement: {
        intent: String(req.intent || ""),
        domain: String(req.domain || routing.primary),
        constraints: Array.isArray(req.constraints) ? req.constraints.map(String) : [],
        artifacts: Array.isArray(req.artifacts) ? req.artifacts.map(String) : [],
        mode: (["create", "modify", "analyze", "audit", "fix"].includes(String(req.mode))
          ? req.mode
          : "create") as StudioRouteDecision["requirement"]["mode"],
      },
      routing: {
        primary: routing.primary,
        secondary,
        skills,
      },
      plan: Array.isArray(obj.plan) ? obj.plan.map(String) : [],
      questions: Array.isArray(obj.questions) ? obj.questions.map(String) : [],
    },
  };
}

let cachedSessionRoute: StudioRouteDecision | null = null;

export function getCachedSessionRoute(): StudioRouteDecision | null {
  return cachedSessionRoute;
}

export function resetCachedSessionRoute(): void {
  cachedSessionRoute = null;
}

export type LlmRouteFn = (prompt: string, routerContext: string) => Promise<string>;

const DYNAMIC_STOPWORDS = new Set([
  "the", "and", "for", "with", "this", "that", "from", "into", "your", "our", "you",
  "are", "can", "use", "using", "help", "make", "create", "build", "write", "edit",
  "page", "skill", "studio", "custom", "uploaded", "user", "file", "about", "when",
]);

const HARDCODED_STUDIO_IDS = new Set(STUDIO_PATTERNS.map((p) => p.studio));

function tokenizeForDynamicMatch(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, " ")
    .split(/[\s-]+/)
    .filter((w) => w.length >= 3 && !DYNAMIC_STOPWORDS.has(w));
}

function scoreDynamicSkills(
  input: string,
  registry: StudioRegistry,
): Array<{ skill: SkillMeta; score: number; matchedCustom: boolean; isDynamicStudio: boolean }> {
  const lower = input.toLowerCase();
  const inputWords = new Set(tokenizeForDynamicMatch(input));
  if (inputWords.size === 0 && !lower.trim()) return [];

  const ranked: Array<{ skill: SkillMeta; score: number; matchedCustom: boolean; isDynamicStudio: boolean }> = [];
  for (const sk of registry.skills.values()) {
    if (sk.name === "general-assistant") continue;
    let score = 0;
    const namePhrase = sk.name.replace(/-/g, " ").toLowerCase();
    if (namePhrase.length >= 4 && lower.includes(namePhrase)) {
      score += 0.65;
    }

    for (const trig of sk.triggers ?? []) {
      const t = trig.trim().toLowerCase();
      if (!t) continue;
      if (lower.includes(t)) {
        score += 0.6;
      } else {
        const tWords = tokenizeForDynamicMatch(t);
        const hits = tWords.filter((w) => inputWords.has(w)).length;
        if (tWords.length > 0 && hits > 0) score += 0.35 * (hits / tWords.length);
      }
    }

    for (const tag of sk.tags ?? []) {
      const tg = tag.trim().toLowerCase();
      if (tg && (lower.includes(tg) || inputWords.has(tg))) {
        score += 0.35;
      }
    }

    const metaTokens = new Set([
      ...tokenizeForDynamicMatch(sk.name),
      ...tokenizeForDynamicMatch(sk.studio),
      ...tokenizeForDynamicMatch(sk.description),
    ]);
    let kwHits = 0;
    for (const w of inputWords) {
      if (metaTokens.has(w)) kwHits += 1;
    }
    if (kwHits > 0) {
      score += Math.min(0.5, kwHits * 0.2);
    }

    const isDynamicStudio = !HARDCODED_STUDIO_IDS.has(sk.studio);
    if (sk.custom && score > 0) score += 0.15;
    if (score >= 0.35) {
      ranked.push({ skill: sk, score: Math.min(1, score), matchedCustom: Boolean(sk.custom), isDynamicStudio });
    }
  }

  ranked.sort((a, b) => b.score - a.score || (a.matchedCustom === b.matchedCustom ? 0 : a.matchedCustom ? -1 : 1));
  return ranked;
}

function inferFastSkillsForStudio(studio: string, text: string, registry?: StudioRegistry): string[] {
  // Check custom/uploaded skills inside this studio first so user skills actively participate
  const studioEntry = registry?.studios.get(studio);
  if (studioEntry) {
    const customInStudio = studioEntry.skills.filter((s) => s.custom);
    if (customInStudio.length > 0) {
      const inputWords = new Set(tokenizeForDynamicMatch(text));
      const matchedCustom = customInStudio
        .filter((s) => {
          const phrase = s.name.replace(/-/g, " ").toLowerCase();
          if (text.toLowerCase().includes(phrase)) return true;
          const trigHit = (s.triggers ?? []).some((t) => text.toLowerCase().includes(t.toLowerCase()));
          if (trigHit) return true;
          const tokens = [...tokenizeForDynamicMatch(s.name), ...tokenizeForDynamicMatch(s.description)];
          return tokens.some((tok) => inputWords.has(tok));
        })
        .map((s) => s.name);
      if (matchedCustom.length > 0) return matchedCustom;
    }
  }

  if (studio === "coding") {
    if (/\b(500|bug|error|crash|stack\s*trace|fix|fails?)\b/i.test(text)) return ["debug"];
    if (/\b(review|diff)\b/i.test(text)) return ["code-review"];
    if (/\btest\b/i.test(text)) return ["code-gen", "test-gen"];
    return ["code-gen"];
  }
  if (studio === "design") {
    if (/\b(audit|wcag|a11y|accessibility)\b/i.test(text)) return ["a11y-audit"];
    if (/\btheme\b/i.test(text)) return ["design-skill", "theme-studio"];
    return ["design-skill"];
  }
  if (studio === "engineering") {
    if (/\b(api|schema|endpoint|auth|database)\b/i.test(text) && !/\burl\s+shortener\b/i.test(text)) {
      return ["backend-engineer"];
    }
    return ["solutions-architect"];
  }
  if (studio === "writing") {
    const picked: string[] = [];
    if (/\bmeeting\b|\btranscript\b/i.test(text)) picked.push("meeting-notes");
    if (/\baction\s+items?\b|\btasks?\b|\btodos?\b/i.test(text)) picked.push("task-extractor");
    if (picked.length > 0) return picked;
    return ["long-form"];
  }
  const match = STUDIO_PATTERNS.find((p) => p.studio === studio);
  if (match) return match.defaultSkills;

  // Dynamic/custom studio fallback: pick matching or usable skills registered in this studio
  if (studioEntry && studioEntry.skills.length > 0) {
    const usable = studioEntry.skills.filter((s) => !s.stub);
    const pool = usable.length > 0 ? usable : studioEntry.skills;
    return pool.slice(0, 2).map((s) => s.name);
  }
  return [];
}

export async function routeRequest(
  rawInput: string,
  options?: {
    registry?: StudioRegistry;
    settings?: StudioSettings;
    llmRouter?: LlmRouteFn;
    forcedStudio?: string;
    forcedSkill?: string;
    forcedStudios?: string[];
    forcedSkills?: string[];
    bypassCache?: boolean;
  },
): Promise<StudioRouteDecision> {
  const input = rawInput.trim();
  const registry = options?.registry ?? loadStudioRegistry();
  const settings = options?.settings ?? loadStudioSettings();

  const studioTargets = Array.from(
    new Set([
      ...(options?.forcedStudios ?? []),
      ...(options?.forcedStudio ? [options.forcedStudio] : []),
    ].filter((id) => registry.studios.has(id))),
  );
  const skillTargets = Array.from(
    new Set([
      ...(options?.forcedSkills ?? []),
      ...(options?.forcedSkill ? [options.forcedSkill] : []),
    ].filter((name) => registry.skills.has(name))),
  );

  if (studioTargets.length > 0 || skillTargets.length > 0) {
    const selectedSkills: RouteSkillRef[] = [];
    const seenSkills = new Set<string>();

    for (const studioId of studioTargets) {
      const entry = registry.studios.get(studioId);
      if (!entry) continue;
      // Use all skills in the selected category (preferring non-stub, or all if custom/stub-only)
      const usable = entry.skills.filter((s) => !s.stub);
      const pool = usable.length > 0 ? usable : entry.skills;
      for (const sk of pool) {
        if (seenSkills.has(sk.name)) continue;
        seenSkills.add(sk.name);
        selectedSkills.push({ studio: studioId, skill: sk.name, reason: `Selected via /${studioId}` });
      }
    }

    for (const skillName of skillTargets) {
      const meta = registry.skills.get(skillName);
      if (!meta || seenSkills.has(meta.name)) continue;
      seenSkills.add(meta.name);
      selectedSkills.push({ studio: meta.studio, skill: meta.name, reason: `Selected via /${meta.name}` });
    }

    const primaryStudio =
      studioTargets[0] ??
      selectedSkills[0]?.studio ??
      registry.skills.get(skillTargets[0] ?? "")?.studio ??
      "general";
    const secondaryStudios = Array.from(
      new Set([
        ...studioTargets.slice(1),
        ...selectedSkills.map((s) => s.studio).filter((st) => st !== primaryStudio),
      ]),
    );

    const forced: StudioRouteDecision = {
      skip: false,
      usedLlm: false,
      requirement: { intent: input, domain: primaryStudio, constraints: [], artifacts: [], mode: inferMode(input) },
      routing: {
        primary: primaryStudio,
        secondary: secondaryStudios,
        skills: selectedSkills,
      },
      plan: selectedSkills.map((s) => `Run ${s.skill}`),
      questions: [],
    };
    cachedSessionRoute = forced;
    return forced;
  }

  if (TRIVIAL_RE.test(input)) {
    return {
      skip: true,
      usedLlm: false,
      requirement: { intent: input, domain: "general", constraints: [], artifacts: [], mode: "analyze" },
      routing: { primary: "", secondary: [], skills: [] },
      plan: [],
      questions: [],
    };
  }

  if (!options?.bypassCache && cachedSessionRoute && FOLLOWUP_RE.test(input)) {
    return {
      ...cachedSessionRoute,
      inherited: true,
      usedLlm: false,
    };
  }

  // Score built-in studios + dynamic/custom skills from live registry
  const scores = STUDIO_PATTERNS.map((entry) => {
    const matches = input.match(new RegExp(entry.pattern.source, "gi"));
    return { studio: entry.studio, count: matches ? matches.length : 0 };
  }).filter((s) => s.count > 0);
  scores.sort((a, b) => b.count - a.count);

  const dynamicHits = scoreDynamicSkills(input, registry);
  const topDynamic = dynamicHits[0];
  const hasStrongCustomOrDynamic =
    Boolean(topDynamic) &&
    ((topDynamic.matchedCustom && topDynamic.score >= 0.45) ||
      (topDynamic.isDynamicStudio && topDynamic.score >= 0.55));

  const hasConnective = MULTI_DOMAIN_CONNECTIVE_RE.test(input);
  const clearSingleWinner =
    scores.length === 1 &&
    !hasConnective &&
    !hasStrongCustomOrDynamic &&
    (settings.default === "auto" || settings.default === scores[0].studio);

  if (clearSingleWinner) {
    const studioId = scores[0].studio;
    const skillIds = inferFastSkillsForStudio(studioId, input, registry).slice(0, settings.maxSkills);
    const fastDecision: StudioRouteDecision = {
      skip: false,
      usedLlm: false,
      requirement: {
        intent: input,
        domain: studioId,
        constraints: [],
        artifacts: [],
        mode: inferMode(input),
      },
      routing: {
        primary: studioId,
        secondary: [],
        skills: skillIds.map((s) => ({ studio: studioId, skill: s, reason: "Fast-path keyword match" })),
      },
      plan: skillIds.map((s) => `Run ${s}`),
      questions: [],
    };
    cachedSessionRoute = fastDecision;
    return fastDecision;
  }

  // Direct fast-path when a custom/uploaded skill explicitly matches without needing an LLM call
  if (topDynamic && topDynamic.matchedCustom && topDynamic.score >= 0.7 && !hasConnective) {
    const picked = dynamicHits
      .filter((h) => h.score >= 0.5)
      .slice(0, settings.maxSkills);
    const primary = picked[0].skill.studio;
    const secondary = Array.from(
      new Set(picked.map((p) => p.skill.studio).filter((st) => st !== primary)),
    ).slice(0, settings.maxSecondary);
    const customDecision: StudioRouteDecision = {
      skip: false,
      usedLlm: false,
      requirement: {
        intent: input,
        domain: [primary, ...secondary].join("+"),
        constraints: [],
        artifacts: [],
        mode: inferMode(input),
      },
      routing: {
        primary,
        secondary,
        skills: picked.map((p) => ({
          studio: p.skill.studio,
          skill: p.skill.name,
          reason: p.matchedCustom ? "Matched custom user skill" : "Matched dynamic studio skill",
        })),
      },
      plan: picked.map((p) => `Run ${p.skill.name}`),
      questions: [],
    };
    cachedSessionRoute = customDecision;
    return customDecision;
  }

  // Multi-domain, ambiguous, or unmatched -> ask the configured AI model (API / BYOK) to route or ask clarifying questions
  if (options?.llmRouter) {
    const catalogSummary = Array.from(registry.studios.values())
      .map((st) => `${st.id}: ${st.skills.map((sk) => sk.name).join(", ")}`)
      .join("\n");
    let lastError = "";
    for (let attempt = 0; attempt < 2; attempt++) {
      const promptWithError = attempt === 0 ? input : `${input}\n\nPrevious routing JSON was invalid: ${lastError}`;
      try {
        const rawJson = await options.llmRouter(promptWithError, catalogSummary);
        const cleaned = rawJson.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
        const jsonStart = cleaned.indexOf("{");
        const jsonEnd = cleaned.lastIndexOf("}");
        const parsed = JSON.parse(jsonStart >= 0 && jsonEnd > jsonStart ? cleaned.slice(jsonStart, jsonEnd + 1) : cleaned);

        // If the AI model cannot understand the request and returns clarifying questions, surface them directly.
        if (Array.isArray(parsed?.questions) && parsed.questions.length > 0 && (!parsed?.routing?.primary || !parsed?.routing?.skills?.length)) {
          const qText = parsed.questions.slice(0, 3).map((q: unknown) => String(q)).join("\n");
          return {
            skip: false,
            usedLlm: true,
            clarifyingQuestion: qText,
            requirement: { intent: input, domain: "ambiguous", constraints: [], artifacts: [], mode: inferMode(input) },
            routing: { primary: "", secondary: [], skills: [] },
            plan: [],
            questions: parsed.questions.slice(0, 3).map(String),
          };
        }

        const validated = validateRoutingJson(parsed, registry, settings);
        if (validated.ok) {
          cachedSessionRoute = validated.decision;
          return validated.decision;
        }
        lastError = (validated as { ok: false; error: string }).error;
      } catch (err) {
        lastError = err instanceof Error ? err.message : "Invalid JSON";
      }
    }
  }

  // Deterministic dynamic skill/studio match when no LLM router is supplied (or fallback)
  if (topDynamic && (topDynamic.matchedCustom ? topDynamic.score >= 0.42 : topDynamic.score >= 0.55) && hasStrongCustomOrDynamic) {
    const picked = dynamicHits
      .filter((h) => (h.matchedCustom ? h.score >= 0.42 : h.score >= 0.5))
      .slice(0, settings.maxSkills);
    const primary = picked[0].skill.studio;
    const secondary = Array.from(
      new Set(picked.map((p) => p.skill.studio).filter((st) => st !== primary)),
    ).slice(0, settings.maxSecondary);
    const dynamicDecision: StudioRouteDecision = {
      skip: false,
      usedLlm: Boolean(options?.llmRouter),
      requirement: {
        intent: input,
        domain: [primary, ...secondary].join("+"),
        constraints: [],
        artifacts: [],
        mode: inferMode(input),
      },
      routing: {
        primary,
        secondary,
        skills: picked.map((p) => ({
          studio: p.skill.studio,
          skill: p.skill.name,
          reason: p.matchedCustom ? "Matched custom user skill" : "Dynamic registry match",
        })),
      },
      plan: picked.map((p) => `Run ${p.skill.name}`),
      questions: [],
    };
    cachedSessionRoute = dynamicDecision;
    return dynamicDecision;
  }

  // Deterministic multi-studio heuristic when no LLM router is supplied (or fallback)
  if (scores.length > 0) {
    const primary = scores[0].studio;
    const secondary = scores.slice(1, 1 + settings.maxSecondary).map((s) => s.studio);
    const pickedSkills: RouteSkillRef[] = [];
    for (const st of [primary, ...secondary]) {
      for (const sk of inferFastSkillsForStudio(st, input, registry)) {
        if (pickedSkills.length >= settings.maxSkills) break;
        if (!pickedSkills.some((p) => p.skill === sk)) {
          pickedSkills.push({ studio: st, skill: sk, reason: "Multi-domain routing" });
        }
      }
    }
    const multiDecision: StudioRouteDecision = {
      skip: false,
      usedLlm: Boolean(options?.llmRouter),
      requirement: {
        intent: input,
        domain: [primary, ...secondary].join("+"),
        constraints: [],
        artifacts: [],
        mode: inferMode(input),
      },
      routing: { primary, secondary, skills: pickedSkills },
      plan: pickedSkills.map((s) => `Run ${s.skill}`),
      questions: [],
    };
    cachedSessionRoute = multiDecision;
    return multiDecision;
  }

  // Dynamic studio/skill fallback before general fallback
  if (topDynamic && topDynamic.score >= 0.55) {
    const picked = dynamicHits.filter((h) => h.score >= 0.5).slice(0, settings.maxSkills);
    const primary = picked[0].skill.studio;
    const secondary = Array.from(
      new Set(picked.map((p) => p.skill.studio).filter((st) => st !== primary)),
    ).slice(0, settings.maxSecondary);
    const dynamicFallback: StudioRouteDecision = {
      skip: false,
      usedLlm: false,
      requirement: {
        intent: input,
        domain: [primary, ...secondary].join("+"),
        constraints: [],
        artifacts: [],
        mode: inferMode(input),
      },
      routing: {
        primary,
        secondary,
        skills: picked.map((p) => ({
          studio: p.skill.studio,
          skill: p.skill.name,
          reason: p.matchedCustom ? "Custom skill match" : "Dynamic skill match",
        })),
      },
      plan: picked.map((p) => `Run ${p.skill.name}`),
      questions: [],
    };
    cachedSessionRoute = dynamicFallback;
    return dynamicFallback;
  }

  // Guaranteed general fallback — never ask the user "Which studio should handle this?"
  const fallbackDecision: StudioRouteDecision = {
    skip: false,
    usedLlm: false,
    requirement: { intent: input, domain: "general", constraints: [], artifacts: [], mode: inferMode(input) },
    routing: {
      primary: "writing",
      secondary: [],
      skills: [{ studio: "writing", skill: "long-form", reason: "General fallback" }],
    },
    plan: ["Run general fallback"],
    questions: [],
  };
  cachedSessionRoute = fallbackDecision;
  return fallbackDecision;
}

export interface ProgressiveContextBundle {
  protocol: string;
  frontmatterIndex: string[];
  loadedBodies: Array<{ name: string; body: string; stub: boolean }>;
  promptText: string;
}

export function buildProgressiveContext(
  decision: StudioRouteDecision,
  registry: StudioRegistry = loadStudioRegistry(),
): ProgressiveContextBundle {
  const selectedStudios = new Set([decision.routing.primary, ...decision.routing.secondary].filter(Boolean));
  const frontmatterIndex: string[] = [];

  for (const studioId of selectedStudios) {
    const studio = registry.studios.get(studioId);
    if (!studio) continue;
    for (const sk of studio.skills) {
      frontmatterIndex.push(`- ${sk.name} (${sk.studio}${sk.stub ? ", stub" : ""}): ${sk.description}`);
    }
  }

  const orderedSkills = orderSkillsTopologically(
    decision.routing.skills.map((s) => s.skill),
    registry,
  );

  const loadedBodies: Array<{ name: string; body: string; stub: boolean }> = [];
  for (const name of orderedSkills.ordered) {
    const meta = registry.skills.get(name);
    if (!meta) continue;
    loadedBodies.push({ name: meta.name, body: meta.body, stub: meta.stub });
  }

  const sections: string[] = [
    `Studio: ${[decision.routing.primary, ...decision.routing.secondary].filter(Boolean).join(" + ")} | Skills: ${orderedSkills.ordered.join(", ")}`,
    protocolText.trim(),
    `## Selected Studio Skill Index (frontmatter only)\n${frontmatterIndex.join("\n")}`,
    ...loadedBodies.map((b) => `## Loaded Skill: ${b.name}${b.stub ? " (STUB)" : ""}\n${b.body}`),
  ];

  return {
    protocol: protocolText.trim(),
    frontmatterIndex,
    loadedBodies,
    promptText: sections.join("\n\n---\n\n"),
  };
}

export function orderSkillsTopologically(
  selectedSkillIds: string[],
  registry: StudioRegistry = loadStudioRegistry(),
): { ordered: string[]; hasCycle: boolean; cycleNodes: string[] } {
  const selectedSet = new Set(selectedSkillIds);
  const visited = new Map<string, "visiting" | "done">();
  const ordered: string[] = [];
  const cycleNodes: string[] = [];
  let hasCycle = false;

  function visit(id: string) {
    const state = visited.get(id);
    if (state === "done") return;
    if (state === "visiting") {
      hasCycle = true;
      cycleNodes.push(id);
      return;
    }
    visited.set(id, "visiting");
    const meta = registry.skills.get(id);
    if (meta) {
      for (const dep of meta.dependencies) {
        // Dependencies are ORDER HINTS ONLY: ignore unselected dependencies
        if (selectedSet.has(dep)) {
          visit(dep);
        }
      }
    }
    visited.set(id, "done");
    ordered.push(id);
  }

  for (const id of selectedSkillIds) {
    visit(id);
  }

  return { ordered, hasCycle, cycleNodes };
}

export interface FileConflictResult {
  winnerStudio: string;
  reason: string;
  conflictLogged: string;
}

export function resolveFileConflict(
  filePath: string,
  contendingStudios: string[],
  primaryStudio: string,
): FileConflictResult {
  const lower = filePath.toLowerCase();
  let owner: string | null = null;
  if (/(tokens\.json|design\.md|theme\.css|\.svg$|\.png$|\.css$)/i.test(lower)) {
    owner = "design";
  } else if (/^(src\/|lib\/|app\/)|\.(ts|tsx|js|jsx|py|go|rs)$/i.test(lower)) {
    owner = "coding";
  } else if (/^(docs\/|readme\.md)|\.md$/i.test(lower)) {
    owner = "docs";
  }

  const winnerStudio = owner && contendingStudios.includes(owner) ? owner : primaryStudio;
  const reason =
    owner && contendingStudios.includes(owner)
      ? `Studio '${owner}' owns '${filePath}'`
      : `Unclear ownership for '${filePath}'; primary studio '${primaryStudio}' wins`;

  return {
    winnerStudio,
    reason,
    conflictLogged: `Conflict on ${filePath} (${contendingStudios.join(" vs ")}): ${reason}`,
  };
}

export interface QualityGateResult {
  passed: boolean;
  severity: "OK" | "P0" | "P1" | "P2";
  message: string;
  blocked: boolean;
}

export function parseValidatorOutput(exitCode: number, stdout: string): QualityGateResult {
  const lines = stdout.trim().split(/\r?\n/).filter(Boolean);
  const lastLine = lines[lines.length - 1] ?? "";
  let severity: QualityGateResult["severity"] = exitCode === 0 ? "OK" : "P0";
  let message = lastLine || (exitCode === 0 ? "ok" : "validator failed");

  try {
    const parsed = JSON.parse(lastLine) as { severity?: string; message?: string };
    if (parsed.severity === "OK" || parsed.severity === "P0" || parsed.severity === "P1" || parsed.severity === "P2") {
      severity = parsed.severity;
    }
    if (parsed.message) message = parsed.message;
  } catch {
    // plain text fallback
  }

  const blocked = severity === "P0" || (exitCode !== 0 && severity !== "P1" && severity !== "P2");
  return {
    passed: !blocked,
    severity,
    message,
    blocked,
  };
}

export type StudioSlashCommand =
  | { action: "list_studios" }
  | { action: "force_studio"; studioId: string; rest: string }
  | { action: "force_skill"; skillId: string; rest: string }
  | { action: "dry_route"; request: string }
  | { action: "reset_studio" };

export function parseStudioCommand(input: string): StudioSlashCommand | null {
  const trimmed = input.trim();
  if (/^\/studios$/i.test(trimmed)) return { action: "list_studios" };
  if (/^\/reset-studio$/i.test(trimmed)) return { action: "reset_studio" };

  const studioMatch = trimmed.match(/^\/studio\s+([a-z0-9-]+)(?:\s+([\s\S]*))?$/i);
  if (studioMatch) {
    return { action: "force_studio", studioId: studioMatch[1].toLowerCase(), rest: (studioMatch[2] ?? "").trim() };
  }

  const skillMatch = trimmed.match(/^\/skill\s+([a-z0-9-]+)(?:\s+([\s\S]*))?$/i);
  if (skillMatch) {
    return { action: "force_skill", skillId: skillMatch[1].toLowerCase(), rest: (skillMatch[2] ?? "").trim() };
  }

  const routeMatch = trimmed.match(/^\/route\s+([\s\S]+)$/i);
  if (routeMatch) {
    return { action: "dry_route", request: routeMatch[1].trim() };
  }

  return null;
}

export interface ParsedSlashMentions {
  studios: string[];
  skills: string[];
  matchedTokens: string[];
  cleanedText: string;
}

const RESERVED_SLASH_COMMANDS = new Set([
  "studios",
  "studio",
  "skill",
  "route",
  "reset-studio",
  "custom-theme",
]);

function resolveStudioToken(token: string, registry: StudioRegistry): string | null {
  const lower = token.toLowerCase();
  const hyphenated = lower.replace(/_/g, "-");
  if (registry.studios.has(lower)) return lower;
  if (registry.studios.has(hyphenated)) return hyphenated;
  for (const id of registry.studios.keys()) {
    const idNorm = id.toLowerCase();
    if (idNorm === lower || idNorm === hyphenated) return id;
  }
  // Friendly short aliases (e.g. /design -> visual-design, /code -> code-and-debug)
  if (lower === "design" && registry.studios.has("visual-design")) return "visual-design";
  if (lower === "code" && registry.studios.has("code-and-debug")) return "code-and-debug";
  if (lower === "writing" && registry.studios.has("writing-and-docs")) return "writing-and-docs";
  // Unique partial match on studio slug segments
  const matches = Array.from(registry.studios.keys()).filter((id) =>
    id.toLowerCase().split(/[-_\s]+/).includes(lower),
  );
  return matches.length === 1 ? matches[0] : null;
}

export function parseSlashSkillMentions(
  input: string,
  registry: StudioRegistry = loadStudioRegistry(),
): ParsedSlashMentions {
  const studios: string[] = [];
  const skills: string[] = [];
  const matchedTokens: string[] = [];
  const studioSet = new Set<string>();
  const skillSet = new Set<string>();
  const spansToRemove: Array<[number, number]> = [];

  const tokenRe = /(?:^|\s)(\/([a-z0-9][a-z0-9-_]*))/gi;
  let match: RegExpExecArray | null;
  while ((match = tokenRe.exec(input)) !== null) {
    const fullToken = match[1];
    const slug = match[2].toLowerCase();
    const hyphenSlug = slug.replace(/_/g, "-");
    if (RESERVED_SLASH_COMMANDS.has(hyphenSlug)) continue;

    // Preserve `/design <subcommand>` if it's a known design subcommand like `/design audit`
    if (slug === "design") {
      const after = input.slice(match.index + match[0].length).trimStart();
      const firstWord = after.split(/\s+/)[0]?.toLowerCase() ?? "";
      if (["audit", "polish", "critic", "tokens", "palette", "type", "spacing", "layout", "motion", "handoff"].includes(firstWord)) {
        continue;
      }
    }

    const tokenStart = match.index + (match[0].length - fullToken.length);
    const tokenEnd = tokenStart + fullToken.length;

    const studioId = resolveStudioToken(slug, registry);
    if (studioId) {
      if (!studioSet.has(studioId)) {
        studioSet.add(studioId);
        studios.push(studioId);
      }
      matchedTokens.push(fullToken);
      spansToRemove.push([tokenStart, tokenEnd]);
      continue;
    }

    const skillMeta =
      registry.skills.get(slug) ??
      registry.skills.get(hyphenSlug) ??
      Array.from(registry.skills.values()).find(
        (s) => s.name.toLowerCase() === slug || s.name.toLowerCase() === hyphenSlug,
      );
    if (skillMeta) {
      if (!skillSet.has(skillMeta.name)) {
        skillSet.add(skillMeta.name);
        skills.push(skillMeta.name);
      }
      matchedTokens.push(fullToken);
      spansToRemove.push([tokenStart, tokenEnd]);
    }
  }

  let cleanedText = input;
  if (spansToRemove.length > 0) {
    let cursor = 0;
    const parts: string[] = [];
    for (const [start, end] of spansToRemove) {
      parts.push(input.slice(cursor, start));
      cursor = end;
    }
    parts.push(input.slice(cursor));
    cleanedText = parts.join(" ").replace(/\s{2,}/g, " ").trim();
  }

  return { studios, skills, matchedTokens, cleanedText };
}
