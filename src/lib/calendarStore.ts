import { supabase } from "./supabase";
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

function writeCalendarEventsLocal(events: Event[], storageKey: string): void {
  try {
    localStorage.setItem(storageKey, JSON.stringify(events));
  } catch { /* ignore */ }
  notifyCalendarEventsChanged();
}

async function getCurrentAuthUserId(): Promise<string | null> {
  try {
    const { data } = await supabase.auth.getUser();
    return data?.user?.id ?? null;
  } catch {
    return null;
  }
}

function detectedTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

function mapEventToDbRow(ev: Event, userId: string, workspaceId?: string | null) {
  const anyEv = ev as any;
  return {
    id: ev.id,
    user_id: userId,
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
    updated_at: new Date().toISOString(),
  };
}

function mapDbRowToEvent(row: any): Event {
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
    tags: Array.isArray(row.tags) ? row.tags : [],
    ...(row.source ? { source: row.source } : {}),
    ...(row.source_event_id ? { sourceEventId: row.source_event_id } : {}),
    ...(row.source_calendar_id ? { sourceCalendarId: row.source_calendar_id } : {}),
    ...(Array.isArray(row.attendees) ? { attendees: row.attendees } : {}),
    ...(row.recurrence_rule ? { recurrenceRule: row.recurrence_rule } : {}),
    ...(row.timezone ? { timezone: row.timezone } : {}),
  } as Event;
}

async function upsertEventToDb(ev: Event, workspaceId?: string | null): Promise<void> {
  const userId = await getCurrentAuthUserId();
  if (!userId) return;
  try {
    await (supabase.from("calendar_events" as any) as any).upsert(
      mapEventToDbRow(ev, userId, workspaceId),
      { onConflict: "id" }
    );
  } catch {
    // Graceful localStorage fallback when offline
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
  };
  const next = [...events.filter((e) => e.id !== newEv.id), newEv];
  writeCalendarEventsLocal(next, storageKey);
  void upsertEventToDb(newEv, workspaceId);
  return newEv;
}

export function updateCalendarEvent(
  id: string,
  updated: Partial<Event>,
  storageKey: string = CALENDAR_STORAGE_KEY,
  workspaceId?: string | null
): void {
  const events = loadCalendarEvents(storageKey);
  let updatedEvent: Event | null = null;
  const next = events.map((e) => {
    if (e.id === id) {
      updatedEvent = { ...e, ...updated };
      return updatedEvent;
    }
    return e;
  });
  writeCalendarEventsLocal(next, storageKey);
  if (updatedEvent) {
    void upsertEventToDb(updatedEvent, workspaceId);
  }
}

/** Single batched local + Supabase DB upsert (used by Rebalance). */
export async function batchUpsertCalendarEvents(
  updatedEvents: Event[],
  storageKey: string = CALENDAR_STORAGE_KEY,
  workspaceId?: string | null
): Promise<void> {
  if (updatedEvents.length === 0) return;
  const byId = new Map<string, Event>();
  for (const ev of loadCalendarEvents(storageKey)) byId.set(ev.id, ev);
  for (const ev of updatedEvents) byId.set(ev.id, ev);
  writeCalendarEventsLocal(Array.from(byId.values()), storageKey);

  const userId = await getCurrentAuthUserId();
  if (!userId) return;
  try {
    const rows = updatedEvents.map((ev) => mapEventToDbRow(ev, userId, workspaceId));
    await (supabase.from("calendar_events" as any) as any).upsert(rows, { onConflict: "id" });
  } catch {
    // Graceful localStorage fallback when offline
  }
}

export function deleteCalendarEvent(
  id: string,
  storageKey: string = CALENDAR_STORAGE_KEY
): void {
  const next = loadCalendarEvents(storageKey).filter((e) => e.id !== id);
  writeCalendarEventsLocal(next, storageKey);
  void (async () => {
    const userId = await getCurrentAuthUserId();
    if (!userId) return;
    try {
      await (supabase.from("calendar_events" as any) as any)
        .delete()
        .eq("id", id)
        .eq("user_id", userId);
    } catch { /* ignore */ }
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
  const userId = await getCurrentAuthUserId();
  if (!userId) return local;
  try {
    let query = (supabase.from("calendar_events" as any) as any)
      .select("*")
      .eq("user_id", userId)
      .gte("end_time", startIso)
      .lte("start_time", endIso)
      .order("start_time", { ascending: true });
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

export async function fetchCalendarEventsFromDb(
  workspaceId?: string | null
): Promise<Event[]> {
  const storageKey = calendarKeyFor(workspaceId);
  const local = loadCalendarEvents(storageKey);
  const userId = await getCurrentAuthUserId();
  if (!userId) return local;
  try {
    let query = (supabase.from("calendar_events" as any) as any)
      .select("*")
      .eq("user_id", userId)
      .order("start_time", { ascending: true });
    if (workspaceId) {
      query = query.eq("workspace_id", workspaceId);
    } else {
      query = query.is("workspace_id", null);
    }
    const { data, error } = await query;
    if (error || !Array.isArray(data)) return local;
    const dbEvents: Event[] = data.map(mapDbRowToEvent);
    const byId = new Map<string, Event>();
    for (const ev of local) byId.set(ev.id, ev);
    for (const ev of dbEvents) byId.set(ev.id, ev);
    const merged = Array.from(byId.values());
    writeCalendarEventsLocal(merged, storageKey);
    return merged;
  } catch {
    return local;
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

  const userId = await getCurrentAuthUserId();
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
