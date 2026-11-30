import type { SkillPackageV2, SkillScope } from "./skillPackageV2";
import { buildSkillFitPrompt, makeNonce, SkillFitSchema } from "./routerV2";

const DIM = 128;

export function computeTextEmbedding(text: string): Float32Array {
  const vec = new Float32Array(DIM);
  const clean = text.toLowerCase().replace(/[^a-z0-9\s]/g, " ");
  const tokens = clean.split(/\s+/).filter(Boolean);

  for (const tok of tokens) {
    // Word hash + character trigrams for typo/morphological resilience
    const pieces = [tok];
    for (let i = 0; i <= tok.length - 3; i++) {
      pieces.push(tok.slice(i, i + 3));
    }
    for (const p of pieces) {
      let h = 2166136261;
      for (let i = 0; i < p.length; i++) {
        h ^= p.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      const idx = Math.abs(h) % DIM;
      vec[idx] += p === tok ? 2.0 : 0.6;
    }
  }

  let norm = 0;
  for (let i = 0; i < DIM; i++) norm += vec[i] * vec[i];
  norm = Math.sqrt(norm) || 1;
  for (let i = 0; i < DIM; i++) vec[i] /= norm;
  return vec;
}

export function cosineSimilarity(a: Float32Array, b: Float32Array): number {
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
  return dot;
}

interface CachedSkillIndexEntry {
  signature: string;
  embedding: Float32Array;
}

const embeddingCache = new Map<string, CachedSkillIndexEntry>();

export function getSkillEmbedding(pkg: SkillPackageV2): Float32Array {
  const sig = `${pkg.manifest.version}|${pkg.studio}|${pkg.manifest.description}|${pkg.manifest.triggers.join(",")}|${pkg.examples.should_trigger.join(",")}`;
  const cached = embeddingCache.get(pkg.manifest.id);
  if (cached && cached.signature === sig) {
    return cached.embedding;
  }
  const combined = [
    pkg.manifest.id.replace(/-/g, " "),
    pkg.studio.replace(/-/g, " "),
    pkg.manifest.description,
    ...pkg.manifest.triggers,
    ...pkg.examples.should_trigger,
  ].join(" ");
  const embedding = computeTextEmbedding(combined);
  embeddingCache.set(pkg.manifest.id, { signature: sig, embedding });
  return embedding;
}

const SCOPE_PRIORITY: Record<SkillScope, number> = {
  workspace: 3,
  personal: 2,
  builtin: 1,
  public: 0,
};

export interface ShortlistCandidate {
  pkg: SkillPackageV2;
  score: number;
  reason: string;
}

export function extractExplicitSkillMention(input: string, validSkillIds: Set<string>): string | null {
  const match = input.match(/(?:^|\s)[@/]([a-z0-9]+(?:-[a-z0-9]+)*)\b/i);
  if (!match) return null;
  const candidate = match[1].toLowerCase();
  return validSkillIds.has(candidate) ? candidate : null;
}

export function shortlistSkills(
  query: string,
  packages: SkillPackageV2[],
  options?: {
    topK?: number;
    priors?: Record<string, number>; // id -> priorScore [0..1]
    excludeIds?: Set<string>;
  },
): ShortlistCandidate[] {
  const topK = options?.topK ?? 8;
  const validIds = new Set(packages.filter((p) => !p.manifest.quarantined).map((p) => p.manifest.id));
  const explicit = extractExplicitSkillMention(query, validIds);

  if (explicit) {
    const found = packages.find((p) => p.manifest.id === explicit && !p.manifest.quarantined);
    if (found) {
      return [{ pkg: found, score: 1.0, reason: `Explicit @${explicit} override` }];
    }
  }

  const queryVec = computeTextEmbedding(query);
  const queryLower = query.toLowerCase();
  const queryWords = new Set(queryLower.split(/\W+/).filter((w) => w.length >= 3));

  const scored: ShortlistCandidate[] = [];
  for (const pkg of packages) {
    if (pkg.manifest.quarantined) continue;
    if (options?.excludeIds?.has(pkg.manifest.id)) continue;

    const emb = getSkillEmbedding(pkg);
    const sim = cosineSimilarity(queryVec, emb);

    // Keyword boost (includes studio/category name so custom studios match)
    const hay = `${pkg.manifest.id.replace(/-/g, " ")} ${pkg.studio.replace(/-/g, " ")} ${pkg.manifest.description} ${pkg.manifest.triggers.join(" ")}`.toLowerCase();
    let kwHits = 0;
    for (const w of queryWords) {
      if (hay.includes(w)) kwHits += 1;
    }
    const kwBoost = Math.min(0.35, kwHits * 0.12);

    // Negative signal from not_for
    let notForPenalty = 0;
    for (const nf of pkg.manifest.not_for) {
      const nfWords = nf.toLowerCase().split(/\W+/).filter((w) => w.length >= 3);
      const overlap = nfWords.filter((w) => queryWords.has(w)).length;
      if (overlap >= 2 || (nfWords.length > 0 && queryLower.includes(nf.toLowerCase()))) {
        notForPenalty = Math.max(notForPenalty, 0.35);
      }
    }

    const prior = options?.priors?.[pkg.manifest.id] ?? 0.5;
    const priorAdj = (prior - 0.5) * 0.25;
    const customBoost = (pkg.manifest.scope === "personal" || pkg.manifest.scope === "workspace") && (kwHits > 0 || sim > 0.15) ? 0.08 : 0;

    const score = Math.max(0, Math.min(1, sim * 0.65 + kwBoost + priorAdj + customBoost - notForPenalty));
    scored.push({
      pkg,
      score,
      reason: `sim=${sim.toFixed(2)} kw=${kwHits}${notForPenalty > 0 ? " not_for_penalty" : ""}`,
    });
  }

  // Sort by score, with tie-break within 0.05: workspace > personal > builtin > public
  scored.sort((a, b) => {
    if (Math.abs(a.score - b.score) <= 0.05) {
      const scopeDiff = SCOPE_PRIORITY[b.pkg.manifest.scope] - SCOPE_PRIORITY[a.pkg.manifest.scope];
      if (scopeDiff !== 0) return scopeDiff;
    }
    return b.score - a.score || a.pkg.manifest.id.localeCompare(b.pkg.manifest.id);
  });

  return scored.slice(0, topK);
}

export async function verifySkillFitOrFallback(opts: {
  userInput: string;
  selectedPkg: SkillPackageV2;
  allPackages: SkillPackageV2[];
  priors?: Record<string, number>;
  checkFitWithModel: (prompt: string) => Promise<string>;
  rerouteWithModel: (shortlist: ShortlistCandidate[]) => Promise<string | null>;
}): Promise<{ selectedId: string | "general-assistant"; rerouted: boolean }> {
  const runFitCheck = async (pkg: SkillPackageV2): Promise<boolean> => {
    try {
      const prompt = buildSkillFitPrompt({
        nonce: makeNonce(),
        userInput: opts.userInput,
        skillManifestAndExcerpt: `${JSON.stringify(pkg.manifest)}\n\n${pkg.instructions.split("\n").slice(0, 30).join("\n")}`,
      });
      const raw = await opts.checkFitWithModel(prompt);
      const clean = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
      const parsed = SkillFitSchema.safeParse(JSON.parse(clean));
      return parsed.success ? parsed.data.fits : true;
    } catch {
      return true; // fail open to avoid blocking valid runs on transient JSON parse errors
    }
  };

  if (await runFitCheck(opts.selectedPkg)) {
    return { selectedId: opts.selectedPkg.manifest.id, rerouted: false };
  }

  // Re-route once excluding the non-fitting skill
  const nextShortlist = shortlistSkills(opts.userInput, opts.allPackages, {
    topK: 6,
    priors: opts.priors,
    excludeIds: new Set([opts.selectedPkg.manifest.id]),
  });

  if (nextShortlist.length > 0) {
    const reroutedId = await opts.rerouteWithModel(nextShortlist);
    const reroutedPkg = reroutedId ? opts.allPackages.find((p) => p.manifest.id === reroutedId) : undefined;
    if (reroutedPkg && (await runFitCheck(reroutedPkg))) {
      return { selectedId: reroutedPkg.manifest.id, rerouted: true };
    }
  }

  return { selectedId: "general-assistant", rerouted: true };
}
