import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Activity,
  BookOpen,
  CalendarDays,
  Check,
  CheckSquare,
  Copy,
  Download,
  Edit3,
  FileText,
  Link2,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Square,
  Star,
  Trash2,
  Users,
  Wand2,
  Waves,
  X,
} from "lucide-react";
import { aiManager } from "../../ai/AIManager";
import { uid } from "../../utils/helpers";
import { globalVoiceController, useVoiceController } from "../../lib/voice/voice-controller";
import { createMeeting, updateMeeting, type MeetingRecord } from "../../lib/meetingStore";
import { calendarKeyFor, saveCalendarEvent } from "../../lib/calendarStore";
import type { Page } from "../../lib/supabaseService";
import { ecosystemManager } from "../../lib/connections/ecosystemManager";
import {
  addWisprTask,
  classifyWisprError,
  evaluateWisprCaptureRequirements,
  findAnyWisprFlowMcpConnection,
  findWisprFlowMcpConnection,
  getAllScratchpadNotes,
  getMeeting as fetchWisprMeeting,
  getUpcomingMeetings as fetchWisprUpcomingMeetings,
  listMeetingSeries,
  listWisprTools,
  searchAllMeetings as searchAllWisprMeetings,
  searchAllWisprTasks,
  updateWisprTask,
  type WisprCalendarEventItem,
  type WisprMeetingDetail,
  type WisprMeetingSeries,
  type WisprMeetingSummaryItem,
  type WisprScratchpadNote,
  type WisprTaskItem,
} from "../../lib/connections/wisprFlowMcp";
import {
  saveMeetingAsNoskaPage,
  syncActionItemsToNoskaTasks,
} from "./meetingPagePersistence";

interface MeetingWorkspaceProps {
  activeMeeting?: MeetingRecord | null;
  activeWorkspaceId?: string | null;
  onNew: (template: string) => void;
  onAI: () => void;
  onToast?: (message: string) => void;
  apiKey?: string;
  aiProvider?: string;
  nvidiaKey?: string;
  pages?: Page[];
}

interface TranscriptLine {
  id: string;
  speaker: string;
  text: string;
  time: string;
  starred?: boolean;
}

interface ExtractedTask {
  id: string;
  task: string;
  owner: string;
  priority: "High" | "Medium" | "Low";
  deadline: string;
  status: "Pending" | "In Progress" | "Done";
  wisprSynced?: boolean;
}

const TABS = [
  { id: "notes", label: "Notes", icon: Edit3 },
  { id: "summary", label: "Summary", icon: BookOpen },
  { id: "transcript", label: "Transcript", icon: MessageSquare },
  { id: "tasks", label: "Tasks", icon: CheckSquare },
  { id: "highlights", label: "Highlights", icon: Star },
  { id: "timeline", label: "Timeline", icon: Activity },
] as const;

type TabId = (typeof TABS)[number]["id"];

type CaptureMode = "wispr" | "noska";
const CAPTURE_MODE_STORAGE_KEY = "noska_notetaker_capture_mode_v1";

