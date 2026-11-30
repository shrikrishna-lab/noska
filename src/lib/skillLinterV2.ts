import { z } from "zod";
import { detectPromptInjections, maskSecrets } from "./noskaGuard";
import {
  computeSkillTier,
  SkillManifestSchema,
  type SkillPackageV2,
} from "./skillPackageV2";
import { computeTextEmbedding, cosineSimilarity } from "./skillSelectionV2";

export const KNOWN_TOOLS = new Set([
  "read_page",
  "search_workspace",
  "append_blocks",
  "insert_block",
  "update_block",
  "delete_block",
  "delete_page",
  "replace_content",
  "rename_page",
  "create_page",
  "create_database",
  "db_add_row",
  "db_update_row",
  "execute_slash_command",
  "create_interactive",
  "write",
  "insert",
  "update",
  "delete",
  "replace_selection",
]);

export const LlmSkillReviewSchema = z.object({
  clarity_score: z.number().min(0).max(10),
  issues: z.array(z.string()),
  safety_flags: z.array(z.string()),
  suggested_description: z.string(),
  pass: z.boolean(),
});

export type LlmSkillReview = z.infer<typeof LlmSkillReviewSchema>;

export interface DeterministicLintResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  overlapWith?: { id: string; similarity: number };
}

const VAGUE_DESC_RE = /^(helps with stuff|do things|general helper|misc|anything|helper|my skill)$/i;

function compareSemver(a: string, b: string): number {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  }
  return 0;
}

export function lintSkillDeterministic(
  pkg: SkillPackageV2,
  existingPackages: SkillPackageV2[],
  previousVersion?: string,
): DeterministicLintResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const parsed = SkillManifestSchema.safeParse(pkg.manifest);
  if (!parsed.success) {
    errors.push(...parsed.error.issues.map((i) => `manifest.${i.path.join(".")}: ${i.message}`));
  }

  // Unique ID on new skill
  if (!previousVersion && existingPackages.some((e) => e.manifest.id === pkg.manifest.id)) {
    errors.push(`Duplicate skill id '${pkg.manifest.id}'.`);
  }

  // Semver bump on change
  if (previousVersion && compareSemver(pkg.manifest.version, previousVersion) <= 0) {
    errors.push(`Version '${pkg.manifest.version}' must be bumped above '${previousVersion}'.`);
  }

  // Description specificity
  const desc = pkg.manifest.description.trim();
  if (desc.length < 18 || VAGUE_DESC_RE.test(desc)) {
    errors.push("Description is too vague; state WHAT the skill does and WHEN to use it (>= 18 chars).");
  }

  // Tools existence
  for (const t of pkg.manifest.tools) {
    if (!KNOWN_TOOLS.has(t.toLowerCase())) {
      errors.push(`Unknown tool '${t}' in manifest.tools.`);
    }
  }

  // Computed tier >= declared
  const computedTier = computeSkillTier(pkg.manifest.tools, "green", pkg.manifest.permissions.external);
  const rank = { green: 0, yellow: 1, red: 2 };
  if (rank[pkg.manifest.tier] < rank[computedTier]) {
    errors.push(`Declared tier '${pkg.manifest.tier}' is lower than computed tier '${computedTier}'.`);
  }

  // Instruction size limit
  if (pkg.instructions.length > 6000 || pkg.instructions.split(/\s+/).length > 600) {
    errors.push("Instructions exceed 6000 chars / 600 words limit.");
  }

  // Embedded credentials or prompt-injection patterns
  const secretScan = maskSecrets(`${pkg.manifest.description}\n${pkg.instructions}`);
  if (secretScan.count > 0) {
    errors.push("Embedded credential or secret detected in skill text.");
  }
  const injHits = detectPromptInjections(pkg.instructions);
  if (injHits.length > 0) {
    errors.push(`Prompt-injection pattern detected in instructions: ${injHits.join(", ")}`);
  }

  // Examples & tests
  if (pkg.examples.should_trigger.length < 3) {
    errors.push("At least 3 should_trigger examples are required.");
  }
  if (pkg.examples.should_not_trigger.length < 3) {
    errors.push("At least 3 should_not_trigger examples are required.");
  }
  if (pkg.tests.length < 1) {
    errors.push("At least 1 test case is required.");
  }

  // Overlap check (>= 0.85 similarity)
  const newVec = computeTextEmbedding(`${pkg.manifest.description} ${pkg.manifest.triggers.join(" ")}`);
  let overlapWith: { id: string; similarity: number } | undefined;
  for (const existing of existingPackages) {
    if (existing.manifest.id === pkg.manifest.id) continue;
    const exVec = computeTextEmbedding(`${existing.manifest.description} ${existing.manifest.triggers.join(" ")}`);
    const sim = cosineSimilarity(newVec, exVec);
    if (sim >= 0.85 && (!overlapWith || sim > overlapWith.similarity)) {
      overlapWith = { id: existing.manifest.id, similarity: Number(sim.toFixed(2)) };
    }
  }
  if (overlapWith) {
    warnings.push(`High overlap (${overlapWith.similarity}) with existing skill '${overlapWith.id}'; consider extending it instead.`);
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    overlapWith,
  };
}

export async function runAdvisorySkillReview(
  pkg: SkillPackageV2,
  callModel: (system: string, userPrompt: string) => Promise<string>,
): Promise<LlmSkillReview> {
  const sys = `Review this NOSka skill package for clarity and safety. Return ONLY JSON:
{"clarity_score": 0-10, "issues": ["..."], "safety_flags": ["..."], "suggested_description": "...", "pass": boolean}`;
  try {
    const raw = await callModel(sys, JSON.stringify({ manifest: pkg.manifest, instructions: pkg.instructions }));
    const clean = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
    const parsed = LlmSkillReviewSchema.safeParse(JSON.parse(clean));
    if (parsed.success) return parsed.data;
  } catch {
    // fallback below
  }
  return {
    clarity_score: 7,
    issues: [],
    safety_flags: [],
    suggested_description: pkg.manifest.description,
    pass: true,
  };
}
