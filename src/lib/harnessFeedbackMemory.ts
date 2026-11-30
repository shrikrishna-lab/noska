import { maskSecrets } from "./noskaGuard";
import { scheduleStudioDbSync } from "./studioDbSync";

export type FeedbackOutcome = "accepted" | "rejected" | "edited";

export interface HarnessFeedbackEntry {
  intentSignature: string;
  skillId: string;
  outcome: FeedbackOutcome;
  correctedToSkillId?: string;
  timestamp: string;
}

const FEEDBACK_STORAGE_KEY = "noska_harness_feedback_v1";
const MAX_FEEDBACK_ENTRIES = 200;

const STOPWORDS = new Set([
  "a",
  "an",
  "the",
  "to",
  "for",
  "of",
  "in",
  "on",
  "at",
  "by",
  "is",
  "it",
  "my",
  "our",
  "me",
  "we",
  "you",
  "please",
  "can",
  "could",
  "would",
  "with",
  "and",
  "or",
  "this",
  "that",
  "these",
  "those",
  "make",
  "help",
]);

let memoryEntries: HarnessFeedbackEntry[] = [];

function hasWorkingLocalStorage(): boolean {
  try {
    if (
      typeof localStorage === "undefined" ||
      typeof localStorage.getItem !== "function" ||
      typeof localStorage.setItem !== "function"
    ) {
      return false;
    }
    const probeKey = "__noska_fb_probe__";
    localStorage.setItem(probeKey, "1");
    localStorage.removeItem(probeKey);
    return true;
  } catch {
    return false;
  }
}

function loadFeedbackEntries(): HarnessFeedbackEntry[] {
  if (!hasWorkingLocalStorage()) return memoryEntries;
  try {
    const raw = localStorage.getItem(FEEDBACK_STORAGE_KEY);
    if (!raw) return memoryEntries;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return memoryEntries;
    memoryEntries = parsed
      .filter(
        (e): e is HarnessFeedbackEntry =>
          Boolean(e) &&
          typeof e.intentSignature === "string" &&
          typeof e.skillId === "string" &&
          (e.outcome === "accepted" || e.outcome === "rejected" || e.outcome === "edited") &&
          typeof e.timestamp === "string",
      )
      .slice(-MAX_FEEDBACK_ENTRIES);
    return memoryEntries;
  } catch {
    return memoryEntries;
  }
}

function saveFeedbackEntries(entries: HarnessFeedbackEntry[]): void {
  const capped = entries.slice(-MAX_FEEDBACK_ENTRIES);
  memoryEntries = capped;
  if (!hasWorkingLocalStorage()) return;
  try {
    localStorage.setItem(FEEDBACK_STORAGE_KEY, JSON.stringify(capped));
    scheduleStudioDbSync();
  } catch {
    // ignore quota errors
  }
}

/**
 * Produces a deterministic, secret-safe normalized signature for an intent string.
 */
export function normalizeIntentSignature(rawInput: string): string {
  const safe = maskSecrets(rawInput).masked;
  const cleaned = safe
    .toLowerCase()
    .replace(/\[redacted\]/g, "redacted")
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((tok) => tok.length >= 2 && !STOPWORDS.has(tok));
  const unique = Array.from(new Set(cleaned)).sort();
  return unique.slice(0, 12).join(" ");
}

function signatureSimilarity(sigA: string, sigB: string): number {
  if (!sigA || !sigB) return 0;
  if (sigA === sigB) return 1;
  const setA = new Set(sigA.split(" "));
  const setB = new Set(sigB.split(" "));
  let intersection = 0;
  for (const w of setA) {
    if (setB.has(w)) intersection += 1;
  }
  const union = setA.size + setB.size - intersection;
  return union > 0 ? intersection / union : 0;
}

export function recordHarnessFeedback(opts: {
  intent: string;
  skillId: string;
  outcome: FeedbackOutcome;
  correctedToSkillId?: string;
  timestamp?: string;
}): HarnessFeedbackEntry {
  const entries = loadFeedbackEntries();
  const entry: HarnessFeedbackEntry = {
    intentSignature: normalizeIntentSignature(opts.intent),
    skillId: maskSecrets(opts.skillId).masked.trim() || "unknown",
    outcome: opts.outcome,
    ...(opts.correctedToSkillId ? { correctedToSkillId: maskSecrets(opts.correctedToSkillId).masked.trim() } : {}),
    timestamp: opts.timestamp ?? new Date().toISOString(),
  };
  const next = [...entries, entry].slice(-MAX_FEEDBACK_ENTRIES);
  saveFeedbackEntries(next);
  return entry;
}

