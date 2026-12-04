import { getAuthUserId, isUuid, supabase } from "./supabase";
import type { Event } from "../components/ui/event-manager";

export type CalendarEventSource = "noska" | "google" | "notion" | "wispr";

export const CALENDAR_STORAGE_KEY = "noska_calendar_events";
export const CALENDAR_EVENTS_CHANGED_EVENT = "noska:calendar-events-changed";

export function calendarKeyFor(workspaceId?: string | null): string {
  return workspaceId ? `${CALENDAR_STORAGE_KEY}_${workspaceId}` : CALENDAR_STORAGE_KEY;
}

function notifyCalendarEventsChanged(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(CALENDAR_EVENTS_CHANGED_EVENT));
  }
}

export function subscribeCalendarEvents(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key?.startsWith(CALENDAR_STORAGE_KEY)) callback();
  };
  window.addEventListener(CALENDAR_EVENTS_CHANGED_EVENT, callback);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CALENDAR_EVENTS_CHANGED_EVENT, callback);
    window.removeEventListener("storage", onStorage);
  };
}

export function loadCalendarEvents(storageKey: string = CALENDAR_STORAGE_KEY): Event[] {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return [];
    return (JSON.parse(raw) as any[]).map((e) => ({
      ...e,
      startTime: new Date(e.startTime),
      endTime: new Date(e.endTime),
    }));
  } catch {
    return [];
  }
}

let calendarMutationRevision = 0;

function writeCalendarEventsLocal(events: Event[], storageKey: string, bumpMutation = true): void {
  if (bumpMutation) calendarMutationRevision++;
  try {
    localStorage.setItem(storageKey, JSON.stringify(events));
  } catch { /* ignore */ }
  notifyCalendarEventsChanged();
}

interface PendingSyncState {
  ownerId: string | null;
  upserts: Record<string, number>;
  deletes: string[];
  synced: string[];
}

function pendingKeyFor(storageKey: string): string {
  return `${storageKey}:sync_state`;
}

function loadPendingState(storageKey: string): PendingSyncState {
  try {
    const raw = localStorage.getItem(pendingKeyFor(storageKey));
    if (!raw) return { ownerId: null, upserts: {}, deletes: [], synced: [] };
    const parsed = JSON.parse(raw) as Partial<PendingSyncState>;
    const upserts: Record<string, number> =
      parsed.upserts && !Array.isArray(parsed.upserts) && typeof parsed.upserts === "object"
        ? (parsed.upserts as Record<string, number>)
        : {};
    if (Array.isArray(parsed.upserts)) {
      for (const id of parsed.upserts as unknown as string[]) upserts[id] = 1;
    }
    return {
      ownerId: typeof parsed.ownerId === "string" ? parsed.ownerId : null,
      upserts,
      deletes: Array.isArray(parsed.deletes) ? parsed.deletes : [],
      synced: Array.isArray(parsed.synced) ? parsed.synced : [],
    };
  } catch {
    return { ownerId: null, upserts: {}, deletes: [], synced: [] };
  }
}

function savePendingState(storageKey: string, state: PendingSyncState): void {
  try {
    localStorage.setItem(pendingKeyFor(storageKey), JSON.stringify(state));
  } catch { /* ignore */ }
}

function loadPendingStateForUser(storageKey: string, userId: string): PendingSyncState {
  const st = loadPendingState(storageKey);
  if (st.ownerId && st.ownerId !== userId) {
    // Reject queue initiated by a different account
    const reset: PendingSyncState = { ownerId: userId, upserts: {}, deletes: [], synced: [] };
    savePendingState(storageKey, reset);
    return reset;
  }
  return st;
}

