import { z } from "zod";

export const SUPPORTED_BLOCK_OPS = [
  "insert",
  "update",
  "delete",
  "replace_selection",
  "create_page",
  "db_add_row",
  "db_update_row",
] as const;

export const BlockOpSchema = z.object({
  op: z.enum(SUPPORTED_BLOCK_OPS),
  pageId: z.string().optional(),
  blockId: z.string().optional(),
  rowId: z.string().optional(),
  title: z.string().optional(),
  content: z.string().optional(),
  fields: z.record(z.unknown()).optional(),
});

export type BlockOp = z.infer<typeof BlockOpSchema>;

export const BlockOpsPayloadSchema = z.object({
  ops: z.array(BlockOpSchema).min(1),
  summary: z.string().optional(),
});

export interface BlockOpsValidationResult {
  ok: boolean;
  ops: BlockOp[];
  hasDeletes: boolean;
  errors: string[];
}

export function validateBlockOps(
  rawOps: unknown,
  scope: {
    allowedPageId?: string;
    allowedBlockIds?: Set<string>;
    allowedRowIds?: Set<string>;
    maxOps?: number;
  },
): BlockOpsValidationResult {
  const maxOps = scope.maxOps ?? 25;
  const parsed = z.array(BlockOpSchema).safeParse(rawOps);
  if (!parsed.success) {
    return {
      ok: false,
      ops: [],
      hasDeletes: false,
      errors: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`),
    };
  }

  const ops = parsed.data;
  const errors: string[] = [];
  if (ops.length > maxOps) {
    errors.push(`Op count ${ops.length} exceeds cap of ${maxOps}.`);
  }

  let hasDeletes = false;
  for (const op of ops) {
    if (op.op === "delete") hasDeletes = true;

    if (op.op !== "create_page" && scope.allowedPageId && op.pageId && op.pageId !== scope.allowedPageId) {
      errors.push(`Out-of-scope pageId '${op.pageId}' (allowed '${scope.allowedPageId}').`);
    }

    if (op.op === "update" || op.op === "delete") {
      if (!op.blockId) {
        errors.push(`Missing blockId for ${op.op}.`);
      } else if (scope.allowedBlockIds && !scope.allowedBlockIds.has(op.blockId)) {
        errors.push(`Out-of-scope blockId '${op.blockId}' for ${op.op}.`);
      }
    }

    if (op.op === "db_update_row") {
      if (!op.rowId) {
        errors.push("Missing rowId for db_update_row.");
      } else if (scope.allowedRowIds && !scope.allowedRowIds.has(op.rowId)) {
        errors.push(`Out-of-scope rowId '${op.rowId}' for db_update_row.`);
      }
    }

    if ((op.op === "insert" || op.op === "replace_selection" || op.op === "update") && !op.content?.trim()) {
      errors.push(`Missing content for ${op.op}.`);
    }
  }

  return {
    ok: errors.length === 0,
    ops: errors.length === 0 ? ops : [],
    hasDeletes,
    errors,
  };
}

export function extractBlockOpsFromText(rawText: string): { found: boolean; ops?: unknown; parseError?: string } {
  const fenceMatch = rawText.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : rawText.trim();
  if (!candidate.includes('"ops"')) return { found: false };
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start < 0 || end <= start) return { found: false };
  try {
    const parsed = JSON.parse(candidate.slice(start, end + 1)) as { ops?: unknown };
    if (!parsed || !("ops" in parsed)) return { found: false };
    return { found: true, ops: parsed.ops };
  } catch (err) {
    return { found: true, parseError: err instanceof Error ? err.message : "Invalid BlockOps JSON" };
  }
}

const committedBatchHashes = new Set<string>();

export function computeBatchHash(ops: BlockOp[]): string {
  const canonical = JSON.stringify(ops);
  let h = 2166136261;
  for (let i = 0; i < canonical.length; i++) {
    h ^= canonical.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `batch_${(h >>> 0).toString(36)}`;
}

export function hasCommittedBatchHash(batchHash: string): boolean {
  return committedBatchHashes.has(batchHash);
}

export function markCommittedBatchHash(batchHash: string): void {
  committedBatchHashes.add(batchHash);
}

export function unmarkCommittedBatchHash(batchHash: string): void {
  committedBatchHashes.delete(batchHash);
}

export function clearCommittedBatchHashes(): void {
  committedBatchHashes.clear();
}

export {
  commitStagedBatchWithCheckpoint,
  stripThinkAndToolTags,
  type PageSnapshot,
  type CommitBatchResult,
} from "./noskaHarness";
