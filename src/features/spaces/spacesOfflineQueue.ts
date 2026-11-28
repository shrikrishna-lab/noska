/**
 * spacesOfflineQueue.ts
 *
 * Offline write queue for Noska Spaces widgets.
 * Mutations that cannot be dispatched (offline / Tauri unavailable) are
 * persisted to localStorage and flushed in FIFO order when the network
 * returns. Each mutation carries an opId (idempotent) so duplicates are
 * safely ignored by the hub.
 */

import { type SpacesMutationPayload, createOpId } from "./spacesSync";

const QUEUE_STORAGE_KEY = "noska_spaces_offline_queue_v1";
const MAX_QUEUE_SIZE = 200; // safety cap – oldest entries are dropped

export type QueuedMutation = SpacesMutationPayload & { queuedAt: string };

function persist(queue: QueuedMutation[]): void {
  try {
    localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(queue));
  } catch {
    // quota exceeded – drop oldest half and retry once
    try {
      const half = queue.slice(Math.floor(queue.length / 2));
      localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(half));
    } catch {
      // give up
    }
  }
}

function load(): QueuedMutation[] {
  try {
    const raw = localStorage.getItem(QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is QueuedMutation =>
        typeof item === "object" &&
        item !== null &&
        typeof item.opId === "string" &&
        typeof item.type === "string",
    );
  } catch {
    return [];
  }
}

export class OfflineWriteQueue {
  private queue: QueuedMutation[] = load();

  /** Current number of pending mutations. */
  size(): number {
    return this.queue.length;
  }

  /** Add a mutation to the queue. If opId already present, skip (idempotent). */
  enqueue(mutation: SpacesMutationPayload): void {
    const opId = mutation.opId ?? createOpId();
    if (this.queue.some((m) => m.opId === opId)) return; // already queued
    const entry: QueuedMutation = {
      ...mutation,
      opId,
      queuedAt: new Date().toISOString(),
    };
    this.queue.push(entry);
    // Trim to cap
    if (this.queue.length > MAX_QUEUE_SIZE) {
      this.queue = this.queue.slice(this.queue.length - MAX_QUEUE_SIZE);
    }
    persist(this.queue);
  }

  /**
   * Flush all queued mutations in FIFO order using `dispatchFn`.
   * Mutations that succeed are removed from the queue.
   * On first failure, stops and persists remaining (retry on next flush).
   */
  async flush(
    dispatchFn: (payload: SpacesMutationPayload) => Promise<void>,
  ): Promise<void> {
    while (this.queue.length > 0) {
      const head = this.queue[0];
      try {
        await dispatchFn(head);
        this.queue.shift();
        persist(this.queue);
      } catch {
        // Network still down or dispatch failed — stop, retry later
        break;
      }
    }
  }

  /** Remove all queued mutations (e.g. on sign-out). */
  clear(): void {
    this.queue = [];
    try {
      localStorage.removeItem(QUEUE_STORAGE_KEY);
    } catch {
      // ignore
    }
  }

  /** Peek at the current queue (for tests / diagnostics). */
  peek(): readonly QueuedMutation[] {
    return this.queue;
  }
}

/** Module-level singleton shared within a widget window. */
export const offlineQueue = new OfflineWriteQueue();