function markPendingUpserts(storageKey: string, ids: string[], ownerId?: string | null): Record<string, number> {
  const versions: Record<string, number> = {};
  if (ids.length === 0) return versions;
  const st = loadPendingState(storageKey);
  const effectiveOwner = ownerId ?? st.ownerId;
  const upserts: Record<string, number> =
    st.ownerId && effectiveOwner && st.ownerId !== effectiveOwner ? {} : { ...st.upserts };
  const deletes = new Set(st.ownerId && effectiveOwner && st.ownerId !== effectiveOwner ? [] : st.deletes);
  for (const id of ids) {
    const nextVer = (upserts[id] ?? 0) + 1;
    upserts[id] = nextVer;
    versions[id] = nextVer;
    deletes.delete(id);
  }
  savePendingState(storageKey, { ownerId: effectiveOwner ?? null, upserts, deletes: [...deletes], synced: st.synced });
  return versions;
}

function markUpsertsAcked(storageKey: string, versions: Record<string, number>, ownerId?: string | null): void {
  const ids = Object.keys(versions);
  if (ids.length === 0) return;
  const st = loadPendingState(storageKey);
  const upserts = { ...st.upserts };
  const synced = new Set(st.synced);
  for (const id of ids) {
    // Only clear pending work if the acknowledged version matches the latest queued mutation
    if (upserts[id] === versions[id]) {
      delete upserts[id];
    }
    synced.add(id);
  }
  savePendingState(storageKey, { ownerId: ownerId ?? st.ownerId, upserts, deletes: st.deletes, synced: [...synced] });
}

function markPendingDelete(storageKey: string, id: string, ownerId?: string | null): void {
  const st = loadPendingState(storageKey);
  const upserts = { ...st.upserts };
  const deletes = new Set(st.deletes);
  delete upserts[id];
  deletes.add(id);
  savePendingState(storageKey, { ownerId: ownerId ?? st.ownerId, upserts, deletes: [...deletes], synced: st.synced });
}

function markDeleteAcked(storageKey: string, id: string): void {
  const st = loadPendingState(storageKey);
  const deletes = new Set(st.deletes);
  const synced = new Set(st.synced);
  deletes.delete(id);
  synced.delete(id);
  savePendingState(storageKey, { ownerId: st.ownerId, upserts: st.upserts, deletes: [...deletes], synced: [...synced] });
}

export function clearCalendarCaches(): void {
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(CALENDAR_STORAGE_KEY)) keysToRemove.push(k);
    }
    for (const k of keysToRemove) localStorage.removeItem(k);
  } catch { /* ignore */ }
}

function detectedTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

const METADATA_KEYS = [
  "progress",
  "priority",
  "subtasks",
  "milestone",
  "recurring",
  "recurrenceEnd",
  "timeSpentMinutes",
  "wordCount",
  "isCreatedPage",
  "stressScore",
  "location",
  "meetingUrl",
  "etag",
  "googleUpdatedAt",
  "calendarColor",
  "calendarSummary",
  "lastSyncedAt",
  "allDay",
  "attendeeDetails",
  "googleStatus",
] as const;

function mapEventToDbRow(ev: Event, userId: string, workspaceId?: string | null) {
  const anyEv = ev as any;
  const metadata: Record<string, unknown> = {};
  for (const key of METADATA_KEYS) {
    if (anyEv[key] !== undefined) metadata[key] = anyEv[key];
  }
  return {
    id: ev.id,
    ...(isUuid(userId) ? { user_id: userId } : {}),
    workspace_id: workspaceId ?? null,
    title: ev.title,
    description: ev.description || "",
    start_time: new Date(ev.startTime).toISOString(),
    end_time: new Date(ev.endTime).toISOString(),
    color: ev.color || "blue",
    category: ev.category || "Tasks",
    status: ev.status || "confirmed",
    reminder: Boolean(ev.reminder),
    reminder_minutes: ev.reminderMinutes ?? 15,
    page_id: ev.pageId ?? null,
    meeting_id: anyEv.meetingId ?? null,
    tags: ev.tags || [],
    source: (anyEv.source as CalendarEventSource) || "noska",
    source_event_id: anyEv.sourceEventId ?? null,
    source_calendar_id: anyEv.sourceCalendarId ?? null,
    attendees: Array.isArray(anyEv.attendees) ? anyEv.attendees : [],
    recurrence_rule: anyEv.recurrenceRule ?? null,
    timezone: anyEv.timezone || detectedTimezone(),
    metadata,
    updated_at: typeof anyEv.updatedAt === "string" ? anyEv.updatedAt : new Date().toISOString(),
  };
}

