import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  CalendarDays,
  Check,
  Clock,
  ExternalLink,
  FileText,
  Mail,
  Mic,
  Plus,
  Search,
  Trash2,
  Users,
  Video,
} from "lucide-react";
import type { Page } from "../../lib/supabaseService";
import {
  createMeeting,
  deleteMeeting,
  fetchMeetingsFromDb,
  loadMeetings,
  subscribeMeetings,
  updateMeeting,
  type MeetingPlatform,
  type MeetingRecord,
} from "../../lib/meetingStore";
import { MeetingScheduler } from "../../components/ui/meeting-scheduler";
import MeetingWorkspace from "./MeetingWorkspace";
import { ecosystemManager } from "../../lib/connections/ecosystemManager";
import type { EcosystemConnection } from "../../lib/connections/types";
import {
  createGoogleCalendarEvent,
  loadGoogleCalendarSyncStatus,
  subscribeGoogleCalendarSync,
  syncGoogleCalendarEvents,
} from "../../lib/connections/googleCalendarSync";
import { classifyWisprError, getUpcomingMeetings as fetchWisprUpcomingMeetings } from "../../lib/connections/wisprFlowMcp";
import { supabase } from "../../lib/supabase";

interface MeetingsHubProps {
  pages: Page[];
  activeWorkspaceId?: string | null;
  onNew: (template: string) => void;
  onAI: () => void;
  onToast?: (message: string) => void;
  apiKey?: string;
  aiProvider?: string;
  nvidiaKey?: string;
}

const PLATFORM_LABELS: Record<MeetingPlatform, string> = {
  google_meet: "Google Meet",
  zoom: "Zoom",
  teams: "Microsoft Teams",
  noska_room: "Noska Room",
  in_person: "In Person",
};

