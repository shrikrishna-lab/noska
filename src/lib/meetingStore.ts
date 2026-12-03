import { supabase } from "./supabase";
import { calendarKeyFor, saveCalendarEvent, deleteCalendarEvent } from "./calendarStore";

export type MeetingPlatform = "google_meet" | "zoom" | "teams" | "noska_room" | "in_person";
export type MeetingStatus = "scheduled" | "in_progress" | "completed" | "cancelled";

export interface MeetingActionItem {
  id: string;
  text: string;
  assignee?: string;
  done: boolean;
  priority?: "High" | "Medium" | "Low";
}

export interface MeetingTranscriptEntry {
  id: string;
  speaker: string;
  text: string;
  timestamp: string;
}

export interface MeetingRecord {
  id: string;
  workspaceId?: string | null;
  title: string;
  description?: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  platform: MeetingPlatform;
  meetingUrl?: string;
  status: MeetingStatus;
  attendees: string[];
  agenda: string[];
  notes: string;
  summary?: string;
  transcript?: MeetingTranscriptEntry[];
  actionItems?: MeetingActionItem[];
  pageId?: string;
  createdAt: string;
  updatedAt: string;
}

const MEETINGS_STORAGE_PREFIX = "noska_meetings_v1";
export const MEETINGS_CHANGED_EVENT = "noska:meetings-changed";

export function meetingsKeyFor(workspaceId?: string | null): string {
  return workspaceId ? `${MEETINGS_STORAGE_PREFIX}_${workspaceId}` : MEETINGS_STORAGE_PREFIX;
}

function notifyMeetingsChanged(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(MEETINGS_CHANGED_EVENT));
  }
}

export function subscribeMeetings(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key?.startsWith(MEETINGS_STORAGE_PREFIX)) callback();
  };
  window.addEventListener(MEETINGS_CHANGED_EVENT, callback);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(MEETINGS_CHANGED_EVENT, callback);
    window.removeEventListener("storage", onStorage);
  };
}

export function loadMeetings(workspaceId?: string | null): MeetingRecord[] {
  try {
    const raw = localStorage.getItem(meetingsKeyFor(workspaceId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeMeetingsLocal(meetings: MeetingRecord[], workspaceId?: string | null): void {
  try {
    localStorage.setItem(meetingsKeyFor(workspaceId), JSON.stringify(meetings));
  } catch { /* ignore */ }
  notifyMeetingsChanged();
}

async function getCurrentAuthUserId(): Promise<string | null> {
  try {
    const { data } = await supabase.auth.getUser();
    return data?.user?.id ?? null;
  } catch {
    return null;
  }
}

async function upsertMeetingToDb(m: MeetingRecord): Promise<void> {
  const userId = await getCurrentAuthUserId();
  if (!userId) return;
  try {
    await (supabase.from("meetings" as any) as any).upsert({
      id: m.id,
      user_id: userId,
      workspace_id: m.workspaceId ?? null,
      title: m.title,
      description: m.description || "",
      start_time: new Date(m.startTime).toISOString(),
      end_time: new Date(m.endTime).toISOString(),
      duration_minutes: m.durationMinutes,
      platform: m.platform,
      meeting_url: m.meetingUrl || "",
      status: m.status,
      attendees: m.attendees || [],
      agenda: m.agenda || [],
      notes: m.notes || "",
      summary: m.summary || "",
      transcript: m.transcript || [],
      action_items: m.actionItems || [],
      page_id: m.pageId ?? null,
      updated_at: new Date().toISOString(),
    }, { onConflict: "id" });
  } catch { /* ignore offline/schema */ }
}

function syncMeetingCalendarEvent(m: MeetingRecord): void {
  const calKey = calendarKeyFor(m.workspaceId);
  if (m.status === "cancelled") {
    deleteCalendarEvent(`meeting-${m.id}`, calKey);
    return;
  }
  saveCalendarEvent({
    id: `meeting-${m.id}`,
    title: m.title,
    description: m.description || (m.agenda.length > 0 ? `Agenda: ${m.agenda.join(" • ")}` : "Scheduled meeting"),
    startTime: new Date(m.startTime),
    endTime: new Date(m.endTime),
    color: "purple",
    category: "Meetings",
    status: m.status === "completed" ? "done" : "confirmed",
    reminder: true,
    reminderMinutes: 15,
    pageId: m.pageId,
  }, calKey, m.workspaceId);
}

export function createMeeting(
  input: Omit<MeetingRecord, "id" | "createdAt" | "updatedAt">,
  workspaceId?: string | null
): MeetingRecord {
  const nowIso = new Date().toISOString();
  const meeting: MeetingRecord = {
    ...input,
    id: `mtg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    workspaceId: workspaceId ?? input.workspaceId ?? null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  const current = loadMeetings(workspaceId);
  writeMeetingsLocal([meeting, ...current], workspaceId);
  syncMeetingCalendarEvent(meeting);
  void upsertMeetingToDb(meeting);
  return meeting;
}

export function updateMeeting(
  id: string,
  patch: Partial<MeetingRecord>,
  workspaceId?: string | null
): MeetingRecord | null {
  const current = loadMeetings(workspaceId);
  let updated: MeetingRecord | null = null;
  const next = current.map((m) => {
    if (m.id === id) {
      updated = { ...m, ...patch, updatedAt: new Date().toISOString() };
      return updated;
    }
    return m;
  });
  if (updated) {
    writeMeetingsLocal(next, workspaceId);
    syncMeetingCalendarEvent(updated);
    void upsertMeetingToDb(updated);
  }
  return updated;
}

export function deleteMeeting(id: string, workspaceId?: string | null): void {
  const next = loadMeetings(workspaceId).filter((m) => m.id !== id);
  writeMeetingsLocal(next, workspaceId);
  deleteCalendarEvent(`meeting-${id}`, calendarKeyFor(workspaceId));
  void (async () => {
    const userId = await getCurrentAuthUserId();
    if (!userId) return;
    try {
      await (supabase.from("meetings" as any) as any)
        .delete()
        .eq("id", id)
        .eq("user_id", userId);
    } catch { /* ignore */ }
  })();
}

export async function fetchMeetingsFromDb(workspaceId?: string | null): Promise<MeetingRecord[]> {
  const local = loadMeetings(workspaceId);
  const userId = await getCurrentAuthUserId();
  if (!userId) return local;
  try {
    let query = (supabase.from("meetings" as any) as any)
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
    const dbRows: MeetingRecord[] = data.map((row: any) => ({
      id: row.id,
      workspaceId: row.workspace_id ?? null,
      title: row.title,
      description: row.description || "",
      startTime: row.start_time,
      endTime: row.end_time,
      durationMinutes: row.duration_minutes ?? 30,
      platform: row.platform || "google_meet",
      meetingUrl: row.meeting_url || "",
      status: row.status || "scheduled",
      attendees: Array.isArray(row.attendees) ? row.attendees : [],
      agenda: Array.isArray(row.agenda) ? row.agenda : [],
      notes: row.notes || "",
      summary: row.summary || "",
      transcript: Array.isArray(row.transcript) ? row.transcript : [],
      actionItems: Array.isArray(row.action_items) ? row.action_items : [],
      pageId: row.page_id ?? undefined,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
    const byId = new Map<string, MeetingRecord>();
    for (const m of local) byId.set(m.id, m);
    for (const m of dbRows) byId.set(m.id, m);
    const merged = Array.from(byId.values()).sort(
      (a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
    );
    writeMeetingsLocal(merged, workspaceId);
    return merged;
  } catch {
    return local;
  }
}
