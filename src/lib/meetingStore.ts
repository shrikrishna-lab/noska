import { getAuthUserId, isUuid, supabase } from "./supabase";
import { calendarKeyFor, loadCalendarEvents, saveCalendarEvent, deleteCalendarEvent } from "./calendarStore";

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
  folderId?: string;
  reminderMinutes?: number;
  createdAt: string;
  updatedAt: string;
}

export type MeetingFolderColor =
  | "charcoal"
  | "indigo"
  | "emerald"
  | "amber"
  | "rose"
  | "sky"
  | "violet";

export interface MeetingFolder {
  id: string;
  name: string;
  color?: MeetingFolderColor;
  createdAt: string;
}

const MEETINGS_STORAGE_PREFIX = "noska_meetings_v1";
export const MEETINGS_CHANGED_EVENT = "noska:meetings-changed";
let meetingMutationRevision = 0;

let activeMeetingOwner: string | null = null;

function normalizeMeetingOwner(ownerId?: string | null): string {
  const trimmed = (ownerId ?? activeMeetingOwner ?? "").trim();
  if (!trimmed || trimmed === "user_default" || trimmed === "user_me") return "anon";
  return trimmed;
}

export function setActiveMeetingOwner(ownerId?: string | null): void {
  activeMeetingOwner = ownerId && ownerId.trim() ? ownerId.trim() : null;
  try {
    // Purge legacy unscoped meeting keys so another account's meetings never appear
    const toRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(MEETINGS_STORAGE_PREFIX) && !k.includes(":owner:")) {
        toRemove.push(k);
      }
    }
    for (const k of toRemove) localStorage.removeItem(k);
  } catch { /* ignore */ }
}

export function clearMeetingCaches(): void {
  activeMeetingOwner = null;
  try {
    const toRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(MEETINGS_STORAGE_PREFIX)) toRemove.push(k);
    }
    for (const k of toRemove) localStorage.removeItem(k);
  } catch { /* ignore */ }
}

