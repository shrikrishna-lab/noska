import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  CalendarDays,
  Check,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Folder,
  Mail,
  Mic,
  MoreHorizontal,
  NotebookPen,
  NotebookText,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Users,
  Video,
  X,
} from "lucide-react";
import type { Page } from "../../lib/supabaseService";
import {
  createMeeting,
  createMeetingFolder,
  deleteMeeting,
  deleteMeetingFolder,
  fetchMeetingsFromDb,
  loadMeetingFolders,
  loadMeetings,
  renameMeetingFolder,
  subscribeMeetingFolders,
  subscribeMeetings,
  updateMeeting,
  updateMeetingFolderColor,
  type MeetingFolder,
  type MeetingFolderColor,
  type MeetingPlatform,
  type MeetingRecord,
} from "../../lib/meetingStore";
import { FOLDER_COLORS, FolderGlyph, getFolderColorTheme } from "./FolderGlyph";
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
  const [folders, setFolders] = useState<MeetingFolder[]>(() => loadMeetingFolders(activeWorkspaceId));
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [newFolderColor, setNewFolderColor] = useState<MeetingFolderColor>("charcoal");
  const [openFolderMenuId, setOpenFolderMenuId] = useState<string | null>(null);
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [renameFolderDraft, setRenameFolderDraft] = useState("");
  const [showInspectorFolderPicker, setShowInspectorFolderPicker] = useState(false);
  const [inspectorFolderDraft, setInspectorFolderDraft] = useState("");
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
  const [notetakerMode, setNotetakerMode] = useState<"live" | "wispr_library" | "scratchpad">("live");
  const [selectedMeetingId, setSelectedMeetingId] = useState<string | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [hideImportBanner, setHideImportBanner] = useState<boolean>(() => {
    try {
      return localStorage.getItem("noska_meetings_hide_import_banner") === "1";
    } catch {
      return false;
    }
  });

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
        if (selectedFolderId && m.folderId !== selectedFolderId) return false;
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
  }, [meetings, search, statusFilter, selectedFolderId]);

  useEffect(() => {
    setFolders(loadMeetingFolders(activeWorkspaceId));
    return subscribeMeetingFolders(() => setFolders(loadMeetingFolders(activeWorkspaceId)));
  }, [activeWorkspaceId]);

  const upcomingCount = meetings.filter((m) => m.status === "scheduled" || m.status === "in_progress").length;
  const completedCount = meetings.filter((m) => m.status === "completed").length;

  const selectedMeeting = useMemo(() => {
    if (filteredMeetings.length === 0) return null;
    return filteredMeetings.find((m) => m.id === selectedMeetingId) ?? filteredMeetings[0];
  }, [filteredMeetings, selectedMeetingId]);

  const groupedMeetings = useMemo(() => {
    const groups: Array<{ key: string; label: string; items: typeof filteredMeetings }> = [];
    const byKey = new Map<string, { label: string; items: typeof filteredMeetings }>();
    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);

    const sameDay = (a: Date, b: Date) =>
      a.getFullYear() === b.getFullYear() &&
      a.getMonth() === b.getMonth() &&
      a.getDate() === b.getDate();

    for (const m of filteredMeetings) {
      const d = new Date(m.startTime);
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      let label = d
        .toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" })
        .toUpperCase();
      if (sameDay(d, today)) {
        label = `TODAY, ${d.toLocaleDateString([], { month: "short", day: "numeric" }).toUpperCase()}`;
      } else if (sameDay(d, tomorrow)) {
        label = `TOMORROW, ${d.toLocaleDateString([], { month: "short", day: "numeric" }).toUpperCase()}`;
      }
      let entry = byKey.get(key);
      if (!entry) {
        entry = { label, items: [] };
        byKey.set(key, entry);
        groups.push({ key, ...entry });
      }
      entry.items.push(m);
    }
    return groups;
  }, [filteredMeetings]);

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
    <div className="space-y-6">
      {/* Wispr-inspired Clean Header + Aligned Tabs & Contextual Actions */}
      <div className="space-y-3">
        <h1 className="font-serif text-[28px] font-normal tracking-tight text-[var(--text)] leading-tight">
          {tab === "notetaker"
            ? "Notetaker"
            : tab === "schedule"
              ? "Scheduler"
              : tab === "sync"
                ? "Calendar Sync"
                : "Meetings"}
        </h1>

        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border)]">
          <div className="flex items-center gap-6 flex-wrap">
            {([
              { id: "upcoming" as const, label: `Meetings (${meetings.length})` },
              { id: "notetaker" as const, label: "AI Note Taker" },
              { id: "schedule" as const, label: "Scheduler" },
              { id: "sync" as const, label: "Calendar Sync" },
            ]).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`relative pb-2.5 text-[13px] transition-colors cursor-pointer shrink-0 ${
                  tab === t.id
                    ? "text-[var(--text)] font-semibold"
                    : "text-[var(--muted)] hover:text-[var(--text)] font-medium"
                }`}
              >
                {t.label}
                {tab === t.id && (
                  <motion.span
                    layoutId="meetings-active-tab"
                    transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-[var(--text)]"
                  />
                )}
              </button>
            ))}
          </div>

          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`header-actions-${tab}`}
              initial={{ opacity: 0, y: 3 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -3 }}
              transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
              className="flex items-center gap-2 pb-2"
            >
              {tab === "upcoming" && (
                <>
                  <button
                    type="button"
                    onClick={() => setTab("notetaker")}
                    className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--panel)] text-[var(--secondary)] hover:text-[var(--text)] hover:bg-[var(--hover)] transition-colors cursor-pointer"
                    title="Open AI Note Taker"
                  >
                    <Download size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (isGoogleConnected) {
                        void handleSyncGoogleEvents();
                      } else {
                        setTab("sync");
                      }
                    }}
                    disabled={isSyncingGoogle}
                    className="relative inline-flex h-[34px] w-[34px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--panel)] text-[var(--secondary)] hover:text-[var(--text)] hover:bg-[var(--hover)] transition-colors cursor-pointer disabled:opacity-60"
                    title={isGoogleConnected ? "Google Calendar connected — click to sync now" : "Calendar sync settings"}
                  >
                    {isSyncingGoogle ? <RefreshCw size={14} className="animate-spin" /> : <CalendarDays size={14} />}
                    {isGoogleConnected && !isSyncingGoogle && (
                      <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsQuickAdding((v) => !v)}
                    className="inline-flex h-[34px] items-center gap-1.5 rounded-full bg-[var(--text)] text-[var(--surface)] px-4 text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer"
                  >
                    <Plus size={13} />
                    <span>New Meeting</span>
                  </button>
                </>
              )}

              {tab === "notetaker" && (
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="inline-flex h-[34px] items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-1">
                    {([
                      { id: "live" as const, label: "Live Note Taker" },
                      { id: "wispr_library" as const, label: "Wispr Library" },
                      { id: "scratchpad" as const, label: "Scratchpad" },
                    ]).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setNotetakerMode(m.id)}
                        className={`rounded-lg px-2.5 py-1 text-xs transition-colors cursor-pointer shrink-0 ${
                          notetakerMode === m.id
                            ? "bg-[var(--surface)] text-[var(--text)] font-semibold shadow-2xs"
                            : "text-[var(--muted)] hover:text-[var(--text)] font-medium"
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab("sync")}
                    className="relative inline-flex h-[34px] w-[34px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--panel)] text-[var(--secondary)] hover:text-[var(--text)] hover:bg-[var(--hover)] transition-colors cursor-pointer"
                    title="Calendar sync settings"
                  >
                    <CalendarDays size={14} />
                    {isGoogleConnected && (
                      <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    )}
                  </button>
                </div>
              )}

              {tab === "schedule" && (
                <button
                  type="button"
                  onClick={() => setTab("upcoming")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3.5 py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--hover)] transition-colors cursor-pointer"
                >
                  <span>Back to Meetings</span>
                </button>
              )}

              {tab === "sync" && isGoogleConnected && (
                <button
                  type="button"
                  onClick={() => void handleSyncGoogleEvents()}
                  disabled={isSyncingGoogle}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--text)] text-[var(--bg)] px-3.5 py-1.5 text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw size={12} className={isSyncingGoogle ? "animate-spin" : ""} />
                  <span>{isSyncingGoogle ? "Syncing..." : "Sync now"}</span>
                </button>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {tab === "upcoming" && (
          <motion.div
            key="tab-upcoming"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className={
              filteredMeetings.length > 0
                ? "grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_340px] items-start"
                : "space-y-5"
            }
          >
            {/* Left Feed */}
            <div className="min-w-0 space-y-5">
              {!isGoogleConnected && (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5">
                  <div className="flex items-center gap-2.5 min-w-0 text-xs">
                    <CalendarDays size={14} className="text-[var(--muted)] shrink-0" />
                    <span className="text-[var(--secondary)] truncate">
                      Connect Google Calendar for two-way sync and automatic Meet links
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleConnectGoogleCalendar}
                    disabled={isGoogleConnecting}
                    className="rounded-lg bg-[var(--text)] text-[var(--bg)] px-3.5 py-1 text-xs font-semibold hover:opacity-90 disabled:opacity-60 transition cursor-pointer shrink-0"
                  >
                    {isGoogleConnecting ? "Connecting..." : "Connect"}
                  </button>
                </div>
              )}

              {/* Folders Strip */}
              <div className="flex flex-wrap items-stretch gap-3">
                  {selectedFolderId && (
                    <button
                      type="button"
                      onClick={() => setSelectedFolderId(null)}
                      className="inline-flex items-center gap-1.5 rounded-2xl border border-[var(--border)] bg-[var(--panel)]/60 hover:bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--secondary)] hover:text-[var(--text)] transition cursor-pointer"
                    >
                      <span>All meetings</span>
                    </button>
                  )}
                  {folders.map((folder) => {
                    const count = meetings.filter((m) => m.folderId === folder.id).length;
                    const isActive = selectedFolderId === folder.id;
                    const isRenaming = renamingFolderId === folder.id;
                    const isMenuOpen = openFolderMenuId === folder.id;
                    return (
                      <div
                        key={folder.id}
                        className={`group relative flex items-center justify-between gap-3 min-w-[205px] rounded-2xl border px-3.5 py-2.5 transition ${
                          isActive
                            ? "border-[var(--text)]/40 bg-[var(--surface)] shadow-xs"
                            : "border-[var(--border)] bg-[var(--surface)]/75 hover:bg-[var(--surface)] hover:border-[var(--text)]/20"
                        }`}
                      >
                        {isRenaming ? (
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <FolderGlyph color={folder.color} size={40} />
                            <input
                              type="text"
                              autoFocus
                              value={renameFolderDraft}
                              onChange={(e) => setRenameFolderDraft(e.target.value)}
                              onBlur={() => {
                                renameMeetingFolder(folder.id, renameFolderDraft, activeWorkspaceId);
                                setRenamingFolderId(null);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  renameMeetingFolder(folder.id, renameFolderDraft, activeWorkspaceId);
                                  setRenamingFolderId(null);
                                } else if (e.key === "Escape") {
                                  setRenamingFolderId(null);
                                }
                              }}
                              className="w-28 bg-transparent text-xs font-semibold text-[var(--text)] outline-none border-b border-[var(--text)]"
                            />
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setSelectedFolderId(isActive ? null : folder.id)}
                            className="flex items-center gap-3 text-left min-w-0 flex-1 cursor-pointer"
                          >
                            <FolderGlyph color={folder.color} size={42} />
                            <div className="min-w-0 space-y-0.5">
                              <div className="text-xs font-semibold text-[var(--text)] truncate max-w-[120px]">
                                {folder.name}
                              </div>
                              <div className="text-[11px] text-[var(--muted)] tabular-nums">
                                {count === 0 ? "Empty" : `${count} ${count === 1 ? "meeting" : "meetings"}`}
                              </div>
                            </div>
                          </button>
                        )}

                        <div className="relative shrink-0">
                          <button
                            type="button"
                            onClick={() => setOpenFolderMenuId(isMenuOpen ? null : folder.id)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--panel)] hover:text-[var(--text)] cursor-pointer"
                            title="Folder actions"
                          >
                            <MoreHorizontal size={14} />
                          </button>
                          {isMenuOpen && (
                            <div className="absolute right-0 top-8 z-30 w-44 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1.5 shadow-lg space-y-1">
                              <div className="px-2 pt-1 pb-1.5 border-b border-[var(--border)] space-y-1.5">
                                <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                                  Color
                                </div>
                                <div className="flex items-center gap-1.5">
                                  {FOLDER_COLORS.map((c) => {
                                    const active = (folder.color || "charcoal") === c.id;
                                    return (
                                      <button
                                        key={c.id}
                                        type="button"
                                        title={c.label}
                                        onClick={() => {
                                          updateMeetingFolderColor(folder.id, c.id, activeWorkspaceId);
                                        }}
                                        className={`size-4 rounded-full transition cursor-pointer ${
                                          active ? "ring-2 ring-[var(--text)] ring-offset-1 ring-offset-[var(--surface)] scale-110" : "hover:scale-110"
                                        }`}
                                        style={{ backgroundColor: c.swatch }}
                                      />
                                    );
                                  })}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenFolderMenuId(null);
                                  setRenamingFolderId(folder.id);
                                  setRenameFolderDraft(folder.name);
                                }}
                                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-[var(--text)] hover:bg-[var(--panel)] cursor-pointer"
                              >
                                <span>Rename</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenFolderMenuId(null);
                                  if (selectedFolderId === folder.id) setSelectedFolderId(null);
                                  deleteMeetingFolder(folder.id, activeWorkspaceId);
                                  onToast?.("Folder deleted");
                                }}
                                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-[var(--danger)] hover:bg-[var(--panel)] cursor-pointer"
                              >
                                <span>Delete</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {isCreatingFolder ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!newFolderName.trim()) {
                          setIsCreatingFolder(false);
                          return;
                        }
                        const created = createMeetingFolder(newFolderName, activeWorkspaceId, newFolderColor);
                        setNewFolderName("");
                        setNewFolderColor("charcoal");
                        setIsCreatingFolder(false);
                        setSelectedFolderId(created.id);
                        onToast?.(`Created folder "${created.name}"`);
                      }}
                      className="flex flex-col justify-center gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 shadow-2xs"
                    >
                      <div className="flex items-center gap-2">
                        <FolderGlyph color={newFolderColor} size={32} />
                        <input
                          type="text"
                          autoFocus
                          value={newFolderName}
                          onChange={(e) => setNewFolderName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Escape") {
                              setIsCreatingFolder(false);
                              setNewFolderName("");
                            }
                          }}
                          placeholder="Folder name..."
                          className="w-28 bg-transparent text-xs font-medium text-[var(--text)] outline-none placeholder:text-[var(--muted)]"
                        />
                        <button
                          type="submit"
                          className="rounded-lg bg-[var(--text)] text-[var(--bg)] px-2.5 py-1 text-[11px] font-medium cursor-pointer"
                        >
                          Add
                        </button>
                      </div>
                      <div className="flex items-center gap-1.5 pl-0.5">
                        {FOLDER_COLORS.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            title={c.label}
                            onClick={() => setNewFolderColor(c.id)}
                            className={`size-3.5 rounded-full transition cursor-pointer ${
                              newFolderColor === c.id
                                ? "ring-2 ring-[var(--text)] ring-offset-1 ring-offset-[var(--surface)] scale-110"
                                : "opacity-75 hover:opacity-100"
                            }`}
                            style={{ backgroundColor: c.swatch }}
                          />
                        ))}
                      </div>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setIsCreatingFolder(true)}
                      className="inline-flex items-center gap-2.5 rounded-2xl border border-dashed border-[var(--border)] bg-[var(--panel)]/40 hover:bg-[var(--surface)] hover:border-[var(--text)]/30 px-3.5 py-2.5 text-xs font-medium text-[var(--secondary)] hover:text-[var(--text)] transition cursor-pointer"
                    >
                      <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text)]">
                        <Plus size={13} />
                      </span>
                      <span>Create folder</span>
                    </button>
                  )}
              </div>

              {/* Plain Text Underlined Filter Tabs + Inline Search */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-2">
                <div className="inline-flex items-center gap-5">
                  {([
                    { id: "all" as const, label: `All (${meetings.length})` },
                    { id: "scheduled" as const, label: `Upcoming (${upcomingCount})` },
                    { id: "completed" as const, label: `Completed (${completedCount})` },
                  ]).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setStatusFilter(f.id)}
                      className={`relative pb-2 -mb-[9px] text-xs transition-colors cursor-pointer border-b-2 ${
                        statusFilter === f.id
                          ? "border-[var(--text)] text-[var(--text)] font-semibold"
                          : "border-transparent text-[var(--muted)] hover:text-[var(--text)] font-medium"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="relative min-w-[210px]">
                  <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search meetings..."
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--panel)]/60 pl-8 pr-3 py-1.5 text-xs text-[var(--text)] outline-none focus:border-[var(--text)] transition-colors"
                  />
                </div>
              </div>

            {/* Quick-add Meeting Form */}
            {isQuickAdding && (
              <form
                onSubmit={handleQuickCreate}
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4 shadow-xs"
              >
                <div className="flex items-center justify-between">
                  <div className="text-sm font-semibold text-[var(--text)]">Schedule New Meeting</div>
                  <button
                    type="button"
                    onClick={() => setIsQuickAdding(false)}
                    className="text-xs text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                  >
                    Close
                  </button>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="min-w-0 sm:col-span-2 space-y-1">
                    <label className="block text-[11px] font-medium text-[var(--muted)]">Title</label>
                    <input
                      type="text"
                      value={qTitle}
                      onChange={(e) => setQTitle(e.target.value)}
                      placeholder="Meeting title (e.g. Sprint Planning)"
                      autoFocus
                      className="w-full rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 py-2 text-xs text-[var(--text)] outline-none focus:border-[var(--text)]"
                    />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <label className="block text-[11px] font-medium text-[var(--muted)]">Date &amp; time</label>
                    <input
                      type="datetime-local"
                      value={qDate}
                      onChange={(e) => setQDate(e.target.value)}
                      className="w-full rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 py-2 text-xs text-[var(--text)] outline-none focus:border-[var(--text)]"
                    />
                  </div>
                  <div className="min-w-0 grid grid-cols-2 gap-2">
                    <div className="min-w-0 space-y-1">
                      <label className="block text-[11px] font-medium text-[var(--muted)]">Duration</label>
                      <select
                        value={qDuration}
                        onChange={(e) => setQDuration(Number(e.target.value))}
                        className="w-full rounded-xl border border-[var(--border)] bg-[var(--panel)] px-2.5 py-2 text-xs text-[var(--text)] outline-none focus:border-[var(--text)]"
                      >
                        <option value={15}>15 min</option>
                        <option value={30}>30 min</option>
                        <option value={45}>45 min</option>
                        <option value={60}>60 min</option>
                      </select>
                    </div>
                    <div className="min-w-0 space-y-1">
                      <label className="block text-[11px] font-medium text-[var(--muted)]">Platform</label>
                      <select
                        value={qPlatform}
                        onChange={(e) => setQPlatform(e.target.value as MeetingPlatform)}
                        className="w-full rounded-xl border border-[var(--border)] bg-[var(--panel)] px-2.5 py-2 text-xs text-[var(--text)] outline-none focus:border-[var(--text)]"
                      >
                        {Object.entries(PLATFORM_LABELS).map(([k, label]) => (
                          <option key={k} value={k}>{label}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="min-w-0 space-y-1">
                    <label className="block text-[11px] font-medium text-[var(--muted)]">Attendees</label>
                    <input
                      type="text"
                      value={qAttendees}
                      onChange={(e) => setQAttendees(e.target.value)}
                      placeholder="Comma-separated emails or names"
                      className="w-full rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 py-2 text-xs text-[var(--text)] outline-none focus:border-[var(--text)]"
                    />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <label className="block text-[11px] font-medium text-[var(--muted)]">Meeting link</label>
                    <input
                      type="url"
                      value={qUrl}
                      onChange={(e) => setQUrl(e.target.value)}
                      placeholder="https://meet.google.com/..."
                      className="w-full rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 py-2 text-xs text-[var(--text)] outline-none focus:border-[var(--text)]"
                    />
                  </div>
                  <div className="min-w-0 sm:col-span-2 space-y-1">
                    <label className="block text-[11px] font-medium text-[var(--muted)]">Agenda</label>
                    <textarea
                      rows={2}
                      value={qAgenda}
                      onChange={(e) => setQAgenda(e.target.value)}
                      placeholder="Agenda points (one per line)"
                      className="w-full rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 py-2 text-xs text-[var(--text)] outline-none focus:border-[var(--text)]"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setIsQuickAdding(false)}
                    className="rounded-lg px-3.5 py-1.5 text-xs font-medium text-[var(--muted)] hover:bg-[var(--panel)] hover:text-[var(--text)] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!qTitle.trim()}
                    className="rounded-lg bg-[var(--text)] text-[var(--bg)] px-4 py-1.5 text-xs font-semibold hover:opacity-90 disabled:opacity-40 cursor-pointer"
                  >
                    {isGoogleConnected ? "Save & Sync to Google" : "Save Meeting"}
                  </button>
                </div>
              </form>
            )}

            {/* Meetings List */}
            {filteredMeetings.length === 0 ? (
              !isQuickAdding ? (
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--panel)]/40 py-14 px-6 text-center space-y-3">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-[var(--muted)]">
                  <Video size={20} />
                </div>
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-[var(--text)]">No meetings scheduled</div>
                  <p className="text-xs text-[var(--muted)] max-w-sm mx-auto leading-relaxed">
                    Schedule a meeting to sync with your calendar and invite guests.
                  </p>
                </div>
              </div>
              ) : null
            ) : (
              <div className="space-y-6">
                {groupedMeetings.map((group) => (
                  <div key={group.key} className="space-y-2">
                    <div className="px-1 text-[11px] font-semibold tracking-wider uppercase text-[var(--muted)]">
                      {group.label}
                    </div>
                    <div className="space-y-1.5">
                      {group.items.map((m) => {
                        const start = new Date(m.startTime);
                        const end = new Date(m.endTime);
                        const isDone = m.status === "completed";
                        const isSelected = selectedMeeting?.id === m.id;
                        const isMenuOpen = openMenuId === m.id;
                        return (
                          <div
                            key={m.id}
                            onClick={() => {
                              setSelectedMeetingId(m.id);
                              if (openMenuId && openMenuId !== m.id) setOpenMenuId(null);
                            }}
                            className={`group relative flex items-center justify-between gap-3 rounded-xl border px-4 py-3 transition cursor-pointer ${
                              isSelected
                                ? "border-[var(--text)]/30 bg-[var(--surface)] shadow-xs"
                                : "border-transparent hover:border-[var(--border)] hover:bg-[var(--surface)]/80"
                            }`}
                          >
                            <div className="flex items-center gap-3.5 min-w-0">
                              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--panel)] text-[var(--secondary)]">
                                <NotebookText size={14} />
                              </div>
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex items-center gap-2">
                                  <span className={`text-sm font-medium truncate ${isDone ? "line-through text-[var(--muted)]" : "text-[var(--text)]"}`}>
                                    {m.title}
                                  </span>
                                  {isDone && (
                                    <span
                                      title="Completed"
                                      aria-label="Completed"
                                      className="inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-[var(--text)] text-[var(--bg)]"
                                    >
                                      <Check size={10} strokeWidth={3} />
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs text-[var(--muted)] tabular-nums truncate">
                                  {start.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                                  {" – "}
                                  {end.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                                  {" · "}
                                  {PLATFORM_LABELS[m.platform] || "Meeting"}
                                  {m.attendees.length > 0 ? ` · ${m.attendees.length} guest${m.attendees.length > 1 ? "s" : ""}` : ""}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveMeetingForNotes(m);
                                  setTab("notetaker");
                                }}
                                className="hidden sm:inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--panel)] px-2.5 py-1 text-[11px] font-medium text-[var(--secondary)] hover:text-[var(--text)] transition cursor-pointer"
                              >
                                <NotebookPen size={11} />
                                <span>Notes</span>
                              </button>

                              <div className="relative">
                                <button
                                  type="button"
                                  onClick={() => setOpenMenuId(isMenuOpen ? null : m.id)}
                                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-transparent text-[var(--muted)] hover:border-[var(--border)] hover:bg-[var(--panel)] hover:text-[var(--text)] transition cursor-pointer"
                                  title="Meeting actions"
                                >
                                  <MoreHorizontal size={14} />
                                </button>

                                {isMenuOpen && (
                                  <div className="absolute right-0 top-8 z-30 w-48 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1.5 shadow-lg space-y-0.5">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuId(null);
                                        setActiveMeetingForNotes(m);
                                        setTab("notetaker");
                                      }}
                                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-[var(--text)] hover:bg-[var(--panel)] cursor-pointer"
                                    >
                                      <Mic size={12} />
                                      <span>Open Note Taker</span>
                                    </button>
                                    {isGoogleConnected && (
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          setOpenMenuId(null);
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
                                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-[var(--text)] hover:bg-[var(--panel)] cursor-pointer"
                                      >
                                        <CalendarDays size={12} />
                                        <span>Share to Google</span>
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        setOpenMenuId(null);
                                        const text = m.meetingUrl || m.title;
                                        try {
                                          await navigator.clipboard.writeText(text);
                                          onToast?.(m.meetingUrl ? "Meeting link copied" : "Meeting title copied");
                                        } catch {
                                          onToast?.("Could not copy to clipboard");
                                        }
                                      }}
                                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-[var(--text)] hover:bg-[var(--panel)] cursor-pointer"
                                    >
                                      <Copy size={12} />
                                      <span>{m.meetingUrl ? "Copy link" : "Copy title"}</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuId(null);
                                        updateMeeting(m.id, { status: isDone ? "scheduled" : "completed" }, activeWorkspaceId);
                                      }}
                                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-[var(--text)] hover:bg-[var(--panel)] cursor-pointer"
                                    >
                                      <Check size={12} />
                                      <span>{isDone ? "Mark Upcoming" : "Mark Completed"}</span>
                                    </button>
                                    <div className="my-1 border-t border-[var(--border)]" />
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuId(null);
                                        deleteMeeting(m.id, activeWorkspaceId);
                                        onToast?.("Meeting deleted");
                                      }}
                                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-[var(--danger)] hover:bg-[var(--panel)] cursor-pointer"
                                    >
                                      <Trash2 size={12} />
                                      <span>Delete</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
            </div>

            {/* Right Inspector Panel */}
            {filteredMeetings.length > 0 && selectedMeeting && (
              <aside className="rounded-2xl border border-[var(--border)] bg-[var(--surface)]/70 p-5 space-y-5 lg:sticky lg:top-4">
                  <div className="space-y-1">
                    <h3 className="text-base font-semibold text-[var(--text)] leading-snug">
                      {selectedMeeting.title}
                    </h3>
                    <div className="text-xs text-[var(--muted)] tabular-nums">
                      {new Date(selectedMeeting.startTime).toLocaleDateString([], {
                        weekday: "short",
                        month: "short",
                        day: "numeric",
                      })}
                      {" · "}
                      {new Date(selectedMeeting.startTime).toLocaleTimeString([], {
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                      {" · "}
                      {selectedMeeting.durationMinutes}m
                    </div>

                    {/* Add to folder pill */}
                    <div className="relative pt-2">
                      {(() => {
                        const assignedFolder = folders.find((f) => f.id === selectedMeeting.folderId);
                        return (
                          <button
                            type="button"
                            onClick={() => setShowInspectorFolderPicker((v) => !v)}
                            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs transition cursor-pointer ${
                              assignedFolder
                                ? "border border-[var(--border)] bg-[var(--panel)] text-[var(--text)] font-medium"
                                : "border border-dashed border-[var(--border)] bg-transparent text-[var(--muted)] hover:border-[var(--text)]/40 hover:text-[var(--text)]"
                            }`}
                          >
                            {assignedFolder ? (
                              <FolderGlyph color={assignedFolder.color} size={18} />
                            ) : (
                              <Folder size={12} />
                            )}
                            <span>{assignedFolder ? assignedFolder.name : "Add to folder"}</span>
                          </button>
                        );
                      })()}

                      {showInspectorFolderPicker && (
                        <div className="absolute left-0 top-10 z-30 w-56 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2 shadow-lg space-y-1.5">
                          {folders.length === 0 ? (
                            <div className="px-2 py-1 text-[11px] text-[var(--muted)]">
                              No folders yet. Create one below.
                            </div>
                          ) : (
                            <div className="max-h-40 overflow-y-auto space-y-0.5">
                              {folders.map((folder) => {
                                const isSelected = selectedMeeting.folderId === folder.id;
                                return (
                                  <button
                                    key={folder.id}
                                    type="button"
                                    onClick={() => {
                                      updateMeeting(
                                        selectedMeeting.id,
                                        { folderId: isSelected ? undefined : folder.id },
                                        activeWorkspaceId
                                      );
                                      setShowInspectorFolderPicker(false);
                                      onToast?.(isSelected ? "Removed from folder" : `Added to "${folder.name}"`);
                                    }}
                                    className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs text-[var(--text)] hover:bg-[var(--panel)] cursor-pointer"
                                  >
                                    <span className="flex items-center gap-2 truncate">
                                      <Folder size={12} className="text-[var(--muted)] shrink-0" />
                                      <span className="truncate">{folder.name}</span>
                                    </span>
                                    {isSelected && <Check size={12} className="text-emerald-600 shrink-0" />}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              if (!inspectorFolderDraft.trim()) return;
                              const created = createMeetingFolder(inspectorFolderDraft, activeWorkspaceId);
                              updateMeeting(selectedMeeting.id, { folderId: created.id }, activeWorkspaceId);
                              setInspectorFolderDraft("");
                              setShowInspectorFolderPicker(false);
                              onToast?.(`Added to "${created.name}"`);
                            }}
                            className="flex items-center gap-1 border-t border-[var(--border)] pt-1.5"
                          >
                            <input
                              type="text"
                              value={inspectorFolderDraft}
                              onChange={(e) => setInspectorFolderDraft(e.target.value)}
                              placeholder="New folder..."
                              className="flex-1 min-w-0 rounded-lg border border-[var(--border)] bg-[var(--panel)] px-2 py-1 text-xs text-[var(--text)] outline-none"
                            />
                            <button
                              type="submit"
                              disabled={!inspectorFolderDraft.trim()}
                              className="rounded-lg bg-[var(--text)] text-[var(--bg)] px-2 py-1 text-[11px] font-medium disabled:opacity-40 cursor-pointer"
                            >
                              Add
                            </button>
                          </form>
                        </div>
                      )}
                    </div>
                  </div>

                  {(selectedMeeting.meetingUrl || selectedMeeting.attendees.length > 0) && (
                    <div className="flex flex-wrap items-center gap-2">
                      {selectedMeeting.meetingUrl && (
                        <a
                          href={selectedMeeting.meetingUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--panel)] px-3 py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--hover)] transition"
                        >
                          <span>Join</span>
                          <ExternalLink size={11} />
                        </a>
                      )}
                      {selectedMeeting.attendees.length > 0 && (
                        <button
                          type="button"
                          onClick={async () => {
                            let sent = 0;
                            for (const email of selectedMeeting.attendees) {
                              if (!email.includes("@")) continue;
                              const { data, error } = await supabase.functions.invoke("invite-notify", {
                                body: {
                                  kind: "meeting",
                                  recipient_email: email,
                                  meeting_title: selectedMeeting.title,
                                  start_time: selectedMeeting.startTime,
                                  meeting_url:
                                    selectedMeeting.meetingUrl ||
                                    PLATFORM_LABELS[selectedMeeting.platform] ||
                                    "",
                                },
                              });
                              if (!error && (data as any)?.sent !== false) sent++;
                            }
                            onToast?.(
                              sent > 0
                                ? `Sent ${sent}/${selectedMeeting.attendees.length} guest invite${sent > 1 ? "s" : ""}`
                                : "Could not deliver invites (check Resend/auth config)"
                            );
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--panel)] px-3 py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--hover)] transition cursor-pointer"
                        >
                          <Mail size={12} />
                          <span>Invite ({selectedMeeting.attendees.length})</span>
                        </button>
                      )}
                    </div>
                  )}

                  <div className="space-y-1.5 border-t border-[var(--border)] pt-4">
                    <div className="text-[10px] font-semibold tracking-wider uppercase text-[var(--muted)]">
                      Overview
                    </div>
                    <p className="text-xs leading-relaxed text-[var(--secondary)]">
                      {selectedMeeting.summary ||
                        selectedMeeting.description ||
                        selectedMeeting.notes ||
                        "No overview or notes captured yet. Open the AI Note Taker to record live transcripts and summaries."}
                    </p>
                  </div>

                  {selectedMeeting.attendees.length > 0 && (
                    <div className="space-y-2 border-t border-[var(--border)] pt-4">
                      <div className="text-[10px] font-semibold tracking-wider uppercase text-[var(--muted)]">
                        Attendees
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedMeeting.attendees.map((attendee) => (
                          <span
                            key={attendee}
                            className="rounded-lg border border-[var(--border)] bg-[var(--panel)] px-2.5 py-0.5 text-[11px] text-[var(--secondary)]"
                          >
                            {attendee}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {selectedMeeting.agenda.length > 0 && (
                    <div className="space-y-2 border-t border-[var(--border)] pt-4">
                      <div className="text-[10px] font-semibold tracking-wider uppercase text-[var(--muted)]">
                        Agenda
                      </div>
                      <ul className="space-y-1 text-xs text-[var(--secondary)]">
                        {selectedMeeting.agenda.map((item, idx) => (
                          <li key={idx} className="leading-relaxed">
                            • {item}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
              </aside>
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
              mode={notetakerMode}
              onModeChange={setNotetakerMode}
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
                    if (!email.includes("@")) continue;
                    const { data, error } = await supabase.functions.invoke("invite-notify", {
                      body: {
                        kind: "meeting",
                        recipient_email: email,
                        meeting_title: created.title,
                        start_time: created.startTime,
                        meeting_url: created.meetingUrl || PLATFORM_LABELS[platform] || "",
                      },
                    });
                    if (!error && (data as any)?.sent !== false) inviteCount++;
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
                <span className={`rounded-lg px-2.5 py-0.5 text-[10.5px] font-semibold ${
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
                <span className={`rounded-lg px-2.5 py-0.5 text-[10.5px] font-semibold ${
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
