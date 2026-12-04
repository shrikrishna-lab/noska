/**
 * Google Calendar Sync (Phase 1 — Read & Reconcile into public.calendar_events)
 *
 * All reads go through the connector-gateway (`google-calendar` MCP server at
 * https://calendarmcp.googleapis.com/mcp/v1). Never calls Google APIs directly
 * from the browser and never stores Google tokens client-side.
 */

import { connectorGateway, type ConnectorConnection, type GatewayTool } from "../connectorGateway";
import { reconcileExternalCalendarSource, type CalendarEventSource } from "../calendarStore";
import { parseToolResult } from "../../platform/widgets/providers/gatewayData";
import type { Event } from "../../components/ui/event-manager";

export const GOOGLE_CALENDAR_SLUG = "google-calendar";
const SELECTED_CALENDARS_KEY = "noska_gcal_selected_calendars_v1";
const SYNC_STATUS_KEY = "noska_gcal_sync_status_v1";
const STALE_SYNC_MS = 5 * 60_000;

export interface GoogleCalendarInfo {
  id: string;
  summary: string;
  primary?: boolean;
  backgroundColor?: string;
  accessRole?: string;
  timeZone?: string;
}

export interface GoogleCalendarSyncStatus {
  lastSyncedAt: string | null;
  syncedCount: number;
  removedCount: number;
  lastError: string | null;
  needsReconnect?: boolean;
  calendars: GoogleCalendarInfo[];
}

export interface GoogleCalendarGateway {
  listConnections(): Promise<ConnectorConnection[]>;
  listTools(opts?: { force?: boolean }): Promise<{ tools: GatewayTool[] }>;
  callTool(slug: string, tool: string, args: Record<string, unknown>): Promise<{ result?: any }>;
}

const defaultGateway: GoogleCalendarGateway = {
  listConnections: () => connectorGateway.listConnections(),
  listTools: (opts) => connectorGateway.listTools(opts),
  callTool: (slug, tool, args) => connectorGateway.callTool(slug, tool, args),
};

const syncListeners = new Set<() => void>();

export function subscribeGoogleCalendarSync(cb: () => void): () => void {
  syncListeners.add(cb);
  return () => {
    syncListeners.delete(cb);
  };
}

function notifySyncListeners(): void {
  for (const cb of syncListeners) {
    try {
      cb();
    } catch { /* ignore */ }
  }
}

export function loadGoogleCalendarSyncStatus(): GoogleCalendarSyncStatus {
  try {
    const raw = localStorage.getItem(SYNC_STATUS_KEY);
    if (!raw) {
      return { lastSyncedAt: null, syncedCount: 0, removedCount: 0, lastError: null, calendars: [] };
    }
    const parsed = JSON.parse(raw) as Partial<GoogleCalendarSyncStatus>;
    return {
      lastSyncedAt: typeof parsed.lastSyncedAt === "string" ? parsed.lastSyncedAt : null,
      syncedCount: typeof parsed.syncedCount === "number" ? parsed.syncedCount : 0,
      removedCount: typeof parsed.removedCount === "number" ? parsed.removedCount : 0,
      lastError: typeof parsed.lastError === "string" ? parsed.lastError : null,
      needsReconnect: Boolean(parsed.needsReconnect),
      calendars: Array.isArray(parsed.calendars) ? parsed.calendars : [],
    };
  } catch {
    return { lastSyncedAt: null, syncedCount: 0, removedCount: 0, lastError: null, calendars: [] };
  }
}

function saveGoogleCalendarSyncStatus(status: GoogleCalendarSyncStatus): void {
  try {
    localStorage.setItem(SYNC_STATUS_KEY, JSON.stringify(status));
  } catch { /* ignore */ }
  notifySyncListeners();
}

export function isGoogleCalendarSyncStale(maxAgeMs = STALE_SYNC_MS): boolean {
  const st = loadGoogleCalendarSyncStatus();
  if (!st.lastSyncedAt) return true;
  const ms = Date.parse(st.lastSyncedAt);
  return !Number.isFinite(ms) || Date.now() - ms > maxAgeMs;
}

export function getSelectedGoogleCalendarIds(): string[] | null {
  try {
    const raw = localStorage.getItem(SELECTED_CALENDARS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String).filter(Boolean) : null;
  } catch {
    return null;
  }
}