export default function MeetingsHub({
  pages,
  activeWorkspaceId = null,
  onNew,
  onAI,
  onToast,
  apiKey,
  aiProvider,
  nvidiaKey,
}: MeetingsHubProps) {
  const [tab, setTab] = useState<"upcoming" | "schedule" | "notetaker" | "sync">("upcoming");
  const [meetings, setMeetings] = useState<MeetingRecord[]>(() => loadMeetings(activeWorkspaceId));
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "scheduled" | "completed">("all");
  const [googleConn, setGoogleConn] = useState<EcosystemConnection | undefined>(() =>
    ecosystemManager.getGatewayConnection("google-calendar")
  );
  const [wisprConn, setWisprConn] = useState<EcosystemConnection | undefined>(() =>
    ecosystemManager.getConnection("wispr-flow")
  );
  const [isConnectingWispr, setIsConnectingWispr] = useState(false);
  const [isSyncingWispr, setIsSyncingWispr] = useState(false);
  const [wisprSyncError, setWisprSyncError] = useState<string | null>(null);
  const [lastWisprSyncCount, setLastWisprSyncCount] = useState<number | null>(null);
  const [isConnectingGoogle, setIsConnectingGoogle] = useState(false);
  const [isSyncingGoogle, setIsSyncingGoogle] = useState(false);
  const [googleSyncError, setGoogleSyncError] = useState<string | null>(null);
  const [googleSyncDiagnostics, setGoogleSyncDiagnostics] = useState<{ reason?: string; issuerHost?: string } | null>(null);
  const [lastGoogleSyncCount, setLastGoogleSyncCount] = useState<number | null>(null);

  // Quick-create form inside Upcoming tab
  const [isQuickAdding, setIsQuickAdding] = useState(false);
  const [qTitle, setQTitle] = useState("");
  const [qDate, setQDate] = useState(() => {
    const d = new Date();
    d.setHours(d.getHours() + 1, 0, 0, 0);
    return d.toISOString().slice(0, 16);
  });
  const [qDuration, setQDuration] = useState(30);
  const [qPlatform, setQPlatform] = useState<MeetingPlatform>("google_meet");
  const [qUrl, setQUrl] = useState("");
  const [qAttendees, setQAttendees] = useState("");
  const [qAgenda, setQAgenda] = useState("");
  const [activeMeetingForNotes, setActiveMeetingForNotes] = useState<MeetingRecord | null>(null);

  useEffect(() => {
    setMeetings(loadMeetings(activeWorkspaceId));
    void fetchMeetingsFromDb(activeWorkspaceId).then((rows) => setMeetings(rows));
    return subscribeMeetings(() => setMeetings(loadMeetings(activeWorkspaceId)));
  }, [activeWorkspaceId]);

  useEffect(() => {
    setGoogleConn(ecosystemManager.getGatewayConnection("google-calendar"));
    setWisprConn(ecosystemManager.getConnection("wispr-flow"));
    void ecosystemManager.refreshConnections().then(() => {
      setGoogleConn(ecosystemManager.getGatewayConnection("google-calendar"));
      setWisprConn(ecosystemManager.getConnection("wispr-flow"));
    });
    return ecosystemManager.subscribe(() => {
      setGoogleConn(ecosystemManager.getGatewayConnection("google-calendar"));
      setWisprConn(ecosystemManager.getConnection("wispr-flow"));
    });
  }, []);

  const isWisprConnected = wisprConn?.status === "connected";
  const isWisprConnecting = isConnectingWispr || wisprConn?.status === "connecting";

  const handleConnectWispr = async () => {
    setWisprSyncError(null);
    setIsConnectingWispr(true);
    try {
      await ecosystemManager.connectEcosystem("wispr-flow", "oauth");
      onToast?.("Complete Wispr Flow SSO authorization in the opened window");
    } catch (err: any) {
      const msg = classifyWisprError(err).message;
      setWisprSyncError(msg);
      onToast?.(msg);
    } finally {
      setIsConnectingWispr(false);
    }
  };

  const handleDisconnectWispr = async () => {
    setWisprSyncError(null);
    try {
      await ecosystemManager.disconnectEcosystem("wispr-flow");
      setLastWisprSyncCount(null);
      onToast?.("Wispr Flow disconnected");
    } catch (err: any) {
      const msg = classifyWisprError(err).message;
      setWisprSyncError(msg);
      onToast?.(msg);
    }
  };

  const handleSyncWisprEvents = async () => {
    setWisprSyncError(null);
    setIsSyncingWispr(true);
    try {
      const remoteEvents = await fetchWisprUpcomingMeetings();
      let imported = 0;
      const existingKeys = new Set(meetings.map((m) => `${m.title.toLowerCase()}|${m.startTime.slice(0, 16)}`));
      for (const ev of remoteEvents) {
        const startIso = new Date(ev.startTime).toISOString();
        const key = `${ev.title.toLowerCase()}|${startIso.slice(0, 16)}`;
        if (existingKeys.has(key)) continue;
        const endIso = ev.endTime
          ? new Date(ev.endTime).toISOString()
          : new Date(new Date(startIso).getTime() + 30 * 60_000).toISOString();
        createMeeting(
          {
            title: ev.title,
            description: ev.preRead ? `Pre-read: ${ev.preRead}` : "Synced from Wispr Flow (read-only)",
            startTime: startIso,
            endTime: endIso,
            durationMinutes: 30,
            platform: "google_meet",
            meetingUrl: ev.joinUrl || "",
            status: "scheduled",
            attendees: ev.attendees,
            agenda: [],
            notes: ev.preRead || "",
          },
          activeWorkspaceId
        );
        existingKeys.add(key);
        imported++;
      }
      setLastWisprSyncCount(imported);
      onToast?.(
        imported > 0
          ? `Synced ${imported} Wispr calendar event${imported > 1 ? "s" : ""}`
          : "Wispr schedule is up to date"
      );
    } catch (err: any) {
      const msg = classifyWisprError(err).message;
      setWisprSyncError(msg);
      onToast?.(msg);
    } finally {
      setIsSyncingWispr(false);
    }
  };

  const isGoogleConnected = googleConn?.status === "connected";
  const isGoogleConnecting = isConnectingGoogle || googleConn?.status === "connecting";

  const handleConnectGoogleCalendar = async () => {
    setGoogleSyncError(null);
    setGoogleSyncDiagnostics(null);
    setIsConnectingGoogle(true);
    try {
      await ecosystemManager.connectEcosystem("google-workspace", "oauth", { gatewaySlug: "google-calendar" });
      onToast?.("Complete Google Calendar authorization in the opened window");
    } catch (err: any) {
      const msg = err?.message || "Could not start Google Calendar connection";
      setGoogleSyncError(msg);
      if (err?.diagnostics && (err.diagnostics.reason || err.diagnostics.issuerHost)) {
        setGoogleSyncDiagnostics(err.diagnostics);
      }
      onToast?.(msg);
    } finally {
      setIsConnectingGoogle(false);
    }
  };

  const handleDisconnectGoogleCalendar = async () => {
    setGoogleSyncError(null);
    try {
      await ecosystemManager.disconnectGatewaySlug("google-calendar");
      setLastGoogleSyncCount(null);
      onToast?.("Google Calendar disconnected");
    } catch (err: any) {
      const msg = err?.message || "Failed to disconnect Google Calendar";
      setGoogleSyncError(msg);
      onToast?.(msg);
    }
  };

  const handleSyncGoogleEvents = async () => {
    setGoogleSyncError(null);
    setIsSyncingGoogle(true);
    try {
      const res = await syncGoogleCalendarEvents({ workspaceId: activeWorkspaceId });
      setLastGoogleSyncCount(res.syncedCount);
      onToast?.(
        res.syncedCount > 0
          ? `Synced ${res.syncedCount} Google Calendar event${res.syncedCount === 1 ? "" : "s"} into Calendar`
          : "Google Calendar is up to date"
      );
    } catch (err: any) {
      const msg = err?.message || "Failed to fetch Google Calendar events";
      setGoogleSyncError(msg);
      onToast?.(msg);
    } finally {
      setIsSyncingGoogle(false);
    }
  };

  const filteredMeetings = useMemo(() => {
    const q = search.trim().toLowerCase();
    return meetings
      .filter((m) => {
        if (statusFilter === "scheduled" && m.status !== "scheduled" && m.status !== "in_progress") return false;
        if (statusFilter === "completed" && m.status !== "completed") return false;
        if (!q) return true;
        return (
          m.title.toLowerCase().includes(q) ||
          m.attendees.some((a) => a.toLowerCase().includes(q)) ||
          m.agenda.some((a) => a.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
  }, [meetings, search, statusFilter]);

  const upcomingCount = meetings.filter((m) => m.status === "scheduled" || m.status === "in_progress").length;
  const completedCount = meetings.filter((m) => m.status === "completed").length;

  const handleQuickCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qTitle.trim()) return;
    const start = qDate ? new Date(qDate) : new Date();
    const end = new Date(start.getTime() + qDuration * 60_000);
    const created = createMeeting(
      {
        title: qTitle.trim(),
        description: qAgenda.trim(),
        startTime: start.toISOString(),
        endTime: end.toISOString(),
        durationMinutes: qDuration,
        platform: qPlatform,
        meetingUrl: qUrl.trim(),
        status: "scheduled",
        attendees: qAttendees.split(",").map((s) => s.trim()).filter(Boolean),
        agenda: qAgenda.split("\n").map((s) => s.trim()).filter(Boolean),
        notes: "",
        summary: "",
        transcript: [],
        actionItems: [],
      },
      activeWorkspaceId
    );
    const attendeeEmails = qAttendees
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s.includes("@"));
    setQTitle("");
    setQUrl("");
    setQAttendees("");
    setQAgenda("");
    setIsQuickAdding(false);

    if (isGoogleConnected) {
      try {
        const gEv = await createGoogleCalendarEvent({
          summary: created.title,
          startTime: new Date(created.startTime),
          endTime: new Date(created.endTime),
          description: created.description || undefined,
          location: created.meetingUrl || PLATFORM_LABELS[qPlatform] || undefined,
          attendeeEmails,
          addGoogleMeetUrl: qPlatform === "google_meet" && !created.meetingUrl,
          workspaceId: activeWorkspaceId,
        });
        if ((gEv as any).meetingUrl && !created.meetingUrl) {
          updateMeeting(created.id, { meetingUrl: (gEv as any).meetingUrl }, activeWorkspaceId);
        }
        onToast?.(`Scheduled "${created.title}" & shared to Google Calendar`);
        return;
      } catch {
        // Non-blocking fallback
      }
    }
    onToast?.(`Scheduled "${created.title}" & synced to Calendar`);
  };

  return (
    <div className="space-y-5">
      {/* View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">

        <div className="inline-flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1 shadow-xs overflow-x-auto">
          {([
            { id: "upcoming" as const, label: `Meetings (${meetings.length})`, icon: Video },
            { id: "notetaker" as const, label: "AI Note Taker", icon: Mic },
            { id: "schedule" as const, label: "Scheduler", icon: CalendarDays },
            { id: "sync" as const, label: "Calendar Sync", icon: ExternalLink },
          ]).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all cursor-pointer shrink-0 ${
                  tab === t.id
                    ? "bg-[var(--text)] text-[var(--bg)] shadow-xs"
                    : "text-[var(--secondary)] hover:text-[var(--text)]"
                }`}
              >
                <Icon size={13} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {tab === "upcoming" && (
          <motion.div
            key="tab-upcoming"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="space-y-4"
          >
            {/* Controls row */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5">
                {([
                  { id: "all" as const, label: `All (${meetings.length})` },
                  { id: "scheduled" as const, label: `Upcoming (${upcomingCount})` },
                  { id: "completed" as const, label: `Completed (${completedCount})` },
                ]).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStatusFilter(f.id)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                      statusFilter === f.id
                        ? "border-[var(--text)] bg-[var(--text)] text-[var(--bg)]"
                        : "border-[var(--border)] bg-[var(--surface)] text-[var(--secondary)] hover:text-[var(--text)]"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <div className="relative min-w-[200px]">
                  <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search meetings or attendees..."
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] pl-8 pr-3 py-1.5 text-xs text-[var(--text)] outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setIsQuickAdding((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--text)] text-[var(--bg)] px-3.5 py-1.5 text-xs font-semibold hover:opacity-90 transition cursor-pointer"
                >
                  <Plus size={13} />
                  <span>New Meeting</span>
                </button>
              </div>
            </div>

            {/* Quick-add Meeting Form */}
            {isQuickAdding && (
              <form
                onSubmit={handleQuickCreate}
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 space-y-3 shadow-xs"
              >
                <div className="text-xs font-semibold text-[var(--text)]">Schedule New Meeting</div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <input
                    type="text"
                    value={qTitle}
                    onChange={(e) => setQTitle(e.target.value)}
                    placeholder="Meeting title (e.g. Sprint Planning)"
                    autoFocus
                    className="sm:col-span-2 rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 py-2 text-xs text-[var(--text)] outline-none"
                  />
                  <input
                    type="datetime-local"
                    value={qDate}
                    onChange={(e) => setQDate(e.target.value)}
                    className="rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 py-2 text-xs text-[var(--text)] outline-none"
                  />
                  <div className="flex gap-2">
                    <select
                      value={qDuration}
                      onChange={(e) => setQDuration(Number(e.target.value))}
                      className="flex-1 rounded-xl border border-[var(--border)] bg-[var(--panel)] px-2.5 py-2 text-xs text-[var(--text)] outline-none"
                    >
                      <option value={15}>15 min</option>
                      <option value={30}>30 min</option>
                      <option value={45}>45 min</option>
                      <option value={60}>60 min</option>
                    </select>
                    <select
                      value={qPlatform}
                      onChange={(e) => setQPlatform(e.target.value as MeetingPlatform)}
                      className="flex-1 rounded-xl border border-[var(--border)] bg-[var(--panel)] px-2.5 py-2 text-xs text-[var(--text)] outline-none"
                    >
                      {Object.entries(PLATFORM_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>{label}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <input
                    type="text"
                    value={qAttendees}
                    onChange={(e) => setQAttendees(e.target.value)}
                    placeholder="Attendees (comma-separated emails or names)"
                    className="rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 py-2 text-xs text-[var(--text)] outline-none"
                  />
                  <input
                    type="url"
                    value={qUrl}
                    onChange={(e) => setQUrl(e.target.value)}
                    placeholder="Meeting link (https://meet.google.com/...)"
                    className="rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 py-2 text-xs text-[var(--text)] outline-none"
                  />
                </div>
                <textarea
                  rows={2}
                  value={qAgenda}
                  onChange={(e) => setQAgenda(e.target.value)}
                  placeholder="Agenda points (one per line)"
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 py-2 text-xs text-[var(--text)] outline-none"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsQuickAdding(false)}
                    className="rounded-xl px-3 py-1.5 text-xs text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!qTitle.trim()}
                    className="rounded-xl bg-[var(--text)] text-[var(--bg)] px-4 py-1.5 text-xs font-semibold disabled:opacity-40 cursor-pointer"
                  >
                    Save & Sync to Calendar
                  </button>
                </div>
              </form>
            )}

            {/* Meetings List */}
            {filteredMeetings.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-8 text-center space-y-3">
                <Video size={24} className="mx-auto text-[var(--muted)]" />
                <div className="text-sm font-medium text-[var(--text)]">No meetings scheduled yet</div>
                <p className="text-xs text-[var(--muted)] max-w-md mx-auto">
                  Create a meeting to sync it with your calendar, or launch the AI Note Taker to capture live transcripts and action items.
                </p>
                <div className="flex items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setIsQuickAdding(true)}
                    className="rounded-xl bg-[var(--text)] text-[var(--bg)] px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    + New Meeting
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab("notetaker")}
                    className="rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3.5 py-1.5 text-xs font-medium text-[var(--text)] cursor-pointer"
                  >
                    Open AI Note Taker
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {filteredMeetings.map((m) => {
                  const start = new Date(m.startTime);
                  const isDone = m.status === "completed";
                  return (
                    <div
                      key={m.id}
                      className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 flex flex-col justify-between gap-3 hover:border-[var(--muted)]/50 transition"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                                isDone
                                  ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20"
                                  : "bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/20"
                              }`}>
                                {isDone ? "Completed" : PLATFORM_LABELS[m.platform] || "Meeting"}
                              </span>
                              <span className="text-[11px] text-[var(--muted)] tabular-nums flex items-center gap-1">
                                <Clock size={11} />
                                {start.toLocaleDateString([], { month: "short", day: "numeric" })} · {start.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} ({m.durationMinutes}m)
                              </span>
                            </div>
                            <h3 className={`mt-1.5 text-sm font-semibold truncate ${isDone ? "line-through text-[var(--muted)]" : "text-[var(--text)]"}`}>
                              {m.title}
                            </h3>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                updateMeeting(m.id, { status: isDone ? "scheduled" : "completed" }, activeWorkspaceId);
                              }}
                              className={`p-1.5 rounded-lg border transition cursor-pointer ${
                                isDone
                                  ? "bg-emerald-600 border-emerald-600 text-white"
                                  : "border-[var(--border)] text-[var(--muted)] hover:text-[var(--text)]"
                              }`}
                              title={isDone ? "Mark as scheduled" : "Mark as completed"}
                            >
                              <Check size={12} />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                deleteMeeting(m.id, activeWorkspaceId);
                                onToast?.("Meeting deleted");
                              }}
                              className="p-1.5 rounded-lg border border-[var(--border)] text-[var(--muted)] hover:text-[var(--danger)] transition cursor-pointer"
                              title="Delete meeting"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </div>

                        {m.attendees.length > 0 && (
                          <div className="flex items-center gap-1.5 text-[11px] text-[var(--secondary)]">
                            <Users size={12} className="text-[var(--muted)] shrink-0" />
                            <span className="truncate">{m.attendees.join(", ")}</span>
                          </div>
                        )}

                        {m.agenda.length > 0 && (
                          <ul className="space-y-0.5 text-[11px] text-[var(--muted)] pl-1">
                            {m.agenda.slice(0, 3).map((item, idx) => (
                              <li key={idx} className="truncate">• {item}</li>
                            ))}
                          </ul>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border)]/60 flex-wrap">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveMeetingForNotes(m);
                              setTab("notetaker");
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--panel)] hover:bg-[var(--hover)] border border-[var(--border)] px-2.5 py-1 text-xs font-medium text-[var(--text)] cursor-pointer"
                          >
                            <Mic size={12} />
                            <span>AI Note Taker</span>
                          </button>
                          {isGoogleConnected && (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  const gEv = await createGoogleCalendarEvent({
                                    summary: m.title,
                                    startTime: new Date(m.startTime),
                                    endTime: new Date(m.endTime),
                                    description: m.description || undefined,
                                    location: m.meetingUrl || PLATFORM_LABELS[m.platform] || undefined,
                                    attendeeEmails: m.attendees.filter((a) => a.includes("@")),
                                    addGoogleMeetUrl: m.platform === "google_meet" && !m.meetingUrl,
                                    workspaceId: activeWorkspaceId,
                                  });
                                  if ((gEv as any).meetingUrl && !m.meetingUrl) {
                                    updateMeeting(m.id, { meetingUrl: (gEv as any).meetingUrl }, activeWorkspaceId);
                                  }
                                  onToast?.(`Shared "${m.title}" to Google Calendar`);
                                } catch (err: any) {
                                  onToast?.(err?.message || "Failed to share to Google Calendar");
                                }
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-[var(--panel)] hover:bg-[var(--hover)] border border-[var(--border)] px-2.5 py-1 text-xs font-medium text-[var(--text)] cursor-pointer"
                              title="Share this meeting directly to Google Calendar"
                            >
                              <CalendarDays size={12} />
                              <span>Share to Google</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onNew("standup")}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--panel)] hover:bg-[var(--hover)] border border-[var(--border)] px-2.5 py-1 text-xs font-medium text-[var(--text)] cursor-pointer"
                          >
                            <FileText size={12} />
                            <span>New Page Note</span>
                          </button>
                          {m.attendees.length > 0 && (
                            <button
                              type="button"
                              onClick={async () => {
                                let sent = 0;
                                for (const email of m.attendees) {
                                  const { error } = await supabase.functions.invoke("reminder-email", {
                                    body: {
                                      title: `Meeting Invite: ${m.title}`,
                                      dueDate: m.startTime,
                                      priority: "high",
                                      recipientEmail: email,
                                      pageTitle: m.meetingUrl || PLATFORM_LABELS[m.platform] || "Meeting",
                                    },
                                  });
                                  if (!error) sent++;
                                }
                                onToast?.(
                                  sent > 0
                                    ? `Sent ${sent}/${m.attendees.length} guest invite${sent > 1 ? "s" : ""}`
                                    : "Could not deliver invites (check Resend/auth config)"
                                );
                              }}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--panel)] hover:bg-[var(--hover)] border border-[var(--border)] px-2.5 py-1 text-xs font-medium text-[var(--text)] cursor-pointer"
                              title="Send calendar invite emails to guests"
                            >
                              <Mail size={12} />
                              <span>Invite ({m.attendees.length})</span>
                            </button>
                          )}
                        </div>

                        {m.meetingUrl && (
                          <a
                            href={m.meetingUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg bg-[var(--text)] text-[var(--bg)] px-2.5 py-1 text-xs font-semibold hover:opacity-90"
                          >
                            <span>Join</span>
                            <ExternalLink size={11} />
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </motion.div>
        )}

        {tab === "notetaker" && (
          <motion.div
            key="tab-notetaker"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="space-y-3"
          >
            {activeMeetingForNotes && (
              <div className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs">
                <span className="font-medium text-[var(--text)]">
                  Capturing notes for: <strong>{activeMeetingForNotes.title}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setActiveMeetingForNotes(null)}
                  className="text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                >
                  Clear selection
                </button>
              </div>
            )}
            <MeetingWorkspace
              activeMeeting={activeMeetingForNotes}
              activeWorkspaceId={activeWorkspaceId}
              onNew={onNew}
              onAI={onAI}
              onToast={onToast}
              apiKey={apiKey}
              aiProvider={aiProvider}
              nvidiaKey={nvidiaKey}
              pages={pages}
            />
          </motion.div>
        )}

        {tab === "schedule" && (
          <motion.div
            key="tab-schedule"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
          >
            <MeetingScheduler
              existingMeetings={meetings}
              isGoogleCalendarConnected={isGoogleConnected}
              onSchedule={async (details) => {
                const start = details.startDate ? new Date(details.startDate) : new Date();
                const duration = details.durationMinutes || 30;
                const end = details.endDate
                  ? new Date(details.endDate)
                  : new Date(start.getTime() + duration * 60_000);
                const platformMap: Record<string, MeetingPlatform> = {
                  google_meet: "google_meet",
                  zoom: "zoom",
                  in_person: "in_person",
                  noska_room: "noska_room",
                  meet: "google_meet",
                };
                const platform = platformMap[details.locationType || "google_meet"] || "google_meet";
                const created = createMeeting(
                  {
                    title: details.meetingTitle || "Scheduled Meeting",
                    description: details.description || "",
                    startTime: start.toISOString(),
                    endTime: end.toISOString(),
                    durationMinutes: duration,
                    platform,
                    meetingUrl: details.meetingUrl || "",
                    status: "scheduled",
                    attendees: details.attendees || [],
                    agenda: details.agenda || [],
                    notes: details.aiNotes ? "AI Note Taker (Wispr Flow) enabled" : "",
                  },
                  activeWorkspaceId
                );
                if (details.aiNotes) {
                  setActiveMeetingForNotes(created);
                }

                let inviteCount = 0;
                if (details.sendInvites && created.attendees.length > 0) {
                  for (const email of created.attendees) {
                    const { error } = await supabase.functions.invoke("reminder-email", {
                      body: {
                        title: `Meeting Invite: ${created.title}`,
                        dueDate: created.startTime,
                        priority: "high",
                        recipientEmail: email,
                        pageTitle: created.meetingUrl || PLATFORM_LABELS[platform] || "Meeting",
                      },
                    });
                    if (!error) inviteCount++;
                  }
                }

                let syncedGoogle = false;
                if (details.syncGoogleCalendar && isGoogleConnected) {
                  try {
                    const gEv = await createGoogleCalendarEvent({
                      summary: created.title,
                      startTime: new Date(created.startTime),
                      endTime: new Date(created.endTime),
                      description: created.description || undefined,
                      location: created.meetingUrl || PLATFORM_LABELS[platform] || undefined,
                      attendeeEmails: created.attendees.filter((a) => a.includes("@")),
                      addGoogleMeetUrl: platform === "google_meet" && !created.meetingUrl,
                      workspaceId: activeWorkspaceId,
                    });
                    if ((gEv as any).meetingUrl && !created.meetingUrl) {
                      updateMeeting(created.id, { meetingUrl: (gEv as any).meetingUrl }, activeWorkspaceId);
                    }
                    syncedGoogle = true;
                  } catch {
                    // Non-blocking: local + Supabase DB save already succeeded
                  }
                }

                const extras = [
                  inviteCount > 0 ? `${inviteCount} invite${inviteCount > 1 ? "s" : ""} sent` : "",
                  syncedGoogle ? "synced to Google Calendar" : "",
                ]
                  .filter(Boolean)
                  .join(" · ");

                onToast?.(
                  extras
                    ? `Meeting "${created.title}" scheduled (${extras})`
                    : `Meeting "${created.title}" scheduled & saved`
                );
                setTab("upcoming");
              }}
              onCancel={() => setTab("upcoming")}
            />
          </motion.div>
        )}

        {tab === "sync" && (
          <motion.div
            key="tab-sync"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="grid gap-4 lg:grid-cols-2"
          >
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-semibold text-sm text-[var(--text)]">
                  <CalendarDays size={16} />
                  <span>Google Calendar</span>
                </div>
                <span className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${
                  isGoogleConnected
                    ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                    : isGoogleConnecting
                      ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                      : "bg-[var(--hover)] text-[var(--muted)]"
                }`}>
                  {isGoogleConnected ? "Connected" : isGoogleConnecting ? "Authorizing..." : "Offline"}
                </span>
              </div>
              <p className="text-xs text-[var(--muted)]">
                {isGoogleConnected
                  ? `Connected as ${googleConn?.accountEmail || googleConn?.accountUsername || "Google Workspace"}. Sync upcoming events directly into Meetings & Calendar.`
                  : "Connect your Google Calendar account via OAuth to pull upcoming meetings automatically."}
              </p>
              {googleSyncError && (
                <div className="rounded-xl border border-rose-500/20 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-300 flex items-start justify-between gap-2">
                  <span>{googleSyncError}</span>
                  {googleSyncDiagnostics && (
                    <button
                      type="button"
                      onClick={() => {
                        const payload = JSON.stringify({
                          reason: googleSyncDiagnostics.reason ?? "unknown",
                          issuer_host: googleSyncDiagnostics.issuerHost ?? "unknown",
                        });
                        void navigator.clipboard?.writeText(payload).then(() => {
                          onToast?.("Diagnostics copied");
                        }).catch(() => {});
                      }}
                      className="shrink-0 underline font-medium hover:opacity-80 cursor-pointer"
                    >
                      Copy diagnostics
                    </button>
                  )}
                </div>
              )}
              {lastGoogleSyncCount !== null && (
                <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                  Last sync imported {lastGoogleSyncCount} meeting{lastGoogleSyncCount === 1 ? "" : "s"}.
                </div>
              )}
              <div className="flex items-center gap-2 flex-wrap">
                {isGoogleConnected ? (
                  <>
                    <button
                      type="button"
                      disabled={isSyncingGoogle}
                      onClick={() => void handleSyncGoogleEvents()}
                      className="rounded-xl bg-[var(--text)] text-[var(--bg)] px-3.5 py-2 text-xs font-semibold hover:opacity-90 disabled:opacity-50 transition cursor-pointer"
                    >
                      {isSyncingGoogle ? "Syncing..." : "Sync Events Now"}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDisconnectGoogleCalendar()}
                      className="rounded-xl px-3.5 py-2 text-xs font-semibold bg-[var(--danger)]/10 text-[var(--danger)] border border-[var(--danger)]/20 transition cursor-pointer"
                    >
                      Disconnect
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={isGoogleConnecting}
                    onClick={() => void handleConnectGoogleCalendar()}
                    className="rounded-xl px-3.5 py-2 text-xs font-semibold bg-[var(--text)] text-[var(--bg)] hover:opacity-90 disabled:opacity-50 transition cursor-pointer"
                  >
                    {isGoogleConnecting ? "Waiting for OAuth..." : "Connect Google Calendar"}
                  </button>
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-semibold text-sm text-[var(--text)]">
                  <Mic size={16} />
                  <span>Wispr Flow Notetaker & Calendar (Read-only)</span>
                </div>
                <span className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${
                  isWisprConnected
                    ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                    : isWisprConnecting
                      ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                      : "bg-[var(--hover)] text-[var(--muted)]"
                }`}>
                  {isWisprConnected ? "Connected" : isWisprConnecting ? "Authorizing..." : "Offline"}
                </span>
              </div>
              <p className="text-xs text-[var(--muted)]">
                {isWisprConnected
                  ? "Connected via OAuth MCP. Pull upcoming calendar meetings & pre-reads (read-only) or browse Notetaker transcripts in AI Note Taker."
                  : "Connect your Wispr account (SSO required) to read Notetaker meetings, transcripts, Scratchpad notes, and upcoming calendar events."}
              </p>
              {wisprSyncError && (
                <div className="rounded-xl border border-rose-500/20 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-300">
                  {wisprSyncError}
                </div>
              )}
              {lastWisprSyncCount !== null && (
                <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                  Last sync imported {lastWisprSyncCount} Wispr meeting{lastWisprSyncCount === 1 ? "" : "s"}.
                </div>
              )}
              <div className="flex items-center gap-2 flex-wrap">
                {isWisprConnected ? (
                  <>
                    <button
                      type="button"
                      disabled={isSyncingWispr}
                      onClick={() => void handleSyncWisprEvents()}
                      className="rounded-xl bg-[var(--text)] text-[var(--bg)] px-3.5 py-2 text-xs font-semibold hover:opacity-90 disabled:opacity-50 transition cursor-pointer"
                    >
                      {isSyncingWispr ? "Syncing..." : "Sync Wispr Schedule"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setTab("notetaker")}
                      className="rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3.5 py-2 text-xs font-medium text-[var(--text)] cursor-pointer"
                    >
                      Open Wispr Library
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDisconnectWispr()}
                      className="rounded-xl px-3.5 py-2 text-xs font-semibold bg-[var(--danger)]/10 text-[var(--danger)] border border-[var(--danger)]/20 transition cursor-pointer"
                    >
                      Disconnect
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={isWisprConnecting}
                    onClick={() => void handleConnectWispr()}
                    className="rounded-xl px-3.5 py-2 text-xs font-semibold bg-[var(--text)] text-[var(--bg)] hover:opacity-90 disabled:opacity-50 transition cursor-pointer"
                  >
                    {isWisprConnecting ? "Waiting for OAuth..." : "Connect Wispr Flow"}
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
