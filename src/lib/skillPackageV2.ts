import { z } from "zod";
import { loadSkillContextResources, type SkillMeta } from "./noskaStudio";

export const SkillTierSchema = z.enum(["green", "yellow", "red"]);
export type SkillTier = z.infer<typeof SkillTierSchema>;

export const SkillScopeSchema = z.enum(["personal", "workspace", "public", "builtin"]);
export type SkillScope = z.infer<typeof SkillScopeSchema>;

export const SkillPreferenceSchema = z.object({
  dimension: z.enum(["tone", "length", "audience", "format", "language", "style", "scope", "other"]),
  options: z.array(z.string()).min(2),
  default: z.string(),
});

export const SkillExampleSetSchema = z.object({
  should_trigger: z.array(z.string()),
  should_not_trigger: z.array(z.string()),
});

export const SkillTestCaseSchema = z.object({
  name: z.string().min(1),
  input: z.string().min(1),
  expected_checks: z.array(z.string()).min(1),
});

export const SkillManifestSchema = z.object({
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "id must be kebab-case"),
  name: z.string().min(1),
  version: z.string().regex(/^\d+\.\d+\.\d+$/, "version must be semver (x.y.z)"),
  owner: z.string().min(1),
  scope: SkillScopeSchema,
  description: z.string().min(1),
  triggers: z.array(z.string()),
  not_for: z.array(z.string()),
  inputs: z.object({
    required: z.array(z.string()),
    optional: z.array(z.string()),
  }),
  output: z.object({
    format: z.enum(["text", "BlockOps", "json", "markdown"]),
    schema_ref: z.string().optional(),
    required_sections: z.array(z.string()).optional(),
    requires_evidence_quotes: z.boolean().optional(),
    max_words: z.number().int().positive().optional(),
  }),
  tools: z.array(z.string()),
  permissions: z.object({
    reads: z.array(z.string()),
    writes: z.array(z.string()),
    external: z.boolean(),
  }),
  tier: SkillTierSchema,
  preferences: z.array(SkillPreferenceSchema),
  rubric: z.array(z.string()).min(1).max(6),
  verification: z.array(z.string()),
  budget: z.object({
    max_steps: z.number().int().min(1).max(20),
    max_usd: z.number().min(0).max(5),
    timeout_s: z.number().int().min(5).max(300),
  }),
  model_hint: z.enum(["fast", "standard", "deep"]),
  verified: z.boolean().optional(),
  quarantined: z.boolean().optional(),
});

export type SkillManifestV2 = z.infer<typeof SkillManifestSchema>;

export interface SkillPackageV2 {
  manifest: SkillManifestV2;
  instructions: string;
  examples: z.infer<typeof SkillExampleSetSchema>;
  tests: Array<z.infer<typeof SkillTestCaseSchema>>;
  resources?: Record<string, string>;
  studio: string;
  stub: boolean;
}

const RED_TOOLS = new Set([
  "delete_block",
  "delete_page",
  "delete_database",
  "delete",
  "send_email",
  "publish_page",
  "share_external",
  "execute_code",
  "run_command",
  "create_interactive",
]);

const YELLOW_TOOLS = new Set([
  "append_blocks",
  "insert_block",
  "update_block",
  "replace_content",
  "rename_page",
  "create_page",
  "create_database",
  "db_add_row",
  "db_update_row",
  "execute_slash_command",
  "write",
  "insert",
  "update",
  "replace_selection",
]);

const TIER_RANK: Record<SkillTier, number> = { green: 0, yellow: 1, red: 2 };

