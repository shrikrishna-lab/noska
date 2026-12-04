import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  BookOpen,
  CalendarDays,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Edit3,
  FileText,
  Flag,
  Folder,
  Globe,
  Link2,
  Loader2,
  Lock,
  MessageSquare,
  Mic,
  MicOff,
  MoreHorizontal,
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
import { BrandIcon } from "../../components/BrandIcon";
import { uid } from "../../utils/helpers";
import { globalVoiceController, useVoiceController } from "../../lib/voice/voice-controller";
import {
  createMeeting,
  createMeetingFolder,
  deleteMeeting,
  loadMeetingFolders,
  subscribeMeetingFolders,
  updateMeeting,
  type MeetingFolder,
  type MeetingRecord,
} from "../../lib/meetingStore";
import { FolderGlyph } from "./FolderGlyph";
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
  mode?: "live" | "wispr_library" | "scratchpad";
  onModeChange?: (mode: "live" | "wispr_library" | "scratchpad") => void;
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
  syncError?: string;
}

const TABS = [
  { id: "notes", label: "Notes", icon: Edit3 },
  { id: "summary", label: "Summary", icon: BookOpen },
  { id: "transcript", label: "Transcript", icon: MessageSquare },
  { id: "tasks", label: "Tasks", icon: CheckSquare },
] as const;

type TabId = (typeof TABS)[number]["id"];

export const NOTE_TEMPLATES: Record<"standup" | "one_on_one" | "interview", { label: string; content: string }> = {
  standup: {
    label: "Standup",
    content: "## Yesterday\n- \n\n## Today\n- \n\n## Blockers\n- ",
  },
  one_on_one: {
    label: "1:1",
    content: "## Check-in\n- \n\n## Priorities & Feedback\n- \n\n## Next Steps\n- ",
  },
  interview: {
    label: "Interview",
    content: "## Role & Background\n- \n\n## Key Signals\n- \n\n## Questions & Concerns\n- \n\n## Recommendation\n- ",
  },
};

