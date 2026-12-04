/**
 * Wispr Flow Official MCP Connector Client (OAuth 2.1 + DCR, server-proxied).
 *
 * Routes all MCP tool calls through `connector-gateway` -> `mcp-client.ts`
 * targeting `https://api.wisprflow.ai/connect/mcp` with the user's OAuth access token.
 *
 * Transport & capabilities:
 * - Official hosted MCP server (no trailing slash).
 * - Auth: OAuth 2.1 + PKCE + DCR via WorkOS AuthKit (`mcp-auth.wisprflow.com`).
 *   Sign-in requires Google, Apple, Microsoft, or enterprise SSO (email+password
 *   Wispr accounts cannot authorize MCP).
 * - Included in Wispr Free (read-only Notetaker meetings, summaries, bounded transcripts,
 *   tasks, Scratchpad notes, and calendar reads).
 */
import { connectorGateway, type ConnectorConnection, type GatewayTool } from "../connectorGateway";

export const WISPR_FLOW_MCP_SERVER_URL = "https://api.wisprflow.ai/connect/mcp";
export const WISPR_FLOW_CONNECTOR_SLUG = "wispr-flow";

export type WisprFlowErrorCode =
  | "not_connected"
  | "auth_expired"
  | "sso_required"
  | "mcp_disabled"
  | "hipaa_blocked"
  | "rate_limited"
  | "transcript_retained"
  | "tool_unavailable"
  | "network";

export class WisprFlowError extends Error {
  readonly code: WisprFlowErrorCode;
  constructor(code: WisprFlowErrorCode, message: string) {
    super(message);
    this.name = "WisprFlowError";
    this.code = code;
  }
}

export interface WisprFlowGateway {
  listConnections: () => Promise<ConnectorConnection[]>;
  listTools: typeof connectorGateway.listTools;
  callTool: (
    connectorSlug: string,
    tool: string,
    args?: Record<string, unknown>
  ) => Promise<{
    result?: {
      content?: Array<{ type: string; text?: string }>;
      structuredContent?: unknown;
      isError?: boolean;
    };
    content?: Array<{ type: string; text?: string }>;
    structuredContent?: unknown;
    isError?: boolean;
  }>;
  startConnect: typeof connectorGateway.startConnect;
  disconnect: typeof connectorGateway.disconnect;
}

const defaultGateway: WisprFlowGateway = {
  listConnections: () => connectorGateway.listConnections(),
  listTools: (opts) => connectorGateway.listTools(opts),
  callTool: (slug, tool, args) => connectorGateway.callTool(slug, tool, args),
  startConnect: (slug) => connectorGateway.startConnect(slug),
  disconnect: (id) => connectorGateway.disconnect(id),
};

export interface WisprMeetingSummaryItem {
  id: string;
  title: string;
  startTime: string;
  endTime?: string;
  durationMinutes?: number;
  summary?: string;
  attendees: Array<{ name: string; isUser?: boolean }>;
  seriesId?: string;
  calendarEventId?: string;
  recordingUrl?: string;
  preRead?: string | null;
  transcriptDeletedByRetention?: boolean;
  raw: Record<string, unknown>;
}

export interface WisprMeetingDetail extends WisprMeetingSummaryItem {
  notes?: string;
  transcriptChunks: Array<{
    speaker: string;
    text: string;
    timestamp?: string;
  }>;
  transcriptText: string;
  hasMoreTranscript: boolean;
  nextTranscriptOffset?: number;
  tasks: Array<{
    id: string;
    title: string;
    assignee?: string;
    dueDate?: string;
    completed?: boolean;
  }>;
}

export interface WisprMeetingSeries {
  id: string;
  title: string;
  meetingCount?: number;
  raw: Record<string, unknown>;
}

export interface WisprCalendarEventItem {
  id: string;
  title: string;
  startTime: string;
  endTime?: string;
  attendees: string[];
  joinUrl?: string;
  preRead?: string | null;
  meetingId?: string;
  raw: Record<string, unknown>;
}