export function meetingsKeyFor(workspaceId?: string | null, ownerId?: string | null): string {
  const owner = normalizeMeetingOwner(ownerId);
  return workspaceId
    ? `${MEETINGS_STORAGE_PREFIX}:owner:${owner}:${workspaceId}`
    : `${MEETINGS_STORAGE_PREFIX}:owner:${owner}`;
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

function writeMeetingsLocal(meetings: MeetingRecord[], workspaceId?: string | null, bumpRevision = true): void {
  if (bumpRevision) {
    meetingMutationRevision++;
  }
  try {
    localStorage.setItem(meetingsKeyFor(workspaceId), JSON.stringify(meetings));
  } catch { /* ignore */ }
  notifyMeetingsChanged();
}

interface MeetingSyncState {
  upserts: string[];
  deletes: string[];
  synced: string[];
}

function meetingSyncKey(workspaceId?: string | null): string {
  return `${meetingsKeyFor(workspaceId)}:sync_state`;
}

function loadMeetingSyncState(workspaceId?: string | null): MeetingSyncState {
  try {
    const raw = localStorage.getItem(meetingSyncKey(workspaceId));
    if (!raw) return { upserts: [], deletes: [], synced: [] };
    const p = JSON.parse(raw) as Partial<MeetingSyncState>;
    return {
      upserts: Array.isArray(p.upserts) ? p.upserts : [],
      deletes: Array.isArray(p.deletes) ? p.deletes : [],
      synced: Array.isArray(p.synced) ? p.synced : [],
    };
  } catch {
    return { upserts: [], deletes: [], synced: [] };
  }
}

function saveMeetingSyncState(workspaceId: string | null | undefined, state: MeetingSyncState): void {
  try {
    localStorage.setItem(meetingSyncKey(workspaceId), JSON.stringify(state));
  } catch { /* ignore */ }
}

function markMeetingPendingUpsert(id: string, workspaceId?: string | null): void {
  const st = loadMeetingSyncState(workspaceId);
  const upserts = new Set(st.upserts);
  const deletes = new Set(st.deletes);
  upserts.add(id);
  deletes.delete(id);
  saveMeetingSyncState(workspaceId, { upserts: [...upserts], deletes: [...deletes], synced: st.synced });
}

function markMeetingUpsertAcked(id: string, workspaceId?: string | null): void {
  const st = loadMeetingSyncState(workspaceId);
  const upserts = new Set(st.upserts);
  const synced = new Set(st.synced);
  upserts.delete(id);
  synced.add(id);
  saveMeetingSyncState(workspaceId, { upserts: [...upserts], deletes: st.deletes, synced: [...synced] });
}

function markMeetingPendingDelete(id: string, workspaceId?: string | null): void {
  const st = loadMeetingSyncState(workspaceId);
  const upserts = new Set(st.upserts);
  const deletes = new Set(st.deletes);
  upserts.delete(id);
  deletes.add(id);
  saveMeetingSyncState(workspaceId, { upserts: [...upserts], deletes: [...deletes], synced: st.synced });
}

function markMeetingDeleteAcked(id: string, workspaceId?: string | null): void {
  const st = loadMeetingSyncState(workspaceId);
  const deletes = new Set(st.deletes);
  const synced = new Set(st.synced);
  deletes.delete(id);
  synced.delete(id);
  saveMeetingSyncState(workspaceId, { upserts: st.upserts, deletes: [...deletes], synced: [...synced] });
}

async function upsertMeetingToDb(m: MeetingRecord): Promise<void> {
  const userId = await getAuthUserId();
  if (!userId) return;
  try {
    if (m.status === "cancelled") {
      const { error: rpcErr } = await (supabase.rpc as any)("cancel_meeting_atomic", { p_meeting_id: m.id });
      if (!rpcErr) {
        markMeetingUpsertAcked(m.id, m.workspaceId);
        return;
      }
    }
    const { error } = await (supabase.from("meetings" as any) as any).upsert({
      id: m.id,
      ...(isUuid(userId) ? { user_id: userId } : {}),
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
      folder_id: m.folderId ?? null,
      reminder_minutes: m.reminderMinutes ?? 15,
      updated_at: new Date().toISOString(),
    }, { onConflict: "id" });
    if (!error) {
      markMeetingUpsertAcked(m.id, m.workspaceId);
    }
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
    attendees: Array.isArray(m.attendees) ? m.attendees : [],
    reminder: (m.reminderMinutes ?? 15) >= 0,
    reminderMinutes: m.reminderMinutes ?? 15,
    pageId: m.pageId,
    meetingId: m.id,
  } as any, calKey, m.workspaceId);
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
  markMeetingPendingUpsert(meeting.id, workspaceId);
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
    markMeetingPendingUpsert(id, workspaceId);
    writeMeetingsLocal(next, workspaceId);
    syncMeetingCalendarEvent(updated);
    void upsertMeetingToDb(updated);
  }
  return updated;
}

export function deleteMeeting(id: string, workspaceId?: string | null): void {
  const next = loadMeetings(workspaceId).filter((m) => m.id !== id);
  markMeetingPendingDelete(id, workspaceId);
  writeMeetingsLocal(next, workspaceId);
  deleteCalendarEvent(`meeting-${id}`, calendarKeyFor(workspaceId));
  void (async () => {
    const userId = await getAuthUserId();
    if (!userId) return;
    try {
      const { error: rpcErr } = await (supabase.rpc as any)("delete_meeting_atomic", { p_meeting_id: id });
      if (!rpcErr) {
        markMeetingDeleteAcked(id, workspaceId);
        return;
      }
      let delQ = (supabase.from("meetings" as any) as any)
        .delete()
        .eq("id", id);
      if (isUuid(userId)) delQ = delQ.eq("user_id", userId);
      const { error } = await delQ;
      if (!error) markMeetingDeleteAcked(id, workspaceId);
    } catch { /* retain pending delete for retry */ }
  })();
}

/** Reconcile linked `meeting-*` calendar events against the authoritative meeting list. */
export function reconcileMeetingCalendarEvents(
  meetings: MeetingRecord[],
  workspaceId?: string | null
): void {
  const calKey = calendarKeyFor(workspaceId);
  const activeIds = new Set(
    meetings.filter((m) => m.status !== "cancelled").map((m) => `meeting-${m.id}`)
  );
  const calEvents = loadCalendarEvents(calKey);
  for (const ev of calEvents) {
    if (ev.id.startsWith("meeting-") && !activeIds.has(ev.id)) {
      deleteCalendarEvent(ev.id, calKey);
    }
  }
  const existingCalIds = new Set(calEvents.map((e) => e.id));
  for (const m of meetings) {
    if (m.status !== "cancelled" && !existingCalIds.has(`meeting-${m.id}`)) {
      syncMeetingCalendarEvent(m);
    }
  }
}

