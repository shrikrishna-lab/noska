import type { SkillPackageV2 } from "./skillPackageV2";
import { maskSecrets } from "./noskaGuard";
import { scheduleStudioDbSync } from "./studioDbSync";

export interface SkillVersionEntry {
  version: string;
  changelog: string;
  publishedAt: string;
  pkg: SkillPackageV2;
}

export interface SkillAnalyticsRecord {
  skillId: string;
  runs: number;
  accepts: number;
  edits: number;
  fails: number;
  wrongSkillHits: number;
  totalCostUsd: number;
  totalLatencyMs: number;
  quarantined: boolean;
  quarantineNotice?: string;
  editNotes: string[];
}

export interface SkillExecutionTrace {
  runId: string;
  skillId: string;
  version: string;
  reason: string;
  costUsd: number;
  latencyMs: number;
  outcome: "accept" | "edit" | "fail" | "pending";
}

const VERSIONS_KEY = "noska_skill_versions_v2";
const ANALYTICS_KEY = "noska_skill_analytics_v2";
const inFlightPins = new Map<string, SkillPackageV2>();
const memoryVersionsFallback: Record<string, SkillVersionEntry[]> = {};
const memoryAnalyticsFallback: Record<string, SkillAnalyticsRecord> = {};

function hasWorkingLocalStorage(): boolean {
  try {
    if (typeof localStorage === "undefined" || typeof localStorage.getItem !== "function" || typeof localStorage.setItem !== "function") {
      return false;
    }
    localStorage.setItem("__noska_probe__", "1");
    localStorage.removeItem("__noska_probe__");
    return true;
  } catch {
    return false;
  }
}

function loadVersionsMap(): Record<string, SkillVersionEntry[]> {
  if (!hasWorkingLocalStorage()) return memoryVersionsFallback;
  try {
    const raw = localStorage.getItem(VERSIONS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, SkillVersionEntry[]>) : {};
  } catch {
    return memoryVersionsFallback;
  }
}