export interface WisprScratchpadNote {
  id: string;
  title: string;
  content: string;
  updatedAt?: string;
  raw: Record<string, unknown>;
}

export function classifyWisprError(err: unknown): WisprFlowError {
  if (err instanceof WisprFlowError) return err;
  const msg = err instanceof Error ? err.message : String(err || "Unknown Wispr Flow error");
  const lower = msg.toLowerCase();

  if (lower.includes("429") || lower.includes("rate limit") || lower.includes("too many requests")) {
    return new WisprFlowError("rate_limited", "Wispr Flow is rate-limited. Wait about 1 minute and try again.");
  }
  if (lower.includes("hipaa") || lower.includes("baa")) {
    return new WisprFlowError("hipaa_blocked", "Wispr MCP is blocked because HIPAA BAA is active on your Wispr organization.");
  }
  if (lower.includes("disabled") && (lower.includes("admin") || lower.includes("mcp") || lower.includes("notetaker"))) {
    return new WisprFlowError("mcp_disabled", "Wispr Notetaker or MCP access is disabled on your account or by your org admin.");
  }
  if (lower.includes("password") || lower.includes("sso")) {
    return new WisprFlowError("sso_required", "Wispr MCP requires SSO sign-in (Google, Apple, Microsoft, or enterprise SSO). Email+password accounts cannot authorize.");
  }
  if (lower.includes("401") || lower.includes("unauth") || lower.includes("expired") || lower.includes("refresh") || lower.includes("revoked")) {
    return new WisprFlowError("auth_expired", "Your Wispr Flow session expired. Reconnect your Wispr account.");
  }
  if (lower.includes("not connected") || lower.includes("no active")) {
    return new WisprFlowError("not_connected", "Wispr Flow is not connected.");
  }
  return new WisprFlowError("network", msg);
}

function parseToolPayload(res: {
  content?: Array<{ type: string; text?: string }>;
  structuredContent?: unknown;
}): unknown {
  if (res.structuredContent !== undefined) return res.structuredContent;
  const text = res.content?.find((c) => typeof c.text === "string")?.text;
  if (!text) return res;
  try {
    return JSON.parse(text);
  } catch {
    return { text };
  }
}