export async function fetchMeetingsFromDb(workspaceId?: string | null, retryDepth = 0): Promise<MeetingRecord[]> {
  const userId = await getAuthUserId();
  if (userId) setActiveMeetingOwner(userId);
  if (!userId) return loadMeetings(workspaceId);
  try {
    const startRevision = meetingMutationRevision;
    let query = (supabase.from("meetings" as any) as any)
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
    if (meetingMutationRevision !== startRevision && retryDepth < 2) {
      return fetchMeetingsFromDb(workspaceId, retryDepth + 1);
    }
    const freshLocal = loadMeetings(workspaceId);
    if (error || !Array.isArray(data)) return freshLocal;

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
      folderId: row.folder_id ?? undefined,
      reminderMinutes: typeof row.reminder_minutes === "number" ? row.reminder_minutes : 15,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));

    const st = loadMeetingSyncState(workspaceId);
    const pendingDeletes = new Set(st.deletes);
    const pendingUpserts = new Set(st.upserts);
    const syncedSet = new Set(st.synced);

    const byId = new Map<string, MeetingRecord>();
    for (const m of dbRows) {
      if (pendingDeletes.has(m.id)) continue;
      byId.set(m.id, m);
      syncedSet.add(m.id);
    }
    for (const m of freshLocal) {
      if (pendingDeletes.has(m.id)) continue;
      const dbMatch = byId.get(m.id);
      if (dbMatch) {
        const localMs = Date.parse(m.updatedAt || "");
        const dbMs = Date.parse(dbMatch.updatedAt || "");
        if (pendingUpserts.has(m.id) || (Number.isFinite(localMs) && Number.isFinite(dbMs) && localMs > dbMs)) {
          byId.set(m.id, m);
        }
      } else if (pendingUpserts.has(m.id) || !syncedSet.has(m.id)) {
        byId.set(m.id, m);
      } else {
        syncedSet.delete(m.id);
      }
    }

    saveMeetingSyncState(workspaceId, {
      upserts: st.upserts,
      deletes: st.deletes,
      synced: [...syncedSet],
    });

    const merged = Array.from(byId.values()).sort(
      (a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
    );
    writeMeetingsLocal(merged, workspaceId, false);
    reconcileMeetingCalendarEvents(merged, workspaceId);
    void fetchMeetingFoldersFromDb(workspaceId);
    return merged;
  } catch {
    return loadMeetings(workspaceId);
  }
}

const MEETING_FOLDERS_PREFIX = "noska_meeting_folders_v1";
export const MEETING_FOLDERS_CHANGED_EVENT = "noska:meeting-folders-changed";

function meetingFoldersKeyFor(workspaceId?: string | null): string {
  const owner = normalizeMeetingOwner();
  return workspaceId
    ? `${MEETING_FOLDERS_PREFIX}:owner:${owner}:${workspaceId}`
    : `${MEETING_FOLDERS_PREFIX}:owner:${owner}`;
}

function notifyMeetingFoldersChanged(): void {
  try {
    window.dispatchEvent(new CustomEvent(MEETING_FOLDERS_CHANGED_EVENT));
  } catch { /* ignore */ }
}

