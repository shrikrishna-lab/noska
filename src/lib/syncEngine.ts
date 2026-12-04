import { supabase } from "./supabase";
import { fetchPages, mapPageFromDb, type Page, type Block } from "./supabaseService";

export type SyncStatusKind =
  | "synced"
  | "syncing"
  | "offline"
  | "pending"
  | "conflict"
  | "failed";

export interface SyncStatusState {
  kind: SyncStatusKind;
  pendingCount: number;
  lastSyncedAt: number | null;
  message?: string;
}

export interface SyncOp {
  opId: string;
  entityType: "page" | "page_subtree" | "workspace";
  entityId: string;
  baseVersion: number | null;
  payload: Record<string, unknown>;
  createdAt: number;
  attempts: number;
  status: "pending" | "conflict" | "failed";
  error?: string;
}

const QUEUE_KEY_PREFIX = "noska_sync_queue:";
const RECENT_OPS_MAX = 200;
const recentOpIds = new Set<string>();
const recentOpOrder: string[] = [];

let currentStatus: SyncStatusState = {
  kind: typeof navigator !== "undefined" && !navigator.onLine ? "offline" : "synced",
  pendingCount: 0,
  lastSyncedAt: null,
};
const statusListeners = new Set<(s: SyncStatusState) => void>();

export function getSyncStatus(): SyncStatusState {
  return currentStatus;
}

export function subscribeSyncStatus(fn: (s: SyncStatusState) => void): () => void {
  statusListeners.add(fn);
  fn(currentStatus);
  return () => statusListeners.delete(fn);
}

export function setSyncStatus(next: Partial<SyncStatusState>): void {
  currentStatus = { ...currentStatus, ...next };
  for (const fn of statusListeners) {
    try {
      fn(currentStatus);
    } catch {
      /* ignore listener errors */
    }
  }
}