function mapDbRowToEvent(row: any): Event {
  const meta = row.metadata && typeof row.metadata === "object" ? row.metadata : {};
  const metaFields: Record<string, unknown> = {};
  for (const key of METADATA_KEYS) {
    if (meta[key] !== undefined) metaFields[key] = meta[key];
  }
  return {
    id: row.id,
    title: row.title,
    description: row.description || "",
    startTime: new Date(row.start_time),
    endTime: new Date(row.end_time),
    color: row.color || "blue",
    category: row.category || "Tasks",
    status: row.status || "confirmed",
    reminder: Boolean(row.reminder),
    reminderMinutes: row.reminder_minutes ?? 15,
    pageId: row.page_id ?? undefined,
    ...(row.meeting_id ? { meetingId: row.meeting_id } : {}),
    tags: Array.isArray(row.tags) ? row.tags : [],
    ...(row.source ? { source: row.source } : {}),
    ...(row.source_event_id ? { sourceEventId: row.source_event_id } : {}),
    ...(row.source_calendar_id ? { sourceCalendarId: row.source_calendar_id } : {}),
    ...(Array.isArray(row.attendees) ? { attendees: row.attendees } : {}),
    ...(row.recurrence_rule ? { recurrenceRule: row.recurrence_rule } : {}),
    ...(row.timezone ? { timezone: row.timezone } : {}),
    ...(row.updated_at ? { updatedAt: row.updated_at } : {}),
    ...metaFields,
  } as Event;
}

async function upsertEventToDb(
  ev: Event,
  workspaceId?: string | null,
  storageKey: string = CALENDAR_STORAGE_KEY,
  versions?: Record<string, number>
): Promise<boolean> {
  const userId = await getAuthUserId();
  if (!userId) return false;
  const st = loadPendingStateForUser(storageKey, userId);
  if (!st.ownerId) {
    savePendingState(storageKey, { ...st, ownerId: userId });
  }
  try {
    const { error } = await (supabase.from("calendar_events" as any) as any).upsert(
      mapEventToDbRow(ev, userId, workspaceId),
      { onConflict: "id" }
    );
    if (error) {
      console.warn("[calendarStore] upsert failed:", error.message);
      return false;
    }
    const ackVersions = versions ?? { [ev.id]: st.upserts[ev.id] ?? 1 };
    markUpsertsAcked(storageKey, ackVersions, userId);
    return true;
  } catch {
    return false;
  }
}

export function hasCalendarConflict(
  startTime: Date,
  endTime: Date,
  storageKey: string = CALENDAR_STORAGE_KEY,
  excludeEventId?: string
): boolean {
  const s = new Date(startTime).getTime();
  const e = new Date(endTime).getTime();
  if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) return false;
  const events = loadCalendarEvents(storageKey);
  return events.some((ev) => {
    if (excludeEventId && ev.id === excludeEventId) return false;
    const es = new Date(ev.startTime).getTime();
    const ee = new Date(ev.endTime).getTime();
    return s < ee && e > es;
  });
}

