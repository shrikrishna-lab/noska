import { savePages, saveAIChats, savePageOptimistic, type Page } from "../lib/supabaseService";
import { EgressMonitor } from "../lib/egressMonitor";
import {
  enqueueSyncOp,
  generateOpId,
  mergePageThreeWay,
  rememberRecentOpId,
  removeSyncOp,
  removeSyncOpsForEntities,
  setSyncStatus,
} from "../lib/syncEngine";

// Baseline sync state maps to track exact content signatures
const syncedPagesMap = new Map<string, string>();
const syncedPageObjectsMap = new Map<string, Page>();
const dirtyPagesMap = new Map<string, any>();
const inFlightPageIds = new Set<string>();
const savedPageMetaListeners = new Set<(row: Page) => void>();
const recentlyDeletedPageIds = new Map<string, number>();

export function hasPendingPageSync(pageId: string): boolean {
  return dirtyPagesMap.has(pageId) || inFlightPageIds.has(pageId);
}

export function subscribeSavedPageMeta(listener: (row: Page) => void): () => void {
  savedPageMetaListeners.add(listener);
  return () => {
    savedPageMetaListeners.delete(listener);
  };
}

function emitSavedPageMeta(row: Page): void {
  for (const listener of savedPageMetaListeners) {
    try {
      listener(row);
    } catch {}
  }
}
const DELETE_TOMBSTONE_TTL_MS = 60_000;

export function isRecentlyDeletedPage(id: string): boolean {
  const ts = recentlyDeletedPageIds.get(id);
  if (!ts) return false;
  if (Date.now() - ts > DELETE_TOMBSTONE_TTL_MS) {
    recentlyDeletedPageIds.delete(id);
    return false;
  }
  return true;
}

export function purgePageFromSyncState(pageIds: Iterable<string>, explicitUserId?: string | null): void {
  const ids = Array.from(pageIds).filter(Boolean);
  if (!ids.length) return;
  const now = Date.now();
  for (const id of ids) {
    recentlyDeletedPageIds.set(id, now);
    dirtyPagesMap.delete(id);
    syncedPagesMap.delete(id);
    syncedPageObjectsMap.delete(id);
  }
  const uid = explicitUserId ?? getUserId();
  if (uid) {
    removeSyncOpsForEntities(uid, ids);
  }
}
let isSavingPages = false;
let pageSyncTimer: ReturnType<typeof setTimeout> | null = null;
let pageRetryCount = 0;
let lastPagesSnapshot: string | null = null;

const syncedChatsMap = new Map<string, string>();
const dirtyChatsMap = new Map<string, any>();
let isSavingChats = false;
let chatSyncTimer: ReturnType<typeof setTimeout> | null = null;
let chatRetryCount = 0;
let lastChatsSnapshot: string | null = null;

function getUserId(): string | null {
  try {
    return localStorage.getItem("noska_user_id");
  } catch {
    return null;
  }
}

/**
 * Initialize baseline for pages/chats so remote-loaded data on startup
 * is not immediately marked dirty.
 */
export function initStorageSyncBaseline(pages?: any[], chats?: any[]) {
  if (Array.isArray(pages)) {
    for (const p of pages) {
      if (p?.id) {
        syncedPagesMap.set(p.id, JSON.stringify(p));
        syncedPageObjectsMap.set(p.id, p as Page);
        dirtyPagesMap.delete(p.id);
      }
    }
  }
  if (Array.isArray(chats)) {
    for (const c of chats) {
      if (c?.id) {
        syncedChatsMap.set(c.id, JSON.stringify(c));
        dirtyChatsMap.delete(c.id);
      }
    }
  }
}