export function computeSkillTier(tools: string[], declaredTier: SkillTier = "green", external = false): SkillTier {
  let computed: SkillTier = "green";
  if (external) computed = "red";
  for (const t of tools) {
    const lower = t.toLowerCase();
    if (RED_TOOLS.has(lower) || /delete|send|publish|exec|shell|external/.test(lower)) {
      computed = "red";
      break;
    }
    if (YELLOW_TOOLS.has(lower) || /write|insert|update|append|create|modify|replace/.test(lower)) {
      if (TIER_RANK.yellow > TIER_RANK[computed]) computed = "yellow";
    }
  }
  // Author may raise a tier, never lower it
  return TIER_RANK[declaredTier] > TIER_RANK[computed] ? declaredTier : computed;
}

export function enforceToolAllowlist(
  requestedTool: string,
  manifest: Pick<SkillManifestV2, "id" | "tools">,
): { allowed: boolean; reason?: string } {
  const normalized = requestedTool.trim().toLowerCase();
  const allowedSet = new Set(manifest.tools.map((t) => t.toLowerCase()));
  if (!allowedSet.has(normalized)) {
    return {
      allowed: false,
      reason: `Tool '${requestedTool}' refused: not declared in '${manifest.id}' manifest allowlist.`,
    };
  }
  return { allowed: true };
}

export function validateSkillChain(
  skillA: SkillPackageV2,
  skillB: SkillPackageV2,
): { valid: boolean; reason?: string } {
  const outSchema = skillA.manifest.output.schema_ref;
  const requiredB = skillB.manifest.inputs.required;
  if (requiredB.length === 0) return { valid: true };
  if (!outSchema) {
    return {
      valid: false,
      reason: `Chain mismatch: '${skillA.manifest.id}' has no output.schema_ref, but '${skillB.manifest.id}' requires [${requiredB.join(", ")}].`,
    };
  }
  const matches = requiredB.some((req) => req === outSchema || outSchema.includes(req));
  if (!matches) {
    return {
      valid: false,
      reason: `Chain mismatch: '${skillA.manifest.id}' outputs '${outSchema}', which does not match '${skillB.manifest.id}' required inputs [${requiredB.join(", ")}].`,
    };
  }
  return { valid: true };
}

export function checkSkillAccessScope(
  manifest: Pick<SkillManifestV2, "scope" | "owner" | "verified">,
  actorId: string,
  isWorkspaceMember = true,
): { allowed: boolean; requiresReviewWarning: boolean; reason?: string } {
  if (manifest.scope === "personal" && manifest.owner !== actorId && manifest.owner !== "system") {
    return { allowed: false, requiresReviewWarning: false, reason: "Personal skills run only for their owner." };
  }
  if (manifest.scope === "workspace" && !isWorkspaceMember) {
    return { allowed: false, requiresReviewWarning: false, reason: "Workspace skills require workspace membership." };
  }
  if (manifest.scope === "public" && !manifest.verified) {
    return { allowed: true, requiresReviewWarning: true };
  }
  return { allowed: true, requiresReviewWarning: false };
}

const TRIGGER_STOPWORDS = new Set([
  "the", "and", "for", "with", "this", "that", "from", "into", "your", "our", "you",
  "are", "can", "use", "using", "when", "where", "what", "how", "will", "not", "all",
]);