export function setSelectedGoogleCalendarIds(ids: string[]): void {
  try {
    localStorage.setItem(SELECTED_CALENDARS_KEY, JSON.stringify(Array.from(new Set(ids))));
  } catch { /* ignore */ }
  notifySyncListeners();
}

export function localTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

/**
 * Google Calendar MCP (`list_events`) requires ISO-8601 local wall-clock
 * timestamps WITHOUT a UTC offset or trailing `Z` (e.g. `2026-12-04T10:00:00`)
 * paired with the top-level `timeZone` IANA string.
 */
export function formatGoogleMcpLocalTime(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function asRecord(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

function pickStr(r: Record<string, unknown>, keys: string[], fallback = ""): string {
  for (const k of keys) {
    const val = r[k];
    if (typeof val === "string" && val.trim()) return val.trim();
  }
  return fallback;
}

export function parseGoogleEventDate(val: unknown): { date: Date; allDay: boolean } {
  if (val && typeof val === "object") {
    const obj = val as Record<string, unknown>;
    if (typeof obj.dateTime === "string" && obj.dateTime) {
      return { date: new Date(obj.dateTime), allDay: false };
    }
    if (typeof obj.date === "string" && obj.date) {
      const [y, m, d] = obj.date.split("-").map(Number);
      return { date: new Date(y, (m || 1) - 1, d || 1, 0, 0, 0), allDay: true };
    }
  }
  if (typeof val === "string" && val.trim()) {
    const s = val.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
      const [y, m, d] = s.split("-").map(Number);
      return { date: new Date(y, (m || 1) - 1, d || 1, 0, 0, 0), allDay: true };
    }
    return { date: new Date(s), allDay: false };
  }
  return { date: new Date(NaN), allDay: false };
}

function sanitizeEventId(calendarId: string, eventId: string): string {
  const raw = `gcal_${calendarId}_${eventId}`;
  return raw.replace(/[^a-zA-Z0-9_-]/g, "_");
}

function mapColorFromGoogle(bgColor?: string): string {
  if (!bgColor) return "blue";
  const hex = bgColor.toLowerCase();
  if (hex.includes("10b981") || hex.includes("33b679") || hex.includes("0b8043")) return "green";
  if (hex.includes("ef4444") || hex.includes("d50000") || hex.includes("e67c73")) return "rose";
  if (hex.includes("f59e0b") || hex.includes("f6bf26") || hex.includes("f4511e")) return "amber";
  if (hex.includes("8b5cf6") || hex.includes("8e24aa") || hex.includes("7986cb")) return "purple";
  if (hex.includes("06b6d4") || hex.includes("039be5")) return "cyan";
  return "blue";
}

export function mapGoogleMcpEventToNoskaEvent(
  raw: Record<string, unknown>,
  calendar: GoogleCalendarInfo,
  syncedAtIso: string
): Event | null {
  const googleEventId = pickStr(raw, ["id", "eventId", "iCalUID"]);
  if (!googleEventId) return null;

  const statusRaw = pickStr(raw, ["status"], "confirmed").toLowerCase();
  if (statusRaw === "cancelled") return null;

  const startParsed = parseGoogleEventDate(raw.startTime ?? raw.start ?? raw.start_time);
  if (Number.isNaN(startParsed.date.getTime())) return null;

  const endParsed = parseGoogleEventDate(raw.endTime ?? raw.end ?? raw.end_time);
  const endDate = !Number.isNaN(endParsed.date.getTime())
    ? endParsed.date
    : new Date(startParsed.date.getTime() + (startParsed.allDay ? 86_400_000 : 30 * 60_000));

  const conf = asRecord(raw.conferenceData);
  const videoEp = asRecord(conf.videoEntryPoint);
  const meetingUrl =
    pickStr(videoEp, ["uri"]) ||
    pickStr(raw, ["hangoutLink", "googleMeetUrl", "meet_link", "htmlLink"]);

  const attendeesRaw = Array.isArray(raw.attendees) ? raw.attendees : [];
  const attendees = attendeesRaw.map((a) => {
    const ar = asRecord(a);
    return {
      email: pickStr(ar, ["email"]),
      name: pickStr(ar, ["displayName", "name", "email"]),
      responseStatus: pickStr(ar, ["responseStatus"], "needsAction"),
      optional: Boolean(ar.optionalAttendee ?? ar.optional),
      organizer: Boolean(ar.organizer),
    };
  });

  const recArr = Array.isArray(raw.recurrence) ? raw.recurrence : [];
  const recData = asRecord(raw.recurrenceData);
  const recurrenceRule =
    (typeof recArr[0] === "string" ? recArr[0] : "") ||
    pickStr(recData, ["rrule", "rule"]) ||
    (typeof raw.recurrenceRule === "string" ? raw.recurrenceRule : "") ||
    undefined;

  const startObj = asRecord(raw.start);
  const timezone =
    pickStr(raw, ["timeZone", "timezone"]) ||
    pickStr(startObj, ["timeZone"]) ||
    calendar.timeZone ||
    localTimeZone();

  const ev: Event & Record<string, unknown> = {
    id: sanitizeEventId(calendar.id, googleEventId),
    title: pickStr(raw, ["summary", "title"], "(No title)"),
    description: pickStr(raw, ["description"]),
    startTime: startParsed.date,
    endTime: endDate,
    color: mapColorFromGoogle(calendar.backgroundColor),
    category: "Google Calendar",
    status: statusRaw === "tentative" ? "in-review" : "confirmed",
    reminder: false,
    reminderMinutes: 15,
    tags: calendar.summary ? [calendar.summary] : [],
    source: "google" as CalendarEventSource,
    sourceEventId: googleEventId,
    sourceCalendarId: calendar.id,
    attendees: attendees.map((a) => a.email || a.name).filter(Boolean),
    attendeeDetails: attendees,
    googleStatus: statusRaw,
    recurrenceRule,
    timezone,
    location: pickStr(raw, ["location"]) || undefined,
    meetingUrl: meetingUrl || undefined,
    etag: pickStr(raw, ["etag"]) || undefined,
    googleUpdatedAt: pickStr(raw, ["updated", "updatedTime", "lastModified"]) || undefined,
    calendarColor: calendar.backgroundColor || undefined,
    calendarSummary: calendar.summary || undefined,
    lastSyncedAt: syncedAtIso,
    allDay: startParsed.allDay || Boolean(raw.allDay),
    updatedAt: syncedAtIso,
  };

  return ev;
}

async function callCalendarTool(
  toolName: string,
  args: Record<string, unknown>,
  gw: GoogleCalendarGateway
): Promise<unknown> {
  const res = await gw.callTool(GOOGLE_CALENDAR_SLUG, toolName, args);
  if (res.result?.isError) {
    const text = (res.result.content ?? []).map((c) => c.text ?? "").join(" ").trim();
    throw new Error(text || `Google Calendar tool "${toolName}" failed`);
  }
  return parseToolResult(res.result ?? {});
}

export async function listGoogleCalendars(
  gw: GoogleCalendarGateway = defaultGateway
): Promise<GoogleCalendarInfo[]> {
  const fallback: GoogleCalendarInfo[] = [
    { id: "primary", summary: "Primary Calendar", primary: true, backgroundColor: "#3b82f6", timeZone: localTimeZone() },
  ];
  try {
    const calendars: GoogleCalendarInfo[] = [];
    let pageToken: string | undefined;
    for (let page = 0; page < 10; page++) {
      const payload = asRecord(
        await callCalendarTool("list_calendars", { pageSize: 100, ...(pageToken ? { pageToken } : {}) }, gw)
      );
      const items = Array.isArray(payload.calendars)
        ? payload.calendars
        : Array.isArray(payload.items)
          ? payload.items
          : [];
      for (const item of items) {
        const r = asRecord(item);
        const id = pickStr(r, ["id", "calendarId"]);
        if (!id) continue;
        calendars.push({
          id,
          summary: pickStr(r, ["summary", "title", "name"], id),
          primary: Boolean(r.primary),
          backgroundColor: pickStr(r, ["backgroundColor", "color"]) || undefined,
          accessRole: pickStr(r, ["accessRole"]) || undefined,
          timeZone: pickStr(r, ["timeZone"]) || undefined,
        });
      }
      const next = pickStr(payload, ["nextPageToken"]);
      if (!next || next === pageToken) break;
      pageToken = next;
    }
    return calendars.length > 0 ? calendars : fallback;
  } catch {
    return fallback;
  }
}

export async function syncGoogleCalendarEvents(opts: {
  workspaceId?: string | null;
  calendarIds?: string[];
  windowDaysBack?: number;
  windowDaysForward?: number;
  gw?: GoogleCalendarGateway;
} = {}): Promise<{
  syncedCount: number;
  removedCount: number;
  calendars: GoogleCalendarInfo[];
  lastSyncedAt: string;
}> {
  const gw = opts.gw ?? defaultGateway;
  const now = new Date();
  const windowStart = new Date(now.getTime() - (opts.windowDaysBack ?? 30) * 86_400_000);
  const windowEnd = new Date(now.getTime() + (opts.windowDaysForward ?? 90) * 86_400_000);
  const syncedAtIso = now.toISOString();

  try {
    const conns = await gw.listConnections();
    const gcalConn = conns.find((c) => c.connectors?.slug === GOOGLE_CALENDAR_SLUG);
    if (!gcalConn) {
      throw new Error("Google Calendar is not connected. Connect it in Meetings → Calendar Sync.");
    }
    if (gcalConn.status === "expired") {
      const err = new Error("Your Google Calendar connection expired — reconnect it.") as Error & {
        needsReconnect?: boolean;
      };
      err.needsReconnect = true;
      throw err;
    }

    // Ensure gateway tools cache includes google-calendar right after OAuth connect
    const { tools } = await gw.listTools({ force: true }).catch(() => ({ tools: [] as GatewayTool[] }));
    const hasListEvents = tools.some(
      (t) => t.connector_slug === GOOGLE_CALENDAR_SLUG && t.name === "list_events"
    );
    if (tools.length > 0 && !hasListEvents) {
      throw new Error("Google Calendar MCP server did not expose list_events.");
    }

    const allCalendars = await listGoogleCalendars(gw);
    const savedSelection = opts.calendarIds ?? getSelectedGoogleCalendarIds();
    const targetCalendars =
      savedSelection && savedSelection.length > 0
        ? allCalendars.filter((c) => savedSelection.includes(c.id))
        : allCalendars;
    const calendarsToSync = targetCalendars.length > 0 ? targetCalendars : allCalendars;

    const tz = localTimeZone();
    const startParam = formatGoogleMcpLocalTime(windowStart);
    const endParam = formatGoogleMcpLocalTime(windowEnd);

    const mappedEvents: Event[] = [];
    const seenEventKeys = new Set<string>();

    for (const cal of calendarsToSync) {
      let pageToken: string | undefined;
      for (let page = 0; page < 20; page++) {
        const payload = asRecord(
          await callCalendarTool(
            "list_events",
            {
              calendarId: cal.id,
              startTime: startParam,
              endTime: endParam,
              timeZone: tz,
              pageSize: 250,
              orderBy: "startTime",
              ...(pageToken ? { pageToken } : {}),
            },
            gw
          )
        );
        const rows = Array.isArray(payload.events)
          ? payload.events
          : Array.isArray(payload.items)
            ? payload.items
            : [];

        for (const row of rows) {
          const mapped = mapGoogleMcpEventToNoskaEvent(asRecord(row), cal, syncedAtIso);
          if (!mapped) continue;
          if (seenEventKeys.has(mapped.id)) continue;
          seenEventKeys.add(mapped.id);
          mappedEvents.push(mapped);
        }

        const next = pickStr(payload, ["nextPageToken"]);
        if (!next || next === pageToken) break;
        pageToken = next;
      }
    }

    const { upserted, removed } = await reconcileExternalCalendarSource({
      source: "google",
      events: mappedEvents,
      windowStart,
      windowEnd,
      calendarIds: calendarsToSync.map((c) => c.id),
      workspaceId: opts.workspaceId,
    });

    saveGoogleCalendarSyncStatus({
      lastSyncedAt: syncedAtIso,
      syncedCount: upserted,
      removedCount: removed,
      lastError: null,
      needsReconnect: false,
      calendars: allCalendars,
    });

    return {
      syncedCount: upserted,
      removedCount: removed,
      calendars: allCalendars,
      lastSyncedAt: syncedAtIso,
    };
  } catch (err: any) {
    const message = err?.message || "Google Calendar sync failed.";
    const needsReconnect =
      Boolean(err?.needsReconnect) ||
      /expired|reconnect|401|unauthorized|CONNECTION_EXPIRED/i.test(message);
    const prev = loadGoogleCalendarSyncStatus();
    saveGoogleCalendarSyncStatus({
      ...prev,
      lastError: message,
      needsReconnect,
    });
    throw err;
  }
}