export function getHarnessFeedbackHistory(): HarnessFeedbackEntry[] {
  return [...loadFeedbackEntries()];
}

export function clearHarnessFeedbackMemory(): void {
  memoryEntries = [];
  if (!hasWorkingLocalStorage()) return;
  try {
    localStorage.removeItem(FEEDBACK_STORAGE_KEY);
  } catch {
    // ignore
  }
}

/**
 * Computes a bounded prior score in [0.1, 0.9] (0.5 = neutral baseline).
 * Boosts skills accepted on similar intents and demotes recently rejected ones
 * without overriding hard safety rules.
 */
export function getSkillPriorScore(input: string, skillId: string): number {
  const entries = loadFeedbackEntries();
  if (entries.length === 0) return 0.5;
  const querySig = normalizeIntentSignature(input);
  let delta = 0;

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    if (entry.skillId !== skillId) continue;
    const sim = signatureSimilarity(querySig, entry.intentSignature);
    if (sim < 0.35) continue;

    // Recent outcomes carry stronger signal than old entries
    const recency = 0.6 + 0.4 * ((i + 1) / entries.length);
    const step =
      entry.outcome === "accepted"
        ? 0.18
        : entry.outcome === "edited"
          ? 0.04
          : -0.24;
    delta += step * sim * recency;
  }

  return Math.max(0.1, Math.min(0.9, 0.5 + delta));
}

export function getIntentSkillPriors(
  input: string,
  skillIds: string[],
  basePriors: Record<string, number> = {},
): Record<string, number> {
  const merged: Record<string, number> = { ...basePriors };
  for (const id of skillIds) {
    const base = basePriors[id] ?? 0.5;
    const intentPrior = getSkillPriorScore(input, id);
    // Blend 70% intent-specific feedback with 30% global analytics prior when intent feedback exists
    const hasIntentSignal = Math.abs(intentPrior - 0.5) > 0.001;
    merged[id] = hasIntentSignal
      ? Math.max(0.1, Math.min(0.9, intentPrior * 0.7 + base * 0.3))
      : base;
  }
  return merged;
}

export interface MajoritySkillOverride {
  skillId: string;
  positiveVotes: number;
  totalVotes: number;
  confidence: number;
  reason: string;
}

/**
 * Self-improvement majority consensus resolver:
 * When real user feedback (accepts, reactions, or Wrong-skill corrections) reaches
 * high-quantity majority consensus (>= 3 positive signals and >= 65% win rate) for
 * similar intents, the Harness automatically promotes that skill without manual rules.
 */
export function resolveMajoritySkillOverride(
  input: string,
  validSkillIds: Set<string>,
  minPositiveVotes = 3,
  minMajorityRatio = 0.65,
): MajoritySkillOverride | null {
  const entries = loadFeedbackEntries();
  if (entries.length < minPositiveVotes) return null;

  const querySig = normalizeIntentSignature(input);
  if (!querySig) return null;

  const tallies = new Map<string, { pos: number; neg: number }>();
  const bump = (id: string, kind: "pos" | "neg") => {
    if (!validSkillIds.has(id)) return;
    const cur = tallies.get(id) ?? { pos: 0, neg: 0 };
    cur[kind] += 1;
    tallies.set(id, cur);
  };

  for (const entry of entries) {
    const sim = signatureSimilarity(querySig, entry.intentSignature);
    if (sim < 0.45) continue;

    if (entry.outcome === "accepted") {
      bump(entry.skillId, "pos");
    } else if (entry.outcome === "rejected") {
      bump(entry.skillId, "neg");
      if (entry.correctedToSkillId) {
        bump(entry.correctedToSkillId, "pos");
      }
    }
  }

  let best: MajoritySkillOverride | null = null;
  for (const [skillId, { pos, neg }] of tallies.entries()) {
    const total = pos + neg;
    if (pos < minPositiveVotes || total === 0) continue;
    const confidence = pos / total;
    if (confidence < minMajorityRatio) continue;

    if (!best || pos > best.positiveVotes || (pos === best.positiveVotes && confidence > best.confidence)) {
      best = {
        skillId,
        positiveVotes: pos,
        totalVotes: total,
        confidence,
        reason: `learned from feedback majority (${pos}/${total} positive)`,
      };
    }
  }

  return best;
}