export function loadMeetingFolders(workspaceId?: string | null): MeetingFolder[] {
  try {
    const raw = localStorage.getItem(meetingFoldersKeyFor(workspaceId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeMeetingFolders(folders: MeetingFolder[], workspaceId?: string | null): void {
  try {
    localStorage.setItem(meetingFoldersKeyFor(workspaceId), JSON.stringify(folders));
  } catch { /* ignore */ }
  notifyMeetingFoldersChanged();
}

async function upsertMeetingFolderToDb(folder: MeetingFolder, workspaceId?: string | null): Promise<void> {
  const userId = await getAuthUserId();
  if (!userId) return;
  try {
    await (supabase.from("meeting_folders" as any) as any).upsert(
      {
        id: folder.id,
        ...(isUuid(userId) ? { user_id: userId } : {}),
        workspace_id: workspaceId ?? null,
        name: folder.name,
        color: folder.color || "charcoal",
        created_at: folder.createdAt,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" },
    );
  } catch { /* ignore offline/schema */ }
}

async function deleteMeetingFolderFromDb(id: string): Promise<void> {
  const userId = await getAuthUserId();
  if (!userId) return;
  try {
    let q = (supabase.from("meeting_folders" as any) as any).delete().eq("id", id);
    if (isUuid(userId)) q = q.eq("user_id", userId);
    await q;
  } catch { /* ignore offline/schema */ }
}

export async function fetchMeetingFoldersFromDb(workspaceId?: string | null): Promise<MeetingFolder[]> {
  const local = loadMeetingFolders(workspaceId);
  const userId = await getAuthUserId();
  if (!userId) return local;
  try {
    let query = (supabase.from("meeting_folders" as any) as any)
      .select("*")
      .order("created_at", { ascending: true });
    if (isUuid(userId)) query = query.eq("user_id", userId);
    if (workspaceId) {
      query = query.eq("workspace_id", workspaceId);
    } else {
      query = query.is("workspace_id", null);
    }
    const { data, error } = await query;
    if (error || !Array.isArray(data)) return local;

    const byId = new Map<string, MeetingFolder>();
    for (const row of data) {
      if (!row?.id || typeof row.name !== "string") continue;
      byId.set(row.id, {
        id: row.id,
        name: row.name,
        color: row.color || "charcoal",
        createdAt: row.created_at || new Date().toISOString(),
      });
    }
    for (const lf of local) {
      if (!byId.has(lf.id)) {
        byId.set(lf.id, lf);
        void upsertMeetingFolderToDb(lf, workspaceId);
      }
    }
    const merged = Array.from(byId.values());
    writeMeetingFolders(merged, workspaceId);
    return merged;
  } catch {
    return local;
  }
}

export function createMeetingFolder(
  name: string,
  workspaceId?: string | null,
  color: MeetingFolderColor = "charcoal"
): MeetingFolder {
  const trimmed = name.trim() || "Untitled Folder";
  const folder: MeetingFolder = {
    id: `fld_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    name: trimmed,
    color,
    createdAt: new Date().toISOString(),
  };
  const existing = loadMeetingFolders(workspaceId);
  writeMeetingFolders([...existing, folder], workspaceId);
  void upsertMeetingFolderToDb(folder, workspaceId);
  return folder;
}

export function updateMeetingFolderColor(
  id: string,
  color: MeetingFolderColor,
  workspaceId?: string | null
): void {
  let target: MeetingFolder | null = null;
  const updated = loadMeetingFolders(workspaceId).map((f) => {
    if (f.id === id) {
      target = { ...f, color };
      return target;
    }
    return f;
  });
  writeMeetingFolders(updated, workspaceId);
  if (target) void upsertMeetingFolderToDb(target, workspaceId);
}

export function renameMeetingFolder(id: string, name: string, workspaceId?: string | null): void {
  const trimmed = name.trim();
  if (!trimmed) return;
  let target: MeetingFolder | null = null;
  const updated = loadMeetingFolders(workspaceId).map((f) => {
    if (f.id === id) {
      target = { ...f, name: trimmed };
      return target;
    }
    return f;
  });
  writeMeetingFolders(updated, workspaceId);
  if (target) void upsertMeetingFolderToDb(target, workspaceId);
}

export function deleteMeetingFolder(id: string, workspaceId?: string | null): void {
  const remaining = loadMeetingFolders(workspaceId).filter((f) => f.id !== id);
  writeMeetingFolders(remaining, workspaceId);
  void deleteMeetingFolderFromDb(id);
  const meetings = loadMeetings(workspaceId);
  for (const m of meetings) {
    if (m.folderId === id) {
      updateMeeting(m.id, { folderId: undefined }, workspaceId);
    }
  }
}

export function subscribeMeetingFolders(cb: () => void): () => void {
  const handler = () => cb();
  window.addEventListener(MEETING_FOLDERS_CHANGED_EVENT, handler);
  return () => window.removeEventListener(MEETING_FOLDERS_CHANGED_EVENT, handler);
}
