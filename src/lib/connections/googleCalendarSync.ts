/**
 * Google Calendar Sync (Phase 1 — Read & Reconcile into public.calendar_events)
 *
 * All reads go through the connector-gateway (`google-calendar` MCP server at
 * https://calendarmcp.googleapis.com/mcp/v1). Never calls Google APIs directly
 * from the browser and never stores Google tokens client-side.
 */

import { connectorGateway, type ConnectorConnection, type GatewayTool } from "../connectorGateway";
import {
  calendarKeyFor,
  deleteCalendarEvent,
  reconcileExternalCalendarSource,
  saveCalendarEvent,
  updateCalendarEvent,
  type CalendarEventSource,
} from "../calendarStore";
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
  skippedCount?: number;
  skipNote?: string | null;
  lastError: string | null;
  lastDiagnostics?: string | null;
  needsReconnect?: boolean;
  calendars: GoogleCalendarInfo[];
}

export interface GoogleCalendarGateway {
  listConnections(): Promise<ConnectorConnection[]>;
  listTools(opts?: { force?: boolean }): Promise<{ tools: GatewayTool[]; unavailable?: Array<{ connector_slug: string; error: string }> }>;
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
      skippedCount: typeof parsed.skippedCount === "number" ? parsed.skippedCount : 0,
      skipNote: typeof parsed.skipNote === "string" ? parsed.skipNote : null,
      lastError: typeof parsed.lastError === "string" ? parsed.lastError : null,
      lastDiagnostics: typeof parsed.lastDiagnostics === "string" ? parsed.lastDiagnostics : null,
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

export function sanitizeGoogleCalendarError(rawMessage: string): {
  userMessage: string;
  needsReconnect: boolean;
  diagnostics: string;
} {
  const diagnostics = rawMessage.slice(0, 500);
  const lower = rawMessage.toLowerCase();
  if (lower.includes("403") || lower.includes("refused") || lower.includes("forbidden") || lower.includes("permission")) {
    return {
      userMessage: "Google Calendar refused the connection — reconnect it.",
      needsReconnect: true,
      diagnostics,
    };
  }
  if (lower.includes("expired") || lower.includes("401") || lower.includes("unauthorized") || lower.includes("connection_expired")) {
    return {
      userMessage: "Your Google login expired — reconnect Google Calendar.",
      needsReconnect: true,
      diagnostics,
    };
  }
  if (lower.includes("429") || lower.includes("rate limit") || lower.includes("too many requests")) {
    return {
      userMessage: "Google is asking us to slow down — retrying in a moment.",
      needsReconnect: false,
      diagnostics,
    };
  }
  // Never dump raw JSON-RPC into the UI
  const stripped = rawMessage.replace(/\{[\s\S]*$/m, "").replace(/[:\s]+$/, "").trim();
  return {
    userMessage: stripped || "Google Calendar sync failed — please retry or reconnect.",
    needsReconnect: false,
    diagnostics,
  };
}

const MIN_AUTO_SYNC_COOLDOWN_MS = 60_000;
let syncInFlightPromise: Promise<{
  syncedCount: number;
  removedCount: number;
  skippedCount: number;
  skipNote: string | null;
  calendars: GoogleCalendarInfo[];
  lastSyncedAt: string;
}> | null = null;
let lastSyncAttemptAt = 0;
let rateLimitedUntil = 0;

export function resetGoogleCalendarSyncThrottleForTests(): void {
  syncInFlightPromise = null;
  lastSyncAttemptAt = 0;
  rateLimitedUntil = 0;
}

export function isGoogleCalendarSyncStale(maxAgeMs = STALE_SYNC_MS): boolean {
  const nowMs = Date.now();
  if (syncInFlightPromise) return false;
  if (nowMs < rateLimitedUntil) return false;
  if (lastSyncAttemptAt > 0 && nowMs - lastSyncAttemptAt < MIN_AUTO_SYNC_COOLDOWN_MS) return false;
  const st = loadGoogleCalendarSyncStatus();
  if (!st.lastSyncedAt) return true;
  const ms = Date.parse(st.lastSyncedAt);
  return !Number.isFinite(ms) || nowMs - ms > maxAgeMs;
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

export function isPolicyRestrictedError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? "");
  const lower = msg.toLowerCase();
  return (
    lower.includes("restricted by dlp") ||
    lower.includes("grounding policies") ||
    lower.includes("dlp or grounding")
  );
}

export function formatGoogleCalendarSkipNote(opts: {
  syncedCount: number;
  skippedCount: number;
  skippedLabels: string[];
}): string | null {
  if (opts.skippedCount <= 0) return null;
  if (opts.syncedCount === 0) {
    return "Nothing could be synced — all events in this range are restricted by DLP or grounding policies.";
  }
  if (opts.skippedCount === 1) {
    const detail = opts.skippedLabels[0] ? ` (${opts.skippedLabels[0]})` : "";
    return `1 event couldn't be synced${detail} — it's restricted by DLP or grounding policies.`;
  }
  const sample = opts.skippedLabels.slice(0, 2).join(", ");
  const detail = sample ? ` (${sample}${opts.skippedLabels.length > 2 ? ", …" : ""})` : "";
  return `${opts.skippedCount} events couldn't be synced${detail} — they're restricted by DLP or grounding policies.`;
}

function formatSkippedDateLabel(start: Date, end: Date): string {
  const fmt = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const startLabel = fmt(start);
  const endLabel = fmt(end);
  return startLabel === endLabel ? `an event on ${startLabel}` : `events on ${startLabel}–${endLabel}`;
}

const MIN_POLICY_SPLIT_MS = 60 * 60_000;
const MAX_POLICY_SPLIT_CALLS = 20;

async function fetchCalendarEventsWithPolicySkip(opts: {
  cal: GoogleCalendarInfo;
  rangeStart: Date;
  rangeEnd: Date;
  tz: string;
  syncedAtIso: string;
  gw: GoogleCalendarGateway;
  seenEventKeys: Set<string>;
  mappedEvents: Event[];
  skippedLabels: string[];
  budget: { calls: number; rawDiagnostic: string | null };
}): Promise<void> {
  const { cal, rangeStart, rangeEnd, tz, syncedAtIso, gw, seenEventKeys, mappedEvents, skippedLabels, budget } = opts;
  const startParam = formatGoogleMcpLocalTime(rangeStart);
  const endParam = formatGoogleMcpLocalTime(rangeEnd);

  try {
    let pageToken: string | undefined;
    for (let page = 0; page < 20; page++) {
      budget.calls += 1;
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
        const rec = asRecord(row);
        if (rec.restricted === true || typeof rec.error === "string") {
          const rawErr = typeof rec.error === "string" ? rec.error : "Restricted by policy";
          if (!budget.rawDiagnostic) budget.rawDiagnostic = rawErr.slice(0, 500);
          const safeTitle = pickStr(rec, ["summary", "title"]);
          skippedLabels.push(safeTitle || formatSkippedDateLabel(rangeStart, rangeStart));
          continue;
        }
        const mapped = mapGoogleMcpEventToNoskaEvent(rec, cal, syncedAtIso);
        if (!mapped) continue;
        if (seenEventKeys.has(mapped.id)) continue;
        seenEventKeys.add(mapped.id);
        mappedEvents.push(mapped);
      }

      const next = pickStr(payload, ["nextPageToken"]);
      if (!next || next === pageToken) break;
      pageToken = next;
    }
  } catch (err) {
    if (!isPolicyRestrictedError(err)) {
      throw err;
    }
    const rawMsg = err instanceof Error ? err.message : String(err ?? "");
    if (!budget.rawDiagnostic && rawMsg) {
      budget.rawDiagnostic = rawMsg.slice(0, 500);
    }
    const spanMs = rangeEnd.getTime() - rangeStart.getTime();
    if (spanMs <= MIN_POLICY_SPLIT_MS || budget.calls >= MAX_POLICY_SPLIT_CALLS) {
      skippedLabels.push(formatSkippedDateLabel(rangeStart, rangeEnd));
      return;
    }
    const mid = new Date(Math.floor((rangeStart.getTime() + rangeEnd.getTime()) / 2));
    if (mid.getTime() <= rangeStart.getTime() || mid.getTime() >= rangeEnd.getTime()) {
      skippedLabels.push(formatSkippedDateLabel(rangeStart, rangeEnd));
      return;
    }
    await fetchCalendarEventsWithPolicySkip({
      ...opts,
      rangeStart,
      rangeEnd: mid,
    });
    await fetchCalendarEventsWithPolicySkip({
      ...opts,
      rangeStart: mid,
      rangeEnd,
    });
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
  skippedCount: number;
  skipNote: string | null;
  calendars: GoogleCalendarInfo[];
  lastSyncedAt: string;
}> {
  if (syncInFlightPromise) {
    return syncInFlightPromise;
  }
  lastSyncAttemptAt = Date.now();
  syncInFlightPromise = runSyncGoogleCalendarEvents(opts).finally(() => {
    syncInFlightPromise = null;
  });
  return syncInFlightPromise;
}

async function runSyncGoogleCalendarEvents(opts: {
  workspaceId?: string | null;
  calendarIds?: string[];
  windowDaysBack?: number;
  windowDaysForward?: number;
  gw?: GoogleCalendarGateway;
} = {}): Promise<{
  syncedCount: number;
  removedCount: number;
  skippedCount: number;
  skipNote: string | null;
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
    const toolsRes = await gw.listTools({ force: true }).catch(() => ({
      tools: [] as GatewayTool[],
      unavailable: [] as Array<{ connector_slug: string; error: string }>,
    }));
    const unavail = (toolsRes.unavailable ?? []).find((u) => u.connector_slug === GOOGLE_CALENDAR_SLUG);
    if (unavail) {
      throw new Error(unavail.error || "Google Calendar MCP server is currently unavailable.");
    }
    const tools = toolsRes.tools ?? [];
    const hasListEvents = tools.some(
      (t) =>
        (t.connector_slug === GOOGLE_CALENDAR_SLUG || (Array.isArray(t.sources) && t.sources.includes(GOOGLE_CALENDAR_SLUG))) &&
        t.name === "list_events"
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

    const mappedEvents: Event[] = [];
    const seenEventKeys = new Set<string>();
    const skippedLabels: string[] = [];
    let rawPolicyDiagnostic: string | null = null;

    for (const cal of calendarsToSync) {
      const budget = { calls: 0, rawDiagnostic: null as string | null };
      await fetchCalendarEventsWithPolicySkip({
        cal,
        rangeStart: windowStart,
        rangeEnd: windowEnd,
        tz,
        syncedAtIso,
        gw,
        seenEventKeys,
        mappedEvents,
        skippedLabels,
        budget,
      });
      if (!rawPolicyDiagnostic && budget.rawDiagnostic) {
        rawPolicyDiagnostic = budget.rawDiagnostic;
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

    const skippedCount = skippedLabels.length;
    const skipNote = formatGoogleCalendarSkipNote({
      syncedCount: mappedEvents.length,
      skippedCount,
      skippedLabels,
    });

    saveGoogleCalendarSyncStatus({
      lastSyncedAt: syncedAtIso,
      syncedCount: upserted,
      removedCount: removed,
      skippedCount,
      skipNote,
      lastError: null,
      lastDiagnostics: skippedCount > 0 ? rawPolicyDiagnostic : null,
      needsReconnect: false,
      calendars: allCalendars,
    });

    return {
      syncedCount: upserted,
      removedCount: removed,
      skippedCount,
      skipNote,
      calendars: allCalendars,
      lastSyncedAt: syncedAtIso,
    };
  } catch (err: any) {
    const rawMessage = err?.message || "Google Calendar sync failed.";
    const lowerRaw = String(rawMessage).toLowerCase();
    if (lowerRaw.includes("429") || lowerRaw.includes("rate limit") || lowerRaw.includes("too many requests")) {
      rateLimitedUntil = Date.now() + MIN_AUTO_SYNC_COOLDOWN_MS;
    }
    const { userMessage, needsReconnect: inferredReconnect, diagnostics } = sanitizeGoogleCalendarError(rawMessage);
    const needsReconnect = Boolean(err?.needsReconnect) || inferredReconnect;
    const prev = loadGoogleCalendarSyncStatus();
    saveGoogleCalendarSyncStatus({
      ...prev,
      lastError: userMessage,
      lastDiagnostics: diagnostics,
      needsReconnect,
    });
    const cleanErr = new Error(userMessage) as Error & { needsReconnect?: boolean; diagnostics?: string };
    cleanErr.needsReconnect = needsReconnect;
    cleanErr.diagnostics = diagnostics;
    throw cleanErr;
  }
}

/* ─── Phase 2: Manage (Create / Update / Delete / Respond via Gateway) ── */

export class GoogleCalendarConflictError extends Error {
  localEvent: Event;
  remoteEvent: Event;
  constructor(localEvent: Event, remoteEvent: Event) {
    super("This Google Calendar event changed remotely since your last sync.");
    this.name = "GoogleCalendarConflictError";
    this.localEvent = localEvent;
    this.remoteEvent = remoteEvent;
  }
}

export async function createGoogleCalendarEvent(opts: {
  summary: string;
  startTime: Date;
  endTime: Date;
  calendarId?: string;
  description?: string;
  location?: string;
  attendeeEmails?: string[];
  recurrenceRule?: string;
  addGoogleMeetUrl?: boolean;
  reminderMinutes?: number;
  allDay?: boolean;
  timeZone?: string;
  workspaceId?: string | null;
  gw?: GoogleCalendarGateway;
}): Promise<Event> {
  const gw = opts.gw ?? defaultGateway;
  const calendarId = opts.calendarId || "primary";
  const tz = opts.timeZone || localTimeZone();
  const args: Record<string, unknown> = {
    calendarId,
    summary: opts.summary,
    startTime: formatGoogleMcpLocalTime(opts.startTime),
    endTime: formatGoogleMcpLocalTime(opts.endTime),
    timeZone: tz,
    ...(opts.description ? { description: opts.description } : {}),
    ...(opts.location ? { location: opts.location } : {}),
    ...(opts.attendeeEmails && opts.attendeeEmails.length > 0 ? { attendeeEmails: opts.attendeeEmails } : {}),
    ...(opts.addGoogleMeetUrl ? { addGoogleMeetUrl: true } : {}),
    ...(opts.allDay ? { allDay: true } : {}),
    ...(opts.recurrenceRule ? { recurrenceData: { rrule: opts.recurrenceRule } } : {}),
    ...(typeof opts.reminderMinutes === "number"
      ? {
          useDefaultReminders: false,
          overrideReminders: [{ method: "popup", minutes: opts.reminderMinutes }],
        }
      : {}),
  };

  const payload = asRecord(await callCalendarTool("create_event", args, gw));
  const rawEvent = asRecord(payload.event ?? payload);
  const calInfo =
    loadGoogleCalendarSyncStatus().calendars.find((c) => c.id === calendarId) ?? {
      id: calendarId,
      summary: calendarId === "primary" ? "Primary Calendar" : calendarId,
      primary: calendarId === "primary",
    };
  const syncedAtIso = new Date().toISOString();
  const mapped =
    mapGoogleMcpEventToNoskaEvent(rawEvent, calInfo, syncedAtIso) ??
    ({
      id: sanitizeEventId(calendarId, pickStr(rawEvent, ["id", "eventId"], `new-${Date.now()}`)),
      title: opts.summary,
      description: opts.description || "",
      startTime: opts.startTime,
      endTime: opts.endTime,
      color: "blue",
      category: "Google Calendar",
      status: "confirmed",
      reminder: typeof opts.reminderMinutes === "number",
      reminderMinutes: opts.reminderMinutes ?? 15,
      source: "google" as CalendarEventSource,
      sourceEventId: pickStr(rawEvent, ["id", "eventId"]),
      sourceCalendarId: calendarId,
      attendees: opts.attendeeEmails ?? [],
      recurrenceRule: opts.recurrenceRule,
      timezone: tz,
      location: opts.location,
      lastSyncedAt: syncedAtIso,
      updatedAt: syncedAtIso,
    } as Event);

  return saveCalendarEvent(mapped, calendarKeyFor(opts.workspaceId), opts.workspaceId);
}

export async function updateGoogleCalendarEvent(opts: {
  existingEvent: Event;
  updates: Partial<Event>;
  forceOverwrite?: boolean;
  workspaceId?: string | null;
  gw?: GoogleCalendarGateway;
}): Promise<Event> {
  const gw = opts.gw ?? defaultGateway;
  const anyExisting = opts.existingEvent as any;
  const calendarId = String(anyExisting.sourceCalendarId || "primary");
  const eventId = String(anyExisting.sourceEventId || "");
  if (!eventId) {
    throw new Error("Missing Google Calendar eventId — re-sync before editing.");
  }

  const calInfo =
    loadGoogleCalendarSyncStatus().calendars.find((c) => c.id === calendarId) ?? {
      id: calendarId,
      summary: String(anyExisting.calendarSummary || "Primary Calendar"),
    };

  if (!opts.forceOverwrite) {
    try {
      const remotePayload = asRecord(await callCalendarTool("get_event", { calendarId, eventId }, gw));
      const remoteRaw = asRecord(remotePayload.event ?? remotePayload);
      const remoteEtag = pickStr(remoteRaw, ["etag"]);
      const remoteUpdated = pickStr(remoteRaw, ["updated", "updatedTime", "lastModified"]);
      const localEtag = typeof anyExisting.etag === "string" ? anyExisting.etag : "";
      const localUpdated = typeof anyExisting.googleUpdatedAt === "string" ? anyExisting.googleUpdatedAt : "";
      if ((localEtag && remoteEtag && localEtag !== remoteEtag) || (localUpdated && remoteUpdated && localUpdated !== remoteUpdated)) {
        const remoteMapped = mapGoogleMcpEventToNoskaEvent(remoteRaw, calInfo, new Date().toISOString());
        if (remoteMapped) {
          throw new GoogleCalendarConflictError(opts.existingEvent, remoteMapped);
        }
      }
    } catch (err) {
      if (err instanceof GoogleCalendarConflictError) throw err;
    }
  }

  const nextStart = opts.updates.startTime ? new Date(opts.updates.startTime) : new Date(opts.existingEvent.startTime);
  const nextEnd = opts.updates.endTime ? new Date(opts.updates.endTime) : new Date(opts.existingEvent.endTime);
  const tz = String((opts.updates as any).timezone || anyExisting.timezone || localTimeZone());

  const prevAttendees = new Set<string>(Array.isArray(opts.existingEvent.attendees) ? opts.existingEvent.attendees : []);
  const nextAttendees = Array.isArray(opts.updates.attendees)
    ? new Set<string>(opts.updates.attendees)
    : prevAttendees;
  const addedAttendeeEmails = [...nextAttendees].filter((e) => e.includes("@") && !prevAttendees.has(e));
  const removedAttendeeEmails = [...prevAttendees].filter((e) => e.includes("@") && !nextAttendees.has(e));

  const args: Record<string, unknown> = {
    calendarId,
    eventId,
    summary: opts.updates.title ?? opts.existingEvent.title,
    description: opts.updates.description ?? opts.existingEvent.description ?? "",
    startTime: formatGoogleMcpLocalTime(nextStart),
    endTime: formatGoogleMcpLocalTime(nextEnd),
    timeZone: tz,
    ...(typeof (opts.updates as any).location === "string"
      ? { location: (opts.updates as any).location }
      : typeof anyExisting.location === "string"
        ? { location: anyExisting.location }
        : {}),
    ...(addedAttendeeEmails.length > 0 ? { addedAttendeeEmails } : {}),
    ...(removedAttendeeEmails.length > 0 ? { removedAttendeeEmails } : {}),
  };

  const payload = asRecord(await callCalendarTool("update_event", args, gw));
  const rawEvent = asRecord(payload.event ?? payload);
  const syncedAtIso = new Date().toISOString();
  const mapped = mapGoogleMcpEventToNoskaEvent(rawEvent, calInfo, syncedAtIso);
  const mergedUpdates: Partial<Event> = mapped
    ? {
        ...mapped,
        id: opts.existingEvent.id,
      }
    : ({
        ...opts.updates,
        startTime: nextStart,
        endTime: nextEnd,
        updatedAt: syncedAtIso,
      } as Partial<Event>);

  await updateCalendarEvent(opts.existingEvent.id, mergedUpdates, calendarKeyFor(opts.workspaceId), opts.workspaceId);
  return { ...opts.existingEvent, ...mergedUpdates } as Event;
}

export async function deleteGoogleCalendarEvent(opts: {
  existingEvent: Event;
  scope?: "single" | "series";
  workspaceId?: string | null;
  gw?: GoogleCalendarGateway;
}): Promise<void> {
  const gw = opts.gw ?? defaultGateway;
  const anyExisting = opts.existingEvent as any;
  const calendarId = String(anyExisting.sourceCalendarId || "primary");
  let eventId = String(anyExisting.sourceEventId || "");
  if (!eventId) {
    throw new Error("Missing Google Calendar eventId — re-sync before deleting.");
  }
  if (opts.scope === "series") {
    // Google recurring instance IDs end with `_YYYYMMDDTHHMMSSZ` or `_YYYYMMDD`
    eventId = eventId.replace(/_\d{8}(T\d{6}Z)?$/, "");
  }

  await callCalendarTool("delete_event", { calendarId, eventId }, gw);
  deleteCalendarEvent(opts.existingEvent.id, calendarKeyFor(opts.workspaceId));
}

export async function respondToGoogleCalendarEvent(opts: {
  existingEvent: Event;
  responseStatus: "accepted" | "declined" | "tentative";
  responseComment?: string;
  workspaceId?: string | null;
  gw?: GoogleCalendarGateway;
}): Promise<void> {
  const gw = opts.gw ?? defaultGateway;
  const anyExisting = opts.existingEvent as any;
  const calendarId = String(anyExisting.sourceCalendarId || "primary");
  const eventId = String(anyExisting.sourceEventId || "");
  if (!eventId) throw new Error("Missing Google Calendar eventId.");
  await callCalendarTool(
    "respond_to_event",
    {
      calendarId,
      eventId,
      responseStatus: opts.responseStatus,
      ...(opts.responseComment ? { responseComment: opts.responseComment } : {}),
    },
    gw
  );
  await updateCalendarEvent(
    opts.existingEvent.id,
    { status: opts.responseStatus === "tentative" ? "in-review" : "confirmed" },
    calendarKeyFor(opts.workspaceId),
    opts.workspaceId
  );
}

/* ─── Phase 3: Search & Free/Busy Suggest Time ────────────────────────── */

export async function searchGoogleCalendarEvents(opts: {
  query: string;
  pageSize?: number;
  gw?: GoogleCalendarGateway;
}): Promise<Event[]> {
  const gw = opts.gw ?? defaultGateway;
  const q = opts.query.trim();
  if (!q) return [];
  const payload = asRecord(
    await callCalendarTool("search_events", { query: q, pageSize: opts.pageSize ?? 50 }, gw)
  );
  const rows = Array.isArray(payload.events)
    ? payload.events
    : Array.isArray(payload.items)
      ? payload.items
      : [];
  const calInfo: GoogleCalendarInfo = { id: "primary", summary: "Primary Calendar", primary: true };
  const syncedAtIso = new Date().toISOString();
  return rows
    .map((r) => mapGoogleMcpEventToNoskaEvent(asRecord(r), calInfo, syncedAtIso))
    .filter((e): e is Event => e !== null);
}

export interface SuggestedTimeSlot {
  startTime: Date;
  endTime: Date;
}

export async function suggestGoogleCalendarTimes(opts: {
  durationMinutes: number;
  startTime: Date;
  endTime: Date;
  attendeeEmails?: string[];
  existingEvents?: Event[];
  gw?: GoogleCalendarGateway;
}): Promise<SuggestedTimeSlot[]> {
  const gw = opts.gw ?? defaultGateway;
  const tz = localTimeZone();
  try {
    const payload = asRecord(
      await callCalendarTool(
        "suggest_time",
        {
          durationMinutes: opts.durationMinutes,
          startTime: formatGoogleMcpLocalTime(opts.startTime),
          endTime: formatGoogleMcpLocalTime(opts.endTime),
          timeZone: tz,
          ...(opts.attendeeEmails && opts.attendeeEmails.length > 0
            ? { attendeeEmails: opts.attendeeEmails }
            : {}),
        },
        gw
      )
    );
    const rawSlots = Array.isArray(payload.suggestions)
      ? payload.suggestions
      : Array.isArray(payload.slots)
        ? payload.slots
        : Array.isArray(payload.times)
          ? payload.times
          : [];
    const parsed: SuggestedTimeSlot[] = [];
    for (const s of rawSlots) {
      const r = asRecord(s);
      const st = parseGoogleEventDate(r.startTime ?? r.start).date;
      const en = parseGoogleEventDate(r.endTime ?? r.end).date;
      if (!Number.isNaN(st.getTime()) && !Number.isNaN(en.getTime())) {
        parsed.push({ startTime: st, endTime: en });
      }
    }
    if (parsed.length > 0) return parsed;
  } catch {
    // Fall back to local gap-finding across existing calendar_events
  }

  const busy = (opts.existingEvents ?? [])
    .map((e) => ({ start: new Date(e.startTime).getTime(), end: new Date(e.endTime).getTime() }))
    .filter((b) => Number.isFinite(b.start) && Number.isFinite(b.end) && b.end > b.start)
    .sort((a, b) => a.start - b.start);

  const slots: SuggestedTimeSlot[] = [];
  const durMs = Math.max(15, opts.durationMinutes) * 60_000;
  let cursor = Math.max(opts.startTime.getTime(), Date.now());
  const limit = opts.endTime.getTime();
  while (cursor + durMs <= limit && slots.length < 6) {
    const hour = new Date(cursor).getHours();
    if (hour < 9) {
      const d = new Date(cursor);
      d.setHours(9, 0, 0, 0);
      cursor = d.getTime();
      continue;
    }
    if (hour >= 18) {
      const d = new Date(cursor);
      d.setDate(d.getDate() + 1);
      d.setHours(9, 0, 0, 0);
      cursor = d.getTime();
      continue;
    }
    const conflict = busy.find((b) => cursor < b.end && cursor + durMs > b.start);
    if (conflict) {
      cursor = conflict.end;
    } else {
      slots.push({ startTime: new Date(cursor), endTime: new Date(cursor + durMs) });
      cursor += durMs + 15 * 60_000;
    }
  }
  return slots;
}