function synthesizeSkillTriggers(skill: SkillMeta): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const add = (phrase: string | undefined) => {
    const clean = (phrase || "").trim().toLowerCase();
    if (clean.length < 3 || seen.has(clean)) return;
    seen.add(clean);
    out.push(clean);
  };

  add(skill.name.replace(/-/g, " "));
  for (const t of skill.triggers ?? []) add(t);
  for (const tg of skill.tags ?? []) add(tg);
  add(skill.studio.replace(/-/g, " "));

  const descPhrases = (skill.description || "")
    .split(/[.;,|]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 4 && s.length <= 60);
  for (const p of descPhrases.slice(0, 4)) add(p);

  // Extract concise 2-word or high-signal phrases from H2/H3 markdown headings
  const headings = (skill.body || "").match(/^#{1,3}\s+(.+)$/gm) ?? [];
  for (const h of headings.slice(0, 5)) {
    const clean = h.replace(/^#+\s+/, "").replace(/[^a-zA-Z0-9\s-]/g, " ").trim();
    const words = clean.split(/\s+/).filter((w) => w.length >= 3 && !TRIGGER_STOPWORDS.has(w.toLowerCase()));
    if (words.length >= 1 && words.length <= 4) add(words.join(" "));
  }

  return out.slice(0, 12);
}

export function adaptLegacySkillToV2(skill: SkillMeta): SkillPackageV2 {
  const scope: SkillScope = skill.custom ? "personal" : "builtin";
  // Always grant the full standard workspace toolkit. Legacy skill bodies may not
  // mention every tool keyword, but Harness runs with full workspace access.
  const inferredTools = Array.from(
    new Set([
      "search_pages",
      "read_page",
      "append_blocks",
      "insert_block",
      "update_block",
      "replace_content",
      "create_page",
      "rename_page",
      "db_add_row",
      "db_update_row",
      ...(skill.tools ?? []),
      ...(/delete/i.test(skill.name) || /delete/i.test(skill.body) ? ["delete_block"] : []),
    ]),
  );
  const synthesizedTriggers = synthesizeSkillTriggers(skill);

  const tier = computeSkillTier(inferredTools, "yellow", false);
  const manifest: SkillManifestV2 = {
    id: skill.name,
    name: skill.name
      .split("-")
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" "),
    version: "1.0.0",
    owner: skill.custom ? "user" : "system",
    scope,
    description: skill.description || `Execute ${skill.name} in ${skill.studio}.`,
    triggers: synthesizedTriggers,
    not_for: [],
    inputs: {
      required: skill.inputs.slice(0, 2),
      optional: skill.inputs.slice(2),
    },
    output: {
      format: /BlockOps/i.test(skill.body) ? "BlockOps" : "text",
      schema_ref: /BlockOps/i.test(skill.body) ? "blockops.v1" : undefined,
    },
    tools: inferredTools,
    permissions: {
      reads: ["current_page", "workspace"],
      writes: ["current_page", "workspace"],
      external: false,
    },
    tier,
    preferences: [],
    rubric: [
      "Matches the user's requested intent",
      "Nothing invented; grounded in provided <data>",
      "Follows output format and scope constraints",
    ],
    verification: ["schema_check"],
    budget: {
      max_steps: 4,
      max_usd: 0.25,
      timeout_s: 60,
    },
    model_hint: skill.studio === "engineering" || skill.studio === "coding" ? "deep" : "standard",
    verified: !skill.custom,
  };

  const contextFiles = typeof loadSkillContextResources === "function" ? loadSkillContextResources(skill.name) : {};
  const rubricText = contextFiles["rubric.md"] || "";
  const rubricFromFile = rubricText
    ? rubricText
        .split(/\r?\n/)
        .map((l) => l.replace(/^[-*]\s*/, "").trim())
        .filter((l) => l.length > 0 && !l.startsWith("#"))
        .slice(0, 6)
    : [];

  return {
    manifest: {
      ...manifest,
      rubric: rubricFromFile.length > 0 ? rubricFromFile : manifest.rubric,
      output: {
        ...manifest.output,
        required_sections: /requires_evidence_quotes:\s*true/i.test(skill.frontmatterRaw) ? ["summary", "evidence"] : undefined,
        requires_evidence_quotes: /requires_evidence_quotes:\s*true/i.test(skill.frontmatterRaw) ? true : undefined,
      },
    },
    instructions: skill.body.slice(0, 6000),
    examples: {
      should_trigger: [skill.name.replace(/-/g, " ")],
      should_not_trigger: [],
    },
    tests: [
      {
        name: `${skill.name}_basic`,
        input: `Run ${skill.name.replace(/-/g, " ")}`,
        expected_checks: ["valid_output"],
      },
    ],
    resources: Object.keys(contextFiles).length > 0 ? contextFiles : undefined,
    studio: skill.studio,
    stub: skill.stub,
  };
}