function loadSavedCaptureMode(): CaptureMode {
  try {
    const raw = localStorage.getItem(CAPTURE_MODE_STORAGE_KEY);
    return raw === "noska" ? "noska" : "wispr";
  } catch {
    return "wispr";
  }
}
function cleanWisprFlowText(raw: string): string {
  const cleaned = raw
    .replace(/\b(um+|uh+|er+|ah+|you know|basically|literally|i mean|sort of|kind of)\b/gi, "")
    .replace(/\b(\w+)\s+\1\b/gi, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();
  if (!cleaned) return "";
  const capitalized = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  return /[.!?]$/.test(capitalized) ? capitalized : `${capitalized}.`;
}

export default function MeetingWorkspace({
  activeMeeting = null,
  activeWorkspaceId = null,
  onNew,
  onToast,
  pages = [],
}: MeetingWorkspaceProps) {
  const [meetingName, setMeetingName] = useState(activeMeeting?.title || "Untitled Meeting");
  const [editingName, setEditingName] = useState(false);
  const [speakerLabel, setSpeakerLabel] = useState("Speaker 1");
  const [participants, setParticipants] = useState<string[]>(activeMeeting?.attendees || []);
  const [newParticipant, setNewParticipant] = useState("");
  const [liveNotes, setLiveNotes] = useState(activeMeeting?.notes || "");
  const [summaryContent, setSummaryContent] = useState(activeMeeting?.summary || "");
  const [summaryLoading, setSummaryLoading] = useState(false);

  const [transcriptLines, setTranscriptLines] = useState<TranscriptLine[]>(() =>
    (activeMeeting?.transcript || []).map((t) => ({
      id: t.id,
      speaker: t.speaker,
      text: t.text,
      time: t.timestamp,
    }))
  );
  const [tasks, setTasks] = useState<ExtractedTask[]>(() =>
    (activeMeeting?.actionItems || []).map((a) => ({
      id: a.id,
      task: a.text,
      owner: a.assignee || "Unassigned",
      priority: a.priority || "Medium",
      deadline: "This week",
      status: a.done ? "Done" : "Pending",
    }))
  );

  const [activeTab, setActiveTab] = useState<TabId>("notes");
  const [transcriptSearch, setTranscriptSearch] = useState("");
  const [manualLine, setManualLine] = useState("");
  const [linkedPages, setLinkedPages] = useState<Page[]>(() =>
    activeMeeting?.pageId ? pages.filter((p) => p.id === activeMeeting.pageId) : []
  );
  const [showPagePicker, setShowPagePicker] = useState(false);
  const [timelineEvents, setTimelineEvents] = useState<Array<{ id: string; label: string; time: string }>>([]);

  // Wispr Flow Connector state
  const [flowCleanupEnabled, setFlowCleanupEnabled] = useState(true);
  const [appendFlowToNotes, setAppendFlowToNotes] = useState(true);
  const [isFlowPaused, setIsFlowPaused] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isSaving, setIsSaving] = useState(false);

  // Capture option picker: Wispr Flow (Recommended) vs Noska (built-in)
  const [captureMode, setCaptureModeState] = useState<CaptureMode>(loadSavedCaptureMode);
  const setCaptureMode = useCallback((mode: CaptureMode) => {
    setCaptureModeState(mode);
    try {
      localStorage.setItem(CAPTURE_MODE_STORAGE_KEY, mode);
    } catch { /* ignore */ }
  }, []);
  const [wisprToolNames, setWisprToolNames] = useState<string[] | undefined>(undefined);
  const [wisprConnectionStatus, setWisprConnectionStatus] = useState<string | null>(null);
  const [wisprRequirementsError, setWisprRequirementsError] = useState<string | null>(null);
  const [wisprCheckLoading, setWisprCheckLoading] = useState(false);
  const [wisprHadSuccess, setWisprHadSuccess] = useState(false);
  const [wisprUpcoming, setWisprUpcoming] = useState<WisprCalendarEventItem[]>([]);
  const [wisprUpcomingLoading, setWisprUpcomingLoading] = useState(false);

  // Wispr Notetaker MCP Library & Scratchpad state
  const [workspaceMode, setWorkspaceMode] = useState<"live" | "wispr_library" | "scratchpad">("live");
  const [wisprConnected, setWisprConnected] = useState(false);
  const [wisprChecking, setWisprChecking] = useState(false);
  const [wisprError, setWisprError] = useState<string | null>(null);
  const [wisprQuery, setWisprQuery] = useState("");
  const [wisprAttendeeFilter, setWisprAttendeeFilter] = useState("");
  const [wisprMeetings, setWisprMeetings] = useState<WisprMeetingSummaryItem[]>(() => {
    try {
      const cached = localStorage.getItem("noska_wispr_meetings_cache_v1");
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });
  const [wisprStale, setWisprStale] = useState(false);
  const [wisprTotalCount, setWisprTotalCount] = useState<number>(0);
  const [wisprLastSyncedAt, setWisprLastSyncedAt] = useState<string | null>(null);
  const [wisprLoading, setWisprLoading] = useState(false);
  const [wisprSeries, setWisprSeries] = useState<WisprMeetingSeries[]>([]);
  const [wisprTasks, setWisprTasks] = useState<WisprTaskItem[]>([]);
  const [activeWisprMeeting, setActiveWisprMeeting] = useState<WisprMeetingDetail | null>(null);
  const [wisprDetailLoading, setWisprDetailLoading] = useState(false);
  const [scratchpadNotes, setScratchpadNotes] = useState<WisprScratchpadNote[]>([]);
  const [scratchpadQuery, setScratchpadQuery] = useState("");
  const [savedScratchpadIds, setSavedScratchpadIds] = useState<Record<string, boolean>>({});
  const [scratchpadLoading, setScratchpadLoading] = useState(false);
  const [savedPageId, setSavedPageId] = useState<string | null>(activeMeeting?.pageId ?? null);

  const voice = useVoiceController();
  const elapsedRef = useRef(0);
  elapsedRef.current = elapsedSeconds;

  useEffect(() => {
    const syncWisprStatus = () => {
      const eco = ecosystemManager.getConnection("wispr-flow");
      if (eco?.status === "connected") {
        setWisprConnected(true);
        return;
      }
      void findWisprFlowMcpConnection()
        .then((conn) => setWisprConnected(Boolean(conn)))
        .catch(() => setWisprConnected(false));
    };
    syncWisprStatus();
    return ecosystemManager.subscribe(syncWisprStatus);
  }, []);

  // Sync when a different meeting is selected from MeetingsHub
  useEffect(() => {
    if (!activeMeeting) return;
    setMeetingName(activeMeeting.title);
    setParticipants(activeMeeting.attendees || []);
    setLiveNotes(activeMeeting.notes || "");
    setSummaryContent(activeMeeting.summary || "");
    setTranscriptLines(
      (activeMeeting.transcript || []).map((t) => ({
        id: t.id,
        speaker: t.speaker,
        text: t.text,
        time: t.timestamp,
      }))
    );
    setTasks(
      (activeMeeting.actionItems || []).map((a) => ({
        id: a.id,
        task: a.text,
        owner: a.assignee || "Unassigned",
        priority: a.priority || "Medium",
        deadline: "This week",
        status: a.done ? "Done" : "Pending",
      }))
    );
  }, [activeMeeting?.id]);

  // Subscribe to Wispr Flow transcripts while Note Taker is listening
  useEffect(() => {
    if (!voice.isListening || isFlowPaused) return;
    const unsub = globalVoiceController.onTranscript((rawText) => {
      const processed = flowCleanupEnabled ? cleanWisprFlowText(rawText) : rawText.trim();
      if (!processed) return;
      const mins = Math.floor(elapsedRef.current / 60);
      const secs = elapsedRef.current % 60;
      const stamp = `${mins}:${String(secs).padStart(2, "0")}`;

      setTranscriptLines((prev) => [
        ...prev,
        { id: uid(), speaker: speakerLabel, text: processed, time: stamp },
      ]);

      if (appendFlowToNotes) {
        setLiveNotes((prev) => (prev ? `${prev}\n• [${stamp}] ${processed}` : `• [${stamp}] ${processed}`));
      }
    });
    return unsub;
  }, [voice.isListening, isFlowPaused, flowCleanupEnabled, appendFlowToNotes, speakerLabel]);

  // Elapsed timer while listening
  useEffect(() => {
    if (!voice.isListening || isFlowPaused) return;
    const t = window.setInterval(() => setElapsedSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [voice.isListening, isFlowPaused]);

  const pushTimeline = useCallback((label: string) => {
    setTimelineEvents((prev) => [
      { id: uid(), label, time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) },
      ...prev,
    ]);
  }, []);

  const recheckWisprCaptureReadiness = useCallback(async (force = false) => {
    setWisprCheckLoading(true);
    setWisprRequirementsError(null);
    try {
      const conn = await findAnyWisprFlowMcpConnection();
      setWisprConnectionStatus(conn?.status ?? null);
      const connected = Boolean(conn && conn.status === "connected");
      setWisprConnected(connected);
      if (!conn || conn.status !== "connected") {
        setWisprToolNames(undefined);
        setWisprUpcoming([]);
        return;
      }
      const tools = await listWisprTools(undefined, { force });
      const names = tools.map((t) => t.name);
      setWisprToolNames(names);
      if (names.length > 0) setWisprHadSuccess(true);
      setWisprUpcomingLoading(true);
      const upcoming = await fetchWisprUpcomingMeetings().catch(() => []);
      setWisprUpcoming(upcoming);
    } catch (err) {
      const classified = classifyWisprError(err);
      setWisprRequirementsError(classified.message);
      if (classified.code === "not_connected" || classified.code === "auth_expired") {
        setWisprConnected(false);
      }
    } finally {
      setWisprCheckLoading(false);
      setWisprUpcomingLoading(false);
    }
  }, []);

  useEffect(() => {
    if (workspaceMode === "live" && captureMode === "wispr") {
      void recheckWisprCaptureReadiness(false);
    }
  }, [workspaceMode, captureMode, recheckWisprCaptureReadiness]);

  const wisprReadiness = useMemo(
    () =>
      evaluateWisprCaptureRequirements({
        connected: wisprConnected,
        connectionStatus: wisprConnectionStatus,
        error: wisprRequirementsError || wisprError,
        toolNames: wisprToolNames,
        hadRecentSuccess: wisprHadSuccess || wisprMeetings.length > 0,
      }),
    [wisprConnected, wisprConnectionStatus, wisprRequirementsError, wisprError, wisprToolNames, wisprHadSuccess, wisprMeetings.length]
  );

  const handleStartNoskaCapture = async () => {
    setCaptureMode("noska");
    setIsFlowPaused(false);
    setElapsedSeconds(0);
    await globalVoiceController.start({
      onError: (err) => onToast?.(err.message || "Microphone permission needed for Noska built-in capture"),
    });
    pushTimeline("Noska built-in speech capture started");
    onToast?.("Noska built-in mic active");
  };

  const handleStopNoskaCapture = () => {
    globalVoiceController.stop();
    setIsFlowPaused(false);
    pushTimeline("Noska built-in speech capture stopped");
    onToast?.("Recording stopped");
  };

  const handlePrepareUpcomingWisprMeeting = (ev: WisprCalendarEventItem) => {
    setMeetingName(ev.title);
    if (ev.attendees.length > 0) setParticipants(ev.attendees);
    if (ev.preRead) {
      setLiveNotes((prev) => (prev.trim() ? prev : `Pre-read:\n${ev.preRead}`));
    }
    pushTimeline(`Prepared note for "${ev.title}" (record in Wispr Flow app)`);
    onToast?.(`Prepared "${ev.title}" — record in Wispr Flow, then import when it ends.`);
  };

  const handleGenerateSummary = async () => {
    const combinedSource = [
      liveNotes.trim() ? `NOTES:\n${liveNotes.trim()}` : "",
      transcriptLines.length > 0
        ? `TRANSCRIPT:\n${transcriptLines.map((l) => `[${l.time}] ${l.speaker}: ${l.text}`).join("\n")}`
        : "",
    ]
      .filter(Boolean)
      .join("\n\n");

    if (!combinedSource) {
      onToast?.("Add notes or record with Wispr Flow first");
      return;
    }

    setSummaryLoading(true);
    setActiveTab("summary");
    try {
      const prompt = `Summarize this meeting "${meetingName}". Include: 1. Executive Overview, 2. Key Decisions, 3. Action Items, 4. Follow-ups.\n\n${combinedSource}`;
      const result = await aiManager.send({ prompt });
      setSummaryContent(result);

      const actionLines = (transcriptLines.length > 0 ? transcriptLines.map((l) => l.text) : liveNotes.split("\n"))
        .filter((line) => /\b(todo|task|action|will|need to|follow up|should|send|schedule|review)\b/i.test(line))
        .slice(0, 6);

      if (actionLines.length > 0) {
        setTasks(
          actionLines.map((line, i) => ({
            id: uid(),
            task: line.replace(/^•\s*\[\d+:\d+\]\s*/, "").slice(0, 120),
            owner: participants[0] || speakerLabel,
            priority: i < 2 ? "High" : "Medium",
            deadline: "This week",
            status: "Pending",
          }))
        );
      }
      pushTimeline("Generated AI summary & action items");
      onToast?.("AI summary generated");
    } catch (err: any) {
      onToast?.(err?.message || "Configure an AI provider key in Settings to generate summaries");
    } finally {
      setSummaryLoading(false);
    }
  };

  const handleSaveToMeetingDb = async () => {
    setIsSaving(true);
    try {
      const payload = {
        title: meetingName.trim() || "Untitled Meeting",
        attendees: participants,
        notes: liveNotes,
        summary: summaryContent,
        transcript: transcriptLines.map((l) => ({
          id: l.id,
          speaker: l.speaker,
          text: l.text,
          timestamp: l.time,
        })),
        actionItems: tasks.map((t) => ({
          id: t.id,
          text: t.task,
          assignee: t.owner,
          done: t.status === "Done",
          priority: t.priority,
        })),
        pageId: linkedPages[0]?.id,
      };

      if (activeMeeting) {
        updateMeeting(activeMeeting.id, payload, activeWorkspaceId);
      } else {
        const nowIso = new Date().toISOString();
        createMeeting(
          {
            ...payload,
            description: summaryContent.slice(0, 140),
            startTime: nowIso,
            endTime: new Date(Date.now() + 30 * 60_000).toISOString(),
            durationMinutes: Math.max(1, Math.round(elapsedSeconds / 60) || 30),
            platform: "noska_room",
            status: "completed",
            agenda: [],
          },
          activeWorkspaceId
        );
      }

      const { pageId } = await saveMeetingAsNoskaPage({
        meetingId: activeMeeting?.id || `live-${Date.now()}`,
        wisprMeetingId: activeWisprMeeting?.id,
        title: payload.title,
        startTime: activeWisprMeeting?.startTime || activeMeeting?.startTime || new Date().toISOString(),
        durationMinutes: activeWisprMeeting?.durationMinutes || activeMeeting?.durationMinutes,
        attendees: participants,
        summary: summaryContent,
        notes: liveNotes,
        transcriptText: transcriptLines.map((l) => `${l.speaker}: ${l.text}`).join("\n"),
        actionItems: tasks.map((t) => ({
          id: t.id,
          text: t.task,
          assignee: t.owner !== "Unassigned" ? t.owner : undefined,
          dueDate: t.deadline !== "This week" ? t.deadline : undefined,
          done: t.status === "Done",
        })),
        recordingUrl: activeWisprMeeting?.recordingUrl,
        workspaceId: activeWorkspaceId,
      });
      setSavedPageId(pageId);
      if (tasks.length > 0) {
        syncActionItemsToNoskaTasks(
          activeWisprMeeting?.id || activeMeeting?.id || pageId,
          payload.title,
          tasks.map((t) => ({
            id: t.id,
            text: t.task,
            assignee: t.owner !== "Unassigned" ? t.owner : undefined,
            dueDate: t.deadline !== "This week" ? t.deadline : undefined,
            done: t.status === "Done",
          }))
        );
      }

      pushTimeline("Saved notes & created Noska page");
      onToast?.("Saved to DB & Noska page");
    } finally {
      setIsSaving(false);
    }
  };

  const refreshWisprConnectionAndMeetings = useCallback(async () => {
    setWisprChecking(true);
    setWisprError(null);
    try {
      const conn = await findWisprFlowMcpConnection();
      const connected = Boolean(conn);
      setWisprConnected(connected);
      if (!connected) {
        setWisprStale(wisprMeetings.length > 0);
        return;
      }
      setWisprLoading(true);
      const res = await searchAllWisprMeetings({
        query: wisprQuery.trim() || undefined,
        attendee: wisprAttendeeFilter.trim() || undefined,
      });
      setWisprStale(false);
      setWisprHadSuccess(true);
      setWisprTotalCount(res.totalCount);
      setWisprLastSyncedAt(new Date().toISOString());
      setWisprMeetings(res.meetings);
      try {
        localStorage.setItem("noska_wispr_meetings_cache_v1", JSON.stringify(res.meetings.slice(0, 40)));
      } catch { /* ignore */ }
      void listMeetingSeries().then(setWisprSeries).catch(() => {});
      void searchAllWisprTasks(wisprQuery.trim()).then(setWisprTasks).catch(() => {});
    } catch (err) {
      const classified = classifyWisprError(err);
      setWisprError(classified.message);
      if (classified.code === "auth_expired" || classified.code === "not_connected") {
        setWisprConnected(false);
        setWisprStale(true);
      }
    } finally {
      setWisprChecking(false);
      setWisprLoading(false);
    }
  }, [wisprQuery, wisprAttendeeFilter, wisprMeetings.length]);

  const refreshScratchpad = useCallback(async () => {
    setScratchpadLoading(true);
    setWisprError(null);
    try {
      const conn = await findWisprFlowMcpConnection();
      setWisprConnected(Boolean(conn));
      if (!conn) return;
      const notes = await getAllScratchpadNotes(scratchpadQuery);
      setScratchpadNotes(notes);
      setWisprHadSuccess(true);
    } catch (err) {
      setWisprError(classifyWisprError(err).message);
    } finally {
      setScratchpadLoading(false);
    }
  }, [scratchpadQuery]);

  useEffect(() => {
    if (workspaceMode === "wispr_library") {
      void refreshWisprConnectionAndMeetings();
    } else if (workspaceMode === "scratchpad") {
      void refreshScratchpad();
    }
  }, [workspaceMode]);

  const handleOpenWisprMeeting = async (item: WisprMeetingSummaryItem) => {
    setWisprDetailLoading(true);
    setWisprError(null);
    try {
      const detail = await fetchWisprMeeting(item.id);
      setActiveWisprMeeting(detail);
      setMeetingName(detail.title);
      setParticipants(detail.attendees.map((a) => a.name));
      setSummaryContent(detail.summary || "");
      setLiveNotes(detail.notes || "");
      setTranscriptLines(
        detail.transcriptChunks.length > 0
          ? detail.transcriptChunks.map((c, idx) => ({
              id: `${detail.id}-tr-${idx}`,
              speaker: c.speaker,
              text: c.text,
              time: c.timestamp ? new Date(c.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "",
            }))
          : detail.transcriptText
            ? [{ id: `${detail.id}-tr-0`, speaker: "Transcript", text: detail.transcriptText, time: "" }]
            : []
      );
      setTasks(
        detail.tasks.map((t) => ({
          id: t.id,
          task: t.title,
          owner: t.assignee || "Unassigned",
          priority: "Medium",
          deadline: t.dueDate || "Not specified",
          status: t.completed ? "Done" : "Pending",
          wisprSynced: true,
        }))
      );

      // Persist imported Wispr meeting into shared calendar_events (source='wispr', idempotent by sourceEventId)
      const startDate = detail.startTime ? new Date(detail.startTime) : new Date();
      const validStart = Number.isNaN(startDate.getTime()) ? new Date() : startDate;
      const endDate = new Date(validStart.getTime() + (detail.durationMinutes || 30) * 60_000);
      saveCalendarEvent(
        {
          id: `wispr_mtg_${detail.id.replace(/[^a-zA-Z0-9_-]/g, "_")}`,
          title: detail.title,
          description: detail.summary || detail.notes || "Imported from Wispr Flow",
          startTime: validStart,
          endTime: endDate,
          color: "purple",
          category: "Meeting",
          status: "confirmed",
          attendees: detail.attendees.map((a) => a.name).filter(Boolean),
          source: "wispr",
          sourceEventId: detail.id,
        } as any,
        calendarKeyFor(activeWorkspaceId),
        activeWorkspaceId
      );

      // Deduped import of Wispr tasks into Noska tasks
      if (detail.tasks.length > 0) {
        syncActionItemsToNoskaTasks(
          detail.id,
          detail.title,
          detail.tasks.map((t) => ({
            id: t.id,
            text: t.title,
            assignee: t.assignee,
            dueDate: t.dueDate,
            done: t.completed,
          }))
        );
      }

      setWorkspaceMode("live");
      setActiveTab(detail.summary ? "summary" : "notes");
      pushTimeline(`Imported Wispr meeting "${detail.title}"`);
      onToast?.(`Imported "${detail.title}" into Note Taker & Calendar`);
    } catch (err) {
      setWisprError(classifyWisprError(err).message);
    } finally {
      setWisprDetailLoading(false);
    }
  };

  const handleLoadMoreWisprTranscript = async () => {
    if (!activeWisprMeeting || activeWisprMeeting.nextTranscriptOffset === undefined) return;
    setWisprDetailLoading(true);
    try {
      const next = await fetchWisprMeeting(activeWisprMeeting.id, {
        offset: activeWisprMeeting.nextTranscriptOffset,
      });
      setActiveWisprMeeting((prev) =>
        prev
          ? {
              ...prev,
              hasMoreTranscript: next.hasMoreTranscript,
              nextTranscriptOffset: next.nextTranscriptOffset,
              transcriptText: [prev.transcriptText, next.transcriptText].filter(Boolean).join("\n"),
            }
          : prev
      );
      if (next.transcriptChunks.length > 0) {
        setTranscriptLines((prev) => [
          ...prev,
          ...next.transcriptChunks.map((c, idx) => ({
            id: `${next.id}-tr-${prev.length + idx}`,
            speaker: c.speaker,
            text: c.text,
            time: c.timestamp ? new Date(c.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "",
          })),
        ]);
      } else if (next.transcriptText) {
        setTranscriptLines((prev) => [
          ...prev,
          { id: `${next.id}-tr-${prev.length}`, speaker: "Transcript", text: next.transcriptText, time: "" },
        ]);
      }
    } catch (err) {
      onToast?.(classifyWisprError(err).message);
    } finally {
      setWisprDetailLoading(false);
    }
  };

  const handleExportMarkdown = () => {
    const md = [
      `# ${meetingName}`,
      participants.length > 0 ? `Attendees: ${participants.join(", ")}` : "",
      "",
      summaryContent ? `## AI Summary\n${summaryContent}\n` : "",
      liveNotes ? `## Notes\n${liveNotes}\n` : "",
      tasks.length > 0
        ? `## Action Items\n${tasks.map((t) => `- [${t.status === "Done" ? "x" : " "}] ${t.task} (${t.owner})`).join("\n")}\n`
        : "",
      transcriptLines.length > 0
        ? `## Transcript\n${transcriptLines.map((l) => `- **${l.time} ${l.speaker}**: ${l.text}`).join("\n")}`
        : "",
    ]
      .filter(Boolean)
      .join("\n");
    const blob = new Blob([md], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${meetingName.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "meeting-notes"}.md`;
    a.click();
    URL.revokeObjectURL(url);
    onToast?.("Exported meeting notes");
  };

  const filteredTranscript = useMemo(() => {
    const q = transcriptSearch.trim().toLowerCase();
    if (!q) return transcriptLines;
    return transcriptLines.filter(
      (l) => l.text.toLowerCase().includes(q) || l.speaker.toLowerCase().includes(q)
    );
  }, [transcriptLines, transcriptSearch]);

  const highlightedLines = useMemo(() => transcriptLines.filter((l) => l.starred), [transcriptLines]);
  const formatDuration = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

  return (
    <div className="space-y-6">
      {/* Mode Switcher: Live Note Taker | Wispr Library | Scratchpad */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border)]">
        <div className="flex items-center gap-6 overflow-x-auto">
          {([
            { id: "live" as const, label: "Live Note Taker" },
            { id: "wispr_library" as const, label: "Wispr Library" },
            { id: "scratchpad" as const, label: "Scratchpad" },
          ]).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setWorkspaceMode(m.id)}
              className={`relative pb-3 text-sm transition cursor-pointer shrink-0 border-b-2 -mb-px ${
                workspaceMode === m.id
                  ? "border-[var(--text)] text-[var(--text)] font-semibold"
                  : "border-transparent text-[var(--muted)] hover:text-[var(--text)] font-medium"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 pb-2 text-[11px]">
          {savedPageId && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-0.5 text-emerald-700 dark:text-emerald-300 font-medium">
              <Check size={11} />
              <span>Saved as Noska Page</span>
            </span>
          )}
          {activeWisprMeeting && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface)] border border-[var(--border)] px-2.5 py-0.5 text-[var(--secondary)]">
              <span>Pre-read: {activeWisprMeeting.preRead ? "Available" : "No pre-read"}</span>
            </span>
          )}
        </div>
      </div>

      {workspaceMode === "wispr_library" && (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] items-start">
          <div className="min-w-0 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-[var(--text)]">Wispr Notetaker Meetings</h3>
                <p className="text-xs text-[var(--muted)]">
                  Search titles, summaries, and notes from your connected Wispr account.
                  {wisprMeetings.length > 0 && (
                    <span className="ml-1.5 font-medium text-[var(--secondary)]">
                      Showing {wisprMeetings.length} of {Math.max(wisprTotalCount, wisprMeetings.length)}
                    </span>
                  )}
                  {wisprLastSyncedAt && (
                    <span className="ml-1.5 text-[var(--muted)]">
                      · Synced {new Date(wisprLastSyncedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </span>
                  )}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {!wisprConnected ? (
                  <button
                    type="button"
                    onClick={() => void ecosystemManager.connectEcosystem("wispr-flow", "oauth")}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[var(--text)] text-[var(--bg)] px-4 py-1.5 text-xs font-semibold hover:opacity-90 cursor-pointer"
                  >
                    <span>Connect Wispr Flow</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void refreshWisprConnectionAndMeetings()}
                    disabled={wisprLoading || wisprChecking}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--panel)] cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw size={12} className={wisprLoading ? "animate-spin" : ""} />
                    <span>Refresh</span>
                  </button>
                )}
              </div>
            </div>

            {wisprError && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
                <span>{wisprError}</span>
                <button
                  type="button"
                  onClick={() => void refreshWisprConnectionAndMeetings()}
                  className="underline font-semibold cursor-pointer shrink-0"
                >
                  Retry
                </button>
              </div>
            )}

            {wisprStale && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-700 dark:text-amber-300">
                Showing last-synced Wispr meetings (offline/disconnected). Connect Wispr Flow for live updates.
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void refreshWisprConnectionAndMeetings();
              }}
              className="flex flex-wrap items-center gap-2"
            >
              <div className="flex items-center gap-2 flex-1 min-w-[200px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5">
                <Search size={13} className="text-[var(--muted)]" />
                <input
                  type="text"
                  value={wisprQuery}
                  onChange={(e) => setWisprQuery(e.target.value)}
                  placeholder="Search meeting titles, summaries, or notes..."
                  className="w-full bg-transparent text-xs text-[var(--text)] outline-none"
                />
              </div>
              <input
                type="text"
                value={wisprAttendeeFilter}
                onChange={(e) => setWisprAttendeeFilter(e.target.value)}
                placeholder="Filter by attendee..."
                className="w-44 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs text-[var(--text)] outline-none"
              />
              <button
                type="submit"
                disabled={!wisprConnected || wisprLoading}
                className="rounded-full bg-[var(--text)] text-[var(--bg)] px-4 py-1.5 text-xs font-semibold disabled:opacity-40 cursor-pointer"
              >
                Search
              </button>
            </form>

            {wisprSeries.length > 0 && (
              <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
                <span className="text-[var(--muted)] font-medium">Series:</span>
                {wisprSeries.slice(0, 6).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setWisprQuery(s.title);
                      void refreshWisprConnectionAndMeetings();
                    }}
                    className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-0.5 text-[var(--secondary)] hover:text-[var(--text)] cursor-pointer"
                  >
                    {s.title}{s.meetingCount ? ` (${s.meetingCount})` : ""}
                  </button>
                ))}
              </div>
            )}

            {wisprLoading && wisprMeetings.length === 0 ? (
              <div className="py-12 text-center text-xs text-[var(--muted)] flex items-center justify-center gap-2">
                <Loader2 size={14} className="animate-spin" />
                <span>Loading Wispr Notetaker meetings...</span>
              </div>
            ) : wisprMeetings.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-10 text-center space-y-2">
                <p className="text-sm font-medium text-[var(--text)]">
                  {wisprConnected ? "No Wispr Notetaker meetings found" : "Wispr Flow is not connected"}
                </p>
                <p className="text-xs text-[var(--muted)] max-w-md mx-auto">
                  {wisprConnected
                    ? "Record a meeting in Wispr Notetaker on Mac/Windows, or try clearing your search filters."
                    : "Connect with SSO (Google, Apple, Microsoft, or enterprise SSO) to read your real Wispr Notetaker meetings."}
                </p>
              </div>
            ) : (
              <div className="space-y-1.5">
                {wisprMeetings.map((m) => (
                  <div
                    key={m.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-transparent hover:border-[var(--border)] hover:bg-[var(--surface)] px-3.5 py-3 transition"
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--panel)] text-[var(--secondary)] mt-0.5">
                        <FileText size={14} />
                      </div>
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-medium text-[var(--text)] truncate">{m.title}</h4>
                          <span className="text-[11px] text-[var(--muted)] tabular-nums shrink-0">
                            {new Date(m.startTime).toLocaleDateString([], { month: "short", day: "numeric" })}
                          </span>
                        </div>
                        {m.summary && (
                          <p className="text-xs text-[var(--secondary)] line-clamp-1">{m.summary}</p>
                        )}
                        <p className="text-[11px] text-[var(--muted)] truncate">
                          {m.attendees.length > 0 ? m.attendees.map((a) => a.name).join(", ") : "No attendees listed"} ·{" "}
                          {m.preRead ? "Pre-read available" : "No pre-read"}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {m.recordingUrl && (
                        <a
                          href={m.recordingUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-full border border-[var(--border)] bg-[var(--panel)] px-3 py-1 text-xs font-medium text-[var(--secondary)] hover:text-[var(--text)]"
                        >
                          Recording
                        </a>
                      )}
                      <button
                        type="button"
                        disabled={wisprDetailLoading}
                        onClick={() => void handleOpenWisprMeeting(m)}
                        className="rounded-full bg-[var(--text)] text-[var(--bg)] px-3.5 py-1 text-xs font-semibold hover:opacity-90 cursor-pointer disabled:opacity-50"
                      >
                        Import Notes
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <aside className="rounded-2xl border border-[var(--border)] bg-[var(--surface)]/70 p-5 space-y-5">
            <div className="space-y-1.5">
              <div className="text-[10px] font-semibold tracking-wider uppercase text-[var(--muted)]">
                Wispr MCP Scope
              </div>
              <p className="text-xs text-[var(--secondary)] leading-relaxed">
                Exposes Notetaker meetings recorded with <strong>Cloud Sync on</strong>, transcripts, summaries, tasks, Scratchpad notes, and upcoming calendar events.
              </p>
              <p className="text-[11px] text-[var(--muted)] leading-relaxed">
                Unavailable via MCP: dictation history, Notetaker chat history, and meetings with Cloud Sync off.
              </p>
            </div>

            {wisprTasks.length > 0 && (
              <div className="space-y-2.5 border-t border-[var(--border)] pt-4">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-semibold tracking-wider uppercase text-[var(--muted)]">
                    Wispr Tasks ({wisprTasks.length})
                  </span>
                  <span className="text-[10px] text-[var(--muted)]">Two-way sync</span>
                </div>
                <div className="space-y-1.5 max-h-64 overflow-y-auto">
                  {wisprTasks.map((wt) => (
                    <div key={wt.id} className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--panel)]/60 px-2.5 py-2 text-xs">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const updated = await updateWisprTask({ taskId: wt.id, completed: !wt.completed });
                            setWisprTasks((prev) => prev.map((x) => (x.id === wt.id ? updated : x)));
                            onToast?.(`Updated "${wt.title}" in Wispr`);
                          } catch (err: any) {
                            onToast?.(classifyWisprError(err).message);
                          }
                        }}
                        className="flex items-center gap-2 text-left min-w-0 flex-1 cursor-pointer"
                      >
                        <span className={`size-3.5 rounded border flex items-center justify-center shrink-0 ${wt.completed ? "bg-emerald-600 border-emerald-600 text-white" : "border-[var(--border)]"}`}>
                          {wt.completed && <Check size={9} strokeWidth={3} />}
                        </span>
                        <span className={`truncate ${wt.completed ? "line-through text-[var(--muted)]" : "text-[var(--text)]"}`}>{wt.title}</span>
                      </button>
                      {wt.dueDate && <span className="text-[10px] text-[var(--muted)] shrink-0">{wt.dueDate}</span>}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </aside>
        </div>
      )}

      {workspaceMode === "scratchpad" && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-[var(--text)]">Wispr Scratchpad Notes</h3>
              <p className="text-xs text-[var(--muted)]">
                Read Scratchpad notes from your Wispr account and save any note as a Noska page.
                {scratchpadNotes.length > 0 && <span className="ml-1.5 font-medium">({scratchpadNotes.length} loaded)</span>}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {wisprConnected ? (
                <button
                  type="button"
                  disabled={scratchpadLoading}
                  onClick={() => void refreshScratchpad()}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--panel)] cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw size={12} className={scratchpadLoading ? "animate-spin" : ""} />
                  <span>Refresh</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void ecosystemManager.connectEcosystem("wispr-flow", "oauth")}
                  className="rounded-full bg-[var(--text)] text-[var(--bg)] px-4 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  Connect Wispr Flow
                </button>
              )}
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void refreshScratchpad();
            }}
            className="flex items-center gap-2 max-w-xl"
          >
            <div className="flex items-center gap-2 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5">
              <Search size={13} className="text-[var(--muted)]" />
              <input
                type="text"
                value={scratchpadQuery}
                onChange={(e) => setScratchpadQuery(e.target.value)}
                placeholder="Search Scratchpad notes..."
                className="w-full bg-transparent text-xs text-[var(--text)] outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={!wisprConnected || scratchpadLoading}
              className="rounded-full bg-[var(--text)] text-[var(--bg)] px-4 py-1.5 text-xs font-semibold disabled:opacity-40 cursor-pointer"
            >
              Search
            </button>
          </form>

          {scratchpadLoading ? (
            <div className="py-12 text-center text-xs text-[var(--muted)] flex items-center justify-center gap-2">
              <Loader2 size={14} className="animate-spin" />
              <span>Loading Scratchpad notes...</span>
            </div>
          ) : scratchpadNotes.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-10 text-center text-xs text-[var(--muted)] space-y-1.5">
              <p className="text-sm font-medium text-[var(--text)]">
                {wisprConnected ? "No Scratchpad notes found." : "Connect Wispr Flow to view your Scratchpad notes."}
              </p>
              <p className="max-w-md mx-auto">
                Wispr MCP only exposes Scratchpad notes with Cloud Sync enabled — dictation history and Notetaker chats are not exposed by Wispr&apos;s MCP server.
              </p>
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {scratchpadNotes.map((note) => {
                const isSaved = Boolean(savedScratchpadIds[note.id]);
                return (
                  <div key={note.id} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-sm font-semibold text-[var(--text)]">{note.title}</h4>
                      <button
                        type="button"
                        onClick={() =>
                          void saveMeetingAsNoskaPage({
                            meetingId: note.id,
                            wisprMeetingId: `scratchpad-${note.id}`,
                            title: note.title,
                            notes: note.content,
                            workspaceId: activeWorkspaceId,
                          }).then(() => {
                            setSavedScratchpadIds((prev) => ({ ...prev, [note.id]: true }));
                            onToast?.(`Saved "${note.title}" as Noska page`);
                          })
                        }
                        className="rounded-full border border-[var(--border)] bg-[var(--panel)] px-3 py-1 text-[11px] font-medium text-[var(--text)] hover:bg-[var(--hover)] cursor-pointer"
                      >
                        {isSaved ? "Saved ✓" : "Save as Page"}
                      </button>
                    </div>
                    <p className="text-xs text-[var(--secondary)] whitespace-pre-wrap leading-relaxed">{note.content}</p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {workspaceMode === "live" && (
        <div className="space-y-6">
          {/* Top Bar: Meeting Title + Capture & Save Actions */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className={`size-9 rounded-xl flex items-center justify-center border shrink-0 ${
                voice.isListening
                  ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-600 dark:text-emerald-400"
                  : "bg-[var(--surface)] border-[var(--border)] text-[var(--text)]"
              }`}>
                <Waves size={16} />
              </div>

              <div className="min-w-0">
                {editingName ? (
                  <input
                    type="text"
                    value={meetingName}
                    onChange={(e) => setMeetingName(e.target.value)}
                    onBlur={() => setEditingName(false)}
                    onKeyDown={(e) => e.key === "Enter" && setEditingName(false)}
                    autoFocus
                    className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-sm font-semibold text-[var(--text)] outline-none"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setEditingName(true)}
                    className="text-left text-base font-semibold text-[var(--text)] hover:underline truncate cursor-pointer"
                    title="Click to rename meeting"
                  >
                    {meetingName}
                  </button>
                )}
                <div className="flex items-center gap-2 text-[11px] text-[var(--muted)] mt-0.5 flex-wrap">
                  <span className={`inline-flex items-center gap-1 font-medium ${
                    voice.connectionState === "needs_attention"
                      ? "text-rose-500"
                      : voice.isListening
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-[var(--secondary)]"
                  }`}>
                    <span className={`size-1.5 rounded-full ${
                      voice.connectionState === "needs_attention"
                        ? "bg-rose-500"
                        : voice.isListening
                          ? "bg-emerald-500 animate-pulse"
                          : "bg-[var(--muted)]"
                    }`} />
                    Live Capture · {voice.isListening ? (isFlowPaused ? "Paused" : `Listening ${formatDuration(elapsedSeconds)}`) : voice.connectionState === "needs_attention" ? "Mic Blocked" : "Ready"}
                  </span>
                  <span>·</span>
                  <span className={wisprConnected ? "text-emerald-600 dark:text-emerald-400 font-medium" : "text-[var(--muted)]"}>
                    Wispr Flow · {wisprConnected ? "Connected" : "Not connected"}
                  </span>
                  <span>·</span>
                  <span className="tabular-nums">{transcriptLines.length} lines</span>
                  <span>·</span>
                  <span className="tabular-nums">{tasks.length} tasks</span>
                </div>
              </div>
            </div>

            {/* Wispr Flow & AI Actions */}
            <div className="flex items-center gap-2 flex-wrap">
              {voice.connectionState === "needs_attention" && (
                <button
                  type="button"
                  onClick={() => void globalVoiceController.requestMicPermissionAgain()}
                  className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/30 bg-rose-500/10 px-3.5 py-1.5 text-xs font-semibold text-rose-600 dark:text-rose-300 cursor-pointer"
                >
                  <MicOff size={13} />
                  <span>Enable Mic</span>
                </button>
              )}

              {!voice.isListening ? (
                captureMode === "noska" ? (
                  <button
                    type="button"
                    onClick={() => void handleStartNoskaCapture()}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[var(--text)] text-[var(--bg)] px-4 py-1.5 text-xs font-semibold hover:opacity-90 transition cursor-pointer"
                  >
                    <Mic size={13} />
                    <span>Start Built-in Capture</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setWorkspaceMode("wispr_library")}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[var(--text)] text-[var(--bg)] px-4 py-1.5 text-xs font-semibold hover:opacity-90 transition cursor-pointer"
                  >
                    <Download size={13} />
                    <span>Import from Wispr</span>
                  </button>
                )
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setIsFlowPaused((p) => !p)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--text)] cursor-pointer"
                  >
                    {isFlowPaused ? <Play size={13} /> : <Pause size={13} />}
                    <span>{isFlowPaused ? "Resume" : "Pause"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleStopNoskaCapture}
                    className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    <Square size={12} />
                    <span>Stop</span>
                  </button>
                </>
              )}

              <button
                type="button"
                disabled={summaryLoading}
                onClick={() => void handleGenerateSummary()}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--panel)] px-3.5 py-1.5 text-xs font-medium text-[var(--text)] disabled:opacity-50 cursor-pointer"
              >
                {summaryLoading ? <Loader2 size={13} className="animate-spin" /> : <Wand2 size={13} />}
                <span>AI Summary</span>
              </button>

              <button
                type="button"
                disabled={isSaving}
                onClick={() => void handleSaveToMeetingDb()}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--panel)] px-3.5 py-1.5 text-xs font-medium text-[var(--text)] cursor-pointer"
              >
                <Save size={13} />
                <span>{isSaving ? "Saving..." : "Save"}</span>
              </button>

              <button
                type="button"
                onClick={handleExportMarkdown}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--panel)] text-[var(--secondary)] hover:text-[var(--text)] cursor-pointer"
                title="Export Markdown"
              >
                <Download size={14} />
              </button>
            </div>
          </div>

          {/* Two Capture Options Picker (Wispr Flow Recommended vs Noska Built-in) */}
          {!voice.isListening && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                  Capture Method
                </span>
                <span className="text-[11px] text-[var(--muted)]">
                  Wispr records in its desktop app and imports here when ended
                </span>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                {/* Option 1: Use Wispr Flow (Recommended) */}
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => setCaptureMode("wispr")}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setCaptureMode("wispr");
                    }
                  }}
                  className={`rounded-2xl border p-4 text-left transition cursor-pointer space-y-2.5 ${
                    captureMode === "wispr"
                      ? "border-[var(--text)] bg-[var(--surface)] shadow-xs"
                      : "border-[var(--border)] bg-[var(--surface)]/50 hover:bg-[var(--surface)]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-semibold text-[var(--text)]">Use Wispr Flow</span>
                      <span className="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                        Recommended
                      </span>
                    </div>
                    <span className={`size-2 rounded-full mt-1 shrink-0 ${wisprReadiness.ready ? "bg-emerald-500" : "bg-amber-500"}`} />
                  </div>
                  <p className="text-[11px] text-[var(--secondary)] leading-relaxed">
                    Better transcription, speaker detection, and full meeting record. Record in Wispr (Mac/Windows, Cloud Sync on), then import transcript, summary, tasks &amp; attendees here.
                  </p>

                  {captureMode === "wispr" && (
                    <div className="pt-2.5 border-t border-[var(--border)]/60 space-y-2" onClick={(e) => e.stopPropagation()}>
                      {!wisprReadiness.ready ? (
                        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 space-y-1.5 text-[11px]">
                          {wisprReadiness.issues.map((issue) => (
                            <div key={issue.id} className="space-y-0.5">
                              <div className="font-semibold text-amber-800 dark:text-amber-200">{issue.title}</div>
                              <div className="text-amber-700 dark:text-amber-300">{issue.fix}</div>
                            </div>
                          ))}
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            {wisprReadiness.issues.some((i) => i.action === "connect" || i.action === "reconnect") && (
                              <button
                                type="button"
                                onClick={() => void ecosystemManager.connectEcosystem("wispr-flow", "oauth")}
                                className="rounded-full bg-[var(--text)] text-[var(--bg)] px-3 py-1 text-[11px] font-semibold cursor-pointer"
                              >
                                {wisprReadiness.issues.some((i) => i.action === "reconnect")
                                  ? "Reconnect Wispr Flow (SSO)"
                                  : "Connect Wispr Flow (SSO)"}
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={wisprCheckLoading}
                              onClick={() => void recheckWisprCaptureReadiness(true)}
                              className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-[11px] font-medium text-[var(--text)] cursor-pointer disabled:opacity-50"
                            >
                              {wisprCheckLoading ? "Checking..." : "Recheck"}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <span className="text-emerald-700 dark:text-emerald-300 font-medium">
                              Wispr MCP ready · Record in Wispr app, then import
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={wisprCheckLoading}
                                onClick={() => void recheckWisprCaptureReadiness(true)}
                                className="rounded-full border border-[var(--border)] bg-[var(--panel)] px-2.5 py-1 text-[11px] text-[var(--text)] cursor-pointer"
                              >
                                {wisprCheckLoading ? "Refreshing..." : "Refresh"}
                              </button>
                              <button
                                type="button"
                                onClick={() => setWorkspaceMode("wispr_library")}
                                className="rounded-full bg-[var(--text)] text-[var(--bg)] px-3 py-1 text-[11px] font-semibold cursor-pointer"
                              >
                                Import Completed Meeting
                              </button>
                            </div>
                          </div>

                          {wisprUpcomingLoading ? (
                            <div className="text-[11px] text-[var(--muted)] flex items-center gap-1.5">
                              <Loader2 size={11} className="animate-spin" />
                              <span>Loading upcoming Wispr calendar meetings...</span>
                            </div>
                          ) : wisprUpcoming.length > 0 ? (
                            <div className="space-y-1.5">
                              <div className="text-[10.5px] font-semibold text-[var(--muted)] uppercase tracking-wider flex items-center gap-1">
                                <CalendarDays size={11} />
                                <span>Upcoming from Wispr Calendar</span>
                              </div>
                              {wisprUpcoming.slice(0, 3).map((ev) => (
                                <div
                                  key={ev.id}
                                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--panel)] px-2.5 py-1.5 text-[11px]"
                                >
                                  <div className="min-w-0">
                                    <div className="font-medium text-[var(--text)] truncate">{ev.title}</div>
                                    <div className="text-[10px] text-[var(--muted)] truncate">
                                      {new Date(ev.startTime).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                                      {ev.attendees.length > 0 ? ` · ${ev.attendees.slice(0, 2).join(", ")}` : ""}
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => handlePrepareUpcomingWisprMeeting(ev)}
                                    className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[10.5px] font-medium text-[var(--text)] hover:bg-[var(--hover)] shrink-0 cursor-pointer"
                                  >
                                    Prepare Note
                                  </button>
                                </div>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Option 2: Noska (built-in) */}
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => setCaptureMode("noska")}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setCaptureMode("noska");
                    }
                  }}
                  className={`rounded-2xl border p-4 text-left transition cursor-pointer space-y-2.5 ${
                    captureMode === "noska"
                      ? "border-[var(--text)] bg-[var(--surface)] shadow-xs"
                      : "border-[var(--border)] bg-[var(--surface)]/50 hover:bg-[var(--surface)]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--text)]">Noska (built-in)</span>
                    <span className="rounded-full bg-[var(--panel)] border border-[var(--border)] px-2 py-0.5 text-[10px] font-medium text-[var(--secondary)]">
                      In-browser
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--secondary)] leading-relaxed">
                    Direct browser speech capture (Web Speech API). Works anywhere including phone &amp; browser — no Wispr app required.
                  </p>
                  {captureMode === "noska" && (
                    <div className="pt-2.5 border-t border-[var(--border)]/60 flex items-center justify-between gap-2" onClick={(e) => e.stopPropagation()}>
                      <span className="text-[11px] text-[var(--muted)]">Streams speech directly into this note.</span>
                      <button
                        type="button"
                        onClick={() => void handleStartNoskaCapture()}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[var(--text)] text-[var(--bg)] px-3 py-1 text-[11px] font-semibold cursor-pointer"
                      >
                        <Mic size={11} />
                        <span>Start Built-in Capture</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

      {/* Live Speech Waveform & Interim Caption Ribbon (Noska Built-in Capture) */}
      {voice.isListening && (
        <div className="px-4 sm:px-5 py-2.5 border-b border-[var(--border)] bg-emerald-500/[0.06] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="flex items-end gap-0.5 h-5 shrink-0">
              {(voice.frequencyLevels?.slice(0, 12) || Array(12).fill(0.2)).map((lvl, idx) => (
                <span
                  key={idx}
                  className="w-1 rounded-full bg-emerald-500 transition-all duration-75"
                  style={{ height: `${Math.max(4, Math.min(20, Math.round(lvl * 22)))}px` }}
                />
              ))}
            </div>
            <span className="text-xs text-[var(--text)] truncate">
              {voice.interimText ? voice.interimText : isFlowPaused ? "Built-in capture paused..." : "Listening via browser speech recognition (auto-cleanup active)..."}
            </span>
          </div>

          <div className="flex items-center gap-3 text-[11px] shrink-0">
            <label className="inline-flex items-center gap-1.5 text-[var(--secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={flowCleanupEnabled}
                onChange={(e) => setFlowCleanupEnabled(e.target.checked)}
              />
              <span>Auto-clean fillers</span>
            </label>
            <label className="inline-flex items-center gap-1.5 text-[var(--secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={appendFlowToNotes}
                onChange={(e) => setAppendFlowToNotes(e.target.checked)}
              />
              <span>Stream into Notes</span>
            </label>
          </div>
        </div>
      )}

      {/* Main Split Body */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] gap-6 items-start">
        {/* Left: Tabs + Content */}
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4 min-w-0">
          {/* Tab Strip */}
          <div className="flex items-center gap-5 overflow-x-auto border-b border-[var(--border)]">
            {TABS.map((t) => {
              const Icon = t.icon;
              const isActive = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`relative inline-flex items-center gap-1.5 pb-2.5 text-xs transition cursor-pointer shrink-0 border-b-2 -mb-px ${
                    isActive
                      ? "border-[var(--text)] text-[var(--text)] font-semibold"
                      : "border-transparent text-[var(--muted)] hover:text-[var(--text)] font-medium"
                  }`}
                >
                  <Icon size={13} />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          <AnimatePresence mode="wait" initial={false}>
            {activeTab === "notes" && (
              <motion.div
                key="tab-notes"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                className="space-y-3"
              >
                <div className="flex items-center justify-between text-xs text-[var(--muted)]">
                  <span>Live Meeting Notes (editable in Noska; Wispr imports are read-only on Wispr)</span>
                  <button
                    type="button"
                    onClick={() =>
                      setLiveNotes((prev) =>
                        `${prev ? prev + "\n" : ""}• [${formatDuration(elapsedSeconds)}] `
                      )
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text)] hover:underline cursor-pointer"
                  >
                    <Plus size={11} />
                    <span>Insert timestamp</span>
                  </button>
                </div>
                <textarea
                  rows={12}
                  value={liveNotes}
                  onChange={(e) => setLiveNotes(e.target.value)}
                  placeholder="Start built-in capture above, import a Wispr meeting, or type your notes, decisions, and action items here..."
                  className="w-full rounded-2xl border border-[var(--border)] bg-[var(--panel)] p-4 text-xs sm:text-sm leading-relaxed text-[var(--text)] outline-none focus:border-[var(--text)] resize-y"
                />
              </motion.div>
            )}

            {activeTab === "summary" && (
              <motion.div
                key="tab-summary"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                className="space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[var(--muted)]">AI Executive Summary</span>
                  <div className="flex items-center gap-2">
                    {summaryContent && (
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(summaryContent);
                          onToast?.("Summary copied");
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 py-1 text-xs text-[var(--text)] cursor-pointer"
                      >
                        <Copy size={11} />
                        <span>Copy</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={summaryLoading}
                      onClick={() => void handleGenerateSummary()}
                      className="inline-flex items-center gap-1 rounded-lg bg-[var(--text)] text-[var(--bg)] px-3 py-1 text-xs font-semibold cursor-pointer"
                    >
                      <RefreshCw size={11} />
                      <span>{summaryContent ? "Regenerate" : "Generate Summary"}</span>
                    </button>
                  </div>
                </div>
                {summaryContent ? (
                  <div className="rounded-2xl border border-[var(--border)] bg-[var(--panel)] p-4 text-xs sm:text-sm leading-relaxed text-[var(--text)] whitespace-pre-wrap">
                    {summaryContent}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--panel)]/50 p-8 text-center text-xs text-[var(--muted)]">
                    Click "Generate Summary" to synthesize your notes and transcript into decisions and action items.
                  </div>
                )}
              </motion.div>
            )}

            {activeTab === "transcript" && (
              <motion.div
                key="tab-transcript"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                className="space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="relative flex-1 min-w-[200px]">
                    <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
                    <input
                      type="text"
                      value={transcriptSearch}
                      onChange={(e) => setTranscriptSearch(e.target.value)}
                      placeholder="Search transcript..."
                      className="w-full rounded-xl border border-[var(--border)] bg-[var(--panel)] pl-8 pr-3 py-1.5 text-xs text-[var(--text)] outline-none"
                    />
                  </div>
                  <input
                    type="text"
                    value={speakerLabel}
                    onChange={(e) => setSpeakerLabel(e.target.value)}
                    placeholder="Active speaker"
                    className="w-36 rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 py-1.5 text-xs text-[var(--text)] outline-none"
                  />
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!manualLine.trim()) return;
                    setTranscriptLines((prev) => [
                      ...prev,
                      {
                        id: uid(),
                        speaker: speakerLabel || "Speaker",
                        text: manualLine.trim(),
                        time: formatDuration(elapsedSeconds),
                      },
                    ]);
                    setManualLine("");
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={manualLine}
                    onChange={(e) => setManualLine(e.target.value)}
                    placeholder="Add manual transcript line..."
                    className="flex-1 rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 py-1.5 text-xs text-[var(--text)] outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!manualLine.trim()}
                    className="rounded-xl bg-[var(--text)] text-[var(--bg)] px-3 py-1.5 text-xs font-semibold disabled:opacity-40 cursor-pointer"
                  >
                    Add
                  </button>
                </form>

                {activeWisprMeeting?.transcriptDeletedByRetention && (
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
                    The transcript for this meeting was deleted by your Wispr retention policy, while the summary is preserved.
                  </div>
                )}

                {filteredTranscript.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--panel)]/50 p-8 text-center text-xs text-[var(--muted)]">
                    No transcript lines yet. Start Noska built-in capture or import a completed meeting from Wispr Library.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                    {filteredTranscript.map((line) => (
                      <div
                        key={line.id}
                        className="group flex items-start justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-3"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex items-center gap-2 text-[11px]">
                            <span className="font-semibold text-[var(--text)]">{line.speaker}</span>
                            <span className="text-[var(--muted)] tabular-nums">{line.time}</span>
                          </div>
                          <p className="text-xs text-[var(--text)] leading-relaxed">{line.text}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setTranscriptLines((prev) =>
                              prev.map((l) => (l.id === line.id ? { ...l, starred: !l.starred } : l))
                            )
                          }
                          className={`p-1 rounded-lg cursor-pointer shrink-0 ${
                            line.starred ? "text-amber-500" : "text-[var(--muted)] opacity-0 group-hover:opacity-100"
                          }`}
                          title="Highlight moment"
                        >
                          <Star size={13} className={line.starred ? "fill-current" : ""} />
                        </button>
                      </div>
                    ))}
                    {activeWisprMeeting?.hasMoreTranscript && (
                      <div className="pt-2 flex justify-center">
                        <button
                          type="button"
                          disabled={wisprDetailLoading}
                          onClick={() => void handleLoadMoreWisprTranscript()}
                          className="rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3.5 py-1.5 text-xs font-medium text-[var(--text)] cursor-pointer disabled:opacity-50"
                        >
                          {wisprDetailLoading ? "Loading..." : "Load more transcript"}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </motion.div>
            )}

            {activeTab === "tasks" && (
              <motion.div
                key="tab-tasks"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                className="space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs text-[var(--muted)]">
                    Meeting Action Items {activeWisprMeeting && wisprConnected ? "· New/toggled tasks sync to Wispr" : "· Noska tasks"}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      const localId = uid();
                      const title = "New action item";
                      let wisprSynced = false;
                      let finalId = localId;
                      if (activeWisprMeeting && wisprConnected) {
                        try {
                          const created = await addWisprTask({
                            title,
                            meetingId: activeWisprMeeting.id,
                            assignee: participants[0] || undefined,
                          });
                          finalId = created.id || localId;
                          wisprSynced = true;
                        } catch {
                          wisprSynced = false;
                        }
                      }
                      setTasks((prev) => [
                        ...prev,
                        {
                          id: finalId,
                          task: title,
                          owner: participants[0] || speakerLabel,
                          priority: "Medium",
                          deadline: "This week",
                          status: "Pending",
                          wisprSynced,
                        },
                      ]);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-[var(--text)] text-[var(--bg)] px-2.5 py-1 text-xs font-semibold cursor-pointer"
                  >
                    <Plus size={12} />
                    <span>Add Task</span>
                  </button>
                </div>

                {tasks.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--panel)]/50 p-8 text-center text-xs text-[var(--muted)]">
                    No action items yet. Add one manually or run AI Summary to extract tasks automatically.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {tasks.map((t) => (
                      <div
                        key={t.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-3"
                      >
                        <div className="flex items-center gap-2.5 flex-1 min-w-[200px]">
                          <button
                            type="button"
                            onClick={() => {
                              const nextDone = t.status !== "Done";
                              setTasks((prev) =>
                                prev.map((x) =>
                                  x.id === t.id
                                    ? { ...x, status: nextDone ? "Done" : "Pending" }
                                    : x
                                )
                              );
                              if (t.wisprSynced && wisprConnected) {
                                void updateWisprTask({ taskId: t.id, completed: nextDone }).catch(() => {});
                              }
                            }}
                            className={`size-4 rounded border flex items-center justify-center shrink-0 cursor-pointer ${
                              t.status === "Done"
                                ? "bg-emerald-600 border-emerald-600 text-white"
                                : "border-[var(--border)] bg-[var(--surface)]"
                            }`}
                          >
                            {t.status === "Done" && <Check size={10} strokeWidth={3} />}
                          </button>
                          <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-medium shrink-0 ${t.wisprSynced ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "bg-[var(--surface)] text-[var(--muted)]"}`}>
                            {t.wisprSynced ? "Wispr" : "Noska-only"}
                          </span>
                          <input
                            type="text"
                            value={t.task}
                            onChange={(e) =>
                              setTasks((prev) =>
                                prev.map((x) => (x.id === t.id ? { ...x, task: e.target.value } : x))
                              )
                            }
                            className={`flex-1 bg-transparent text-xs font-medium outline-none ${
                              t.status === "Done" ? "line-through text-[var(--muted)]" : "text-[var(--text)]"
                            }`}
                          />
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              const start = new Date();
                              start.setHours(start.getHours() + 2, 0, 0, 0);
                              saveCalendarEvent(
                                {
                                  title: t.task,
                                  description: `Action item from ${meetingName}`,
                                  startTime: start,
                                  endTime: new Date(start.getTime() + 1800_000),
                                  color: "blue",
                                  category: "Tasks",
                                  status: "confirmed",
                                  reminder: true,
                                  reminderMinutes: 15,
                                },
                                calendarKeyFor(activeWorkspaceId),
                                activeWorkspaceId
                              );
                              onToast?.("Added action item to Calendar");
                            }}
                            className="p-1.5 rounded-lg border border-[var(--border)] text-[var(--secondary)] hover:text-[var(--text)] cursor-pointer"
                            title="Schedule in Calendar"
                          >
                            <CalendarDays size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setTasks((prev) => prev.filter((x) => x.id !== t.id))}
                            className="p-1.5 rounded-lg text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer"
                            title="Remove task"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </motion.div>
            )}

            {activeTab === "highlights" && (
              <motion.div
                key="tab-highlights"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                className="space-y-2"
              >
                {highlightedLines.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--panel)]/50 p-8 text-center text-xs text-[var(--muted)]">
                    Star lines in the Transcript tab to pin key decisions and highlights here.
                  </div>
                ) : (
                  highlightedLines.map((h) => (
                    <div key={h.id} className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs space-y-1">
                      <div className="font-semibold text-[var(--text)]">{h.speaker} · {h.time}</div>
                      <div className="text-[var(--secondary)]">{h.text}</div>
                    </div>
                  ))
                )}
              </motion.div>
            )}

            {activeTab === "timeline" && (
              <motion.div
                key="tab-timeline"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                className="space-y-2"
              >
                {timelineEvents.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--panel)]/50 p-8 text-center text-xs text-[var(--muted)]">
                    Session activity (Wispr Flow captures, AI summaries, DB saves) will appear here.
                  </div>
                ) : (
                  timelineEvents.map((ev) => (
                    <div key={ev.id} className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 py-2 text-xs">
                      <span className="text-[var(--text)]">{ev.label}</span>
                      <span className="text-[var(--muted)] tabular-nums">{ev.time}</span>
                    </div>
                  ))
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Right Sidebar: Participants, Wispr Flow Settings & Linked Pages */}
        <aside className="rounded-2xl border border-[var(--border)] bg-[var(--surface)]/70 p-5 space-y-5 text-xs lg:sticky lg:top-4">
          <div className="space-y-2">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)] flex items-center gap-1.5">
              <Users size={12} />
              <span>Participants ({participants.length})</span>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newParticipant.trim()) return;
                setParticipants((prev) => [...prev, newParticipant.trim()]);
                setNewParticipant("");
              }}
              className="flex gap-1.5"
            >
              <input
                type="text"
                value={newParticipant}
                onChange={(e) => setNewParticipant(e.target.value)}
                placeholder="Add participant..."
                className="flex-1 rounded-xl border border-[var(--border)] bg-[var(--panel)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none"
              />
              <button
                type="submit"
                disabled={!newParticipant.trim()}
                className="rounded-full border border-[var(--border)] bg-[var(--panel)] px-3 py-1.5 text-xs font-medium text-[var(--text)] disabled:opacity-40 cursor-pointer"
              >
                Add
              </button>
            </form>
            {participants.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {participants.map((p) => (
                  <span
                    key={p}
                    className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--panel)] px-2.5 py-0.5 text-[11px] text-[var(--text)]"
                  >
                    <span>{p}</span>
                    <button
                      type="button"
                      onClick={() => setParticipants((prev) => prev.filter((x) => x !== p))}
                      className="text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                    >
                      <X size={10} />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2 pt-4 border-t border-[var(--border)]">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)] flex items-center gap-1.5">
                <Link2 size={12} />
                <span>Linked Pages</span>
              </span>
              <button
                type="button"
                onClick={() => setShowPagePicker((v) => !v)}
                className="p-1 rounded-lg text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                title="Link workspace page"
              >
                <Plus size={12} />
              </button>
            </div>

            {showPagePicker && (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-2 space-y-1 max-h-36 overflow-y-auto">
                {pages.filter((p) => !p.trashed).slice(0, 8).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      if (!linkedPages.some((lp) => lp.id === p.id)) {
                        setLinkedPages((prev) => [...prev, p]);
                      }
                      setShowPagePicker(false);
                    }}
                    className="w-full text-left px-2 py-1 rounded-lg hover:bg-[var(--hover)] text-[11px] text-[var(--text)] truncate cursor-pointer"
                  >
                    {p.title || "Untitled"}
                  </button>
                ))}
              </div>
            )}

            {linkedPages.length === 0 ? (
              <div className="text-[11px] text-[var(--muted)]">No pages linked yet.</div>
            ) : (
              <div className="space-y-1">
                {linkedPages.map((lp) => (
                  <div
                    key={lp.id}
                    className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--panel)] px-2.5 py-1.5 text-[11px]"
                  >
                    <span className="truncate font-medium text-[var(--text)]">{lp.title || "Untitled"}</span>
                    <button
                      type="button"
                      onClick={() => setLinkedPages((prev) => prev.filter((x) => x.id !== lp.id))}
                      className="text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                    >
                      <X size={11} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-[var(--border)] space-y-2">
            <button
              type="button"
              onClick={() => onNew("standup")}
              className="w-full rounded-full border border-[var(--border)] bg-[var(--panel)] hover:bg-[var(--hover)] px-3.5 py-2 text-xs font-medium text-[var(--text)] cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Sparkles size={12} />
              <span>Create Full Workspace Page</span>
            </button>
          </div>
        </aside>
      </div>
        </div>
      )}
    </div>
  );
}