async function performPagesSync(userId: string) {
  if (isSavingPages || dirtyPagesMap.size === 0) return;

  const batch = Array.from(dirtyPagesMap.values());
  const batchSignatures = new Map<string, string>();
  for (const p of batch) {
    batchSignatures.set(p.id, JSON.stringify(p));
  }

  isSavingPages = true;
  setSyncStatus({ kind: "syncing", pendingCount: batch.length });
  EgressMonitor.logEvent("dirty_sync", "pages", { count: batch.length, pageIds: batch.map((p) => p.id) });

  try {
    let hadConflict = false;
    for (const p of batch as Page[]) {
      if (!p?.id || isRecentlyDeletedPage(p.id)) {
        if (p?.id) dirtyPagesMap.delete(p.id);
        continue;
      }
      const opId = generateOpId();
      rememberRecentOpId(opId);
      inFlightPageIds.add(p.id);
      const basePage = syncedPageObjectsMap.get(p.id);
      const expectedVersion = basePage?.version ?? p.version ?? null;

      enqueueSyncOp(userId, {
        opId,
        entityType: "page",
        entityId: p.id,
        baseVersion: expectedVersion,
        payload: p as unknown as Record<string, unknown>,
        createdAt: Date.now(),
        attempts: 1,
        status: "pending",
      });

      const result = await savePageOptimistic(p, userId, expectedVersion, opId);

      if (result.status === "conflict" && result.row) {
        hadConflict = true;
        const { merged } = mergePageThreeWay(basePage, p, result.row);
        const retryOpId = generateOpId();
        rememberRecentOpId(retryOpId);
        const retryRes = await savePageOptimistic(merged, userId, result.row.version ?? null, retryOpId);
        const finalRow = retryRes.row ?? merged;
        const finalSig = JSON.stringify(finalRow);
        const currentDirty = dirtyPagesMap.get(p.id);
        if (!currentDirty || JSON.stringify(currentDirty) === batchSignatures.get(p.id)) {
          dirtyPagesMap.delete(p.id);
          syncedPagesMap.set(p.id, finalSig);
          syncedPageObjectsMap.set(p.id, finalRow);
          emitSavedPageMeta(finalRow);
        }
        inFlightPageIds.delete(p.id);
        removeSyncOp(userId, opId);
        continue;
      }

      const savedRow = result.row ?? p;
      const currentDirty = dirtyPagesMap.get(p.id);
      if (currentDirty && JSON.stringify(currentDirty) === batchSignatures.get(p.id)) {
        dirtyPagesMap.delete(p.id);
        syncedPagesMap.set(p.id, JSON.stringify(savedRow));
        syncedPageObjectsMap.set(p.id, savedRow);
        emitSavedPageMeta(savedRow);
      }
      inFlightPageIds.delete(p.id);
      removeSyncOp(userId, opId);
    }
    pageRetryCount = 0;
    setSyncStatus({
      kind: hadConflict ? "conflict" : "synced",
      pendingCount: dirtyPagesMap.size,
      lastSyncedAt: Date.now(),
      message: hadConflict ? "Merged concurrent edit" : undefined,
    });
  } catch (err) {
    console.warn("[storage] Supabase pages save failed, will retry:", err);
    setSyncStatus({
      kind: typeof navigator !== "undefined" && !navigator.onLine ? "offline" : "failed",
      pendingCount: dirtyPagesMap.size,
      message: err instanceof Error ? err.message : "Sync failed",
    });
    pageRetryCount = Math.min(pageRetryCount + 1, 5);
    const backoff = Math.min(1000 * Math.pow(2, pageRetryCount), 10000);
    if (pageSyncTimer) clearTimeout(pageSyncTimer);
    pageSyncTimer = setTimeout(() => {
      void performPagesSync(userId);
    }, backoff);
  } finally {
    inFlightPageIds.clear();
    isSavingPages = false;
    // If more edits occurred during save, trigger next batch
    if (dirtyPagesMap.size > 0 && !pageSyncTimer) {
      schedulePagesSync(userId, 400);
    }
  }
}

function schedulePagesSync(userId: string, delay = 800) {
  if (pageSyncTimer) clearTimeout(pageSyncTimer);
  pageSyncTimer = setTimeout(() => {
    pageSyncTimer = null;
    void performPagesSync(userId);
  }, delay);
}

async function performChatsSync(userId: string) {
  if (isSavingChats || dirtyChatsMap.size === 0) return;

  const batch = Array.from(dirtyChatsMap.values());
  const batchSignatures = new Map<string, string>();
  for (const c of batch) {
    batchSignatures.set(c.id, JSON.stringify(c));
  }

  isSavingChats = true;
  EgressMonitor.logEvent("dirty_sync", "ai_chats", { count: batch.length, chatIds: batch.map((c) => c.id) });

  try {
    await saveAIChats(batch, userId);

    for (const c of batch) {
      const currentDirty = dirtyChatsMap.get(c.id);
      if (currentDirty && JSON.stringify(currentDirty) === batchSignatures.get(c.id)) {
        dirtyChatsMap.delete(c.id);
        syncedChatsMap.set(c.id, batchSignatures.get(c.id)!);
      }
    }
    chatRetryCount = 0;
  } catch (err) {
    console.warn("[storage] Supabase chats save failed, will retry:", err);
    chatRetryCount = Math.min(chatRetryCount + 1, 5);
    const backoff = Math.min(1000 * Math.pow(2, chatRetryCount), 10000);
    if (chatSyncTimer) clearTimeout(chatSyncTimer);
    chatSyncTimer = setTimeout(() => {
      void performChatsSync(userId);
    }, backoff);
  } finally {
    isSavingChats = false;
    if (dirtyChatsMap.size > 0 && !chatSyncTimer) {
      scheduleChatsSync(userId, 400);
    }
  }
}