function asRecord(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

function pickStr(obj: Record<string, unknown>, keys: string[], fallback = ""): string {
  for (const k of keys) {
    const val = obj[k];
    if (typeof val === "string" && val.trim()) return val.trim();
  }
  return fallback;
}

function pickArray(obj: Record<string, unknown>, keys: string[]): unknown[] {
  for (const k of keys) {
    if (Array.isArray(obj[k])) return obj[k] as unknown[];
  }
  return [];
}

export async function findAnyWisprFlowMcpConnection(
  gw: WisprFlowGateway = defaultGateway
): Promise<ConnectorConnection | null> {
  const connections = await gw.listConnections();
  return (
    connections.find(
      (c) =>
        c.connectors?.slug?.toLowerCase() === WISPR_FLOW_CONNECTOR_SLUG &&
        c.auth_mode === "oauth"
    ) ?? null
  );
}

export async function findWisprFlowMcpConnection(
  gw: WisprFlowGateway = defaultGateway
): Promise<ConnectorConnection | null> {
  const connections = await gw.listConnections();
  return (
    connections.find(
      (c) =>
        c.connectors?.slug?.toLowerCase() === WISPR_FLOW_CONNECTOR_SLUG &&
        c.auth_mode === "oauth" &&
        c.status === "connected"
    ) ?? null
  );
}

export async function listWisprTools(
  gw: WisprFlowGateway = defaultGateway,
  opts: { force?: boolean } = {}
): Promise<GatewayTool[]> {
  const conn = await findAnyWisprFlowMcpConnection(gw);
  if (!conn) {
    throw new WisprFlowError("not_connected", "Wispr Flow is not connected.");
  }
  if (conn.status === "expired") {
    throw new WisprFlowError("auth_expired", "Connection problem — reconnect Wispr.");
  }
  try {
    const res = await gw.listTools({
      connectorId: conn.connector_id || undefined,
      force: opts.force,
    } as any);
    const unavail = (res.unavailable ?? []).find(
      (u) =>
        u.connector_slug?.toLowerCase() === WISPR_FLOW_CONNECTOR_SLUG ||
        (conn.connector_id && (u as any).connector_id === conn.connector_id)
    );
    if (unavail) {
      throw new Error(unavail.error || "Connection problem — reconnect Wispr.");
    }
    return (res.tools ?? []).filter(
      (t) =>
        !t.connector_slug ||
        t.connector_slug.toLowerCase() === WISPR_FLOW_CONNECTOR_SLUG ||
        (Array.isArray(t.sources) && t.sources.includes(WISPR_FLOW_CONNECTOR_SLUG))
    );
  } catch (err) {
    throw classifyWisprError(err);
  }
}

async function callWisprTool(
  toolName: string,
  args: Record<string, unknown>,
  gw: WisprFlowGateway = defaultGateway
): Promise<unknown> {
  try {
    const res = await gw.callTool(WISPR_FLOW_CONNECTOR_SLUG, toolName, args);
    const inner = res.result ?? res;
    if (inner.isError) {
      const errText = inner.content?.map((c) => c.text).filter(Boolean).join(" ") || `Tool ${toolName} failed`;
      throw classifyWisprError(new Error(errText));
    }
    return parseToolPayload(inner);
  } catch (err) {
    throw classifyWisprError(err);
  }
}

function mapMeetingSummary(rawVal: unknown): WisprMeetingSummaryItem {
  const row = asRecord(rawVal);
  const attendeesRaw = pickArray(row, ["attendees", "participants"]);
  const attendees = attendeesRaw.map((a) => {
    if (typeof a === "string") return { name: a };
    const r = asRecord(a);
    return {
      name: pickStr(r, ["name", "display_name", "displayName"], "Participant"),
      isUser: Boolean(r.is_user ?? r.isUser),
    };
  });

  const startTime = pickStr(row, ["start_time", "startTime", "started_at", "created_at", "date"]);
  const endTime = pickStr(row, ["end_time", "endTime", "ended_at"]);
  const durationMinutes =
    typeof row.duration_minutes === "number"
      ? row.duration_minutes
      : typeof row.durationMinutes === "number"
        ? row.durationMinutes
        : undefined;

  const preReadRaw = row.pre_read ?? row.preRead;
  const preRead = typeof preReadRaw === "string" && preReadRaw.trim() ? preReadRaw.trim() : null;

  return {
    id: pickStr(row, ["id", "meeting_id", "meetingId"], `wispr-${Math.random().toString(36).slice(2, 8)}`),
    title: pickStr(row, ["title", "name", "subject"], "Untitled Meeting"),
    startTime: startTime || new Date().toISOString(),
    endTime: endTime || undefined,
    durationMinutes,
    summary: pickStr(row, ["summary", "overview"]) || undefined,
    attendees,
    seriesId: pickStr(row, ["series_id", "seriesId"]) || undefined,
    calendarEventId: pickStr(row, ["calendar_event_id", "calendarEventId"]) || undefined,
    recordingUrl: pickStr(row, ["recording_url", "recordingUrl", "share_url", "url"]) || undefined,
    preRead,
    transcriptDeletedByRetention: Boolean(row.transcript_deleted ?? row.transcriptDeleted),
    raw: row,
  };
}

export async function searchMeetings(
  params: {
    query?: string;
    cursor?: string;
    limit?: number;
    attendee?: string;
    startDate?: string;
    endDate?: string;
  } = {},
  gw: WisprFlowGateway = defaultGateway
): Promise<{ meetings: WisprMeetingSummaryItem[]; nextCursor?: string }> {
  const args: Record<string, unknown> = {};
  if (params.query?.trim()) args.query = params.query.trim();
  if (params.cursor) args.cursor = params.cursor;
  if (params.limit) args.limit = params.limit;
  if (params.attendee?.trim()) args.attendee = params.attendee.trim();
  if (params.startDate) args.start_date = params.startDate;
  if (params.endDate) args.end_date = params.endDate;

  const payload = await callWisprTool("search_meetings", args, gw);
  if (Array.isArray(payload)) {
    return { meetings: payload.map(mapMeetingSummary) };
  }
  const obj = asRecord(payload);
  const items = pickArray(obj, ["meetings", "items", "results", "data"]);
  const nextCursor = pickStr(obj, ["next_cursor", "nextCursor", "cursor"]) || undefined;
  return {
    meetings: items.map(mapMeetingSummary),
    nextCursor,
  };
}

export async function getMeeting(
  meetingId: string,
  opts: { offset?: number; limit?: number } = {},
  gw: WisprFlowGateway = defaultGateway
): Promise<WisprMeetingDetail> {
  const args: Record<string, unknown> = { meeting_id: meetingId };
  if (typeof opts.offset === "number") args.offset = opts.offset;
  if (typeof opts.limit === "number") args.limit = opts.limit;

  const payload = await callWisprTool("get_meeting", args, gw);
  const row = asRecord(payload);
  const base = mapMeetingSummary(row);

  const rawTranscript = row.transcript;
  const chunks: WisprMeetingDetail["transcriptChunks"] = [];
  let transcriptText = "";

  if (Array.isArray(rawTranscript)) {
    for (const item of rawTranscript) {
      const entry = asRecord(item);
      const speaker = pickStr(entry, ["speaker", "name"], "Speaker");
      const text = pickStr(entry, ["text", "content", "utterance"]);
      if (text) {
        chunks.push({
          speaker,
          text,
          timestamp: pickStr(entry, ["timestamp", "start_time", "time"]) || undefined,
        });
      }
    }
    transcriptText = chunks.map((c) => `${c.speaker}: ${c.text}`).join("\n");
  } else if (typeof rawTranscript === "string") {
    transcriptText = rawTranscript;
  }

  const rawTasks = pickArray(row, ["tasks", "action_items", "actionItems"]);
  const tasks = rawTasks.map((t, idx) => {
    const r = asRecord(t);
    return {
      id: pickStr(r, ["id"], `${meetingId}-task-${idx}`),
      title: pickStr(r, ["title", "text", "description"], "Action item"),
      assignee: pickStr(r, ["assignee", "owner"]) || undefined,
      dueDate: pickStr(r, ["due_date", "dueDate", "deadline"]) || undefined,
      completed: Boolean(r.completed ?? r.done),
    };
  });

  const nextOffset =
    typeof row.next_offset === "number"
      ? row.next_offset
      : typeof row.nextOffset === "number"
        ? row.nextOffset
        : undefined;

  return {
    ...base,
    notes: pickStr(row, ["notes", "content"]) || undefined,
    transcriptChunks: chunks,
    transcriptText,
    hasMoreTranscript: Boolean(row.has_more ?? row.hasMore ?? nextOffset !== undefined),
    nextTranscriptOffset: nextOffset,
    tasks,
  };
}

export async function getMeetingByCalendarId(
  calendarEventId: string,
  gw: WisprFlowGateway = defaultGateway
): Promise<WisprMeetingDetail | null> {
  try {
    const payload = await callWisprTool("get_meeting_by_calendar_id", { calendar_event_id: calendarEventId }, gw);
    const row = asRecord(payload);
    if (!row || Object.keys(row).length === 0) return null;
    const base = mapMeetingSummary(row);
    return {
      ...base,
      notes: pickStr(row, ["notes", "content"]) || undefined,
      transcriptChunks: [],
      transcriptText: typeof row.transcript === "string" ? row.transcript : "",
      hasMoreTranscript: Boolean(row.has_more ?? row.hasMore),
      tasks: [],
    };
  } catch {
    return null;
  }
}

export async function listMeetingSeries(
  gw: WisprFlowGateway = defaultGateway
): Promise<WisprMeetingSeries[]> {
  const payload = await callWisprTool("list_meeting_series", {}, gw);
  const rows = Array.isArray(payload) ? payload : pickArray(asRecord(payload), ["series", "items", "results"]);
  return rows.map((item) => {
    const r = asRecord(item);
    return {
      id: pickStr(r, ["id", "series_id"], "series"),
      title: pickStr(r, ["title", "name"], "Recurring Series"),
      meetingCount: typeof r.meeting_count === "number" ? r.meeting_count : undefined,
      raw: r,
    };
  });
}

function mapCalendarEvent(rawVal: unknown): WisprCalendarEventItem {
  const r = asRecord(rawVal);
  const attendees = pickArray(r, ["attendees", "participants"])
    .map((a) => (typeof a === "string" ? a : pickStr(asRecord(a), ["name", "email", "display_name"])))
    .filter(Boolean);
  const preReadRaw = r.pre_read ?? r.preRead;
  return {
    id: pickStr(r, ["id", "event_id", "calendar_event_id"], `cal-${Math.random().toString(36).slice(2, 8)}`),
    title: pickStr(r, ["title", "summary", "subject"], "Calendar Meeting"),
    startTime: pickStr(r, ["start_time", "startTime", "start"], new Date().toISOString()),
    endTime: pickStr(r, ["end_time", "endTime", "end"]) || undefined,
    attendees,
    joinUrl: pickStr(r, ["join_url", "joinUrl", "meeting_url", "hangout_link", "hangoutLink"]) || undefined,
    preRead: typeof preReadRaw === "string" && preReadRaw.trim() ? preReadRaw.trim() : null,
    meetingId: pickStr(r, ["meeting_id", "meetingId"]) || undefined,
    raw: r,
  };
}

export async function getUpcomingMeetings(
  gw: WisprFlowGateway = defaultGateway
): Promise<WisprCalendarEventItem[]> {
  const payload = await callWisprTool("list_upcoming_meetings", {}, gw);
  const rows = Array.isArray(payload)
    ? payload
    : pickArray(asRecord(payload), ["meetings", "events", "items", "results"]);
  return rows.map(mapCalendarEvent);
}

export async function getUpcomingMeeting(
  gw: WisprFlowGateway = defaultGateway
): Promise<WisprCalendarEventItem | null> {
  try {
    const payload = await callWisprTool("get_upcoming_meeting", {}, gw);
    if (!payload) return null;
    if (Array.isArray(payload)) return payload[0] ? mapCalendarEvent(payload[0]) : null;
    const r = asRecord(payload);
    if (r.meeting || r.event) return mapCalendarEvent(r.meeting ?? r.event);
    if (r.id || r.title || r.start_time || r.startTime) return mapCalendarEvent(r);
    return null;
  } catch {
    const list = await getUpcomingMeetings(gw).catch(() => []);
    return list[0] ?? null;
  }
}

export interface WisprCaptureRequirementIssue {
  id:
    | "not_connected"
    | "connection_problem"
    | "sso_required"
    | "hipaa_blocked"
    | "cloud_sync_off"
    | "app_not_running"
    | "mcp_disabled";
  title: string;
  detail: string;
  fix: string;
  action: "connect" | "reconnect" | "recheck";
}

export function evaluateWisprCaptureRequirements(opts: {
  connected: boolean;
  connectionStatus?: string | null;
  error?: string | null;
  toolNames?: string[];
  hadRecentSuccess?: boolean;
}): { ready: boolean; issues: WisprCaptureRequirementIssue[] } {
  const issues: WisprCaptureRequirementIssue[] = [];
  const errRaw = opts.error || "";
  const errLower = errRaw.toLowerCase();

  if (opts.connectionStatus === "expired") {
    issues.push({
      id: "connection_problem",
      title: "Connection problem",
      detail: "Your Wispr Flow connection expired or was rejected.",
      fix: "Connection problem — reconnect Wispr.",
      action: "reconnect",
    });
    return { ready: false, issues };
  }

  if (!opts.connected) {
    issues.push({
      id: "not_connected",
      title: "Wispr Flow is not connected",
      detail: "Noska needs an authorized Wispr Flow MCP connection to import meetings and transcripts.",
      fix: "Sign in to Wispr with Google/Apple/Microsoft/SSO.",
      action: "connect",
    });
    return { ready: false, issues };
  }

  if (errLower.includes("sso") || errLower.includes("password")) {
    issues.push({
      id: "sso_required",
      title: "SSO account required",
      detail: "Wispr MCP authorization only supports SSO accounts (Google, Apple, Microsoft, or Enterprise SSO).",
      fix: "Sign in to Wispr with Google/Apple/Microsoft/SSO.",
      action: "reconnect",
    });
  } else if (errLower.includes("hipaa")) {
    issues.push({
      id: "hipaa_blocked",
      title: "HIPAA BAA blocks MCP access",
      detail: "Accounts with an active HIPAA Business Associate Agreement have MCP tools disabled by Wispr.",
      fix: "Use Noska (built-in) capture for this workspace, or use a non-HIPAA Wispr account.",
      action: "recheck",
    });
  } else if (errLower.includes("cloud sync")) {
    issues.push({
      id: "cloud_sync_off",
      title: "Cloud Sync is turned off",
      detail: "Meetings recorded with Cloud Sync off are invisible to Wispr MCP.",
      fix: "Turn on Cloud Sync in the Wispr desktop app, then click Recheck.",
      action: "recheck",
    });
  } else if (
    errLower.includes("not running") ||
    errLower.includes("mac") ||
    errLower.includes("windows") ||
    errLower.includes("desktop app")
  ) {
    issues.push({
      id: "app_not_running",
      title: "Wispr desktop app not running",
      detail: "Wispr Notetaker requires the Wispr desktop app on Mac or Windows.",
      fix: "Open the Wispr desktop app on Mac/Windows.",
      action: "recheck",
    });
  } else if (
    errRaw ||
    (opts.hadRecentSuccess && opts.toolNames && opts.toolNames.length === 0)
  ) {
    issues.push({
      id: "connection_problem",
      title: opts.hadRecentSuccess ? "Wispr connection broke since last check" : "Connection problem",
      detail: errRaw || "Gateway tools check returned empty after a previous successful Wispr fetch.",
      fix: "Connection problem — reconnect Wispr.",
      action: "reconnect",
    });
  } else if (opts.toolNames && opts.toolNames.length === 0) {
    issues.push({
      id: "mcp_disabled",
      title: "MCP disabled in the Wispr desktop app",
      detail: "The connection is active, but Wispr returned 0 MCP tools.",
      fix: "Enable MCP in the Wispr desktop app (Mac/Windows), then click Recheck.",
      action: "recheck",
    });
  }

  return { ready: issues.length === 0, issues };
}

export async function searchCalendarEvents(
  params: { query?: string; startDate?: string; endDate?: string } = {},
  gw: WisprFlowGateway = defaultGateway
): Promise<WisprCalendarEventItem[]> {
  const args: Record<string, unknown> = {};
  if (params.query?.trim()) args.query = params.query.trim();
  if (params.startDate) args.start_date = params.startDate;
  if (params.endDate) args.end_date = params.endDate;
  const payload = await callWisprTool("search_calendar_events", args, gw);
  const rows = Array.isArray(payload)
    ? payload
    : pickArray(asRecord(payload), ["events", "meetings", "items", "results"]);
  return rows.map(mapCalendarEvent);
}

export async function getScratchpadNotes(
  query = "",
  gw: WisprFlowGateway = defaultGateway
): Promise<WisprScratchpadNote[]> {
  const args: Record<string, unknown> = {};
  if (query.trim()) args.query = query.trim();
  const payload = await callWisprTool("search_scratchpad_notes", args, gw);
  const rows = Array.isArray(payload)
    ? payload
    : pickArray(asRecord(payload), ["notes", "items", "results"]);
  return rows.map((item) => {
    const r = asRecord(item);
    return {
      id: pickStr(r, ["id", "note_id"], `note-${Math.random().toString(36).slice(2, 8)}`),
      title: pickStr(r, ["title", "name"], "Scratchpad Note"),
      content: pickStr(r, ["content", "body", "text"]),
      updatedAt: pickStr(r, ["updated_at", "updatedAt", "created_at"]) || undefined,
      raw: r,
    };
  });
}

export async function searchAllMeetings(
  params: { query?: string; attendee?: string; startDate?: string; endDate?: string } = {},
  gw: WisprFlowGateway = defaultGateway
): Promise<{ meetings: WisprMeetingSummaryItem[]; totalCount: number; truncated: boolean }> {
  const all: WisprMeetingSummaryItem[] = [];
  const seen = new Set<string>();
  let cursor: string | undefined;
  let totalCount = 0;

  for (let page = 0; page < 50; page++) {
    const res = await searchMeetings({ ...params, cursor, limit: 50 }, gw);
    for (const m of res.meetings) {
      if (seen.has(m.id)) continue;
      seen.add(m.id);
      all.push(m);
    }
    const resTotal = (res as { totalCount?: number }).totalCount;
    if (typeof resTotal === "number" && resTotal > totalCount) {
      totalCount = resTotal;
    }
    if (!res.nextCursor || res.nextCursor === cursor || all.length >= 1000) {
      return {
        meetings: all,
        totalCount: Math.max(totalCount, all.length),
        truncated: Boolean(res.nextCursor) && all.length >= 1000,
      };
    }
    cursor = res.nextCursor;
  }
  return { meetings: all, totalCount: Math.max(totalCount, all.length), truncated: true };
}

export async function getAllScratchpadNotes(
  query = "",
  gw: WisprFlowGateway = defaultGateway
): Promise<WisprScratchpadNote[]> {
  const all: WisprScratchpadNote[] = [];
  const seen = new Set<string>();
  let cursor: string | undefined;

  for (let page = 0; page < 25; page++) {
    const args: Record<string, unknown> = { limit: 50 };
    if (query.trim()) args.query = query.trim();
    if (cursor) args.cursor = cursor;
    const payload = await callWisprTool("search_scratchpad_notes", args, gw);
    const rPayload = asRecord(payload);
    const rows = Array.isArray(payload)
      ? payload
      : pickArray(rPayload, ["notes", "items", "results"]);
    for (const item of rows) {
      const r = asRecord(item);
      const id = pickStr(r, ["id", "note_id"], `note-${all.length}`);
      if (seen.has(id)) continue;
      seen.add(id);
      all.push({
        id,
        title: pickStr(r, ["title", "name"], "Scratchpad Note"),
        content: pickStr(r, ["content", "body", "text"]),
        updatedAt: pickStr(r, ["updated_at", "updatedAt", "created_at"]) || undefined,
        raw: r,
      });
    }
    const nextCursor = pickStr(rPayload, ["next_cursor", "nextCursor", "cursor"]) || undefined;
    if (!nextCursor || nextCursor === cursor || all.length >= 1000) break;
    cursor = nextCursor;
  }
  return all;
}

export async function getScratchpadNote(
  noteId: string,
  gw: WisprFlowGateway = defaultGateway
): Promise<WisprScratchpadNote | null> {
  const payload = await callWisprTool("get_scratchpad_note", { note_id: noteId, id: noteId }, gw);
  const r = asRecord(asRecord(payload).note ?? payload);
  const id = pickStr(r, ["id", "note_id"]);
  if (!id) return null;
  return {
    id,
    title: pickStr(r, ["title", "name"], "Scratchpad Note"),
    content: pickStr(r, ["content", "body", "text"]),
    updatedAt: pickStr(r, ["updated_at", "updatedAt", "created_at"]) || undefined,
    raw: r,
  };
}

export interface WisprTaskItem {
  id: string;
  title: string;
  completed: boolean;
  assignee?: string;
  dueDate?: string;
  meetingId?: string;
  raw: Record<string, unknown>;
}

function mapWisprTask(item: unknown, idx = 0): WisprTaskItem {
  const r = asRecord(item);
  return {
    id: pickStr(r, ["id", "task_id"], `wtask-${idx}`),
    title: pickStr(r, ["title", "text", "description", "name"], "Untitled Task"),
    completed: Boolean(r.completed ?? r.done ?? r.status === "completed"),
    assignee: pickStr(r, ["assignee", "owner"]) || undefined,
    dueDate: pickStr(r, ["due_date", "dueDate"]) || undefined,
    meetingId: pickStr(r, ["meeting_id", "meetingId"]) || undefined,
    raw: r,
  };
}

export async function searchAllWisprTasks(
  query = "",
  gw: WisprFlowGateway = defaultGateway
): Promise<WisprTaskItem[]> {
  const all: WisprTaskItem[] = [];
  const seen = new Set<string>();
  let cursor: string | undefined;

  for (let page = 0; page < 25; page++) {
    const args: Record<string, unknown> = { limit: 50 };
    if (query.trim()) args.query = query.trim();
    if (cursor) args.cursor = cursor;
    const payload = await callWisprTool("search_tasks", args, gw);
    const rPayload = asRecord(payload);
    const rows = Array.isArray(payload)
      ? payload
      : pickArray(rPayload, ["tasks", "items", "results"]);
    for (let i = 0; i < rows.length; i++) {
      const mapped = mapWisprTask(rows[i], all.length + i);
      if (seen.has(mapped.id)) continue;
      seen.add(mapped.id);
      all.push(mapped);
    }
    const nextCursor = pickStr(rPayload, ["next_cursor", "nextCursor", "cursor"]) || undefined;
    if (!nextCursor || nextCursor === cursor || all.length >= 1000) break;
    cursor = nextCursor;
  }
  return all;
}

export async function getWisprTask(
  taskId: string,
  gw: WisprFlowGateway = defaultGateway
): Promise<WisprTaskItem | null> {
  const payload = await callWisprTool("get_task", { task_id: taskId, id: taskId }, gw);
  const r = asRecord(asRecord(payload).task ?? payload);
  if (!pickStr(r, ["id", "task_id", "title", "text"])) return null;
  return mapWisprTask(r);
}

export async function addWisprTask(
  input: { title: string; meetingId?: string; assignee?: string; dueDate?: string },
  gw: WisprFlowGateway = defaultGateway
): Promise<WisprTaskItem> {
  const payload = await callWisprTool(
    "add_task",
    {
      title: input.title,
      ...(input.meetingId ? { meeting_id: input.meetingId } : {}),
      ...(input.assignee ? { assignee: input.assignee } : {}),
      ...(input.dueDate ? { due_date: input.dueDate } : {}),
    },
    gw
  );
  const r = asRecord(asRecord(payload).task ?? payload);
  return mapWisprTask(Object.keys(r).length > 0 ? r : { title: input.title, completed: false });
}

export async function updateWisprTask(
  input: { taskId: string; title?: string; completed?: boolean; dueDate?: string },
  gw: WisprFlowGateway = defaultGateway
): Promise<WisprTaskItem> {
  const payload = await callWisprTool(
    "update_task",
    {
      task_id: input.taskId,
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.completed !== undefined ? { completed: input.completed } : {}),
      ...(input.dueDate !== undefined ? { due_date: input.dueDate } : {}),
    },
    gw
  );
  const r = asRecord(asRecord(payload).task ?? payload);
  return mapWisprTask(Object.keys(r).length > 0 ? r : { id: input.taskId, title: input.title ?? "", completed: Boolean(input.completed) });
}