export function saveCalendarEvent(
  event: Omit<Event, "id"> & { id?: string },
  storageKey: string = CALENDAR_STORAGE_KEY,
  workspaceId?: string | null
): Event {
  const events = loadCalendarEvents(storageKey);
  const newEv: Event = {
    ...event,
    id: event.id || `ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    updatedAt: new Date().toISOString(),
  } as Event;
  const next = [...events.filter((e) => e.id !== newEv.id), newEv];
  const versions = markPendingUpserts(storageKey, [newEv.id]);
  writeCalendarEventsLocal(next, storageKey);
  void upsertEventToDb(newEv, workspaceId, storageKey, versions);
  return newEv;
}

export function updateCalendarEvent(
  id: string,
  updated: Partial<Event>,
  storageKey: string = CALENDAR_STORAGE_KEY,
  workspaceId?: string | null
): Promise<boolean> {
  const events = loadCalendarEvents(storageKey);
  let updatedEvent: Event | null = null;
  const nowIso = new Date().toISOString();
  const next = events.map((e) => {
    if (e.id === id) {
      updatedEvent = { ...e, ...updated, updatedAt: nowIso } as Event;
      return updatedEvent;
    }
    return e;
  });
  if (!updatedEvent) {
    return Promise.resolve(false);
  }
  const versions = markPendingUpserts(storageKey, [id]);
  writeCalendarEventsLocal(next, storageKey);
  return upsertEventToDb(updatedEvent, workspaceId, storageKey, versions);
}

/** Single batched local + Supabase DB upsert (used by Rebalance). */
export async function batchUpsertCalendarEvents(
  updatedEvents: Event[],
  storageKey: string = CALENDAR_STORAGE_KEY,
  workspaceId?: string | null
): Promise<boolean> {
  if (updatedEvents.length === 0) return true;
  const nowIso = new Date().toISOString();
  const stamped = updatedEvents.map((ev) => ({ ...ev, updatedAt: nowIso } as Event));
  const byId = new Map<string, Event>();
  for (const ev of loadCalendarEvents(storageKey)) byId.set(ev.id, ev);
  for (const ev of stamped) byId.set(ev.id, ev);
  const ids = stamped.map((ev) => ev.id);
  const versions = markPendingUpserts(storageKey, ids);
  writeCalendarEventsLocal(Array.from(byId.values()), storageKey);

  const userId = await getAuthUserId();
  if (!userId) return false;
  try {
    const rows = stamped.map((ev) => mapEventToDbRow(ev, userId, workspaceId));
    const { error } = await (supabase.from("calendar_events" as any) as any).upsert(rows, { onConflict: "id" });
    if (error) {
      console.warn("[calendarStore] batch upsert failed:", error.message);
      return false;
    }
    markUpsertsAcked(storageKey, versions, userId);
    return true;
  } catch {
    return false;
  }
}

/**
 * Reconcile external calendar events (e.g. source='google') for a synced
 * time window and calendar list: upserts active events and removes any
 * previously-synced events in that window that were deleted or cancelled.
 */
export async function reconcileExternalCalendarSource(opts: {
  source: CalendarEventSource;
  events: Event[];
  windowStart: Date;
  windowEnd: Date;
  calendarIds?: string[];
  workspaceId?: string | null;
}): Promise<{ upserted: number; removed: number }> {
  const storageKey = calendarKeyFor(opts.workspaceId);
  const existing = loadCalendarEvents(storageKey);
  const activeIds = new Set(opts.events.map((e) => e.id));
  const calSet = opts.calendarIds ? new Set(opts.calendarIds) : null;
  const winStartMs = opts.windowStart.getTime();
  const winEndMs = opts.windowEnd.getTime();

  const toRemove: string[] = [];
  for (const ev of existing) {
    const anyEv = ev as any;
    if (anyEv.source !== opts.source) continue;
    if (calSet && anyEv.sourceCalendarId && !calSet.has(String(anyEv.sourceCalendarId))) continue;
    const evStartMs = new Date(ev.startTime).getTime();
    if (!Number.isFinite(evStartMs) || evStartMs < winStartMs || evStartMs > winEndMs) continue;
    if (!activeIds.has(ev.id)) toRemove.push(ev.id);
  }

  if (opts.events.length > 0) {
    await batchUpsertCalendarEvents(opts.events, storageKey, opts.workspaceId);
  }

  if (toRemove.length > 0) {
    const removeSet = new Set(toRemove);
    const next = loadCalendarEvents(storageKey).filter((e) => !removeSet.has(e.id));
    for (const id of toRemove) markPendingDelete(storageKey, id);
    writeCalendarEventsLocal(next, storageKey);
    const userId = await getAuthUserId();
    if (userId) {
      try {
        let delQ = (supabase.from("calendar_events" as any) as any)
          .delete()
          .in("id", toRemove);
        if (isUuid(userId)) delQ = delQ.eq("user_id", userId);
        if (opts.workspaceId) delQ = delQ.eq("workspace_id", opts.workspaceId);
        else delQ = delQ.is("workspace_id", null);
        const { error } = await delQ;
        if (!error) {
          for (const id of toRemove) markDeleteAcked(storageKey, id);
        }
      } catch { /* retry on next fetch */ }
    }
  }

  return { upserted: opts.events.length, removed: toRemove.length };
}

export function deleteCalendarEvent(
  id: string,
  storageKey: string = CALENDAR_STORAGE_KEY
): void {
  const next = loadCalendarEvents(storageKey).filter((e) => e.id !== id);
  markPendingDelete(storageKey, id);
  writeCalendarEventsLocal(next, storageKey);
  void (async () => {
    const userId = await getAuthUserId();
    if (!userId) return;
    try {
      let delQ = (supabase.from("calendar_events" as any) as any)
        .delete()
        .eq("id", id);
      if (isUuid(userId)) delQ = delQ.eq("user_id", userId);
      const { error } = await delQ;
      if (!error) {
        markDeleteAcked(storageKey, id);
      } else {
        console.warn("[calendarStore] delete failed:", error.message);
      }
    } catch { /* retain pending delete for retry */ }
  })();
}

/** Range-scoped, indexed fetch for visible month/week windows. */
export async function fetchCalendarEventsRange(
  startIso: string,
  endIso: string,
  workspaceId?: string | null
): Promise<Event[]> {
  const storageKey = calendarKeyFor(workspaceId);
  const local = loadCalendarEvents(storageKey);
  const userId = await getAuthUserId();
  if (!userId) return local;
  try {
    let query = (supabase.from("calendar_events" as any) as any)
      .select("*")
      .gte("end_time", startIso)
      .lte("start_time", endIso)
      .order("start_time", { ascending: true });
    if (isUuid(userId)) {
      query = query.eq("user_id", userId);
    }
    if (workspaceId) {
      query = query.eq("workspace_id", workspaceId);
    } else {
      query = query.is("workspace_id", null);
    }
    const { data, error } = await query;
    if (error || !Array.isArray(data)) return local;
    return data.map(mapDbRowToEvent);
  } catch {
    return local;
  }
}

async function flushPendingCalendarMutations(
  userId: string,
  storageKey: string,
  workspaceId?: string | null
): Promise<void> {
  const pending = loadPendingStateForUser(storageKey, userId);
  for (const delId of pending.deletes) {
    try {
      let delQ = (supabase.from("calendar_events" as any) as any)
        .delete()
        .eq("id", delId);
      if (isUuid(userId)) delQ = delQ.eq("user_id", userId);
      const { error } = await delQ;
      if (!error) markDeleteAcked(storageKey, delId);
    } catch { /* retry next sync */ }
  }
  const latestPending = loadPendingStateForUser(storageKey, userId);
  const upsertIds = Object.keys(latestPending.upserts);
  if (upsertIds.length > 0) {
    const sentVersions = { ...latestPending.upserts };
    const localById = new Map(loadCalendarEvents(storageKey).map((e) => [e.id, e]));
    const toPush = upsertIds
      .map((id) => localById.get(id))
      .filter((e): e is Event => Boolean(e));
    if (toPush.length > 0) {
      try {
        const rows = toPush.map((ev) => mapEventToDbRow(ev, userId, workspaceId));
        const { error } = await (supabase.from("calendar_events" as any) as any).upsert(rows, { onConflict: "id" });
        if (!error) markUpsertsAcked(storageKey, sentVersions, userId);
      } catch { /* retry next sync */ }
    }
  }
}

function updatedAtMs(ev: Event): number {
  const raw = (ev as any).updatedAt;
  if (typeof raw !== "string") return 0;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : 0;
}

export async function fetchCalendarEventsFromDb(
  workspaceId?: string | null,
  retryDepth = 0
): Promise<Event[]> {
  const storageKey = calendarKeyFor(workspaceId);
  const userId = await getAuthUserId();
  if (!userId) return loadCalendarEvents(storageKey);
  try {
    await flushPendingCalendarMutations(userId, storageKey, workspaceId);
    const revAtStart = calendarMutationRevision;
    const pendingAtQueryStart = loadPendingStateForUser(storageKey, userId);

    let query = (supabase.from("calendar_events" as any) as any)
      .select("*")
      .order("start_time", { ascending: true });
    if (isUuid(userId)) {
      query = query.eq("user_id", userId);
    }
    if (workspaceId) {
      query = query.eq("workspace_id", workspaceId);
    } else {
      query = query.is("workspace_id", null);
    }
    const { data, error } = await query;
    const freshLocal = loadCalendarEvents(storageKey);
    if (error || !Array.isArray(data)) return freshLocal;

    // If local mutations occurred while this query was in flight, do not apply a stale snapshot
    if (calendarMutationRevision !== revAtStart && retryDepth < 2) {
      return fetchCalendarEventsFromDb(workspaceId, retryDepth + 1);
    }

    const dbEvents: Event[] = data.map(mapDbRowToEvent);
    const pendingNow = loadPendingStateForUser(storageKey, userId);
    const pendingDeleteSet = new Set(pendingNow.deletes);
    const pendingUpsertIds = new Set([
      ...Object.keys(pendingAtQueryStart.upserts),
      ...Object.keys(pendingNow.upserts),
    ]);
    const syncedSet = new Set(pendingNow.synced);

    const byId = new Map<string, Event>();
    for (const ev of dbEvents) {
      if (pendingDeleteSet.has(ev.id)) continue;
      byId.set(ev.id, ev);
      syncedSet.add(ev.id);
    }
    for (const ev of freshLocal) {
      if (pendingDeleteSet.has(ev.id)) continue;
      const dbMatch = byId.get(ev.id);
      if (dbMatch) {
        if (pendingUpsertIds.has(ev.id) || updatedAtMs(ev) > updatedAtMs(dbMatch)) {
          byId.set(ev.id, ev);
        }
      } else {
        if (pendingUpsertIds.has(ev.id) || !syncedSet.has(ev.id)) {
          byId.set(ev.id, ev);
        } else {
          syncedSet.delete(ev.id);
        }
      }
    }

    savePendingState(storageKey, {
      ownerId: userId,
      upserts: pendingNow.upserts,
      deletes: pendingNow.deletes,
      synced: [...syncedSet],
    });
    const merged = Array.from(byId.values());
    writeCalendarEventsLocal(merged, storageKey, false);
    return merged;
  } catch {
    return loadCalendarEvents(storageKey);
  }
}

export function subscribeCalendarRealtime(
  workspaceId: string | null | undefined,
  onChange: () => void
): () => void {
  try {
    const channel = supabase
      .channel(`calendar_events_${workspaceId || "personal"}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "calendar_events" },
        () => onChange()
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  } catch {
    return () => {};
  }
}

