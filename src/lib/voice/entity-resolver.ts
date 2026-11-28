/**
 * Fuzzy entity resolver for spoken names -> pages, agents, automations, workspaces, inbox items.
 * Returns a single match, an ambiguous candidate list for disambiguation, or none.
 */

export interface ResolvableEntity {
  id: string;
  label: string;
  aliases?: string[];
  updatedAt?: string | number;
}

export type EntityResolutionResult<T extends ResolvableEntity> =
  | { status: "matched"; item: T; score: number }
  | { status: "ambiguous"; candidates: T[]; prompt: string }
  | { status: "none" };

function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const tmp = dp[j];
      dp[j] =
        a[i - 1] === b[j - 1]
          ? prev
          : 1 + Math.min(prev, dp[j], dp[j - 1]);
      prev = tmp;
    }
  }
  return dp[n];
}

function scoreCandidate(queryNorm: string, candidateNorm: string): number {
  if (!queryNorm || !candidateNorm) return 0;
  if (queryNorm === candidateNorm) return 1.0;
  if (candidateNorm.startsWith(queryNorm)) return 0.92;
  if (candidateNorm.includes(queryNorm)) return 0.84;

  const qTokens = queryNorm.split(" ");
  const cTokens = candidateNorm.split(" ");
  const overlap = qTokens.filter((t) => cTokens.some((ct) => ct === t || ct.startsWith(t))).length;
  const tokenScore = overlap / Math.max(qTokens.length, cTokens.length);

  const dist = levenshtein(queryNorm, candidateNorm);
  const maxLen = Math.max(queryNorm.length, candidateNorm.length);
  const editScore = Math.max(0, 1 - dist / maxLen);

  return Math.max(tokenScore * 0.9, editScore * 0.85);
}

export function resolveEntity<T extends ResolvableEntity>(
  spokenQuery: string,
  items: T[],
  options: { minScore?: number; ambiguityMargin?: number } = {},
): EntityResolutionResult<T> {
  const minScore = options.minScore ?? 0.55;
  const ambiguityMargin = options.ambiguityMargin ?? 0.08;
  const q = normalize(spokenQuery);
  if (!q || items.length === 0) return { status: "none" };

  const scored = items
    .map((item) => {
      const labels = [item.label, ...(item.aliases ?? [])];
      let best = 0;
      for (const lbl of labels) {
        const s = scoreCandidate(q, normalize(lbl));
        if (s > best) best = s;
      }
      return { item, score: best };
    })
    .filter((x) => x.score >= minScore)
    .sort((a, b) => b.score - a.score);

  if (scored.length === 0) return { status: "none" };
  if (scored.length === 1) return { status: "matched", item: scored[0].item, score: scored[0].score };

  const top = scored[0];
  const runnerUp = scored[1];
  // Exact match always wins unless there's another exact match
  if (top.score === 1.0 && runnerUp.score < 1.0) {
    return { status: "matched", item: top.item, score: top.score };
  }

  if (top.score - runnerUp.score < ambiguityMargin) {
    const candidates = scored.slice(0, 3).map((s) => s.item);
    const names = candidates.map((c) => c.label).join(", or ");
    return {
      status: "ambiguous",
      candidates,
      prompt: `Which one: ${names}?`,
    };
  }

  return { status: "matched", item: top.item, score: top.score };
}