export function generateOpId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `op-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function rememberRecentOpId(opId: string | null | undefined): void {
  if (!opId || recentOpIds.has(opId)) return;
  recentOpIds.add(opId);
  recentOpOrder.push(opId);
  if (recentOpOrder.length > RECENT_OPS_MAX) {
    const oldest = recentOpOrder.shift();
    if (oldest) recentOpIds.delete(oldest);
  }
}

export function isOwnEchoOp(opId: string | null | undefined): boolean {
  return Boolean(opId && recentOpIds.has(opId));
}

/* ── Persisted per-user offline mutation queue ─────────────────────────── */

function queueKey(userId: string): string {
  return `${QUEUE_KEY_PREFIX}${userId}`;
}

export function loadSyncQueue(userId: string): SyncOp[] {
  if (!userId || typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(queueKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveSyncQueue(userId: string, ops: SyncOp[]): void {
  if (!userId || typeof localStorage === "undefined") return;
  try {
    if (ops.length === 0) localStorage.removeItem(queueKey(userId));
    else localStorage.setItem(queueKey(userId), JSON.stringify(ops));
  } catch {
    /* ignore storage quota errors */
  }
  const hasConflict = ops.some((o) => o.status === "conflict");
  const hasFailed = ops.some((o) => o.status === "failed");
  setSyncStatus({
    pendingCount: ops.length,
    kind:
      typeof navigator !== "undefined" && !navigator.onLine
        ? "offline"
        : hasConflict
          ? "conflict"
          : hasFailed
            ? "failed"
            : ops.length > 0
              ? "pending"
              : "synced",
  });
}

export function enqueueSyncOp(userId: string, op: SyncOp): void {
  const queue = loadSyncQueue(userId);
  // Coalesce consecutive pending updates to the same entity when baseVersion matches
  const idx = queue.findIndex(
    (q) => q.status === "pending" && q.entityType === op.entityType && q.entityId === op.entityId,
  );
  if (idx >= 0) {
    queue[idx] = { ...op, baseVersion: queue[idx].baseVersion };
  } else {
    queue.push(op);
  }
  saveSyncQueue(userId, queue);
}

export function removeSyncOp(userId: string, opId: string): void {
  const queue = loadSyncQueue(userId).filter((q) => q.opId !== opId);
  saveSyncQueue(userId, queue);
}

export function removeSyncOpsForEntities(userId: string, entityIds: Iterable<string>): void {
  const ids = new Set(entityIds);
  if (ids.size === 0) return;
  const queue = loadSyncQueue(userId).filter((q) => !ids.has(q.entityId));
  saveSyncQueue(userId, queue);
}

export function clearSyncQueue(userId: string): void {
  saveSyncQueue(userId, []);
}

/* ── 3-way merge for scalar fields + block-level content ───────────────── */

const SCALAR_PAGE_KEYS = [
  "title",
  "icon",
  "cover",
  "favorite",
  "trashed",
  "parentId",
  "visibility",
  "workspaceId",
  "linkAccess",
  "isLocked",
  "isEncrypted",
] as const;

function stableEq(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a == null && b == null) return true;
  return JSON.stringify(a) === JSON.stringify(b);
}

export function mergeBlocksThreeWay(
  baseBlocks: Block[] | undefined,
  localBlocks: Block[],
  remoteBlocks: Block[],
): { blocks: Block[]; conflictedBlockIds: string[] } {
  const baseMap = new Map((baseBlocks ?? []).map((b) => [b.id, b]));
  const localMap = new Map(localBlocks.map((b) => [b.id, b]));
  const remoteMap = new Map(remoteBlocks.map((b) => [b.id, b]));

  const merged: Block[] = [];
  const seen = new Set<string>();
  const conflictedBlockIds: string[] = [];

  for (const rBlock of remoteBlocks) {
    seen.add(rBlock.id);
    const lBlock = localMap.get(rBlock.id);
    const bBlock = baseMap.get(rBlock.id);

    if (!lBlock) {
      // Deleted locally or newly added remotely
      if (!bBlock) merged.push(rBlock);
      continue;
    }

    const localChanged = !stableEq(lBlock, bBlock);
    const remoteChanged = !stableEq(rBlock, bBlock);

    if (!localChanged) {
      merged.push(rBlock);
    } else if (!remoteChanged) {
      merged.push(lBlock);
    } else if (stableEq(lBlock, rBlock)) {
      merged.push(rBlock);
    } else {
      // Both sides edited the same block differently: preserve both without data loss
      conflictedBlockIds.push(rBlock.id);
      merged.push(rBlock);
      merged.push({
        ...lBlock,
        id: `${lBlock.id}-conflict-${Date.now().toString(36)}`,
        text: `[Conflict copy — local edit] ${lBlock.text ?? ""}`,
      });
    }
  }

  // Append blocks newly added locally that are not yet on remote
  for (const lBlock of localBlocks) {
    if (!seen.has(lBlock.id) && !baseMap.has(lBlock.id)) {
      merged.push(lBlock);
    }
  }

  return { blocks: merged, conflictedBlockIds };
}

export function mergePageThreeWay(
  base: Page | undefined,
  local: Page,
  remote: Page,
): { merged: Page; hasConflict: boolean; conflictedFields: string[] } {
  const conflictedFields: string[] = [];
  const merged: Page = { ...remote };

  for (const key of SCALAR_PAGE_KEYS) {
    const bVal = base?.[key];
    const lVal = local[key];
    const rVal = remote[key];

    const localChanged = base ? !stableEq(lVal, bVal) : !stableEq(lVal, rVal);
    const remoteChanged = base ? !stableEq(rVal, bVal) : false;

    if (localChanged && !remoteChanged) {
      (merged as unknown as Record<string, unknown>)[key] = lVal;
    } else if (localChanged && remoteChanged && !stableEq(lVal, rVal)) {
      conflictedFields.push(key);
      // Server wins on scalar tie, surfaced via conflictedFields
      (merged as unknown as Record<string, unknown>)[key] = rVal;
    }
  }

  const { blocks, conflictedBlockIds } = mergeBlocksThreeWay(
    base?.blocks,
    local.blocks ?? [],
    remote.blocks ?? [],
  );
  merged.blocks = blocks;
  if (conflictedBlockIds.length > 0) {
    conflictedFields.push(`blocks(${conflictedBlockIds.length})`);
  }

  return {
    merged,
    hasConflict: conflictedFields.length > 0,
    conflictedFields,
  };
}

/** Checks if a Supabase RPC error indicates the migration hasn't been applied yet. */
export function isMissingRpcError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { code?: string; message?: string };
  return (
    e.code === "PGRST202" ||
    e.code === "42883" ||
    String(e.message ?? "").includes("Could not find the function")
  );
}

/** Delta fetch wrapper: uses rpc_fetch_pages_delta when available, otherwise null. */
export async function fetchPagesDeltaRaw(sinceIso: string | null): Promise<Record<string, unknown>[] | null> {
  try {
    const { data, error } = await supabase.rpc("rpc_fetch_pages_delta" as never, {
      p_since: sinceIso,
    } as never);
    if (error) {
      if (isMissingRpcError(error)) return null;
      throw error;
    }
    return Array.isArray(data) ? (data as Record<string, unknown>[]) : [];
  } catch (err) {
    if (isMissingRpcError(err)) return null;
    throw err;
  }
}

export async function fetchPagesDeltaOrFull(
  sinceIso: string | null,
  userId: string,
): Promise<{ pages: Page[]; isDelta: boolean }> {
  const raw = await fetchPagesDeltaRaw(sinceIso);
  if (raw !== null) {
    return {
      pages: raw.map((r) => mapPageFromDb(r as never)),
      isDelta: true,
    };
  }
  const full = await fetchPages(userId);
  return { pages: full, isDelta: false };
}