export function parseAiActionItems(summaryText: string): string[] {
  if (!summaryText.trim()) return [];
  const lines = summaryText.split(/\r?\n/);
  let inActionSection = false;
  const items: string[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const isHeading =
      /^(?:#{1,4}\s*|\*\*\s*)?(?:\d+\.\s*)?action\s*items?\b[:*\s]*$/i.test(line) ||
      /^action\s*items?\s*:/i.test(line);
    if (isHeading) {
      inActionSection = true;
      const inlineRest = line.replace(/^(?:#{1,4}\s*|\*\*\s*)?(?:\d+\.\s*)?action\s*items?\s*[:*\s]*/i, "").trim();
      if (inlineRest && !/^(none|n\/a|no action items)$/i.test(inlineRest)) {
        items.push(inlineRest.slice(0, 140));
      }
      continue;
    }

    if (inActionSection) {
      const isNextSection =
        /^#{1,4}\s+\S/.test(line) ||
        /^\*\*[A-Za-z][^*]{1,40}\*\*[:\s]*$/.test(line) ||
        /^\d+\.\s+(?:Executive Overview|Key Decisions|Follow-?ups?|Summary|Next Steps|Notes)\b/i.test(line);
      if (isNextSection) break;

      const bulletMatch = line.match(/^(?:[-*•]|\d+[.)])\s+(?:\[[ xX]\]\s*)?(.+)$/);
      if (bulletMatch) {
        const cleaned = bulletMatch[1].trim();
        if (cleaned && !/^(none|n\/a|no action items\.?)$/i.test(cleaned)) {
          items.push(cleaned.slice(0, 140));
        }
      }
    }
  }

  return items.slice(0, 8);
}

export function findNewWisprMeetingIds(remoteIds: string[], knownIds: Set<string>): string[] {
  const seen = new Set<string>();
  const fresh: string[] = [];
  for (const id of remoteIds) {
    if (!id || knownIds.has(id) || seen.has(id)) continue;
    seen.add(id);
    fresh.push(id);
  }
  return fresh;
}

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
  apiKey,
  nvidiaKey,
  pages = [],
  mode,
  onModeChange,
}: MeetingWorkspaceProps) {
  const [meetingName, setMeetingName] = useState(activeMeeting?.title || "New note");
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
  const [starredOnly, setStarredOnly] = useState(false);
  const [manualLine, setManualLine] = useState("");
  const [linkedPages, setLinkedPages] = useState<Page[]>(() =>
    activeMeeting?.pageId ? pages.filter((p) => p.id === activeMeeting.pageId) : []
  );
  const [showPagePicker, setShowPagePicker] = useState(false);

  // Wispr Flow Connector state
  const [flowCleanupEnabled, setFlowCleanupEnabled] = useState(true);
  const [appendFlowToNotes, setAppendFlowToNotes] = useState(true);
  const [isFlowPaused, setIsFlowPaused] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<"saved" | "saving" | "unsaved">("saved");
  const [folderId, setFolderId] = useState<string | undefined>(activeMeeting?.folderId);
  const [folders, setFolders] = useState<MeetingFolder[]>(() => loadMeetingFolders(activeWorkspaceId));
  const [showFolderPicker, setShowFolderPicker] = useState(false);
  const [folderDraft, setFolderDraft] = useState("");
  const [showSharePopover, setShowSharePopover] = useState(false);
  const [shareSearch, setShareSearch] = useState("");
  const [shareAccess, setShareAccess] = useState<"anyone" | "invited">("anyone");
  const currentMeetingIdRef = useRef<string | null>(activeMeeting?.id ?? null);
  const hasMountedRef = useRef(false);
  const suppressUnsavedRef = useRef(false);
  const hasAiProviderKey = Boolean(apiKey?.trim() || nvidiaKey?.trim() || aiManager.isConfigured());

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
  const [internalWorkspaceMode, setInternalWorkspaceMode] = useState<"live" | "wispr_library" | "scratchpad">("live");
  const workspaceMode = mode ?? internalWorkspaceMode;
  const setWorkspaceMode = useCallback(
    (next: "live" | "wispr_library" | "scratchpad") => {
      setInternalWorkspaceMode(next);
      onModeChange?.(next);
    },
    [onModeChange]
  );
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
  const [selectedWisprId, setSelectedWisprId] = useState<string | null>(null);
  const [wisprRowMenuId, setWisprRowMenuId] = useState<string | null>(null);
  const [showDetailsDrawer, setShowDetailsDrawer] = useState(false);
  const [openCaptureInfo, setOpenCaptureInfo] = useState<"wispr" | "noska" | null>(null);
  const [showLiveOverflow, setShowLiveOverflow] = useState(false);

  const selectedWisprSummary = useMemo(() => {
    if (wisprMeetings.length === 0) return null;
    return wisprMeetings.find((m) => m.id === selectedWisprId) ?? wisprMeetings[0];
  }, [wisprMeetings, selectedWisprId]);

  const groupedWisprMeetings = useMemo(() => {
    const groups: Array<{ key: string; label: string; items: WisprMeetingSummaryItem[] }> = [];
    const byKey = new Map<string, { label: string; items: WisprMeetingSummaryItem[] }>();
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);
    const sameDay = (a: Date, b: Date) =>
      a.getFullYear() === b.getFullYear() &&
      a.getMonth() === b.getMonth() &&
      a.getDate() === b.getDate();

    for (const m of wisprMeetings) {
      const d = new Date(m.startTime);
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      let label = d
        .toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" })
        .toUpperCase();
      if (sameDay(d, today)) {
        label = `TODAY, ${d.toLocaleDateString([], { month: "short", day: "numeric" }).toUpperCase()}`;
      } else if (sameDay(d, yesterday)) {
        label = `YESTERDAY, ${d.toLocaleDateString([], { month: "short", day: "numeric" }).toUpperCase()}`;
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
  }, [wisprMeetings]);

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
    currentMeetingIdRef.current = activeMeeting?.id ?? null;
    if (!activeMeeting) return;
    suppressUnsavedRef.current = true;
    setMeetingName(activeMeeting.title);
    setParticipants(activeMeeting.attendees || []);
    setLiveNotes(activeMeeting.notes || "");
    setSummaryContent(activeMeeting.summary || "");
    setFolderId(activeMeeting.folderId);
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
    setSaveStatus("saved");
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

  const insertTimestamp = useCallback(() => {
    const mins = Math.floor(elapsedRef.current / 60);
    const secs = elapsedRef.current % 60;
    const stamp = `${mins}:${String(secs).padStart(2, "0")}`;
    setLiveNotes((prev) => `${prev ? prev + "\n" : ""}• [${stamp}] `);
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
    onToast?.("Noska built-in mic active");
  };

  const handleStopNoskaCapture = () => {
    globalVoiceController.stop();
    setIsFlowPaused(false);
    onToast?.("Recording stopped");
  };

  const handlePrepareUpcomingWisprMeeting = (ev: WisprCalendarEventItem) => {
    setMeetingName(ev.title);
    if (ev.attendees.length > 0) setParticipants(ev.attendees);
    if (ev.preRead) {
      setLiveNotes((prev) => (prev.trim() ? prev : `Pre-read:\n${ev.preRead}`));
    }
    onToast?.(`Prepared "${ev.title}" — record in Wispr Flow, then import when it ends.`);
  };

  const handleGenerateSummary = async () => {
    if (!hasAiProviderKey) {
      onToast?.("Add an AI key in Settings to enable summaries");
      return;
    }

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

      const parsedItems = parseAiActionItems(result);
      if (parsedItems.length > 0) {
        setTasks(
          parsedItems.map((itemText, i) => ({
            id: uid(),
            task: itemText,
            owner: participants[0] || speakerLabel,
            priority: i < 2 ? "High" : "Medium",
            deadline: "This week",
            status: "Pending",
          }))
        );
      }
      onToast?.("AI summary generated");
    } catch (err: any) {
      onToast?.(err?.message || "Add an AI key in Settings to enable summaries");
    } finally {
      setSummaryLoading(false);
    }
  };

  const handleSaveToMeetingDb = useCallback(async (opts?: { silent?: boolean }) => {
    setIsSaving(true);
    setSaveStatus("saving");
    try {
      const payload = {
        title: meetingName.trim() || "New note",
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
        folderId,
      };

      const existingId = currentMeetingIdRef.current || activeMeeting?.id;
      if (existingId) {
        updateMeeting(existingId, payload, activeWorkspaceId);
        currentMeetingIdRef.current = existingId;
      } else {
        const nowIso = new Date().toISOString();
        const created = createMeeting(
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
        currentMeetingIdRef.current = created.id;
      }

      const { pageId } = await saveMeetingAsNoskaPage({
        meetingId: currentMeetingIdRef.current || `live-${Date.now()}`,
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
          activeWisprMeeting?.id || currentMeetingIdRef.current || pageId,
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

      setSaveStatus("saved");
      if (!opts?.silent) {
        onToast?.("Saved to DB & Noska page");
      }
    } catch {
      setSaveStatus("unsaved");
    } finally {
      setIsSaving(false);
    }
  }, [
    meetingName,
    participants,
    liveNotes,
    summaryContent,
    transcriptLines,
    tasks,
    linkedPages,
    activeMeeting?.id,
    activeMeeting?.startTime,
    activeMeeting?.durationMinutes,
    activeWorkspaceId,
    elapsedSeconds,
    activeWisprMeeting?.id,
    activeWisprMeeting?.startTime,
    activeWisprMeeting?.durationMinutes,
    activeWisprMeeting?.recordingUrl,
    onToast,
  ]);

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

  const buildMarkdownText = () =>
    [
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

  const handleCopyMarkdown = () => {
    void navigator.clipboard?.writeText(buildMarkdownText());
    onToast?.("Copied as Markdown");
  };

  const handleExportMarkdown = () => {
    const md = buildMarkdownText();
    const blob = new Blob([md], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${meetingName.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "meeting-notes"}.md`;
    a.click();
    URL.revokeObjectURL(url);
    onToast?.("Exported meeting notes");
  };

  const handleCopyShareLink = () => {
    const targetId = savedPageId || currentMeetingIdRef.current;
    const url = targetId
      ? `${window.location.origin}/?${savedPageId ? "page" : "meeting"}=${targetId}`
      : window.location.href;
    void navigator.clipboard?.writeText(url);
    onToast?.("Link copied");
  };

  const filteredTranscript = useMemo(() => {
    const q = transcriptSearch.trim().toLowerCase();
    return transcriptLines.filter((l) => {
      if (starredOnly && !l.starred) return false;
      if (!q) return true;
      return l.text.toLowerCase().includes(q) || l.speaker.toLowerCase().includes(q);
    });
  }, [transcriptLines, transcriptSearch, starredOnly]);

  const highlightedLines = useMemo(() => transcriptLines.filter((l) => l.starred), [transcriptLines]);
  const formatDuration = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

  const handleCopyPageLink = useCallback(() => {
    if (!savedPageId) return;
    const url = `${window.location.origin}/?page=${savedPageId}`;
    void navigator.clipboard?.writeText(url);
    onToast?.("Page link copied");
  }, [savedPageId, onToast]);

  // Mark unsaved on user edits & debounce autosave (1.5s)
  useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      return;
    }
    if (suppressUnsavedRef.current) {
      suppressUnsavedRef.current = false;
      return;
    }
    const hasContent = Boolean(
      liveNotes.trim() || summaryContent.trim() || transcriptLines.length > 0 || tasks.length > 0
    );
    if (!hasContent) return;
    setSaveStatus("unsaved");
    const timer = window.setTimeout(() => {
      void handleSaveToMeetingDb({ silent: true });
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [meetingName, liveNotes, summaryContent, transcriptLines, tasks, participants, handleSaveToMeetingDb]);

  // Keyboard shortcuts: Cmd/Ctrl+S (save), Cmd/Ctrl+Shift+T (insert timestamp)
  useEffect(() => {
    if (workspaceMode !== "live") return;
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      if (e.key.toLowerCase() === "s" && !e.shiftKey) {
        e.preventDefault();
        void handleSaveToMeetingDb();
      } else if (e.key.toLowerCase() === "t" && e.shiftKey) {
        e.preventDefault();
        insertTimestamp();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [workspaceMode, handleSaveToMeetingDb, insertTimestamp]);

  // Auto-import polling for new Wispr meetings (every 60s when connected)
  const knownWisprIdsRef = useRef<Set<string>>(new Set(wisprMeetings.map((m) => m.id)));
  useEffect(() => {
    for (const m of wisprMeetings) knownWisprIdsRef.current.add(m.id);
  }, [wisprMeetings]);

  useEffect(() => {
    if (!wisprConnected) return;
    let cancelled = false;
    const pollNewWisprMeetings = async () => {
      try {
        const res = await searchAllWisprMeetings({});
        if (cancelled) return;
        const freshIds = findNewWisprMeetingIds(
          res.meetings.map((m) => m.id),
          knownWisprIdsRef.current
        );
        if (freshIds.length === 0) return;

        let importedCount = 0;
        for (const id of freshIds.slice(0, 5)) {
          knownWisprIdsRef.current.add(id);
          try {
            const detail = await fetchWisprMeeting(id);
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
            importedCount++;
          } catch {
            // Skip individual fetch failure without breaking the batch
          }
        }
        setWisprMeetings(res.meetings);
        if (importedCount > 0) {
          onToast?.(`Imported ${importedCount} new meeting${importedCount > 1 ? "s" : ""} from Wispr`);
        }
      } catch {
        // Silent background poll failure
      }
    };
    const interval = window.setInterval(() => void pollNewWisprMeetings(), 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [wisprConnected, activeWorkspaceId, onToast]);

  return (
    <div className="space-y-6">
      {/* Mode Switcher (only shown when standalone; shifted to upper segment inside MeetingsHub) */}
      {(!onModeChange || activeWisprMeeting) && (
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-[11px]">
          {activeWisprMeeting && (
            <span className="inline-flex items-center gap-1 rounded-lg bg-[var(--panel)] border border-[var(--border)] px-2.5 py-0.5 text-[var(--secondary)]">
              <span>Pre-read: {activeWisprMeeting.preRead ? "Available" : "No pre-read"}</span>
            </span>
          )}
        </div>

        {!onModeChange && (
          <div className="ml-auto inline-flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-1">
            {([
              { id: "live" as const, label: "Live Note Taker" },
              { id: "wispr_library" as const, label: "Wispr Library" },
              { id: "scratchpad" as const, label: "Scratchpad" },
            ]).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setWorkspaceMode(m.id)}
                className={`relative rounded-lg px-3 py-1 text-xs transition-colors cursor-pointer shrink-0 ${
                  workspaceMode === m.id
                    ? "bg-[var(--surface)] text-[var(--text)] font-semibold shadow-2xs"
                    : "text-[var(--muted)] hover:text-[var(--text)] font-medium"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        )}
      </div>
      )}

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
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--text)] text-[var(--bg)] px-4 py-1.5 text-xs font-semibold hover:opacity-90 cursor-pointer"
                  >
                    <span>Connect Wispr Flow</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void refreshWisprConnectionAndMeetings()}
                    disabled={wisprLoading || wisprChecking}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--panel)] cursor-pointer disabled:opacity-50"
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
                className="rounded-lg bg-[var(--text)] text-[var(--bg)] px-4 py-1.5 text-xs font-semibold disabled:opacity-40 cursor-pointer"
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
                    className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-0.5 text-[var(--secondary)] hover:text-[var(--text)] cursor-pointer"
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
              <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-10 text-center space-y-2.5">
                <p className="text-sm font-medium text-[var(--text)]">
                  {wisprConnected ? "No Wispr Notetaker meetings found" : "Wispr Flow is not connected"}
                </p>
                <p className="text-xs text-[var(--muted)] max-w-md mx-auto">
                  {wisprConnected
                    ? "Record a meeting in Wispr Notetaker on Mac/Windows with Cloud Sync on, or clear your search filters."
                    : "Connect with SSO (Google, Apple, Microsoft, or enterprise SSO) to read your Wispr Notetaker meetings."}
                </p>
              </div>
            ) : (
              <div className="space-y-6">
                {groupedWisprMeetings.map((group) => (
                  <div key={group.key} className="space-y-2">
                    <div className="px-1 text-[11px] font-semibold tracking-wider uppercase text-[var(--muted)]">
                      {group.label}
                    </div>
                    <div className="space-y-1">
                      {group.items.map((m) => {
                        const isSelected = selectedWisprSummary?.id === m.id;
                        const isMenuOpen = wisprRowMenuId === m.id;
                        return (
                          <div
                            key={m.id}
                            onClick={() => {
                              setSelectedWisprId(m.id);
                              if (wisprRowMenuId && wisprRowMenuId !== m.id) setWisprRowMenuId(null);
                            }}
                            className={`group relative flex items-center justify-between gap-3 rounded-xl px-3.5 py-3 transition cursor-pointer ${
                              isSelected
                                ? "bg-[var(--surface)] ring-1 ring-[var(--border)] shadow-xs"
                                : "hover:bg-[var(--surface)]/70"
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--panel)] text-[var(--secondary)]">
                                <FileText size={14} />
                              </div>
                              <div className="min-w-0">
                                <h4 className="text-sm font-medium text-[var(--text)] truncate">{m.title}</h4>
                                <p className="text-xs text-[var(--muted)] tabular-nums truncate">
                                  {new Date(m.startTime).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                                  {m.attendees.length > 0 ? ` · ${m.attendees.length} speaker${m.attendees.length > 1 ? "s" : ""}` : ""}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                disabled={wisprDetailLoading}
                                onClick={() => void handleOpenWisprMeeting(m)}
                                className="hidden sm:inline-flex items-center rounded-lg border border-[var(--border)] bg-[var(--panel)] px-3 py-1 text-[11px] font-medium text-[var(--text)] hover:bg-[var(--hover)] cursor-pointer disabled:opacity-50"
                              >
                                Import
                              </button>
                              <div className="relative">
                                <button
                                  type="button"
                                  onClick={() => setWisprRowMenuId(isMenuOpen ? null : m.id)}
                                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--panel)] hover:text-[var(--text)] transition cursor-pointer"
                                  title="Meeting actions"
                                >
                                  <MoreHorizontal size={14} />
                                </button>
                                {isMenuOpen && (
                                  <div className="absolute right-0 top-8 z-30 w-44 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1.5 shadow-lg space-y-0.5">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setWisprRowMenuId(null);
                                        void handleOpenWisprMeeting(m);
                                      }}
                                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-[var(--text)] hover:bg-[var(--panel)] cursor-pointer"
                                    >
                                      <Download size={12} />
                                      <span>Open Notes &amp; Transcript</span>
                                    </button>
                                    {m.recordingUrl && (
                                      <a
                                        href={m.recordingUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        onClick={() => setWisprRowMenuId(null)}
                                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-[var(--text)] hover:bg-[var(--panel)]"
                                      >
                                        <Play size={12} />
                                        <span>Open Recording</span>
                                      </a>
                                    )}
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

          {/* Right Detail Panel (Wispr Flow-inspired) */}
          <aside className="lg:border-l border-[var(--border)] lg:pl-6 space-y-5 lg:sticky lg:top-4">
            {selectedWisprSummary ? (
              <>
                <div className="space-y-1">
                  <h4 className="text-base font-semibold text-[var(--text)] leading-snug">
                    {selectedWisprSummary.title}
                  </h4>
                  <div className="text-xs text-[var(--muted)] tabular-nums">
                    {new Date(selectedWisprSummary.startTime).toLocaleDateString([], {
                      weekday: "short",
                      month: "short",
                      day: "numeric",
                    })}
                    {" · "}
                    {new Date(selectedWisprSummary.startTime).toLocaleTimeString([], {
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={wisprDetailLoading}
                    onClick={() => void handleOpenWisprMeeting(selectedWisprSummary)}
                    className="rounded-lg bg-[var(--text)] text-[var(--bg)] px-4 py-1.5 text-xs font-semibold hover:opacity-90 cursor-pointer disabled:opacity-50"
                  >
                    {wisprDetailLoading ? "Importing..." : "Import into Editor"}
                  </button>
                  {selectedWisprSummary.recordingUrl && (
                    <a
                      href={selectedWisprSummary.recordingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--panel)]"
                    >
                      Recording
                    </a>
                  )}
                </div>

                <div className="space-y-1.5 border-t border-[var(--border)] pt-4">
                  <div className="text-[10px] font-semibold tracking-wider uppercase text-[var(--muted)]">
                    Overview
                  </div>
                  <p className="text-xs text-[var(--secondary)] leading-relaxed">
                    {selectedWisprSummary.summary || "No summary available yet. Import into the editor to inspect full notes and transcript."}
                  </p>
                </div>

                {selectedWisprSummary.attendees.length > 0 && (
                  <div className="space-y-2 border-t border-[var(--border)] pt-4">
                    <div className="text-[10px] font-semibold tracking-wider uppercase text-[var(--muted)]">
                      Attendees
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedWisprSummary.attendees.map((a, idx) => (
                        <span
                          key={`${a.name}-${idx}`}
                          className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-0.5 text-[11px] text-[var(--secondary)]"
                        >
                          {a.name}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </>
            ) : (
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
            )}

            {wisprTasks.length > 0 && (
              <div className="space-y-2.5 border-t border-[var(--border)] pt-4">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-semibold tracking-wider uppercase text-[var(--muted)]">
                    Wispr Tasks ({wisprTasks.length})
                  </span>
                  <span className="text-[10px] text-[var(--muted)]">Two-way sync</span>
                </div>
                <div className="space-y-1.5 max-h-56 overflow-y-auto">
                  {wisprTasks.map((wt) => (
                    <div key={wt.id} className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2 text-xs">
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
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--panel)] cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw size={12} className={scratchpadLoading ? "animate-spin" : ""} />
                  <span>Refresh</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void ecosystemManager.connectEcosystem("wispr-flow", "oauth")}
                  className="rounded-lg bg-[var(--text)] text-[var(--bg)] px-4 py-1.5 text-xs font-semibold cursor-pointer"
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
              className="rounded-lg bg-[var(--text)] text-[var(--bg)] px-4 py-1.5 text-xs font-semibold disabled:opacity-40 cursor-pointer"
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
            <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-10 text-center text-xs text-[var(--muted)] space-y-3">
              <div className="space-y-1.5">
                <p className="text-sm font-medium text-[var(--text)]">
                  {wisprConnected ? "No Scratchpad notes found" : "Connect Wispr Flow to view your Scratchpad notes"}
                </p>
                <p className="max-w-md mx-auto leading-relaxed">
                  Wispr MCP only exposes Scratchpad notes with Cloud Sync enabled — dictation history and Notetaker chats are not exposed by Wispr&apos;s server.
                </p>
              </div>
              <div className="flex items-center justify-center gap-2">
                {wisprConnected && (
                  <button
                    type="button"
                    disabled={scratchpadLoading}
                    onClick={() => void refreshScratchpad()}
                    className="rounded-lg border border-[var(--border)] bg-[var(--panel)] px-3.5 py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--hover)] cursor-pointer disabled:opacity-50"
                  >
                    Refresh Scratchpad
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setWorkspaceMode("live")}
                  className="rounded-lg bg-[var(--text)] text-[var(--bg)] px-4 py-1.5 text-xs font-semibold hover:opacity-90 cursor-pointer"
                >
                  Start Live Note
                </button>
              </div>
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
                        className="rounded-lg border border-[var(--border)] bg-[var(--panel)] px-3 py-1 text-[11px] font-medium text-[var(--text)] hover:bg-[var(--hover)] cursor-pointer"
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
        <div className="space-y-5">
          {/* Top Bar: Meeting Title + Single Primary Action + Secondary Overflow */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0 space-y-1">
              <input
                type="text"
                value={meetingName === "New note" || meetingName === "Untitled Meeting" ? "" : meetingName}
                onChange={(e) => setMeetingName(e.target.value)}
                onBlur={() => {
                  if (!meetingName.trim()) setMeetingName("New note");
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.currentTarget.blur();
                }}
                placeholder="New note"
                className="w-full bg-transparent font-serif text-2xl sm:text-[26px] font-normal tracking-tight text-[var(--text)] placeholder:text-[var(--muted)] outline-none cursor-text"
              />
              <div className="relative flex flex-wrap items-center gap-2 pt-1">
                <span className="inline-flex items-center rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs font-medium text-[var(--secondary)]">
                  {(() => {
                    const raw = activeWisprMeeting?.startTime || activeMeeting?.startTime;
                    if (!raw) return "Today";
                    const d = new Date(raw);
                    const now = new Date();
                    const sameDay =
                      d.getFullYear() === now.getFullYear() &&
                      d.getMonth() === now.getMonth() &&
                      d.getDate() === now.getDate();
                    return sameDay
                      ? "Today"
                      : d.toLocaleDateString([], { month: "short", day: "numeric" });
                  })()}
                </span>
                {(() => {
                  const assignedFolder = folders.find((f) => f.id === folderId);
                  return (
                    <button
                      type="button"
                      onClick={() => {
                        setFolders(loadMeetingFolders(activeWorkspaceId));
                        setShowFolderPicker((v) => !v);
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs transition cursor-pointer ${
                        assignedFolder
                          ? "border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] font-medium"
                          : "border border-dashed border-[var(--border)] bg-transparent text-[var(--secondary)] hover:border-[var(--text)]/40 hover:text-[var(--text)]"
                      }`}
                    >
                      {assignedFolder ? (
                        <FolderGlyph color={assignedFolder.color} size={18} />
                      ) : (
                        <Folder size={12} />
                      )}
                      <span>{assignedFolder ? assignedFolder.name : "Add folder"}</span>
                    </button>
                  );
                })()}
                {showFolderPicker && (
                  <div className="absolute left-0 top-9 z-30 w-56 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2 shadow-lg space-y-1.5">
                    {folders.length === 0 ? (
                      <div className="px-2 py-1 text-[11px] text-[var(--muted)]">
                        No folders yet. Create one below.
                      </div>
                    ) : (
                      <div className="max-h-40 overflow-y-auto space-y-0.5">
                        {folders.map((folder) => {
                          const isSelected = folderId === folder.id;
                          return (
                            <button
                              key={folder.id}
                              type="button"
                              onClick={() => {
                                const nextId = isSelected ? undefined : folder.id;
                                setFolderId(nextId);
                                if (currentMeetingIdRef.current) {
                                  updateMeeting(currentMeetingIdRef.current, { folderId: nextId }, activeWorkspaceId);
                                }
                                setShowFolderPicker(false);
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
                        if (!folderDraft.trim()) return;
                        const created = createMeetingFolder(folderDraft, activeWorkspaceId);
                        setFolders(loadMeetingFolders(activeWorkspaceId));
                        setFolderId(created.id);
                        if (currentMeetingIdRef.current) {
                          updateMeeting(currentMeetingIdRef.current, { folderId: created.id }, activeWorkspaceId);
                        }
                        setFolderDraft("");
                        setShowFolderPicker(false);
                        onToast?.(`Added to "${created.name}"`);
                      }}
                      className="flex items-center gap-1 border-t border-[var(--border)] pt-1.5"
                    >
                      <input
                        type="text"
                        value={folderDraft}
                        onChange={(e) => setFolderDraft(e.target.value)}
                        placeholder="New folder..."
                        className="flex-1 min-w-0 rounded-lg border border-[var(--border)] bg-[var(--panel)] px-2 py-1 text-xs text-[var(--text)] outline-none"
                      />
                      <button
                        type="submit"
                        disabled={!folderDraft.trim()}
                        className="rounded-lg bg-[var(--text)] text-[var(--bg)] px-2 py-1 text-[11px] font-medium disabled:opacity-40 cursor-pointer"
                      >
                        Add
                      </button>
                    </form>
                  </div>
                )}
              </div>
              {(voice.isListening || voice.connectionState === "needs_attention" || saveStatus !== "saved") && (
                <div className="flex items-center gap-2.5 text-xs text-[var(--muted)]">
                  {(voice.isListening || voice.connectionState === "needs_attention") && (
                    <span className={`inline-flex items-center gap-1.5 font-medium ${
                      voice.connectionState === "needs_attention"
                        ? "text-rose-500"
                        : "text-emerald-600 dark:text-emerald-400"
                    }`}>
                      <span className={`size-1.5 rounded-full ${
                        voice.connectionState === "needs_attention"
                          ? "bg-rose-500"
                          : "bg-emerald-500 animate-pulse"
                      }`} />
                      {voice.isListening
                        ? isFlowPaused
                          ? "Paused"
                          : `Listening ${formatDuration(elapsedSeconds)}`
                        : "Mic blocked"}
                    </span>
                  )}
                  {saveStatus !== "saved" && (
                    <span className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--panel)] px-2 py-0.5 text-[10px] font-medium text-[var(--muted)]">
                      {saveStatus === "saving" ? (
                        <>
                          <Loader2 size={10} className="animate-spin" />
                          <span>Saving…</span>
                        </>
                      ) : (
                        <>
                          <span className="size-1.5 rounded-full bg-amber-500" />
                          <span>Unsaved</span>
                        </>
                      )}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Primary CTA + Quiet Secondary Actions */}
            <div className="flex items-center gap-2 flex-wrap">
              {voice.connectionState === "needs_attention" && (
                <button
                  type="button"
                  onClick={() => void globalVoiceController.requestMicPermissionAgain()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-600 dark:text-rose-300 cursor-pointer"
                >
                  <MicOff size={13} />
                  <span>Enable Mic</span>
                </button>
              )}

              <button
                type="button"
                disabled={isSaving}
                onClick={() => void handleSaveToMeetingDb()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--panel)]/80 hover:bg-[var(--panel)] px-3 py-1.5 text-xs font-medium text-[var(--text)] transition cursor-pointer disabled:opacity-50"
              >
                <Save size={13} />
                <span>{isSaving ? "Saving..." : "Save"}</span>
              </button>

              <button
                type="button"
                disabled={summaryLoading || !hasAiProviderKey}
                onClick={() => void handleGenerateSummary()}
                title={
                  !hasAiProviderKey
                    ? "Add an AI key in Settings to enable summaries"
                    : "Generate AI summary"
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--panel)]/80 hover:bg-[var(--panel)] px-3 py-1.5 text-xs font-medium text-[var(--text)] transition disabled:opacity-50 cursor-pointer"
              >
                {summaryLoading ? <Loader2 size={13} className="animate-spin" /> : <Wand2 size={13} />}
                <span>Summarize</span>
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setShowSharePopover(false);
                    setShowLiveOverflow((v) => !v);
                  }}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--secondary)] hover:bg-[var(--panel)] hover:text-[var(--text)] transition cursor-pointer"
                  title="More actions"
                >
                  <MoreHorizontal size={15} />
                </button>
                {showLiveOverflow && (
                  <div className="absolute right-0 top-10 z-30 w-52 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-1.5 shadow-xl space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setShowLiveOverflow(false);
                        handleCopyMarkdown();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[var(--text)] hover:bg-[var(--panel)] cursor-pointer"
                    >
                      <Copy size={13} className="text-[var(--secondary)]" />
                      <span>Copy as Markdown</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowLiveOverflow(false);
                        handleExportMarkdown();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[var(--text)] hover:bg-[var(--panel)] cursor-pointer"
                    >
                      <Download size={13} className="text-[var(--secondary)]" />
                      <span>Export Markdown</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowLiveOverflow(false);
                        onNew("standup");
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[var(--text)] hover:bg-[var(--panel)] cursor-pointer"
                    >
                      <Sparkles size={13} className="text-[var(--secondary)]" />
                      <span>Create Workspace Page</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowLiveOverflow(false);
                        setShowDetailsDrawer((v) => !v);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[var(--text)] hover:bg-[var(--panel)] cursor-pointer"
                    >
                      <Users size={13} className="text-[var(--secondary)]" />
                      <span>{showDetailsDrawer ? "Hide Participants & Links" : "Participants & Links"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowLiveOverflow(false);
                        onToast?.("Report submitted for this note");
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[var(--text)] hover:bg-[var(--panel)] cursor-pointer"
                    >
                      <Flag size={13} className="text-[var(--secondary)]" />
                      <span>Report</span>
                    </button>
                    <div className="my-1 border-t border-[var(--border)]" />
                    <button
                      type="button"
                      onClick={() => {
                        setShowLiveOverflow(false);
                        if (currentMeetingIdRef.current) {
                          deleteMeeting(currentMeetingIdRef.current, activeWorkspaceId);
                          currentMeetingIdRef.current = null;
                        }
                        setMeetingName("New note");
                        setLiveNotes("");
                        setSummaryContent("");
                        setTranscriptLines([]);
                        setTasks([]);
                        setFolderId(undefined);
                        setSaveStatus("saved");
                        onToast?.("Note deleted");
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <Trash2 size={13} />
                      <span>Delete</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Split Share | Copy link control + Share notes popover */}
              <div className="relative">
                <div className="inline-flex items-center rounded-xl bg-[var(--panel)] border border-[var(--border)] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => {
                      setShowLiveOverflow(false);
                      setShowSharePopover((v) => !v);
                    }}
                    className="px-3 py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--hover)] transition cursor-pointer"
                  >
                    Share
                  </button>
                  <span className="h-4 w-px bg-[var(--border)]" />
                  <button
                    type="button"
                    onClick={handleCopyShareLink}
                    title="Copy link"
                    aria-label="Copy share link"
                    className="px-2.5 py-1.5 text-[var(--secondary)] hover:bg-[var(--hover)] hover:text-[var(--text)] transition cursor-pointer"
                  >
                    <Link2 size={13} />
                  </button>
                </div>

                {showSharePopover && (
                  <div className="absolute right-0 top-11 z-30 w-80 sm:w-96 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-xl space-y-4">
                    <div className="text-sm font-semibold text-[var(--text)]">Share notes</div>

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const target = shareSearch.trim();
                        if (!target) return;
                        if (!participants.includes(target)) {
                          setParticipants((prev) => [...prev, target]);
                        }
                        setShareSearch("");
                        onToast?.(`Shared with ${target}`);
                      }}
                      className="flex items-center gap-2"
                    >
                      <input
                        type="text"
                        value={shareSearch}
                        onChange={(e) => setShareSearch(e.target.value)}
                        placeholder="Search people or emails"
                        className="h-9 flex-1 rounded-xl border border-[var(--border)] bg-[var(--panel)]/50 px-3 text-xs text-[var(--text)] placeholder:text-[var(--muted)] outline-none focus:border-[var(--text)]/40 focus:bg-[var(--surface)]"
                      />
                      <button
                        type="submit"
                        disabled={!shareSearch.trim()}
                        className="h-9 rounded-xl bg-[var(--text)] text-[var(--bg)] px-3.5 text-xs font-semibold hover:opacity-90 disabled:opacity-40 transition cursor-pointer"
                      >
                        Share
                      </button>
                    </form>

                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--text)] text-[var(--bg)] text-xs font-semibold">
                          N
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-[var(--text)] truncate">
                            Workspace Owner (you)
                          </div>
                          <div className="text-[11px] text-[var(--muted)] truncate">
                            {participants.length > 0
                              ? `Shared with ${participants.length} ${participants.length === 1 ? "person" : "people"}`
                              : "Private to your workspace"}
                          </div>
                        </div>
                      </div>
                      <span className="text-xs text-[var(--muted)] shrink-0">Owner</span>
                    </div>

                    <div className="flex items-center justify-between gap-3 border-t border-[var(--border)] pt-3">
                      <div className="space-y-0.5 min-w-0">
                        <button
                          type="button"
                          onClick={() => setShareAccess((a) => (a === "anyone" ? "invited" : "anyone"))}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text)] hover:opacity-80 cursor-pointer"
                        >
                          {shareAccess === "anyone" ? <Globe size={13} /> : <Lock size={13} />}
                          <span>{shareAccess === "anyone" ? "Anyone with the link" : "Only invited people"}</span>
                          <ChevronDown size={12} className="text-[var(--muted)]" />
                        </button>
                        <p className="text-[11px] text-[var(--muted)]">
                          {shareAccess === "anyone"
                            ? "Can view summary. Invite for transcript access."
                            : "Only people added above can view."}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleCopyShareLink}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--panel)] px-2.5 py-1.5 text-xs font-medium text-[var(--text)] shrink-0 cursor-pointer"
                      >
                        <Copy size={12} />
                        <span>Copy link</span>
                      </button>
                    </div>

                    <div className="border-t border-[var(--border)] pt-3 space-y-2">
                      <div className="text-xs font-medium text-[var(--secondary)]">Shared folders</div>
                      {(() => {
                        const assignedFolder = folders.find((f) => f.id === folderId);
                        return (
                          <button
                            type="button"
                            onClick={() => {
                              setShowSharePopover(false);
                              setFolders(loadMeetingFolders(activeWorkspaceId));
                              setShowFolderPicker(true);
                            }}
                            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs transition cursor-pointer ${
                              assignedFolder
                                ? "border border-[var(--border)] bg-[var(--panel)] text-[var(--text)] font-medium"
                                : "border border-dashed border-[var(--border)] text-[var(--muted)] hover:border-[var(--text)]/40 hover:text-[var(--text)]"
                            }`}
                          >
                            {assignedFolder ? (
                              <FolderGlyph color={assignedFolder.color} size={16} />
                            ) : (
                              <Folder size={13} />
                            )}
                            <span>{assignedFolder ? assignedFolder.name : "Add folder"}</span>
                          </button>
                        );
                      })()}
                    </div>
                  </div>
                )}
              </div>

              {/* Prev / Next note navigation arrows */}
              <div className="hidden sm:inline-flex items-center gap-0.5 text-[var(--muted)]">
                <button
                  type="button"
                  onClick={() => setActiveTab((prev) => (prev === "summary" ? "notes" : prev === "transcript" ? "summary" : prev === "tasks" ? "transcript" : "notes"))}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[var(--panel)] hover:text-[var(--text)] transition cursor-pointer"
                  title="Previous section"
                >
                  <ChevronLeft size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab((prev) => (prev === "notes" ? "summary" : prev === "summary" ? "transcript" : prev === "transcript" ? "tasks" : "tasks"))}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[var(--panel)] hover:text-[var(--text)] transition cursor-pointer"
                  title="Next section"
                >
                  <ChevronRight size={14} />
                </button>
              </div>

              {!voice.isListening && (
                <div
                  className="relative inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] p-0.5"
                  onMouseLeave={() => setOpenCaptureInfo(null)}
                >
                  <button
                    type="button"
                    onMouseEnter={() => setOpenCaptureInfo("wispr")}
                    onClick={() => {
                      setCaptureMode("wispr");
                      setOpenCaptureInfo((prev) => (prev === "wispr" ? null : "wispr"));
                    }}
                    className={`relative inline-flex h-7 w-7 items-center justify-center rounded-full transition-colors cursor-pointer ${
                      captureMode === "wispr"
                        ? "bg-[var(--text)] text-[var(--bg)]"
                        : "text-[var(--secondary)] hover:text-[var(--text)]"
                    }`}
                    aria-label="Use Wispr Flow (Recommended)"
                  >
                    <BrandIcon id="wispr-flow" name="Wispr Flow" className="size-3.5" />
                    <span
                      className={`absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full ring-2 ring-[var(--surface)] ${
                        wisprReadiness.ready ? "bg-emerald-500" : "bg-amber-500"
                      }`}
                    />
                  </button>
                  <button
                    type="button"
                    onMouseEnter={() => setOpenCaptureInfo("noska")}
                    onClick={() => {
                      setCaptureMode("noska");
                      setOpenCaptureInfo((prev) => (prev === "noska" ? null : "noska"));
                    }}
                    className={`inline-flex h-7 w-7 items-center justify-center rounded-full transition-colors cursor-pointer ${
                      captureMode === "noska"
                        ? "bg-[var(--text)] text-[var(--bg)]"
                        : "text-[var(--secondary)] hover:text-[var(--text)]"
                    }`}
                    aria-label="Noska (built-in)"
                  >
                    <img src="/logo-256.webp" alt="Noska" className="size-3.5 rounded-sm object-contain" />
                  </button>

                  {/* Floating Tooltip Bubble (hover/click on Wispr or Noska icon) */}
                  <AnimatePresence>
                    {openCaptureInfo && (
                      <motion.div
                        key={`capture-tooltip-${openCaptureInfo}`}
                        initial={{ opacity: 0, y: 4, scale: 0.97 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 4, scale: 0.97 }}
                        transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                        className="absolute right-0 top-10 z-40 w-80 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-xl space-y-2.5 text-left"
                      >
                      <span
                        className={`absolute -top-1.5 h-3 w-3 rotate-45 border-l border-t border-[var(--border)] bg-[var(--surface)] ${
                          openCaptureInfo === "wispr" ? "right-10" : "right-2.5"
                        }`}
                      />
                      {openCaptureInfo === "wispr" ? (
                        <>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[var(--text)]">Use Wispr Flow</span>
                            <span className="rounded-lg bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                              Recommended
                            </span>
                          </div>
                          <p className="text-[11px] leading-relaxed text-[var(--secondary)]">
                            Better transcription, speaker detection, and full meeting record. Record in Wispr (Cloud Sync on), then import here.
                          </p>
                          {!wisprReadiness.ready ? (
                            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 space-y-1.5 text-[11px]">
                              {wisprReadiness.issues[0] && (
                                <>
                                  <div className="font-semibold text-amber-800 dark:text-amber-200">{wisprReadiness.issues[0].title}</div>
                                  <div className="text-amber-700 dark:text-amber-300">{wisprReadiness.issues[0].fix}</div>
                                </>
                              )}
                              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                {wisprReadiness.issues.some((i) => i.action === "connect" || i.action === "reconnect") && (
                                  <button
                                    type="button"
                                    onClick={() => void ecosystemManager.connectEcosystem("wispr-flow", "oauth")}
                                    className="rounded-lg bg-[var(--text)] text-[var(--bg)] px-2.5 py-1 text-[10.5px] font-semibold cursor-pointer"
                                  >
                                    {wisprReadiness.issues.some((i) => i.action === "reconnect") ? "Reconnect SSO" : "Connect SSO"}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={wisprCheckLoading}
                                  onClick={() => void recheckWisprCaptureReadiness(true)}
                                  className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[10.5px] font-medium text-[var(--text)] cursor-pointer disabled:opacity-50"
                                >
                                  {wisprCheckLoading ? "Checking..." : "Recheck"}
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="pt-2 border-t border-[var(--border)]/60 flex items-center justify-between gap-2 text-[11px]">
                              <span className="text-emerald-700 dark:text-emerald-300 font-medium">Wispr MCP ready</span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={wisprCheckLoading}
                                  onClick={() => void recheckWisprCaptureReadiness(true)}
                                  className="rounded-lg border border-[var(--border)] bg-[var(--panel)] px-2.5 py-0.5 text-[10.5px] text-[var(--text)] cursor-pointer"
                                >
                                  {wisprCheckLoading ? "..." : "Refresh"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenCaptureInfo(null);
                                    setWorkspaceMode("wispr_library");
                                  }}
                                  className="rounded-lg bg-[var(--text)] text-[var(--bg)] px-2.5 py-0.5 text-[10.5px] font-semibold cursor-pointer"
                                >
                                  Import
                                </button>
                              </div>
                            </div>
                          )}
                          {wisprUpcoming.length > 0 && (
                            <div className="pt-2 border-t border-[var(--border)]/60 space-y-1">
                              <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                                Upcoming in Wispr
                              </div>
                              {wisprUpcoming.slice(0, 2).map((ev) => (
                                <div key={ev.id} className="flex items-center justify-between gap-2 text-[11px]">
                                  <span className="truncate text-[var(--text)]">{ev.title}</span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenCaptureInfo(null);
                                      handlePrepareUpcomingWisprMeeting(ev);
                                    }}
                                    className="rounded-lg border border-[var(--border)] px-2 py-0.5 text-[10px] font-medium text-[var(--text)] hover:bg-[var(--panel)] shrink-0 cursor-pointer"
                                  >
                                    Prepare
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </>
                      ) : (
                        <>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[var(--text)]">Noska (built-in)</span>
                            <span className="rounded-lg bg-[var(--panel)] border border-[var(--border)] px-2 py-0.5 text-[10px] font-medium text-[var(--secondary)]">
                              In-browser
                            </span>
                          </div>
                          <p className="text-[11px] leading-relaxed text-[var(--secondary)]">
                            Direct browser speech capture (Web Speech API). Works anywhere including phone &amp; browser — no Wispr app required.
                          </p>
                          <div className="pt-1 flex justify-end">
                            <button
                              type="button"
                              onClick={() => {
                                setOpenCaptureInfo(null);
                                void handleStartNoskaCapture();
                              }}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--text)] text-[var(--bg)] px-3 py-1 text-[11px] font-semibold cursor-pointer"
                            >
                              <Mic size={11} />
                              <span>Start Notetaker</span>
                            </button>
                          </div>
                        </>
                      )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}

              <AnimatePresence mode="wait" initial={false}>
                {!voice.isListening ? (
                  <motion.div
                    key="capture-idle"
                    initial={{ opacity: 0, scale: 0.94 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.94 }}
                    transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                  >
                    {captureMode === "noska" ? (
                      <button
                        type="button"
                        onClick={() => void handleStartNoskaCapture()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--text)] text-[var(--bg)] px-4 py-1.5 text-xs font-semibold hover:opacity-90 transition cursor-pointer"
                      >
                        <Mic size={13} />
                        <span>Start Notetaker</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setWorkspaceMode("wispr_library")}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--text)] text-[var(--bg)] px-4 py-1.5 text-xs font-semibold hover:opacity-90 transition cursor-pointer"
                      >
                        <Download size={13} />
                        <span>Import from Wispr</span>
                      </button>
                    )}
                  </motion.div>
                ) : (
                  <motion.div
                    key="capture-recording"
                    initial={{ opacity: 0, scale: 0.9, y: 2 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.9, y: -2 }}
                    transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                    className="inline-flex items-center gap-2"
                  >
                    <button
                      type="button"
                      onClick={handleStopNoskaCapture}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--panel)] transition-colors cursor-pointer shadow-2xs"
                      title="Cancel capture"
                    >
                      <X size={14} />
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsFlowPaused((p) => !p)}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-rose-500/25 bg-rose-500/10 px-4 shadow-2xs cursor-pointer"
                      title={isFlowPaused ? "Resume capture" : "Pause capture"}
                    >
                      {[0, 1, 2, 3, 4].map((idx) => {
                        const raw = voice.frequencyLevels?.[idx] ?? (isFlowPaused ? 0.15 : 0.35 + ((idx % 3) * 0.2));
                        const height = isFlowPaused ? 5 : Math.max(6, Math.min(18, Math.round(raw * 20)));
                        return (
                          <motion.span
                            key={idx}
                            animate={{ height }}
                            transition={{ duration: 0.12 }}
                            className="w-1 rounded-full bg-rose-500"
                          />
                        );
                      })}
                    </button>

                    <button
                      type="button"
                      onClick={handleStopNoskaCapture}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--panel)] transition-colors cursor-pointer shadow-2xs"
                      title="Finish & keep notes"
                    >
                      <Check size={14} />
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

      {/* Subtle Live Interim Caption (only while speaking) */}
      <AnimatePresence>
        {voice.isListening && voice.interimText && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.14 }}
            className="px-1 text-xs italic text-[var(--muted)] truncate"
          >
            {voice.interimText}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Split Body */}
      <div
        className={
          showDetailsDrawer || participants.length > 0 || linkedPages.length > 0
            ? "grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] gap-6 items-start"
            : "space-y-4"
        }
      >
        {/* Left: Tabs + Content */}
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4 min-w-0">
          {/* Tab Strip */}
          <div className="flex items-center justify-between gap-3 border-b border-[var(--border)]">
            <div className="flex items-center gap-5">
              {TABS.map((t) => {
                const Icon = t.icon;
                const isActive = activeTab === t.id;
                const count =
                  t.id === "transcript"
                    ? transcriptLines.length
                    : t.id === "tasks"
                      ? tasks.length
                      : 0;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      if (saveStatus === "unsaved") {
                        void handleSaveToMeetingDb({ silent: true });
                      }
                      setActiveTab(t.id);
                    }}
                    className={`relative inline-flex items-center gap-1.5 pb-2.5 text-xs transition cursor-pointer shrink-0 border-b-2 -mb-px ${
                      isActive
                        ? "border-[var(--text)] text-[var(--text)] font-semibold"
                        : "border-transparent text-[var(--muted)] hover:text-[var(--text)] font-medium"
                    }`}
                  >
                    <Icon size={13} />
                    <span>{t.label}</span>
                    {count > 0 && (
                      <span className="text-[10px] tabular-nums text-[var(--muted)]">
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setShowDetailsDrawer((v) => !v)}
              className="inline-flex items-center gap-1.5 pb-2 text-[11px] font-medium text-[var(--muted)] hover:text-[var(--text)] transition cursor-pointer shrink-0"
              title="Toggle participants and linked pages"
            >
              <Users size={12} />
              <span>
                Participants & Links{participants.length + linkedPages.length > 0 ? ` (${participants.length + linkedPages.length})` : ""}
              </span>
            </button>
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
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--muted)]">
                      <span className="size-1.5 rounded-full bg-[var(--muted)]/60" />
                      <span>{activeWisprMeeting ? "Wispr read-only" : "Editable in Noska"}</span>
                    </span>
                    {!liveNotes.trim() && (
                      <div className="flex items-center gap-1.5 pl-1">
                        {(Object.keys(NOTE_TEMPLATES) as Array<keyof typeof NOTE_TEMPLATES>).map((tplKey) => (
                          <button
                            key={tplKey}
                            type="button"
                            onClick={() => setLiveNotes(NOTE_TEMPLATES[tplKey].content)}
                            className="rounded-lg border border-[var(--border)] bg-[var(--panel)]/70 hover:bg-[var(--panel)] hover:border-[var(--text)]/25 px-2.5 py-1 text-[11px] font-medium text-[var(--secondary)] hover:text-[var(--text)] transition cursor-pointer"
                          >
                            + {NOTE_TEMPLATES[tplKey].label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                <textarea
                  rows={13}
                  value={liveNotes}
                  onChange={(e) => setLiveNotes(e.target.value)}
                  onBlur={() => {
                    if (saveStatus === "unsaved") {
                      void handleSaveToMeetingDb({ silent: true });
                    }
                  }}
                  placeholder="Start built-in capture above, import a Wispr meeting, or type your notes, decisions, and action items here..."
                  className="w-full resize-none bg-transparent py-1 text-sm leading-relaxed text-[var(--text)] placeholder:text-[var(--muted)] outline-none"
                />
                <div className="flex items-center justify-between border-t border-[var(--border)] pt-3 text-[11px] text-[var(--muted)]">
                  <button
                    type="button"
                    onClick={insertTimestamp}
                    className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 -ml-2 font-medium text-[var(--secondary)] hover:bg-[var(--panel)] hover:text-[var(--text)] transition cursor-pointer"
                  >
                    <Plus size={12} />
                    <span>Insert timestamp</span>
                    <kbd className="rounded bg-[var(--shortcut-bg)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--shortcut-ink)]">
                      Ctrl+Shift+T
                    </kbd>
                  </button>
                  <span className="inline-flex items-center gap-1.5">
                    <kbd className="rounded bg-[var(--shortcut-bg)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--shortcut-ink)]">
                      Ctrl+S
                    </kbd>
                    <span>to save</span>
                  </span>
                </div>
              </motion.div>
            )}

            {activeTab === "summary" && (
              <motion.div
                key="tab-summary"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                className="space-y-4"
              >
                <div className="flex items-center justify-between rounded-xl bg-[var(--panel)] px-3.5 py-2 text-[11px] font-medium tracking-wider uppercase text-[var(--muted)]">
                  <span>
                    {summaryContent
                      ? `${Math.max(1, Math.ceil(summaryContent.split(/\s+/).length / 200))} MIN READ`
                      : "AI EXECUTIVE SUMMARY"}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {summaryContent && (
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(summaryContent);
                          onToast?.("Summary copied");
                        }}
                        className="inline-flex h-6 w-6 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--text)] transition cursor-pointer"
                        title="Copy summary"
                      >
                        <Copy size={12} />
                      </button>
                    )}
                  </div>
                </div>
                {!hasAiProviderKey && (
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 py-2 text-xs text-[var(--muted)]">
                    Add an AI key in Settings to enable summaries.
                  </div>
                )}
                {summaryContent ? (
                  <div className="py-1 text-sm leading-relaxed text-[var(--text)] whitespace-pre-wrap">
                    {summaryContent}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--panel)]/40 p-8 text-center text-xs text-[var(--muted)]">
                    Click "Generate Summary" to synthesize your notes and transcript into decisions and action items.
                  </div>
                )}
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    disabled={summaryLoading || !hasAiProviderKey}
                    onClick={() => void handleGenerateSummary()}
                    title={
                      !hasAiProviderKey
                        ? "Add an AI key in Settings to enable summaries"
                        : undefined
                    }
                    className="inline-flex items-center gap-1.5 rounded-full bg-[var(--text)] text-[var(--surface)] px-5 py-2 text-xs font-semibold hover:opacity-90 transition cursor-pointer disabled:opacity-45"
                  >
                    <Sparkles size={12} />
                    <span>{summaryContent ? "Update Summary" : "Generate Summary"}</span>
                  </button>
                </div>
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
                      className="h-8 w-full rounded-xl border border-[var(--border)] bg-[var(--panel)]/60 pl-8 pr-3 text-xs text-[var(--text)] placeholder:text-[var(--muted)] outline-none focus:border-[var(--text)]/40 focus:bg-[var(--surface)] transition"
                    />
                  </div>
                  <input
                    type="text"
                    value={speakerLabel}
                    onChange={(e) => setSpeakerLabel(e.target.value)}
                    placeholder="Active speaker"
                    className="h-8 w-32 rounded-xl border border-[var(--border)] bg-[var(--panel)]/60 px-3 text-xs text-[var(--text)] outline-none focus:border-[var(--text)]/40 focus:bg-[var(--surface)] transition"
                  />
                  <button
                    type="button"
                    onClick={() => setStarredOnly((v) => !v)}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition cursor-pointer ${
                      starredOnly
                        ? "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                        : "border-[var(--border)] bg-[var(--panel)]/60 text-[var(--secondary)] hover:bg-[var(--panel)] hover:text-[var(--text)]"
                    }`}
                  >
                    <Star size={12} className={starredOnly ? "fill-current" : ""} />
                    <span>Starred only{highlightedLines.length > 0 ? ` (${highlightedLines.length})` : ""}</span>
                  </button>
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
                    className="h-8 flex-1 rounded-xl border border-[var(--border)] bg-[var(--panel)]/60 px-3 text-xs text-[var(--text)] placeholder:text-[var(--muted)] outline-none focus:border-[var(--text)]/40 focus:bg-[var(--surface)] transition"
                  />
                  <button
                    type="submit"
                    disabled={!manualLine.trim()}
                    className="h-8 rounded-xl bg-[var(--text)] text-[var(--bg)] px-3.5 text-xs font-semibold hover:opacity-90 disabled:opacity-35 transition cursor-pointer"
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
                      let syncError: string | undefined;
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
                          syncError = "Couldn't sync to Wispr — retry";
                          onToast?.("Saved in Noska, but couldn't sync task to Wispr");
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
                          syncError,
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
                    No action items found. Add one manually or run AI Summary when action items are discussed.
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
                            onClick={async () => {
                              const nextDone = t.status !== "Done";
                              setTasks((prev) =>
                                prev.map((x) =>
                                  x.id === t.id
                                    ? { ...x, status: nextDone ? "Done" : "Pending", syncError: undefined }
                                    : x
                                )
                              );
                              if (t.wisprSynced && wisprConnected) {
                                try {
                                  await updateWisprTask({ taskId: t.id, completed: nextDone });
                                } catch {
                                  setTasks((prev) =>
                                    prev.map((x) =>
                                      x.id === t.id
                                        ? { ...x, syncError: "Couldn't sync to Wispr — retry" }
                                        : x
                                    )
                                  );
                                  onToast?.("Couldn't sync task status to Wispr");
                                }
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
                          <span className={`rounded-lg px-1.5 py-0.5 text-[9px] font-medium shrink-0 ${t.wisprSynced ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "bg-[var(--surface)] text-[var(--muted)]"}`}>
                            {t.wisprSynced ? "Wispr" : "Noska-only"}
                          </span>
                          {t.syncError && (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  if (t.wisprSynced) {
                                    await updateWisprTask({ taskId: t.id, completed: t.status === "Done" });
                                    setTasks((prev) =>
                                      prev.map((x) => (x.id === t.id ? { ...x, syncError: undefined } : x))
                                    );
                                  } else if (activeWisprMeeting) {
                                    const created = await addWisprTask({
                                      title: t.task,
                                      meetingId: activeWisprMeeting.id,
                                      assignee: t.owner !== "Unassigned" ? t.owner : undefined,
                                    });
                                    setTasks((prev) =>
                                      prev.map((x) =>
                                        x.id === t.id
                                          ? { ...x, id: created.id || t.id, wisprSynced: true, syncError: undefined }
                                          : x
                                      )
                                    );
                                  }
                                  onToast?.("Synced task to Wispr");
                                } catch {
                                  onToast?.("Retry failed — check Wispr connection");
                                }
                              }}
                              className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[10px] font-medium text-rose-600 dark:text-rose-300 hover:bg-rose-500/20 cursor-pointer shrink-0"
                            >
                              {t.syncError}
                            </button>
                          )}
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
          </AnimatePresence>
        </div>

        {/* Right Sidebar: Participants, Wispr Flow Settings & Linked Pages (Collapsible) */}
        {(showDetailsDrawer || participants.length > 0 || linkedPages.length > 0) && (
        <aside className="lg:border-l border-[var(--border)] lg:pl-6 space-y-5 text-xs lg:sticky lg:top-4">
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
                className="h-8 flex-1 rounded-xl border border-[var(--border)] bg-[var(--panel)]/60 px-2.5 text-xs text-[var(--text)] placeholder:text-[var(--muted)] outline-none focus:border-[var(--text)]/40 focus:bg-[var(--surface)] transition"
              />
              <button
                type="submit"
                disabled={!newParticipant.trim()}
                className="h-8 rounded-xl border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--panel)] px-3 text-xs font-medium text-[var(--text)] disabled:opacity-40 transition cursor-pointer"
              >
                Add
              </button>
            </form>
            {participants.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {participants.map((p) => (
                  <span
                    key={p}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--panel)] px-2.5 py-0.5 text-[11px] text-[var(--text)]"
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
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--panel)] px-3.5 py-2 text-xs font-medium text-[var(--text)] shadow-2xs transition cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Sparkles size={12} />
              <span>Create Full Workspace Page</span>
            </button>
          </div>
        </aside>
        )}
      </div>
        </div>
      )}
    </div>
  );
}