function scheduleChatsSync(userId: string, delay = 800) {
  if (chatSyncTimer) clearTimeout(chatSyncTimer);
  chatSyncTimer = setTimeout(() => {
    chatSyncTimer = null;
    void performChatsSync(userId);
  }, delay);
}

export async function flushStorageSync() {
  if (pageSyncTimer) {
    clearTimeout(pageSyncTimer);
    pageSyncTimer = null;
  }
  if (chatSyncTimer) {
    clearTimeout(chatSyncTimer);
    chatSyncTimer = null;
  }

  const userId = getUserId();
  if (!userId) return;

  const promises: Promise<void>[] = [];
  if (dirtyPagesMap.size > 0) {
    promises.push(performPagesSync(userId));
  }
  if (dirtyChatsMap.size > 0) {
    promises.push(performChatsSync(userId));
  }

  await Promise.allSettled(promises);
}

/** True when a pages/chats write batch is queued, in flight, or awaiting a retry. */
export function hasPendingSyncWrites(): boolean {
  return dirtyPagesMap.size > 0 || dirtyChatsMap.size > 0 || isSavingPages || isSavingChats;
}

/**
 * Drop the in-memory dirty queues without writing them (retry timers are
 * cancelled too). Only for logout when the flush could NOT be verified — the
 * pages remain in localStorage, so the next login's DB-first restore merges
 * them back and re-syncs. Prevents an unflushed page from one account leaking
 * into a later session's sync under a different user_id.
 */
export function discardPendingSyncWrites() {
  if (pageSyncTimer) { clearTimeout(pageSyncTimer); pageSyncTimer = null; }
  if (chatSyncTimer) { clearTimeout(chatSyncTimer); chatSyncTimer = null; }
  dirtyPagesMap.clear();
  dirtyChatsMap.clear();
  lastPagesSnapshot = null;
  lastChatsSnapshot = null;
}

/**
 * Flush pending writes and WAIT until the dirty queues are actually empty —
 * unlike flushStorageSync, which resolves even when the upsert failed and was
 * handed to the retry backoff. Used by logout, where the flush must be
 * verified complete before local state is destroyed. Returns true only when
 * every queued write reached Supabase within `timeoutMs`.
 */
export async function flushStorageSyncVerified(timeoutMs = 1200): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  do {
    await flushStorageSync();
    if (!hasPendingSyncWrites()) return true;
    await new Promise((r) => setTimeout(r, 100));
  } while (Date.now() < deadline);
  return !hasPendingSyncWrites();
}

if (typeof window !== "undefined") {
  window.addEventListener("beforeunload", () => {
    void flushStorageSync();
  });
  window.addEventListener("online", () => {
    void flushStorageSync();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      void flushStorageSync();
    }
  });
}

export function storageApi() {
  const fallback = {
    async get(key: string) {
      return { value: localStorage.getItem(key) };
    },
    async set(key: string, value: string) {
      if (key === "pages" && value === lastPagesSnapshot) return { ok: true };
      if (key === "aiChats" && value === lastChatsSnapshot) return { ok: true };
      localStorage.setItem(key, value);
      if (key === "pages") lastPagesSnapshot = value;
      if (key === "aiChats") lastChatsSnapshot = value;

      const userId = getUserId();
      if (!userId) return { ok: true };

      if (key === "pages") {
        try {
          const pages = JSON.parse(value);
          if (Array.isArray(pages)) {
            let hasDirty = false;
            for (const p of pages) {
              if (!p?.id) continue;
              const sig = JSON.stringify(p);
              if (syncedPagesMap.get(p.id) !== sig) {
                dirtyPagesMap.set(p.id, p);
                hasDirty = true;
              }
            }
            if (hasDirty) {
              schedulePagesSync(userId);
            }
          }
        } catch (e) {
          console.warn("storage: failed to parse and sync dirty pages", e);
        }
      }

      if (key === "aiChats") {
        // AI chats are stored 100% locally on device / browser cache (instant, offline-first, private)
        try {
          localStorage.setItem("noska_ai_chats", value);
        } catch {}
      }

      return { ok: true };
    },
  };
  return (window as unknown as { storage?: typeof fallback }).storage || fallback;
}