function saveVersionsMap(map: Record<string, SkillVersionEntry[]>): void {
  Object.assign(memoryVersionsFallback, map);
  if (!hasWorkingLocalStorage()) return;
  try {
    localStorage.setItem(VERSIONS_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function publishSkillVersion(pkg: SkillPackageV2, changelog: string): SkillVersionEntry[] {
  const map = loadVersionsMap();
  const list = map[pkg.manifest.id] ?? [];
  const entry: SkillVersionEntry = {
    version: pkg.manifest.version,
    changelog: changelog.trim() || `Published v${pkg.manifest.version}`,
    publishedAt: new Date().toISOString(),
    pkg: structuredClone(pkg),
  };
  const next = [...list.filter((e) => e.version !== pkg.manifest.version), entry];
  map[pkg.manifest.id] = next;
  saveVersionsMap(map);
  return next;
}

export function getSkillVersions(skillId: string): SkillVersionEntry[] {
  return loadVersionsMap()[skillId] ?? [];
}

export function rollbackSkillVersion(skillId: string, targetVersion?: string): SkillPackageV2 | null {
  const map = loadVersionsMap();
  const list = map[skillId] ?? [];
  if (list.length === 0) return null;

  let target: SkillVersionEntry | undefined;
  if (targetVersion) {
    target = list.find((e) => e.version === targetVersion);
  } else if (list.length >= 2) {
    target = list[list.length - 2];
  } else {
    target = list[0];
  }
  if (!target) return null;
  return structuredClone(target.pkg);
}

export function pinInFlightSkillVersion(runId: string, pkg: SkillPackageV2): void {
  inFlightPins.set(runId, structuredClone(pkg));
}

export function getInFlightSkillVersion(runId: string): SkillPackageV2 | undefined {
  return inFlightPins.get(runId);
}

export function releaseInFlightSkillVersion(runId: string): void {
  inFlightPins.delete(runId);
}

// ─── Analytics, Auto-Quarantine & Improvement Suggestions ─────────────────────

function loadAnalyticsMap(): Record<string, SkillAnalyticsRecord> {
  if (!hasWorkingLocalStorage()) return memoryAnalyticsFallback;
  try {
    const raw = localStorage.getItem(ANALYTICS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, SkillAnalyticsRecord>) : {};
  } catch {
    return memoryAnalyticsFallback;
  }
}

function saveAnalyticsMap(map: Record<string, SkillAnalyticsRecord>): void {
  Object.assign(memoryAnalyticsFallback, map);
  if (!hasWorkingLocalStorage()) return;
  try {
    localStorage.setItem(ANALYTICS_KEY, JSON.stringify(map));
    scheduleStudioDbSync();
  } catch {
    // ignore
  }
}

export function getSkillAnalytics(skillId: string): SkillAnalyticsRecord {
  const map = loadAnalyticsMap();
  return (
    map[skillId] ?? {
      skillId,
      runs: 0,
      accepts: 0,
      edits: 0,
      fails: 0,
      wrongSkillHits: 0,
      totalCostUsd: 0,
      totalLatencyMs: 0,
      quarantined: false,
      editNotes: [],
    }
  );
}

export function recordSkillOutcome(
  skillId: string,
  opts: {
    outcome: "accept" | "edit" | "fail";
    costUsd?: number;
    latencyMs?: number;
    editNote?: string;
  },
): SkillAnalyticsRecord {
  const map = loadAnalyticsMap();
  const rec = getSkillAnalytics(skillId);
  rec.runs += 1;
  if (opts.outcome === "accept") rec.accepts += 1;
  else if (opts.outcome === "edit") rec.edits += 1;
  else rec.fails += 1;

  rec.totalCostUsd += opts.costUsd ?? 0;
  rec.totalLatencyMs += opts.latencyMs ?? 0;
  if (opts.editNote) {
    rec.editNotes = [...rec.editNotes.slice(-9), maskSecrets(opts.editNote).masked];
  }

  // Auto-quarantine if fail rate spikes > 50% across >= 3 runs
  if (rec.runs >= 3 && rec.fails / rec.runs > 0.5) {
    rec.quarantined = true;
    rec.quarantineNotice = `Skill '${skillId}' auto-quarantined (${rec.fails}/${rec.runs} failed).`;
  }

  map[skillId] = rec;
  saveAnalyticsMap(map);
  return rec;
}

export function recordWrongSkillFeedback(skillId: string, query: string): SkillAnalyticsRecord {
  const map = loadAnalyticsMap();
  const rec = getSkillAnalytics(skillId);
  rec.wrongSkillHits += 1;
  rec.fails += 1;
  rec.runs += 1;
  rec.editNotes = [...rec.editNotes.slice(-9), `Wrong skill for: ${maskSecrets(query).masked.slice(0, 80)}`];
  map[skillId] = rec;
  saveAnalyticsMap(map);
  return rec;
}

export function getSkillPriorScores(): Record<string, number> {
  const map = loadAnalyticsMap();
  const priors: Record<string, number> = {};
  for (const [id, rec] of Object.entries(map)) {
    const total = rec.accepts + rec.edits + rec.fails;
    priors[id] = total >= 2 ? rec.accepts / total : 0.5;
  }
  return priors;
}

export function suggestSkillImprovement(skillId: string): string | null {
  const rec = getSkillAnalytics(skillId);
  if (rec.edits < 3) return null;
  const recent = rec.editNotes.slice(-3).join("; ");
  return `Users edited '${skillId}' ${rec.edits} times${recent ? ` (${recent})` : ""}. Consider updating its instructions or preferences.`;
}

export function exportSkillEvalCases(packages: SkillPackageV2[]): Array<{
  skillId: string;
  input: string;
  expectedTrigger: boolean;
}> {
  const cases: Array<{ skillId: string; input: string; expectedTrigger: boolean }> = [];
  for (const pkg of packages) {
    for (const s of pkg.examples.should_trigger) {
      cases.push({ skillId: pkg.manifest.id, input: s, expectedTrigger: true });
    }
    for (const ns of pkg.examples.should_not_trigger) {
      cases.push({ skillId: pkg.manifest.id, input: ns, expectedTrigger: false });
    }
  }
  return cases;
}
