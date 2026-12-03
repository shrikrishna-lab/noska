import { supabase } from "./supabase";
import type { Event } from "../components/ui/event-manager";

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

async function upsertEventToDb(ev: Event, workspaceId?: string | null): Promise<void> {
  const userId = await getCurrentAuthUserId();
  if (!userId) return;
  try {
    await (supabase.from("calendar_events" as any) as any).upsert({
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
      meeting_id: (ev as any).meetingId ?? null,
      tags: ev.tags || [],
      updated_at: new Date().toISOString(),
    }, { onConflict: "id" });
  } catch {
    // Graceful localStorage fallback when offline or migration not yet applied
  }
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
    const dbEvents: Event[] = data.map((row: any) => ({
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
    }));
    // Merge DB + any unsynced local items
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