export function exportCalendarBackupJson(storageKey: string = CALENDAR_STORAGE_KEY): string {
  const events = loadCalendarEvents(storageKey);
  return JSON.stringify({ exportedAt: new Date().toISOString(), storageKey, events }, null, 2);
}

export async function migrateLocalCalendarToDb(
  storageKey: string = CALENDAR_STORAGE_KEY,
  workspaceId?: string | null
): Promise<{ imported: number; skipped: number; failed: number; backupJson: string }> {
  const local = loadCalendarEvents(storageKey);
  const backupJson = exportCalendarBackupJson(storageKey);
  if (local.length === 0) return { imported: 0, skipped: 0, failed: 0, backupJson };

  const userId = await getAuthUserId();
  if (!userId) return { imported: 0, skipped: 0, failed: local.length, backupJson };

  try {
    const rows = local.map((ev) => mapEventToDbRow(ev, userId, workspaceId));
    const { error } = await (supabase.from("calendar_events" as any) as any).upsert(rows, {
      onConflict: "id",
      ignoreDuplicates: true,
    });
    if (error) return { imported: 0, skipped: 0, failed: local.length, backupJson };
    return { imported: rows.length, skipped: 0, failed: 0, backupJson };
  } catch {
    return { imported: 0, skipped: 0, failed: local.length, backupJson };
  }
}
