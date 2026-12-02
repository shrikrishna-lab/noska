/**
 * Durable IndexedDB store for Noska real offline mode:
 * - `outbox`: ordered pending mutations (never silently drops oldest like localStorage)
 * - `pageCache`: last-known server snapshots for offline reads
 */
import type { Page } from "./supabaseService";

export interface OutboxMutation {
  id: string;
  pageId: string;
  userId: string;
  type: "block_update" | "block_insert" | "block_delete" | "block_move" | "page_update";
  payload: Record<string, unknown>;
  timestamp: number;
  baseVersion?: string;
  retryCount: number;
}

const DB_NAME = "noska_offline_v1";
const DB_VERSION = 1;
const STORE_OUTBOX = "outbox";
const STORE_PAGES = "pageCache";

let dbPromise: Promise<IDBDatabase> | null = null;

function openOfflineDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("IndexedDB unavailable"));
  }
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_OUTBOX)) {
          const outbox = db.createObjectStore(STORE_OUTBOX, { keyPath: "id" });
          outbox.createIndex("by_timestamp", "timestamp", { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_PAGES)) {
          db.createObjectStore(STORE_PAGES, { keyPath: "id" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error("IndexedDB open failed"));
    });
  }
  return dbPromise;
}

export async function idbReadOutbox(): Promise<OutboxMutation[]> {
  try {
    const db = await openOfflineDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_OUTBOX, "readonly");
      const req = tx.objectStore(STORE_OUTBOX).getAll();
      req.onsuccess = () => {
        const rows = (req.result ?? []) as OutboxMutation[];
        rows.sort((a, b) => a.timestamp - b.timestamp);
        resolve(rows);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function idbReplaceOutbox(items: OutboxMutation[]): Promise<void> {
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_OUTBOX, "readwrite");
      const store = tx.objectStore(STORE_OUTBOX);
      store.clear();
      for (const item of items) store.put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore if IDB unavailable (SSR/test)
  }
}

export async function idbCachePages(pages: Page[]): Promise<void> {
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PAGES, "readwrite");
      const store = tx.objectStore(STORE_PAGES);
      const cachedAt = Date.now();
      for (const p of pages.slice(0, 500)) {
        if (!p.id) continue;
        store.put({ id: p.id, page: p, cachedAt });
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // non-fatal
  }
}

export async function idbGetCachedPage(pageId: string): Promise<{ page: Page; cachedAt: number } | null> {
  try {
    const db = await openOfflineDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_PAGES, "readonly");
      const req = tx.objectStore(STORE_PAGES).get(pageId);
      req.onsuccess = () => resolve((req.result as { page: Page; cachedAt: number }) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function idbGetAllCachedPages(): Promise<Page[]> {
  try {
    const db = await openOfflineDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_PAGES, "readonly");
      const req = tx.objectStore(STORE_PAGES).getAll();
      req.onsuccess = () => {
        const rows = (req.result as Array<{ page?: Page }> | undefined) ?? [];
        resolve(rows.map((r) => r.page).filter((p): p is Page => Boolean(p && p.id)));
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}
