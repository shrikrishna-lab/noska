import React, { useState, useEffect, useMemo, useRef } from "react";
import { useNotificationPlatform } from "../features/notifications/Provider";
import { requestNotificationOpen } from "../features/notifications/navigation";
import { isArchived, isUnread, type NotificationRecord } from "../features/notifications/types";
import AccessRequestInbox from "./collab/AccessRequestInbox";
import {
  CalendarViewSkeleton,
  CardsGridSkeleton,
  DailyJournalSkeleton,
  HomeDashboardSkeleton,
  NotificationInboxSkeleton,
  PagesListSkeleton,
} from "./ui/NoskaSkeletons";
import { usePrefersReducedMotion } from "./ui/loaderContract";
import { NoskaAITwinkleIcon, TimeFinderIcon } from "./ui/customActionIcons";
import { CalendarFilterChip, type CalendarFilterChipVariant } from "./calendar/CalendarFilterChip";
import { motion, AnimatePresence } from "framer-motion";
import {
  CalendarDays,
  Calendar,
  List,
  RefreshCw,
  ChevronDown,
  ChevronRight,
  ListChecks,
  Edit3,
  Pencil,
  Mic,
  SlidersHorizontal,
  X,
  Sparkles,
  CheckSquare,
  ArrowUpRight,
  Lock,
  Link2,
  Star,
  MoreHorizontal,
  Database,
  FileText,
  LayoutGrid,
  Table2,
  Search,
  Filter,
  ArrowDown,
  ArchiveRestore,
  Plus,
  Home,
  MessageSquare,
  Inbox,
  Store,
  HelpCircle,
  Trash2,
  ArrowUp,
  Copy,
  Languages,
  Loader2,
  SendHorizontal,
  Brain,
  CheckCircle2,
  ListTodo,
  BookOpen,
  Video,
  TrendingDown,
  AlertTriangle,
  Unlink,
  Clock3,
  Bell,
  Check,
  Play,
  Pause,
  Clock,
  CheckCheck,
  RotateCcw,
  RotateCw,
  Tag,
  Mail,
  Users,
  Building2,
  Folder,
  Globe,
  Layers,
  Flame,
  Minimize2,
  Maximize2,
  SkipBack,
  SkipForward,
  Zap,
  Activity,
  Target,
  Coffee,
  Trophy,
  Headphones,
  Volume2,
  VolumeX,
  Bot,
  ListOrdered,
  Waves,
  Compass,
  Radio,
  Disc3,
  Droplets,
  type LucideIcon
} from "lucide-react";
import { TactilePriorityPicker, TactileDuePicker, isTaskOverdue } from "./ui/TaskMetaPickers";
import { PageIcon } from "./PageIcon";
import { IconButton, Modal, ModalHeader, PearlButton } from "./ui";
import { GlassKpiCard } from "./ui/GlassKpiCard";
import { GlassTaskSection } from "./ui/GlassTaskSection";
import { GlassHeaderBar } from "./ui/GlassHeaderBar";
import {
  HeroProjectGridBanner,
  PeachReminderBanner,
  WeekDateScrubber,
  PastelProjectCard,
  ProjectGoalsInspectorModal,
  QuickJournalSection,
  DailyRoutineTimeline,
  WorkloadVelocityGauges,
  TodayMeetingWidget,
  MyTurnBentoGrid,
  NoskaIntelligenceHub,
  type RoutineItem,
  type ProjectCardData,
  type TodayMeetingItem,
  type VelocityMetric
} from "./ui/TactileTaskWidgets";
import type { BentoVectorType } from "./ui/TactileVectorLibrary";
import { recordUserActivity, analyzeUserPatterns, type IntelligenceReport } from "../lib/noskaIntelligence";
import { TeamInvitation } from "./ui/team-invitation";
import type { Event } from "./ui/event-manager";
import { expandRecurringEvents } from "../lib/calendar/recurrence";
import { useUser } from "@clerk/react";
import { MeetingScheduler } from "./ui/meeting-scheduler";
import { useTeams } from "../lib/TeamContext";
import { useCompany } from "../contexts/CompanyContext";
import { plainText, timeAgo, covers, uid, blockFor } from "../utils/helpers";
import {
  loadReminders,
  saveReminders,
  subscribeReminders,
  syncReminderToDb,
  deleteReminderFromDb,
  fetchRemindersFromDb,
  sendReminderEmail,
  addReminder,
  type InboxReminder,
} from "../lib/reminders";
import {
  calendarKeyFor,
  loadCalendarEvents,
  saveCalendarEvent,
  updateCalendarEvent,
  deleteCalendarEvent,
  fetchCalendarEventsFromDb,
  subscribeCalendarEvents,
  subscribeCalendarRealtime,
} from "../lib/calendarStore";
import { ecosystemManager } from "../lib/connections/ecosystemManager";
import {
  createGoogleCalendarEvent,
  deleteGoogleCalendarEvent,
  getSelectedGoogleCalendarIds,
  GoogleCalendarConflictError,
  isGoogleCalendarSyncStale,
  loadGoogleCalendarSyncStatus,
  searchGoogleCalendarEvents,
  setSelectedGoogleCalendarIds,
  subscribeGoogleCalendarSync,
  suggestGoogleCalendarTimes,
  syncGoogleCalendarEvents,
  updateGoogleCalendarEvent,
  type GoogleCalendarSyncStatus,
  type SuggestedTimeSlot,
} from "../lib/connections/googleCalendarSync";
import {
  loadMeetings,
  fetchMeetingsFromDb,
  subscribeMeetings,
  type MeetingRecord,
} from "../lib/meetingStore";
import { ensureNotificationPermission, sendAppNotification } from "../lib/desktop/notify";
import { useCalendarSync, useAutoPagesInCalendarSetting } from "../lib/calendarSync";
import { computeAnalytics } from "../features/study/LearningAnalytics";
import { curateWorkspace } from "../utils/curator";
import type { Page, AIChat } from "../lib/supabaseService";
import type { Block, LineageEntry } from "../../types/blocks";
import type { Tables } from "../../types/supabase";
import { CompanyWorkspace } from "./company/CompanyWorkspace";
import { WidgetDashboard } from "../platform/widgets";

// ── On-demand feature surfaces ──────────────────────────────────────────
// Every view below is reachable only from WorkspaceView's `view` switch, so
// none of them is needed to paint the default dashboard. Loading them with
// the module kept the entire workspace (calendar/company/agents/marketplace/
// support/…) inside the eagerly-parsed App chunk; these dynamic imports put
// each behind its own chunk that only downloads when the view is opened.
const MeetingWorkspace = React.lazy(() => import("../features/meeting/MeetingWorkspace"));
const MeetingsHub = React.lazy(() => import("../features/meeting/MeetingsHub"));
const MarketplacePage = React.lazy(() => import("../features/marketplace/MarketplacePage"));
const SupportTicketsView = React.lazy(() => import("../features/support/SupportTicketsView"));
const CreatorDashboard = React.lazy(() => import("../features/creator/CreatorDashboard"));
const AgentWorkspace = React.lazy(() => import("../features/agents/AgentWorkspace"));
const AutomationWorkspace = React.lazy(() => import("../features/automations/AutomationWorkspace"));
const CommandCenter = React.lazy(() => import("./ai/CommandCenter"));
const DailyWorkspace = React.lazy(() => import("../features/daily/DailyWorkspace"));
const SpacesManager = React.lazy(() => import("../features/spaces/SpacesManager"));
const EventManager = React.lazy(() =>
  import("./ui/event-manager").then((m) => ({ default: m.EventManager }))
);
const MonthCalendar = React.lazy(() => import("./MonthCalendar"));
const EditorialCalendarAgenda = React.lazy(() => import("./EditorialCalendarAgenda"));
const TimelineWorkspace = React.lazy(() => import("./TimelineWorkspace"));

function ViewLoadingFallback() {
  return <HomeDashboardSkeleton />;
}
import {
  GoalStepperCard,
  SocialHabitRaceCard,
  TeamOrbitHub,
  StackedTaskDispatcher,
  QuickScopeFilter,
  ProgressGoalsCard,
  type StackedTask
} from "./ui/WorkflowWidgets";

// `window.realtimeCollab` is declared as `unknown` in vite-env.d.ts
// (deliberately, to avoid a circular type dependency — see that file's
// comment) — narrow it at each read site, matching the established
// pattern in src/features/collab/CoThinking.tsx / src/components/Sidebar.tsx /
// src/components/Modals.tsx.
interface RealtimeCollabLike {
  getUser?: () => { userId?: string; userName?: string; userAvatar?: string } | undefined;
}

/** Task-like item derived from a page's `todo` blocks — the flatMap below
 * spreads a `Block` with three extra page-context fields. `Block`'s
 * `text`/`type` are already real fields on `BaseBlock`; `checked` isn't a
 * named field there (only reachable via `BaseBlock`'s index signature, so
 * it types as `unknown`), matching how every other already-migrated file
 * that reads `block.checked` treats it (src/components/editor/PagePeek.tsx). */
type TaskItem = Block & {
  pageTitle: string;
  pageIcon: string;
  pageId: string;
};

/** Workspace activity timeline entry — a page's `LineageEntry` plus the
 * three page-context fields spread on top in the `recentActivities` memo
 * below. */
type ActivityItem = LineageEntry & {
  pageId: string;
  pageTitle: string;
  pageIcon: string;
};

/** Tag-overlap "Suggested Connections" recommendation — a plain object
 * literal built in the `suggestedConnections` memo below, not tied to any
 * shared app-wide shape. */
interface ConnectionItem {
  p1Id: string;
  p1Title: string;
  p1Icon: string;
  p2Id: string;
  p2Title: string;
  p2Icon: string;
  reason: string;
}

/** `block.review` isn't a named field on `BaseBlock` (only reachable via
 * its index signature, typed `unknown`) — narrowed here the same way
 * src/features/spaced/SpacedRepetition.tsx's `ReviewState` narrows the
 * identical field for the identical spaced-repetition data. */
interface ReviewState {
  nextReview?: string;
}

/** `AIChat` (src/lib/supabaseService.ts) has no `title` field, only
 * `name` — but every chat-rendering call site below reads `chat.title`
 * anyway (a pre-existing gap, same category as CommandPalette.tsx's
 * documented dead `context` props). In practice `chat.title` is always
 * `undefined` here and every read falls through to a literal fallback
 * string ("AI chat"/"AI Chat"). Documented, not fixed — fixing it would
 * mean deciding whether to wire it to `chat.name` instead, which is a
 * real behavior change outside a type-only migration pass. */
type ChatDisplay = AIChat & { title?: string };

interface WorkspaceViewProps {
  view: string;
  pages: Page[];
  /** Signed-in user id — required for DB-backed agent persistence. */
  currentUserId?: string | null;
  /** Pages actually shared TO the current user (real page_permissions
   * grants) — kept separate from `pages` (owned pages) per App.tsx's
   * comment on its `sharedPages` state. Rendered in LibraryRoute's
   * "Shared with you" section. */
  sharedPages?: Page[];
  /** Invites still awaiting this user's accept/decline — rendered as
   * actionable cards in InboxRoute. */
  pendingInvites?: Tables<"page_invites">[];
  onAcceptInvite?: (inviteId: string) => void;
  onDeclineInvite?: (inviteId: string) => void;
  workspaceName?: string;
  /** Active workspace row id — scopes workspace-local extras (routines,
   * reflections, custom calendar events) per workspace. Null means the
   * legacy single-workspace shape: shared global keys. */
  activeWorkspaceId?: string | null;
  aiChats?: AIChat[];
  onSelect: (pageId: string) => void;
  onNew: (template: string) => void;
  onAI: () => void;
  onOpenChat?: (chatId: string) => void;
  onBlockPatch?: (pageId: string, blockId: string, patch: Record<string, unknown>) => void;
  onReview?: () => void;
  onToast?: (message: string) => void;
  apiKey?: string;
  aiProvider?: string;
  nvidiaKey?: string;
  onDuplicate?: (page: Page) => void;
  /** Switch workspace views (used by Command Center status navigation). */
  onView?: (view: string) => void;
  /** Live tool actions from App — lets agents actually execute page edits. */
  toolContext?: {
    currentPage?: Page;
    pages: Page[];
    actions: Record<string, (...args: never[]) => unknown>;
  };
}

export function WorkspaceView(props: WorkspaceViewProps) {
  const {
    view,
    pages,
    currentUserId,
    sharedPages = [],
    pendingInvites = [],
    onAcceptInvite,
    onDeclineInvite,
    workspaceName,
    activeWorkspaceId = null,
    aiChats = [],
    onSelect,
    onNew,
    onAI,
    onOpenChat,
    onToast,
    apiKey,
    aiProvider,
    nvidiaKey,
    onDuplicate,
    onView,
    onBlockPatch,
    toolContext,
  } = props;

  const userName = (window.realtimeCollab as RealtimeCollabLike | undefined)?.getUser?.()?.userName || "Workspace Creator";

  if (view === "daily" || view === "journal") return <React.Suspense fallback={<DailyJournalSkeleton />}><DailyWorkspace onToast={onToast || (() => {})} currentUserId={currentUserId} currentUsername={userName} workspaceId={activeWorkspaceId} /></React.Suspense>;
  if (view === "marketplace") return <React.Suspense fallback={<CardsGridSkeleton />}><MarketplacePage pages={pages} onDuplicate={onDuplicate || (() => {})} onToast={onToast} /></React.Suspense>;
  if (view === "support") return <React.Suspense fallback={<PagesListSkeleton />}><SupportTicketsView onToast={onToast} /></React.Suspense>;
  if (view === "creator") return <React.Suspense fallback={<CardsGridSkeleton />}><CreatorDashboard pages={pages} onToast={onToast} /></React.Suspense>;
  if (view === "agents") return <React.Suspense fallback={<CardsGridSkeleton />}><AgentWorkspace pages={pages} currentUserId={currentUserId} onToast={onToast} toolContext={toolContext} /></React.Suspense>;
  if (view === "automations") return <React.Suspense fallback={<PagesListSkeleton />}><AutomationWorkspace onToast={onToast} /></React.Suspense>;
  if (view === "commandCenter") return <React.Suspense fallback={<PagesListSkeleton />}><CommandCenter onToast={onToast} onNavigate={(v) => onView?.(v)} /></React.Suspense>;
  if (view === "library") return <LibraryRoute pages={pages} sharedPages={sharedPages} workspaceName={workspaceName} onSelect={onSelect} onNew={onNew} />;
  if (view === "tasks") {
    const tasks: TaskItem[] = pages.flatMap((page) => {
      const pageTasks: TaskItem[] = [];
      page.blocks.forEach((block) => {
        if (block.type === "todo") {
          pageTasks.push({ ...block, pageTitle: page.title, pageIcon: page.icon, pageId: page.id });
        } else if (block.type === "playful-todo" && Array.isArray(block.properties?.tasks)) {
          (block.properties.tasks as Array<{ id: string; title?: string; text?: string; completed?: boolean; status?: string }>).forEach((t) => {
            pageTasks.push({
              id: t.id || `${block.id}-${Math.random().toString(36).substr(2, 4)}`,
              type: "todo",
              text: t.title || t.text || "Untitled task",
              checked: Boolean(t.completed ?? (t.status === "completed")),
              pageTitle: page.title,
              pageIcon: page.icon,
              pageId: page.id,
            } as TaskItem);
          });
        }
      });
      return pageTasks;
    });
    return (
      <TasksRoute
        tasks={tasks}
        pages={pages}
        currentUserId={currentUserId}
        userName={userName}
        onSelect={onSelect}
        onNew={onNew}
        onBlockPatch={onBlockPatch}
        onToast={onToast}
        activeWorkspaceId={activeWorkspaceId}
      />
    );
  }
  if (view === "chats") return <ChatsRoute aiChats={aiChats} onAI={onAI} onOpenChat={onOpenChat} />;
  if (view === "meetings") {
    return (
      <MeetingsRoute
        pages={pages}
        activeWorkspaceId={activeWorkspaceId}
        onNew={onNew}
        onAI={onAI}
        onToast={onToast}
        apiKey={apiKey}
        aiProvider={aiProvider}
        nvidiaKey={nvidiaKey}
      />
    );
  }
  if (view === "meetingNote") return <MeetingNoteRoute onNew={onNew} onAI={onAI} onToast={onToast} apiKey={apiKey} aiProvider={aiProvider} nvidiaKey={nvidiaKey} pages={pages} />;
  // The rich Inbox route owns its scroll container (RouteShell) and merges
  // the live notification platform with invites + reminders.
  if (view === "inbox") return <InboxRoute pages={pages} onSelect={onSelect} onNew={onNew} onToast={onToast} pendingInvites={pendingInvites} onAcceptInvite={onAcceptInvite} onDeclineInvite={onDeclineInvite} />;
  if (view === "calendar") return <CalendarRoute pages={pages} onSelect={onSelect} onNew={onNew} onToast={onToast} activeWorkspaceId={activeWorkspaceId} />;
  if (view === "shared") return <SharedRoute sharedPages={sharedPages} onNew={onNew} onSelect={onSelect} onToast={onToast} />;
  if (view === "companyHome" || view === "companySettings") {
    return <React.Suspense fallback={<CardsGridSkeleton />}><CompanyWorkspace onBack={() => onView?.("home")} /></React.Suspense>;
  }
  if (view === "spaces") {
    return <React.Suspense fallback={<CardsGridSkeleton />}><SpacesManager onToast={onToast} /></React.Suspense>;
  }

  return <HomeDashboardRoute {...props} />;
}

function HomeDashboardRoute({
  view,
  pages,
  currentUserId,
  sharedPages = [],
  pendingInvites = [],
  onAcceptInvite,
  onDeclineInvite,
  workspaceName,
  aiChats = [],
  onSelect,
  onNew,
  onAI,
  onOpenChat,
  onBlockPatch,
  onReview,
  onToast,
  apiKey,
  aiProvider,
  nvidiaKey,
  onDuplicate,
  onView,
  toolContext}: WorkspaceViewProps) {
  const tasks: TaskItem[] = pages.flatMap((page) =>
    page.blocks
      .filter((block) => block.type === "todo")
      .map((block) => ({ ...block, pageTitle: page.title, pageIcon: page.icon, pageId: page.id }))
  );
  const recent = [...pages].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()).slice(0, 6);
  const calendarRows = [...pages].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  const templates = [
    { id: "blank", title: "Blank page", icon: "FileText", description: "Start a clean Noska-style page." },
    { id: "standup", title: "Meeting note", icon: "Mic", description: "Updates, blockers, and action items." },
    { id: "prd", title: "Task tracker", icon: "CheckSquare", description: "Goals, tasks, owners, and priorities." }
  ];

  // Spaced Repetition Due Cards Calculation
  const dueReviewsCount = React.useMemo(() => {
    let count = 0;
    const now = new Date().toISOString();
    for (const page of pages) {
      if (page.trashed) continue;
      for (const block of page.blocks || []) {
        const review = block.review as ReviewState | undefined;
        if (review) {
          if (!review.nextReview || review.nextReview <= now) {
            count++;
          }
        }
      }
    }
    return count;
  }, [pages]);

  // Aggregate Workspace Activity Timeline
  const recentActivities = React.useMemo(() => {
    const list: ActivityItem[] = [];
    for (const page of pages) {
      if (page.trashed) continue;
      for (const event of page.lineage || []) {
        list.push({
          pageId: page.id,
          pageTitle: page.title,
          pageIcon: page.icon,
          ...event
        });
      }
    }
    return list.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()).slice(0, 4);
  }, [pages]);

  // Tag-based Suggested Connections recommendation logic
  const suggestedConnections = React.useMemo(() => {
    const connections: ConnectionItem[] = [];
    const activePages = pages.filter((p) => !p.trashed && p.tags?.length > 0);
    for (let i = 0; i < activePages.length; i++) {
      for (let j = i + 1; j < activePages.length; j++) {
        const p1 = activePages[i];
        const p2 = activePages[j];
        const commonTags = p1.tags.filter((t) => p2.tags.includes(t));
        if (commonTags.length > 0) {
          connections.push({
            p1Id: p1.id,
            p1Title: p1.title,
            p1Icon: p1.icon,
            p2Id: p2.id,
            p2Title: p2.title,
            p2Icon: p2.icon,
            reason: `Both pages are tagged with "${commonTags[0]}"`
          });
        }
      }
    }
    return connections.slice(0, 2);
  }, [pages]);

  const formattedDate = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric"
  });

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  const [searchQuery, setSearchQuery] = useState("");
  const [filterActive, setFilterActive] = useState(false);

  // Real workspace task metrics — derived from live pages, never fabricated.
  const totalTasksCount = tasks.length;
  const completedTasksCount = tasks.filter(t => t.checked).length;
  const pendingTasksCount = tasks.filter(t => !t.checked).length;
  const highPriorityCount = tasks.filter(t => !t.checked && (t.text?.toLowerCase().includes("urgent") || t.text?.toLowerCase().includes("high") || t.text?.toLowerCase().includes("proposal"))).length;

  // Calculate real workspace word count across all active document blocks
  const totalWorkspaceWords = React.useMemo(() => {
    let words = 0;
    pages.forEach((page) => {
      if (page.trashed) return;
      page.blocks?.forEach((b) => {
        if (typeof b.text === "string") {
          words += b.text.trim().split(/\s+/).filter(Boolean).length;
        }
      });
    });
    return words;
  }, [pages]);

  // Today's tasks — strictly from real workspace to-do blocks.
  const todayTasksList = React.useMemo(() => {
    const sourceTasks = tasks;

    const list = sourceTasks.map((t) => ({
      id: `${t.pageId || 'p'}-${t.id}`,
      text: t.text || "Untitled task",
      checked: !!t.checked,
      priority: (t as any).priority || (t.text?.toLowerCase().includes("urgent") || t.text?.toLowerCase().includes("proposal") ? "high" : t.text?.toLowerCase().includes("review") ? "medium" : "low"),
      dateLabel: "Today",
      pageTitle: t.pageTitle,
      pageIcon: t.pageIcon,
      onToggle: () => {
        if (onBlockPatch && t.pageId) {
          onBlockPatch(t.pageId, t.id, { checked: !t.checked });
        }
      },
      onClick: () => {
        if (t.pageId) onSelect(t.pageId);
      }
    }));

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return list.filter(item => item.text.toLowerCase().includes(q) || item.pageTitle?.toLowerCase().includes(q));
    }
    return list;
  }, [tasks, searchQuery, onBlockPatch, onSelect, pages]);

  return (
    <section className="relative min-h-0 flex-1 overflow-y-auto bg-[var(--surface)] text-[var(--text)] p-6 sm:p-8 scrollbar-thin">
      {/* Luminous Soft Pastel Ambient Glow Drops */}
      <div className="pointer-events-none absolute -top-24 left-1/4 h-[420px] w-[420px] rounded-full bg-blue-400/15 blur-[90px]" />
      <div className="pointer-events-none absolute top-1/3 right-10 h-[380px] w-[380px] rounded-full bg-purple-400/15 blur-[90px]" />
      <div className="pointer-events-none absolute bottom-10 left-10 h-[340px] w-[340px] rounded-full bg-amber-300/15 blur-[90px]" />

      <div className="mx-auto max-w-6xl space-y-6 relative z-10">
        {/* Top Translucent Floating Search & Action Bar */}
        <GlassHeaderBar
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          placeholder="Search workspace, tasks, notes..."
          onToggleLayout={() => onToast?.("Grid layout toggled")}
          onToggleFilter={() => setFilterActive(prev => !prev)}
          filterActive={filterActive}
          onNewAction={() => onNew("blank")}
        />

        {/* Daily Journal Quick Banner */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          whileHover={{ y: -1 }}
          onClick={() => onView?.("daily")}
          className="group relative p-4 sm:p-5 rounded-2xl bg-[var(--surface)]/80 border border-[var(--border)] hover:border-[var(--muted)]/50 shadow-xs hover:shadow-md transition-all cursor-pointer flex items-center justify-between gap-4 select-none backdrop-blur-md"
        >
          <div className="flex items-center gap-4">
            <div className="w-11 h-11 rounded-xl bg-[var(--hover)] border border-[var(--border)] flex items-center justify-center text-[var(--text)] group-hover:scale-105 transition-transform">
              <BookOpen size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-[var(--text)]">
                  Today's Daily Journal & Flow
                </h3>
                <span className="px-2 py-0.5 rounded-lg bg-[var(--hover)] border border-[var(--border)] text-[var(--secondary)] text-[10.5px] font-medium flex items-center gap-1">
                  {new Date().toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}
                </span>
              </div>
              <p className="text-xs text-[var(--secondary)] mt-0.5">
                Capture today's reflection, complete tasks, track streaks, and view shared team check-ins.
              </p>
            </div>
          </div>
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={(e) => {
              e.stopPropagation();
              onView?.("daily");
            }}
            className="px-4 py-2 rounded-xl bg-[var(--text)] hover:opacity-90 text-[var(--bg)] text-xs font-semibold shrink-0 transition-opacity shadow-xs flex items-center gap-1.5 cursor-pointer"
          >
            <span>Open Journal</span>
            <ArrowUpRight size={14} />
          </motion.button>
        </motion.div>

        {/* 4 Soft Pastel Gradient Glass KPI Metric Cards (Matching reference mockup) */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
          className="grid grid-cols-2 lg:grid-cols-4 gap-4"
        >
          <GlassKpiCard
            count={totalTasksCount}
            label="Total tasks"
            variant="blue"
            badgeIcon={<FileText size={16} />}
            onClick={() => onView?.("tasks")}
          />
          <GlassKpiCard
            count={completedTasksCount}
            label="Completed"
            variant="green"
            badgeIcon={<Check size={17} strokeWidth={2.5} />}
            onClick={() => onView?.("tasks")}
          />
          <GlassKpiCard
            count={pendingTasksCount}
            label="Pending"
            variant="peach"
            badgeIcon={<Clock size={16} />}
            onClick={() => onView?.("tasks")}
          />
          <GlassKpiCard
            count={highPriorityCount}
            label="High Priority"
            variant="rose"
            badgeIcon={<AlertTriangle size={16} />}
            onClick={() => onView?.("tasks")}
          />
        </motion.div>

        {/* Today's Tasks Section (Matching reference mockup with 3D Folder) */}
        <GlassTaskSection
          title="Today's tasks"
          tasks={todayTasksList}
          onViewMore={() => onView?.("tasks")}
        />

        {/* Collaborative Milestones, Goals & Team Habits Section */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
          <GoalStepperCard
            userId={currentUserId}
            onStepClick={(step) => onToast?.(`Milestone step ${step} selected`)}
          />
          <ProgressGoalsCard
            userId={currentUserId}
            realCount={totalWorkspaceWords}
            onIncrement={(newVal) => onToast?.(`Goal updated: ${(newVal/1000).toFixed(1)}K!`)}
          />
          <SocialHabitRaceCard
            userId={currentUserId}
            userPoints={completedTasksCount * 5}
            onLogHabit={() => onToast?.("Habit streak logged! +5 points")}
          />
        </div>

        {/* Widget Platform — the primary widget surface. Personalization,
            availability and notification wiring live in
            src/platform/widgets (see WidgetDashboard). */}
        {view === "home" && (
          <WidgetDashboard
            pages={pages}
            sharedPages={sharedPages}
            pendingInvites={pendingInvites as unknown as Record<string, unknown>[]}
            currentUserId={currentUserId}
            currentUserName={(window.realtimeCollab as RealtimeCollabLike | undefined)?.getUser?.()?.userName}
            workspaceName={workspaceName}
            onSelect={onSelect}
            onNew={onNew}
            onAI={onAI}
            onOpenChat={onOpenChat}
            onBlockPatch={onBlockPatch}
            onView={onView}
            onToast={onToast}
          />
        )}

        {view === "chats" && (
          <Panel title="AI chat history">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div className="text-sm text-[var(--secondary)]">Open any saved conversation and continue exactly from there.</div>
              <PearlButton
                onClick={onAI}
                label="New chat"
                icon1={<Sparkles size={13} className="text-[var(--accent)]" />}
                icon2={<Sparkles size={13} className="text-[var(--accent)] fill-[var(--accent)]" />}
                background="var(--panel)"
                textColor="var(--text)"
                className="shrink-0"
              />
            </div>
            <div className="grid gap-2">
              {aiChats.length === 0 && <div className="rounded-md border border-dashed border-[var(--border-strong)] p-6 text-sm text-[var(--secondary)]">No AI chats yet. Start a chat and it will appear here.</div>}
              {aiChats.map((chat) => (
                <button key={chat.id} onClick={() => onOpenChat?.(chat.id)} className="rounded-md border border-[var(--border)] bg-[var(--surface)] p-3 text-left hover:border-[var(--accent)]">
                  <div className="flex items-center gap-2">
                    <MessageSquare size={15} className="text-[var(--secondary)]" />
                    <div className="min-w-0 flex-1 truncate text-sm font-medium text-[var(--text)]">{(chat as ChatDisplay).title || "AI chat"}</div>
                    <div className="text-[11px] text-[var(--muted)]">{timeAgo(chat.updatedAt)}</div>
                  </div>
                  <div className="mt-1 truncate text-xs text-[var(--secondary)]">{(chat.messages as Array<{ text?: string }>).slice(-1)[0]?.text || "Continue this conversation"}</div>
                </button>
              ))}
            </div>
          </Panel>
        )}

        {view === "calendar" && (
          <Panel title="Calendar">
            <CalendarGrid pages={calendarRows} onSelect={onSelect} />
          </Panel>
        )}

        {view === "meetings" && (
          <div className="grid gap-4 lg:grid-cols-[0.85fr_1.15fr]">
            <Panel title="Calendar connection">
              <div className="space-y-3 text-sm text-[var(--secondary)]">
                <div className="rounded-md border border-[var(--border)] bg-[var(--surface)] p-3">
                  <div className="font-medium text-[var(--text)]">Google Calendar</div>
                  <div className="mt-1 text-xs">Ready for connection UI. Events can be reviewed separately here.</div>
                  <button className="mt-3 rounded-md bg-[var(--accent)] px-3 py-2 text-xs font-medium text-white">Connect calendar</button>
                </div>
                <div className="rounded-md border border-[var(--border)] bg-[var(--surface)] p-3">
                  <div className="font-medium text-[var(--text)]">Meeting capture</div>
                  <div className="mt-1 text-xs">Create notes, agendas, and tasks without mixing them into normal pages until you choose.</div>
                </div>
              </div>
            </Panel>
            <Panel title="Upcoming meetings">
              <div className="grid gap-2">
                {["Design review", "Weekly standup", "Planning sync"].map((meeting, index) => (
                  <div key={meeting} className="rounded-md border border-[var(--border)] bg-[var(--surface)] p-3">
                    <div className="flex items-center justify-between">
                      <div className="text-sm font-medium text-[var(--text)]">{meeting}</div>
                      <div className="text-xs text-[var(--muted)]">Today {10 + index}:00</div>
                    </div>
                    <button onClick={() => onNew("standup")} className="mt-2 rounded px-2 py-1 text-xs text-[var(--accent)] hover:bg-[var(--hover)]">Create note</button>
                  </div>
                ))}
              </div>
            </Panel>
          </div>
        )}

        {view === "meetingNote" && (
          <Panel title="AI meeting note">
            <div className="grid gap-3 lg:grid-cols-3">
              <button onClick={() => onNew("standup")} className="rounded-md border border-[var(--border)] bg-[var(--surface)] p-4 text-left hover:border-[var(--accent)]">
                <Mic size={20} className="text-[var(--accent)]" />
                <div className="mt-3 text-sm font-medium text-[var(--text)]">Start new note</div>
                <div className="mt-1 text-xs leading-5 text-[var(--secondary)]">Creates a separate meeting page with updates, blockers, and action items.</div>
              </button>
              <button onClick={onAI} className="rounded-md border border-[var(--border)] bg-[var(--surface)] p-4 text-left hover:border-[var(--accent)]">
                <Sparkles size={20} className="text-[var(--accent)]" />
                <div className="mt-3 text-sm font-medium text-[var(--text)]">Ask AI to draft</div>
                <div className="mt-1 text-xs leading-5 text-[var(--secondary)]">Use chat to build an agenda, summary, transcript cleanup, or follow-up tasks.</div>
              </button>
              <button onClick={() => onNew("prd")} className="rounded-md border border-[var(--border)] bg-[var(--surface)] p-4 text-left hover:border-[var(--accent)]">
                <CheckSquare size={20} className="text-[var(--accent)]" />
                <div className="mt-3 text-sm font-medium text-[var(--text)]">Action tracker</div>
                <div className="mt-1 text-xs leading-5 text-[var(--secondary)]">Turn meeting decisions into a task tracker page.</div>
              </button>
            </div>
          </Panel>
        )}

        {(view === "inbox" || view === "tasks") && (
          <Panel title={view === "inbox" ? "Inbox" : "My Tasks"}>
            <div className="divide-y divide-[var(--border)]">
              {tasks.length === 0 && <div className="py-6 text-sm text-[var(--secondary)]">No tasks yet. Create a to-do block or ask AI to make a tracker.</div>}
              {tasks.map((task) => (
                <button key={`${task.pageId}-${task.id}`} onClick={() => onSelect(task.pageId)} className="flex w-full items-center gap-3 py-3 text-left hover:bg-[var(--hover)]">
                  <span className={`grid h-4 w-4 place-items-center rounded border border-[var(--border-strong)] text-[10px] ${task.checked ? "bg-[var(--accent)] text-white" : ""}`}>{task.checked ? "✓" : ""}</span>
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-sm ${task.checked ? "text-[var(--muted)] line-through" : "text-[var(--text)]"}`}>{task.text || "Untitled task"}</span>
                    <span className="block truncate text-xs text-[var(--muted)] flex items-center gap-1"><PageIcon icon={task.pageIcon} size={11} fallback="FileText" /> {task.pageTitle}</span>
                  </span>
                </button>
              ))}
            </div>
          </Panel>
        )}

        {(view === "library" || view === "teamspace") && (
          <CategorizedWorkspaceLibrary
            pages={pages}
            sharedPages={sharedPages}
            workspaceName={workspaceName}
            onSelect={onSelect}
            onNew={onNew}
            initialTab={view === "teamspace" ? "teams" : "all"}
            showTeamspacesTable={false}
          />
        )}

        {view === "shared" && (
          <Panel title="Shared with you">
            {sharedPages.length === 0 ? (
              <div className="py-8 text-center text-sm text-[var(--muted)]">
                No pages have been shared with you yet. Invites you accept from your Inbox will appear here.
              </div>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {sharedPages.map((page) => <PageCard key={page.id} page={page} onSelect={onSelect} />)}
              </div>
            )}
          </Panel>
        )}

        {view === "marketplace" && (
          <Panel title="Marketplace">
            <div className="grid gap-3 sm:grid-cols-3">
              {templates.map((template) => (
                <button key={template.id} onClick={() => onNew(template.id)} className="rounded-md border border-[var(--border)] bg-[var(--panel)] p-4 text-left hover:border-[var(--accent)]">
                  <div className="text-[var(--secondary)]"><PageIcon icon={template.icon} size={22} /></div>
                  <div className="mt-2 text-sm font-medium text-[var(--text)]">{template.title}</div>
                  <div className="mt-1 text-xs leading-5 text-[var(--secondary)]">{template.description}</div>
                </button>
              ))}
            </div>
          </Panel>
        )}
      </div>
    </section>
  );
}

interface RouteShellProps {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  actions?: React.ReactNode;
}

function RouteShell({ title, subtitle, children, actions }: RouteShellProps) {
  return (
    <section className="relative min-h-0 flex-1 overflow-y-auto bg-[var(--surface)] text-[var(--text)] p-6 sm:p-8 scrollbar-thin">
      <div className="mx-auto max-w-7xl relative z-10 space-y-6">
        <div className="flex items-start justify-between gap-6 pb-2 border-b border-[#e8e4db]">
          <div>
            <h1 className="text-[28px] font-normal font-serif tracking-tight text-[#1c1b18] leading-tight">{title}</h1>
            {subtitle && <div className="mt-1 text-xs text-[#706c64]">{subtitle}</div>}
          </div>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </div>
        {children}
      </div>
    </section>
  );
}

export interface PageScopeInfo {
  scope: "company" | "team" | "workspace" | "shared";
  label: string;
  badgeLabel: string;
  icon: LucideIcon;
  badgeClass: string;
  teamName?: string;
  companyName?: string;
}

export function getPageScopeInfo(
  page: Page,
  sharedPages: Page[] = [],
  teams: Array<{ id: string; name?: string }> = [],
  currentCompany?: { id: string; name?: string } | null
): PageScopeInfo {
  if (sharedPages.some((sp) => sp.id === page.id) || (page as any).isShared) {
    return {
      scope: "shared",
      label: "Shared with you",
      badgeLabel: "Shared",
      icon: Globe,
      badgeClass: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20"
    };
  }
  if (
    (page as any).visibility === "company" ||
    (page as any).organization_id ||
    (page as any).company_id ||
    page.tags?.some((t: any) => String(t).toLowerCase() === "company" || String(t).toLowerCase() === "org")
  ) {
    return {
      scope: "company",
      label: currentCompany?.name ? `${currentCompany.name}` : "Company",
      badgeLabel: currentCompany?.name || "Company",
      icon: Building2,
      badgeClass: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20",
      companyName: currentCompany?.name
    };
  }
  const teamId = (page as any).team_id || (page as any).teamId;
  if ((page as any).visibility === "team" || teamId || page.tags?.some((t: any) => String(t).toLowerCase() === "team")) {
    const matchedTeam = teams.find((t) => t.id === teamId);
    return {
      scope: "team",
      label: matchedTeam?.name ? `${matchedTeam.name}` : "Teamspace",
      badgeLabel: matchedTeam?.name || "Team",
      icon: Users,
      badgeClass: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",
      teamName: matchedTeam?.name
    };
  }
  return {
    scope: "workspace",
    label: "Personal Workspace",
    badgeLabel: "Workspace",
    icon: Home,
    badgeClass: "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20"
  };
}

export interface CategorizedWorkspaceLibraryProps {
  pages: Page[];
  sharedPages?: Page[];
  workspaceName?: string;
  onSelect: (pageId: string) => void;
  onNew: (template: string) => void;
  initialTab?: string;
  showTeamspacesTable?: boolean;
}

export function CategorizedWorkspaceLibrary({
  pages,
  sharedPages = [],
  workspaceName = "Workspace",
  onSelect,
  onNew,
  initialTab = "all",
  showTeamspacesTable = true
}: CategorizedWorkspaceLibraryProps) {
  const [activeScope, setActiveScope] = useState<string>(initialTab);
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const searchInputRef = React.useRef<HTMLInputElement>(null);
  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null);
  const { teams, currentTeam, setCurrentTeam, createTeam } = useTeams();
  let companyCtx: ReturnType<typeof useCompany> | null = null;
  try {
    companyCtx = useCompany();
  } catch (e) {
    companyCtx = null;
  }
  const currentCompany = companyCtx?.currentCompany;

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "f") {
        e.preventDefault();
        setIsSearchOpen(true);
        setTimeout(() => searchInputRef.current?.focus(), 50);
      } else if (e.key === "Escape" && isSearchOpen) {
        if (searchQuery) {
          setSearchQuery("");
        } else {
          setIsSearchOpen(false);
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isSearchOpen, searchQuery]);

  const pagesWithScope = React.useMemo(() => {
    return pages.map((page) => ({
      page,
      scopeInfo: getPageScopeInfo(page, sharedPages, teams, currentCompany)
    }));
  }, [pages, sharedPages, teams, currentCompany]);

  const companyPages = React.useMemo(
    () => pagesWithScope.filter((p) => p.scopeInfo.scope === "company").map((p) => p.page),
    [pagesWithScope]
  );
  const teamPages = React.useMemo(
    () => pagesWithScope.filter((p) => p.scopeInfo.scope === "team").map((p) => p.page),
    [pagesWithScope]
  );
  const workspacePages = React.useMemo(
    () => pagesWithScope.filter((p) => p.scopeInfo.scope === "workspace").map((p) => p.page),
    [pagesWithScope]
  );
  const favoritePages = React.useMemo(
    () => pages.filter((p) => p.favorite && !p.trashed),
    [pages]
  );
  const recentPages = React.useMemo(
    () => [...pages].sort((a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime()).slice(0, 12),
    [pages]
  );
  const meetingPages = React.useMemo(
    () => pages.filter((p) => p.title?.toLowerCase().includes("meeting") || p.icon === "🗓️" || p.icon === "🎙️" || p.icon === "🎤"),
    [pages]
  );

  const allTeamspaces = teams.length > 0 ? teams : [
    { id: "default", name: `${workspaceName} HQ`, description: "Default workspace for private and shared pages", icon: "⌂", member_count: 1, role: "owner" }
  ];

  const filterByQuery = (list: Page[]) => {
    if (!searchQuery.trim()) return list;
    const q = searchQuery.toLowerCase();
    return list.filter((p) => p.title?.toLowerCase().includes(q) || plainText(p).toLowerCase().includes(q));
  };

  const scopeTabs = [
    { id: "all", label: "All", count: pages.length + sharedPages.length, icon: Layers },
    { id: "workspace", label: "Workspace", count: workspacePages.length, icon: Home },
    { id: "teams", label: "Teams", count: teamPages.length, icon: Users },
    { id: "company", label: "Company", count: companyPages.length, icon: Building2 },
    { id: "shared", label: "Shared", count: sharedPages.length, icon: Globe },
  ];

  const filterTabs = [
    { id: "favorites", label: "Favorites", count: favoritePages.length, icon: Star },
    { id: "recents", label: "Recents", count: recentPages.length, icon: Clock },
    { id: "meetings", label: "Meeting Notes", count: meetingPages.length, icon: CalendarDays },
  ];

  const filteredTeamPages = React.useMemo(() => {
    let list = teamPages;
    if (selectedTeamId) {
      list = list.filter((p) => (p as any).team_id === selectedTeamId || (p as any).teamId === selectedTeamId);
    }
    return filterByQuery(list);
  }, [teamPages, selectedTeamId, searchQuery]);

  return (
    <div className="space-y-4">
      {/* Apple-grade Unified Toolbar */}
      <div className="flex items-center justify-between gap-3 p-1.5 rounded-2xl bg-[var(--surface-2)]/50 dark:bg-[#121620]/75 backdrop-blur-2xl border border-[var(--border)]/70 shadow-xs w-full overflow-x-auto scrollbar-none">
        {/* Left: Primary Scope Segmented Control */}
        <div className="flex items-center gap-1 p-1 bg-black/[0.03] dark:bg-white/[0.04] rounded-xl border border-black/[0.04] dark:border-white/[0.04] shrink-0">
          {scopeTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeScope === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveScope(tab.id);
                  if (tab.id !== "teams") setSelectedTeamId(null);
                }}
                className={`relative flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold select-none cursor-pointer whitespace-nowrap transition-colors duration-150 z-10 ${
                  active
                    ? "text-[var(--text)] font-bold"
                    : "text-[var(--secondary)] hover:text-[var(--text)]"
                }`}
              >
                {active && (
                  <motion.div
                    layoutId="appleScopeIndicator"
                    className="absolute inset-0 rounded-lg bg-[var(--surface)] shadow-[0_1px_4px_rgba(0,0,0,0.08),0_1px_1px_rgba(0,0,0,0.04)] border border-[var(--border)]/80 -z-10"
                    transition={{ type: "spring", stiffness: 500, damping: 35 }}
                  />
                )}
                <Icon size={13} className={active ? "text-[var(--accent)]" : "text-[var(--muted)]"} />
                <span>{tab.label}</span>
                <span
                  className={`ml-0.5 rounded-lg px-1.5 py-0.2 text-[10px] font-semibold transition-colors ${
                    active
                      ? "bg-[var(--accent)]/12 text-[var(--accent)]"
                      : "bg-black/5 dark:bg-white/10 text-[var(--muted)]"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Right Side: Quick Filters Segment */}
        <div className="flex items-center gap-1 p-1 bg-black/[0.02] dark:bg-white/[0.03] rounded-xl border border-black/[0.04] dark:border-white/[0.04] ml-auto shrink-0 overflow-x-auto scrollbar-none">
          {filterTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeScope === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveScope(tab.id);
                  setSelectedTeamId(null);
                }}
                className={`relative flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold select-none cursor-pointer whitespace-nowrap transition-colors duration-150 z-10 ${
                  active
                    ? "text-[var(--text)] font-bold"
                    : "text-[var(--secondary)] hover:text-[var(--text)]"
                }`}
              >
                {active && (
                  <motion.div
                    layoutId="appleFilterIndicator"
                    className="absolute inset-0 rounded-lg bg-[var(--surface)] shadow-[0_1px_4px_rgba(0,0,0,0.08)] border border-[var(--border)]/80 -z-10"
                    transition={{ type: "spring", stiffness: 500, damping: 35 }}
                  />
                )}
                <Icon
                  size={12}
                  className={
                    tab.id === "favorites"
                      ? "text-amber-500 fill-amber-500"
                      : active
                      ? "text-[var(--accent)]"
                      : "text-[var(--muted)]"
                  }
                />
                <span>{tab.label}</span>
                <span
                  className={`rounded-lg px-1.5 py-0.2 text-[10px] font-semibold ${
                    active ? "bg-[var(--accent)]/12 text-[var(--accent)]" : "bg-black/5 dark:bg-white/10 text-[var(--muted)]"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Expandable Apple Spotlight Search Capsule */}
      <AnimatePresence>
        {(isSearchOpen || searchQuery) && (
          <motion.div
            initial={{ opacity: 0, height: 0, y: -6 }}
            animate={{ opacity: 1, height: "auto", y: 0 }}
            exit={{ opacity: 0, height: 0, y: -6 }}
            transition={{ type: "spring", stiffness: 480, damping: 34 }}
            className="overflow-hidden"
          >
            <div className="flex items-center gap-2.5 rounded-2xl border border-[var(--border)]/80 bg-[var(--surface)]/95 backdrop-blur-2xl px-4 py-2 shadow-sm focus-within:border-[var(--accent)] focus-within:ring-2 focus-within:ring-[var(--accent)]/20 transition-all duration-200">
              <Search size={15} className="text-[var(--accent)] shrink-0" />
              <input
                ref={searchInputRef}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search documents by title, contents, or tags..."
                className="bg-transparent text-xs sm:text-sm text-[var(--text)] placeholder-[var(--muted)] outline-none w-full font-normal"
              />
              {searchQuery && (
                <button
                  onClick={() => {
                    setSearchQuery("");
                    searchInputRef.current?.focus();
                  }}
                  className="grid h-5 w-5 place-items-center rounded-full bg-[var(--hover)] text-xs text-[var(--muted)] hover:text-[var(--text)] transition cursor-pointer"
                  title="Clear text"
                >
                  ✕
                </button>
              )}
              <button
                onClick={() => {
                  setSearchQuery("");
                  setIsSearchOpen(false);
                }}
                className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/80 px-2 py-0.5 text-[11px] font-semibold text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--hover)] transition cursor-pointer"
                title="Close (Esc)"
              >
                Esc
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Scope Content with Apple Fluid Spring Transition */}
      <AnimatePresence mode="wait">
        <motion.div
          key={activeScope + (selectedTeamId || "")}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="space-y-6"
        >
          {/* Scope View: ALL SCOPES */}
          {activeScope === "all" && (
            <div className="space-y-8">
              {/* Company Documents Section */}
              <div className="relative overflow-hidden rounded-3xl border border-[var(--border)]/80 bg-gradient-to-b from-[var(--surface)] to-[var(--surface)]/80 p-6 shadow-sm backdrop-blur-xl">
                <div className="pointer-events-none absolute -top-12 -right-12 h-40 w-40 rounded-full bg-indigo-500/10 blur-3xl" />
                <div className="flex items-center justify-between gap-4 pb-4 border-b border-[var(--border)]/60 relative z-10">
                  <div className="flex items-center gap-3">
                    <div className="grid h-10 w-10 place-items-center rounded-2xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 shadow-xs">
                      <Building2 size={19} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold tracking-tight text-[var(--text)]">{currentCompany?.name || "Company"} Knowledge Base</h3>
                        <span className="rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 px-2 py-0.5 text-[10px] font-semibold">
                          {companyPages.length} {companyPages.length === 1 ? "doc" : "docs"}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--muted)] mt-0.5">Company-wide documentation, handbooks, guidelines, and roadmaps.</p>
                    </div>
                  </div>
                  <button
                    onClick={() => onNew("blank")}
                    className="shrink-0 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/80 px-3.5 py-1.5 text-xs font-semibold text-[var(--text)] hover:bg-[var(--hover)] hover:border-[var(--accent)] transition-all active:scale-95 cursor-pointer flex items-center gap-1.5 shadow-xs"
                  >
                    <Plus size={13} />
                    <span>New company page</span>
                  </button>
                </div>

                {filterByQuery(companyPages).length > 0 ? (
                  <div className="mt-5 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3 relative z-10">
                    {filterByQuery(companyPages).map((p) => (
                      <PageCard key={p.id} page={p} onSelect={onSelect} />
                    ))}
                  </div>
                ) : (
                  <div className="mt-5 rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface-2)]/30 p-6 text-center relative z-10">
                    <p className="text-xs text-[var(--muted)]">No company-scoped documents yet. Create one to share policies with your whole company.</p>
                    <button
                      onClick={() => onNew("blank")}
                      className="mt-2 text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer inline-flex items-center gap-1"
                    >
                      <Plus size={12} /> Create company doc
                    </button>
                  </div>
                )}
              </div>

              {/* Teams Documents Section */}
              <div className="relative overflow-hidden rounded-3xl border border-[var(--border)]/80 bg-gradient-to-b from-[var(--surface)] to-[var(--surface)]/80 p-6 shadow-sm backdrop-blur-xl">
                <div className="pointer-events-none absolute -top-12 -right-12 h-40 w-40 rounded-full bg-emerald-500/10 blur-3xl" />
                <div className="flex items-center justify-between gap-4 pb-4 border-b border-[var(--border)]/60 relative z-10">
                  <div className="flex items-center gap-3">
                    <div className="grid h-10 w-10 place-items-center rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 shadow-xs">
                      <Users size={19} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold tracking-tight text-[var(--text)]">Teamspaces & Team Projects</h3>
                        <span className="rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold">
                          {teamPages.length} {teamPages.length === 1 ? "page" : "pages"} across {teams.length || 1} {teams.length === 1 ? "team" : "teams"}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--muted)] mt-0.5">Collaborative team workspaces, sprint documents, and project trackers.</p>
                    </div>
                  </div>
                  <button
                    onClick={async () => {
                      const name = await window.noskaPrompt?.("Enter new teamspace name:", "", "Teamspace Name");
                      if (name && name.trim()) {
                        try {
                          await createTeam(name.trim(), "Custom teamspace for project collaboration", "🏢");
                        } catch (e) {
                          console.warn("Failed to create teamspace", e);
                        }
                      }
                    }}
                    className="shrink-0 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/80 px-3.5 py-1.5 text-xs font-semibold text-[var(--text)] hover:bg-[var(--hover)] hover:border-[var(--accent)] transition-all active:scale-95 cursor-pointer flex items-center gap-1.5 shadow-xs"
                  >
                    <Plus size={13} />
                    <span>New teamspace</span>
                  </button>
                </div>

                {/* Teamspaces summary rows if any */}
                {teams.length > 0 && showTeamspacesTable && (
                  <div className="mt-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/60 overflow-hidden relative z-10 shadow-xs">
                    <div className="grid grid-cols-[1.2fr_1.4fr_0.6fr_0.4fr] border-b border-[var(--border)] px-4 py-2.5 text-[11px] font-semibold text-[var(--secondary)] uppercase tracking-wider bg-[var(--surface-2)]">
                      <div className="flex items-center gap-1.5"><Table2 size={13} />Teamspace</div>
                      <div className="flex items-center gap-1.5"><ListChecks size={13} />Description</div>
                      <div className="flex items-center gap-1.5"><Home size={13} />Role</div>
                      <div className="flex items-center gap-1.5"><Users size={13} />Members</div>
                    </div>
                    {allTeamspaces.slice(0, 3).map((t: any, idx: number) => (
                      <button
                        key={t.id || idx}
                        onClick={() => {
                          if (t.id && t.id !== "default") {
                            setCurrentTeam(t);
                            setSelectedTeamId(t.id);
                            setActiveScope("teams");
                          }
                        }}
                        className="grid w-full grid-cols-[1.2fr_1.4fr_0.6fr_0.4fr] border-b border-[var(--border)] last:border-0 px-4 py-2.5 text-left text-xs hover:bg-[var(--hover)] transition cursor-pointer group"
                      >
                        <div className="flex items-center gap-2 font-semibold text-[var(--text)]">
                          <ChevronRight size={13} className="text-[var(--muted)] group-hover:text-[var(--text)] transition" />
                          <span className="grid h-5 w-5 place-items-center rounded bg-[var(--surface)] border border-[var(--border)] text-[11px]">{t.icon || "⌂"}</span>
                          <span className="truncate">{t.name}</span>
                        </div>
                        <div className="text-[var(--muted)] truncate text-xs flex items-center">{t.description || "Project collaboration space"}</div>
                        <div className="flex items-center gap-1 text-[var(--text)] text-xs"><span className="text-[var(--accent)] font-bold">●</span>{t.role || "Owner"}</div>
                        <div className="text-[var(--text)] text-xs flex items-center font-medium">{t.member_count ?? 1}</div>
                      </button>
                    ))}
                  </div>
                )}

                {filterByQuery(teamPages).length > 0 ? (
                  <div className="mt-5 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3 relative z-10">
                    {filterByQuery(teamPages).map((p) => (
                      <PageCard key={p.id} page={p} onSelect={onSelect} />
                    ))}
                  </div>
                ) : (
                  <div className="mt-5 rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface-2)]/30 p-6 text-center relative z-10">
                    <p className="text-xs text-[var(--muted)]">No team pages created yet. Start a page in a teamspace to collaborate with members.</p>
                    <button
                      onClick={() => onNew("blank")}
                      className="mt-2 text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer inline-flex items-center gap-1"
                    >
                      <Plus size={12} /> Create team page
                    </button>
                  </div>
                )}
              </div>

              {/* Personal Workspace Section */}
              <div className="relative overflow-hidden rounded-3xl border border-[var(--border)]/80 bg-gradient-to-b from-[var(--surface)] to-[var(--surface)]/80 p-6 shadow-sm backdrop-blur-xl">
                <div className="pointer-events-none absolute -top-12 -right-12 h-40 w-40 rounded-full bg-sky-500/10 blur-3xl" />
                <div className="flex items-center justify-between gap-4 pb-4 border-b border-[var(--border)]/60 relative z-10">
                  <div className="flex items-center gap-3">
                    <div className="grid h-10 w-10 place-items-center rounded-2xl bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20 shadow-xs">
                      <Home size={19} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold tracking-tight text-[var(--text)]">{workspaceName} (Personal Workspace)</h3>
                        <span className="rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20 px-2 py-0.5 text-[10px] font-semibold">
                          {workspacePages.length} {workspacePages.length === 1 ? "page" : "pages"}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--muted)] mt-0.5">Private notes, quick drafts, study cards, and scratchpads.</p>
                    </div>
                  </div>
                  <button
                    onClick={() => onNew("blank")}
                    className="shrink-0 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/80 px-3.5 py-1.5 text-xs font-semibold text-[var(--text)] hover:bg-[var(--hover)] hover:border-[var(--accent)] transition-all active:scale-95 cursor-pointer flex items-center gap-1.5 shadow-xs"
                  >
                    <Plus size={13} />
                    <span>New private page</span>
                  </button>
                </div>

                {filterByQuery(workspacePages).length > 0 ? (
                  <div className="mt-5 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3 relative z-10">
                    {filterByQuery(workspacePages).map((p) => (
                      <PageCard key={p.id} page={p} onSelect={onSelect} />
                    ))}
                  </div>
                ) : (
                  <div className="mt-5 rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface-2)]/30 p-6 text-center relative z-10">
                    <p className="text-xs text-[var(--muted)]">No private workspace pages yet.</p>
                    <button
                      onClick={() => onNew("blank")}
                      className="mt-2 text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer inline-flex items-center gap-1"
                    >
                      <Plus size={12} /> Create note
                    </button>
                  </div>
                )}
              </div>

              {/* Shared with You Section */}
              {sharedPages.length > 0 && (
                <div className="relative overflow-hidden rounded-3xl border border-[var(--border)]/80 bg-gradient-to-b from-[var(--surface)] to-[var(--surface)]/80 p-6 shadow-sm backdrop-blur-xl">
                  <div className="pointer-events-none absolute -top-12 -right-12 h-40 w-40 rounded-full bg-amber-500/10 blur-3xl" />
                  <div className="flex items-center justify-between gap-4 pb-4 border-b border-[var(--border)]/60 relative z-10">
                    <div className="flex items-center gap-3">
                      <div className="grid h-10 w-10 place-items-center rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 shadow-xs">
                        <Globe size={19} />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-bold tracking-tight text-[var(--text)]">Shared with You</h3>
                          <span className="rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 px-2 py-0.5 text-[10px] font-semibold">
                            {sharedPages.length} {sharedPages.length === 1 ? "page" : "pages"}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--muted)] mt-0.5">Documents shared with your account from collaborators.</p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3 relative z-10">
                    {filterByQuery(sharedPages).map((p) => (
                      <PageCard key={p.id} page={p} onSelect={onSelect} />
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Scope View: WORKSPACE */}
          {activeScope === "workspace" && (
            <div className="space-y-6">
              <div className="relative overflow-hidden rounded-3xl border border-[var(--border)]/80 bg-gradient-to-b from-[var(--surface)] to-[var(--surface)]/80 p-6 shadow-sm backdrop-blur-xl">
                <div className="pointer-events-none absolute -top-12 -right-12 h-40 w-40 rounded-full bg-sky-500/10 blur-3xl" />
                <div className="flex items-center justify-between gap-4 relative z-10">
                  <div className="flex items-center gap-3">
                    <div className="grid h-11 w-11 place-items-center rounded-2xl bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20 shadow-xs">
                      <Home size={22} />
                    </div>
                    <div>
                      <h2 className="text-base font-bold tracking-tight text-[var(--text)]">{workspaceName} (Personal Workspace)</h2>
                      <p className="text-xs text-[var(--secondary)] mt-0.5">
                        Your personal vault for private notes, study flashcards, and individual project drafts.
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => onNew("blank")}
                    className="rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-deep)] px-4 py-2 text-xs sm:text-sm font-semibold text-white transition-all active:scale-95 cursor-pointer shadow-xs flex items-center gap-1.5"
                  >
                    <Plus size={14} />
                    <span>New Page</span>
                  </button>
                </div>
              </div>

              <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {filterByQuery(workspacePages).map((page) => (
                  <PageCard key={page.id} page={page} onSelect={onSelect} />
                ))}
                {filterByQuery(workspacePages).length === 0 && (
                  <div className="col-span-full py-12 text-center text-sm text-[var(--muted)] rounded-3xl border border-dashed border-[var(--border)] p-6 bg-[var(--surface-2)]/30">
                    No personal workspace pages found matching your search.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Scope View: TEAMS */}
          {activeScope === "teams" && (
            <div className="space-y-6">
              {/* Teamspaces Table */}
              {showTeamspacesTable && (
                <div className="rounded-3xl border border-[var(--border)]/80 bg-[var(--surface)] overflow-hidden shadow-xs">
                  <div className="grid grid-cols-[1.2fr_1.4fr_0.6fr_0.4fr] border-b border-[var(--border)] px-4 py-3 text-xs font-semibold text-[var(--secondary)] uppercase tracking-wider bg-[var(--surface-2)]">
                    <div className="flex items-center gap-2"><Table2 size={14} />Teamspace</div>
                    <div className="flex items-center gap-2"><ListChecks size={14} />Description</div>
                    <div className="flex items-center gap-2"><Home size={14} />Role / Access</div>
                    <div className="flex items-center gap-2"><Users size={14} />Members</div>
                  </div>
                  {allTeamspaces.map((t: any, idx: number) => (
                    <button
                      key={t.id || idx}
                      onClick={() => {
                        if (t.id && t.id !== "default") {
                          setCurrentTeam(t);
                          setSelectedTeamId(selectedTeamId === t.id ? null : t.id);
                        }
                      }}
                      className={`grid w-full grid-cols-[1.2fr_1.4fr_0.6fr_0.4fr] border-b border-[var(--border)] last:border-0 px-4 py-3.5 text-left text-sm hover:bg-[var(--hover)] transition cursor-pointer group ${
                        selectedTeamId === t.id ? "bg-[var(--active)]" : ""
                      }`}
                    >
                      <div className="flex items-center gap-3 font-semibold text-[var(--text)]">
                        <ChevronRight size={14} className="text-[var(--muted)] group-hover:text-[var(--text)] transition" />
                        <span className="grid h-6 w-6 place-items-center rounded bg-[var(--surface-2)] border border-[var(--border)] text-xs">{t.icon || "⌂"}</span>
                        <span className="truncate">{t.name}</span>
                      </div>
                      <div className="text-[var(--muted)] truncate text-xs flex items-center">{t.description || "Project collaboration space"}</div>
                      <div className="flex items-center gap-1.5 text-[var(--text)] text-xs"><span className="text-[var(--accent)] font-bold">●</span>{t.role || "Owner"}</div>
                      <div className="text-[var(--text)] text-xs flex items-center font-medium">{t.member_count ?? 1}</div>
                    </button>
                  ))}
                </div>
              )}

              {/* Team Filter Pills if multiple teams */}
              {teams.length > 0 && (
                <div className="flex items-center justify-between gap-2 p-1.5 rounded-2xl bg-[var(--surface-2)]/60 border border-[var(--border)]/60 shadow-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-[var(--secondary)] pl-2">Filter by team:</span>
                    <button
                      onClick={() => setSelectedTeamId(null)}
                      className={`px-3 py-1 rounded-xl text-xs font-semibold cursor-pointer transition ${
                        selectedTeamId === null
                          ? "bg-[var(--accent)] text-white shadow-xs"
                          : "bg-[var(--surface)] text-[var(--secondary)] border border-[var(--border)] hover:bg-[var(--surface-2)]"
                      }`}
                    >
                      All Teams ({teamPages.length})
                    </button>
                    {teams.map((team) => {
                      const count = teamPages.filter((p) => (p as any).team_id === team.id || (p as any).teamId === team.id).length;
                      return (
                        <button
                          key={team.id}
                          onClick={() => setSelectedTeamId(team.id)}
                          className={`flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-semibold cursor-pointer transition ${
                            selectedTeamId === team.id
                              ? "bg-[var(--accent)] text-white shadow-xs"
                              : "bg-[var(--surface)] text-[var(--secondary)] border border-[var(--border)] hover:bg-[var(--surface-2)]"
                          }`}
                        >
                          <span><PageIcon icon={team.icon} size={18} fallback="Users" /></span>
                          <span>{team.name}</span>
                          <span className="rounded-full bg-black/10 dark:bg-white/15 px-1 py-0.2 text-[10px] font-bold">{count}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Search icon button on the far right side */}
                  <motion.button
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => {
                      const nextState = !isSearchOpen;
                      setIsSearchOpen(nextState);
                      if (nextState) {
                        setTimeout(() => searchInputRef.current?.focus(), 60);
                      }
                    }}
                    className={`grid h-8 w-8 place-items-center rounded-xl border transition cursor-pointer shadow-xs ml-auto shrink-0 ${
                      isSearchOpen || searchQuery
                        ? "bg-[var(--accent)] text-white border-[var(--accent)]"
                        : "bg-black/[0.03] dark:bg-white/[0.04] hover:bg-[var(--hover)] border-black/[0.04] dark:border-white/[0.04] text-[var(--secondary)] hover:text-[var(--text)]"
                    }`}
                    title="Search notes (⌘F)"
                  >
                    <Search size={14} />
                  </motion.button>
                </div>
              )}

              <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {filteredTeamPages.map((page) => (
                  <PageCard key={page.id} page={page} onSelect={onSelect} />
                ))}
                {filteredTeamPages.length === 0 && (
                  <div className="col-span-full py-12 text-center text-sm text-[var(--muted)] rounded-3xl border border-dashed border-[var(--border)] p-6 bg-[var(--surface-2)]/30">
                    No team documents found for this selection. Create a page to collaborate with your team.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Scope View: COMPANY */}
          {activeScope === "company" && (
            <div className="space-y-6">
              <div className="relative overflow-hidden rounded-3xl border border-[var(--border)]/80 bg-gradient-to-b from-[var(--surface)] to-[var(--surface)]/80 p-6 shadow-sm backdrop-blur-xl">
                <div className="pointer-events-none absolute -top-12 -right-12 h-40 w-40 rounded-full bg-indigo-500/10 blur-3xl" />
                <div className="flex items-center justify-between gap-4 relative z-10">
                  <div className="flex items-center gap-3">
                    <div className="grid h-11 w-11 place-items-center rounded-2xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 shadow-xs">
                      <Building2 size={22} />
                    </div>
                    <div>
                      <h2 className="text-base font-bold tracking-tight text-[var(--text)]">{currentCompany?.name || "Company"} Organization</h2>
                      <p className="text-xs text-[var(--secondary)] mt-0.5">
                        Centralized knowledge base, onboarding wikis, security policies, and official company roadmaps.
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => onNew("blank")}
                    className="rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-deep)] px-4 py-2 text-xs sm:text-sm font-semibold text-white transition-all active:scale-95 cursor-pointer shadow-xs flex items-center gap-1.5"
                  >
                    <Plus size={14} />
                    <span>New Company Page</span>
                  </button>
                </div>
              </div>

              <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {filterByQuery(companyPages).map((page) => (
                  <PageCard key={page.id} page={page} onSelect={onSelect} />
                ))}
                {filterByQuery(companyPages).length === 0 && (
                  <div className="col-span-full py-12 text-center text-sm text-[var(--muted)] rounded-3xl border border-dashed border-[var(--border)] p-6 bg-[var(--surface-2)]/30">
                    No company-wide documents found. Start documenting company policies and roadmaps.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Scope View: SHARED */}
          {activeScope === "shared" && (
            <div className="space-y-6">
              <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {filterByQuery(sharedPages).map((page) => (
                  <PageCard key={page.id} page={page} onSelect={onSelect} />
                ))}
                {filterByQuery(sharedPages).length === 0 && (
                  <div className="col-span-full py-12 text-center text-sm text-[var(--muted)] rounded-3xl border border-dashed border-[var(--border)] p-6 bg-[var(--surface-2)]/30">
                    No pages have been shared with you yet. Invitations you accept from your Inbox will appear here.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Scope View: FAVORITES */}
          {activeScope === "favorites" && (
            <div className="space-y-6">
              <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {filterByQuery(favoritePages).map((page) => (
                  <PageCard key={page.id} page={page} onSelect={onSelect} />
                ))}
                {filterByQuery(favoritePages).length === 0 && (
                  <div className="col-span-full py-12 text-center text-sm text-[var(--muted)] rounded-3xl border border-dashed border-[var(--border)] p-6 bg-[var(--surface-2)]/30">
                    No favorite pages yet. Click the star icon on any document to add it to your favorites.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Scope View: RECENTS */}
          {activeScope === "recents" && (
            <div className="space-y-6">
              <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {filterByQuery(recentPages).map((page) => (
                  <PageCard key={page.id} page={page} onSelect={onSelect} />
                ))}
              </div>
            </div>
          )}

          {/* Scope View: MEETINGS */}
          {activeScope === "meetings" && (
            <div className="space-y-6">
              <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {filterByQuery(meetingPages).map((page) => (
                  <PageCard key={page.id} page={page} onSelect={onSelect} />
                ))}
                {filterByQuery(meetingPages).length === 0 && (
                  <div className="col-span-full py-12 text-center text-sm text-[var(--muted)] rounded-3xl border border-dashed border-[var(--border)] p-6 bg-[var(--surface-2)]/30">
                    No meeting notes found. Use the AI Meeting Note creator to record agendas, standups, and syncs.
                  </div>
                )}
              </div>
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

interface LibraryRouteProps {
  pages: Page[];
  /** Real pages shared TO the current user — shown when the "Shared" tab
   * is active, instead of the previous behavior of just showing the same
   * owned `pages` list unfiltered under a "Shared" label. */
  sharedPages?: Page[];
  workspaceName?: string;
  onSelect: (pageId: string) => void;
  onNew: (template: string) => void;
}

function LibraryRoute({ pages, sharedPages = [], workspaceName, onSelect, onNew }: LibraryRouteProps) {
  const { createTeam } = useTeams();
  const reducedMotion = usePrefersReducedMotion();

  return (
    <RouteShell
      title="Library"
      subtitle="Explore and organize pages across Personal Workspace, Teams, and Company"
      actions={
        <motion.button
          type="button"
          whileTap={reducedMotion ? undefined : { scale: 0.96 }}
          onClick={async () => {
            const name = await window.noskaPrompt?.("Enter new teamspace name:", "", "Teamspace Name");
            if (name && name.trim()) {
              try {
                await createTeam(name.trim(), "Custom teamspace for project collaboration", "layers");
              } catch (e) {
                console.warn("Failed to create teamspace", e);
              }
            }
          }}
          className="rounded-xl bg-[var(--text)] hover:opacity-90 px-3.5 py-2 text-xs sm:text-sm font-semibold text-[var(--bg)] transition-opacity cursor-pointer shadow-xs flex items-center gap-1.5"
        >
          <Building2 size={14} />
          <span>New teamspace</span>
        </motion.button>
      }
    >
      <motion.div
        initial={reducedMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reducedMotion ? 0 : 0.26, ease: [0.16, 1, 0.3, 1] }}
      >
        <CategorizedWorkspaceLibrary
          pages={pages}
          sharedPages={sharedPages}
          workspaceName={workspaceName}
          onSelect={onSelect}
          onNew={onNew}
          initialTab="all"
          showTeamspacesTable={true}
        />
      </motion.div>
    </RouteShell>
  );
}

interface TasksRouteProps {
  tasks: TaskItem[];
  pages?: Page[];
  currentUserId?: string;
  userName?: string;
  onSelect: (pageId: string) => void;
  onNew: (template: string) => void;
  onBlockPatch?: (pageId: string, blockId: string, patch: Record<string, unknown>) => void;
  onToast?: (message: string) => void;
  activeWorkspaceId?: string | null;
}

function TasksRoute({
  tasks,
  pages = [],
  currentUserId,
  userName = "Creator",
  onSelect,
  onNew,
  onBlockPatch,
  onToast,
  activeWorkspaceId = null,
}: TasksRouteProps) {
  const [activeTab, setActiveTab] = useState<'all' | 'upcoming' | 'overdue' | 'completed'>('upcoming');
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDateIso, setSelectedDateIso] = useState<string | undefined>(undefined);
  const [sourcesModalOpen, setSourcesModalOpen] = useState(false);
  const [sourceDocPages, setSourceDocPages] = useState(true);
  const [sourceDatabases, setSourceDatabases] = useState(true);
  const [sourceCalendars, setSourceCalendars] = useState(false);
  const [isInlineAdding, setIsInlineAdding] = useState(false);
  const [inlineTitle, setInlineTitle] = useState("");
  const [inlineSubtitle, setInlineSubtitle] = useState("");
  const [inlineDue, setInlineDue] = useState("");
  const [inlinePriority, setInlinePriority] = useState<'urgent' | 'high' | 'medium' | 'low'>('medium');
  const [localTasks, setLocalTasks] = useState<TaskItem[]>([]);
  const [taskOverrides, setTaskOverrides] = useState<Record<string, { checked: boolean; isDeleted?: boolean; title?: string; subtitle?: string; due?: string; priority?: string; editedAt?: number }>>({});
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editSubtitle, setEditSubtitle] = useState("");
  const [editDue, setEditDue] = useState("");
  const [editPriority, setEditPriority] = useState<'urgent' | 'high' | 'medium' | 'low'>('medium');

  // Active Project Goals Inspector Modal (Image 1 Center Phone)
  const [inspectingProject, setInspectingProject] = useState<ProjectCardData | null>(null);

  // Active Quick Reflection Modal (Image 3 Quick Journal)
  const [reflectingEntry, setReflectingEntry] = useState<{ id: string; tag: string; title: string; prompt: string } | null>(null);
  const [reflectionText, setReflectionText] = useState("");

  // Persistent Daily Routines (Image 2) — namespaced per workspace so each
  // workspace keeps its own routines; legacy global keys load once and stay
  // under the null-workspace bucket.
  const routineStorageKey = `noska_daily_routines_${currentUserId || "default"}${activeWorkspaceId ? `:${activeWorkspaceId}` : ""}`;
  const DEFAULT_ROUTINES: RoutineItem[] = [
    { id: "r1", title: "Drink a glass of water", icon: "water", vectorType: "water", iconBg: "#fff1e6", iconColor: "#ea580c", streakDays: 3, duration: "5 min", completed: false },
    { id: "r2", title: "Meditate to relax", icon: "lotus", vectorType: "lotus", iconBg: "#e8f7f2", iconColor: "#16a34a", streakDays: 6, duration: "15 min", completed: true },
    { id: "r3", title: "Stretch for 10 minutes", icon: "stretch", vectorType: "stretch", iconBg: "#fdf2f8", iconColor: "#db2777", streakDays: 5, duration: "10 min", completed: false },
    { id: "r4", title: "Review sprint deliverables", icon: "work", vectorType: "work", iconBg: "#fff7ed", iconColor: "#c2410c", streakDays: 3, duration: "8 min", completed: false },
  ];
  const [routines, setRoutines] = useState<RoutineItem[]>(() => {
    try {
      const saved = localStorage.getItem(routineStorageKey);
      if (saved) return JSON.parse(saved);
    } catch {}
    return DEFAULT_ROUTINES;
  });

  const loadedRoutineKey = React.useRef(routineStorageKey);
  useEffect(() => {
    if (loadedRoutineKey.current === routineStorageKey) {
      try {
        localStorage.setItem(routineStorageKey, JSON.stringify(routines));
      } catch {}
      return;
    }
    loadedRoutineKey.current = routineStorageKey;
    try {
      const saved = localStorage.getItem(routineStorageKey);
      setRoutines(saved ? JSON.parse(saved) : DEFAULT_ROUTINES);
    } catch {
      setRoutines(DEFAULT_ROUTINES);
    }
  }, [routines, routineStorageKey]);

  const [intelligenceTick, setIntelligenceTick] = useState(0);

  // Active Live Focus Mode Session
  const [focusSession, setFocusSession] = useState<{
    active: boolean;
    taskTitle: string;
    taskId?: string;
    pageId?: string;
    totalSeconds: number;
    remainingSeconds: number;
    isPaused: boolean;
  } | null>(null);

  const [islandExpanded, setIslandExpanded] = useState(false);
  const [notchMode, setNotchMode] = useState<"sprint" | "break" | "audio" | "ai_copilot" | "queue">("sprint");

  // Multi-Mode Notch: Break & Recharge Timer State
  const [breakRemainingSeconds, setBreakRemainingSeconds] = useState(300); // 5m default
  const [isBreakPaused, setIsBreakPaused] = useState(false);

  // Multi-Mode Notch: Ambient Soundscape Engine State
  const [soundPreset, setSoundPreset] = useState<"binaural" | "brown" | "rain" | "lofi">("binaural");
  const [soundVolume, setSoundVolume] = useState(0.5);
  const [isSoundPlaying, setIsSoundPlaying] = useState(false);

  // Web Audio Soundscape Nodes
  const soundscapeAudioCtxRef = useRef<any>(null);
  const soundscapeGainRef = useRef<any>(null);
  const soundscapeSourceNodesRef = useRef<any[]>([]);

  const startSoundscape = (preset: "binaural" | "brown" | "rain" | "lofi", volume: number = soundVolume) => {
    stopSoundscape();
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      if (ctx.state === "suspended") ctx.resume();
      soundscapeAudioCtxRef.current = ctx;

      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(volume * 0.14, ctx.currentTime);
      masterGain.connect(ctx.destination);
      soundscapeGainRef.current = masterGain;

      if (preset === "binaural") {
        // Binaural 40Hz Gamma Waves (200Hz Left, 240Hz Right for peak focus)
        const oscLeft = ctx.createOscillator();
        const oscRight = ctx.createOscillator();
        const pannerLeft = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
        const pannerRight = ctx.createStereoPanner ? ctx.createStereoPanner() : null;

        oscLeft.type = "sine";
        oscLeft.frequency.setValueAtTime(200, ctx.currentTime);
        oscRight.type = "sine";
        oscRight.frequency.setValueAtTime(240, ctx.currentTime);

        if (pannerLeft && pannerRight) {
          pannerLeft.pan.setValueAtTime(-1, ctx.currentTime);
          pannerRight.pan.setValueAtTime(1, ctx.currentTime);
          oscLeft.connect(pannerLeft);
          oscRight.connect(pannerRight);
          pannerLeft.connect(masterGain);
          pannerRight.connect(masterGain);
        } else {
          oscLeft.connect(masterGain);
          oscRight.connect(masterGain);
        }

        oscLeft.start();
        oscRight.start();
        soundscapeSourceNodesRef.current = [oscLeft, oscRight];
      } else if (preset === "brown" || preset === "rain") {
        const bufferSize = ctx.sampleRate * 2;
        const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const output = noiseBuffer.getChannelData(0);
        let lastOut = 0.0;
        for (let i = 0; i < bufferSize; i++) {
          const white = Math.random() * 2 - 1;
          if (preset === "brown") {
            output[i] = (lastOut + 0.02 * white) / 1.02;
            lastOut = output[i];
            output[i] *= 3.5;
          } else {
            output[i] = (lastOut + 0.08 * white) / 1.08;
            lastOut = output[i];
            output[i] *= 2.2;
          }
        }
        const whiteNoise = ctx.createBufferSource();
        whiteNoise.buffer = noiseBuffer;
        whiteNoise.loop = true;

        const filter = ctx.createBiquadFilter();
        filter.type = preset === "brown" ? "lowpass" : "bandpass";
        filter.frequency.setValueAtTime(preset === "brown" ? 350 : 800, ctx.currentTime);

        whiteNoise.connect(filter);
        filter.connect(masterGain);
        whiteNoise.start();
        soundscapeSourceNodesRef.current = [whiteNoise];
      } else if (preset === "lofi") {
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(450, ctx.currentTime);

        osc1.type = "triangle";
        osc1.frequency.setValueAtTime(130.81, ctx.currentTime); // C3
        osc2.type = "sine";
        osc2.frequency.setValueAtTime(196.00, ctx.currentTime); // G3

        osc1.connect(filter);
        osc2.connect(filter);
        filter.connect(masterGain);

        osc1.start();
        osc2.start();
        soundscapeSourceNodesRef.current = [osc1, osc2];
      }
      setIsSoundPlaying(true);
      setSoundPreset(preset);
    } catch {
      // Audio autoplay policy fallback
    }
  };

  const stopSoundscape = () => {
    try {
      soundscapeSourceNodesRef.current.forEach(node => {
        try { node.stop(); } catch {}
        try { node.disconnect(); } catch {}
      });
      soundscapeSourceNodesRef.current = [];
      if (soundscapeAudioCtxRef.current) {
        soundscapeAudioCtxRef.current.close().catch(() => {});
        soundscapeAudioCtxRef.current = null;
      }
    } catch {}
    setIsSoundPlaying(false);
  };

  const handleVolumeChange = (newVol: number) => {
    setSoundVolume(newVol);
    if (soundscapeGainRef.current && soundscapeAudioCtxRef.current) {
      soundscapeGainRef.current.gain.setValueAtTime(newVol * 0.14, soundscapeAudioCtxRef.current.currentTime);
    }
  };

  useEffect(() => {
    return () => {
      stopSoundscape();
    };
  }, []);

  // Break Countdown Engine
  useEffect(() => {
    if (notchMode !== "break" || isBreakPaused) return;
    const interval = setInterval(() => {
      setBreakRemainingSeconds(prev => {
        if (prev <= 1) {
          playAppleHapticSound("complete");
          onToast?.("☕ Break time finished! Ready to resume sprint.");
          setNotchMode("sprint");
          return 300;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [notchMode, isBreakPaused]);

  // Focus Countdown Engine
  useEffect(() => {
    if (!focusSession?.active || focusSession.isPaused) return;
    const interval = setInterval(() => {
      setFocusSession(prev => {
        if (!prev || !prev.active || prev.isPaused) return prev;
        if (prev.remainingSeconds <= 1) {
          recordUserActivity(currentUserId, {
            type: "focus_session",
            metadata: { minutes: Math.round(prev.totalSeconds / 60) }
          });
          setIntelligenceTick(t => t + 1);
          onToast?.(`🏆 Focus sprint completed! Great job maintaining deep work velocity.`);
          return null;
        }
        return {
          ...prev,
          remainingSeconds: prev.remainingSeconds - 1
        };
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [focusSession?.active, focusSession?.isPaused, currentUserId]);

  // Synthesized Apple Taptic Audio Feedback Engine (Zero external dependencies)
  const playAppleHapticSound = (type: "start" | "pause" | "resume" | "complete" | "tap") => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      if (ctx.state === "suspended") ctx.resume();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      const now = ctx.currentTime;
      if (type === "start") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(587.33, now); // D5
        osc.frequency.exponentialRampToValueAtTime(880, now + 0.12); // A5
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.start(now);
        osc.stop(now + 0.22);
      } else if (type === "complete") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(523.25, now); // C5
        osc.frequency.setValueAtTime(659.25, now + 0.08); // E5
        osc.frequency.setValueAtTime(783.99, now + 0.16); // G5
        osc.frequency.exponentialRampToValueAtTime(1046.5, now + 0.24); // C6
        gain.gain.setValueAtTime(0.1, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
        osc.start(now);
        osc.stop(now + 0.45);
      } else if (type === "pause") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.exponentialRampToValueAtTime(330, now + 0.08);
        gain.gain.setValueAtTime(0.05, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        osc.start(now);
        osc.stop(now + 0.12);
      } else if (type === "resume") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(330, now);
        osc.frequency.exponentialRampToValueAtTime(440, now + 0.08);
        gain.gain.setValueAtTime(0.05, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        osc.start(now);
        osc.stop(now + 0.12);
      } else if (type === "tap") {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(1200, now);
        gain.gain.setValueAtTime(0.03, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
        osc.start(now);
        osc.stop(now + 0.04);
      }
    } catch {
      // Audio autoplay policy fallback
    }
  };

  const handleStartFocus = (taskTitle?: string, taskId?: string, pageId?: string, minutes: number = 25) => {
    const title = taskTitle || "Deep Work Sprint";
    const totalSecs = minutes * 60;
    setFocusSession({
      active: true,
      taskTitle: title,
      taskId,
      pageId,
      totalSeconds: totalSecs,
      remainingSeconds: totalSecs,
      isPaused: false
    });
    setIslandExpanded(false); // starts in sleek Dynamic Island pill, can be tapped to expand
    playAppleHapticSound("start");
    recordUserActivity(currentUserId, {
      type: "focus_session",
      taskId,
      taskTitle: title,
      metadata: { minutes }
    });
    setIntelligenceTick(t => t + 1);
    onToast?.(`🎯 Focus Mode active in Dynamic Island (${minutes}m)`);
  };

  const handlePauseResumeFocus = () => {
    setFocusSession(prev => {
      if (!prev) return null;
      const nextPaused = !prev.isPaused;
      playAppleHapticSound(nextPaused ? "pause" : "resume");
      onToast?.(nextPaused ? "Focus timer paused ⏸️" : "Focus timer resumed ▶️");
      return { ...prev, isPaused: nextPaused };
    });
  };

  const handleAddFocusTime = (extraMinutes: number = 5) => {
    setFocusSession(prev => {
      if (!prev) return null;
      const addedSecs = extraMinutes * 60;
      playAppleHapticSound("tap");
      onToast?.(`Added +${extraMinutes}m to your focus session ⏱️`);
      return {
        ...prev,
        totalSeconds: prev.totalSeconds + addedSecs,
        remainingSeconds: prev.remainingSeconds + addedSecs
      };
    });
  };

  const handleStopFocus = () => {
    playAppleHapticSound("pause");
    setFocusSession(null);
    onToast?.("Focus session ended");
  };

  const handleCompleteFocusTask = () => {
    playAppleHapticSound("complete");
    if (focusSession?.taskId) {
      const matching = allCombinedTasks.find(t => t.id === focusSession.taskId);
      if (matching) {
        handleToggleTask(matching, { stopPropagation: () => {} } as any);
      } else {
        setTaskOverrides(prev => ({
          ...prev,
          [focusSession.taskId!]: {
            ...(prev[focusSession.taskId!] || {}),
            checked: true
          }
        }));
      }
    }
    recordUserActivity(currentUserId, {
      type: "focus_session",
      metadata: { minutes: 25, completedTask: true }
    });
    setIntelligenceTick(t => t + 1);
    onToast?.(`Focus task "${focusSession?.taskTitle}" completed! 100 XP gained`);
    setFocusSession(null);
  };

  const handleToggleRoutine = (id: string) => {
    setRoutines(prev => prev.map(r => {
      if (r.id === id) {
        const nextDone = !r.completed;
        if (nextDone) {
          recordUserActivity(currentUserId, {
            type: "routine_toggle",
            taskId: r.id,
            taskTitle: r.title
          });
          setIntelligenceTick(t => t + 1);
          onToast?.(`Habit "${r.title}" completed! Streak increased to ${r.streakDays + 1} days`);
        }
        return { ...r, completed: nextDone, streakDays: nextDone ? r.streakDays + 1 : Math.max(0, r.streakDays - 1) };
      }
      return r;
    }));
  };

  const handleAddRoutine = (routineData: { title: string; duration: string; vectorType: BentoVectorType; streakDays: number }) => {
    if (!routineData?.title?.trim()) return;
    const newR: RoutineItem = {
      id: `r-${Date.now()}`,
      title: routineData.title.trim(),
      vectorType: routineData.vectorType,
      streakDays: routineData.streakDays || 1,
      duration: routineData.duration || "10 min",
      completed: false
    };
    setRoutines(prev => [...prev, newR]);
    recordUserActivity(currentUserId, {
      type: "routine_toggle",
      taskId: newR.id,
      taskTitle: newR.title
    });
    setIntelligenceTick(t => t + 1);
    onToast?.(`New habit "${routineData.title.trim()}" added to your daily timeline`);
  };

  const handleEditRoutine = (id: string, updated: Partial<RoutineItem>) => {
    setRoutines(prev => prev.map(r => r.id === id ? { ...r, ...updated } : r));
    onToast?.(`Routine habit updated`);
  };

  const handleDeleteRoutine = (id: string) => {
    setRoutines(prev => prev.filter(r => r.id !== id));
    onToast?.(`Routine habit removed`);
  };

  const handleResetRoutinesDay = () => {
    setRoutines(prev => prev.map(r => ({ ...r, completed: false })));
    onToast?.("Daily routine reset for a fresh day");
  };

  // Live Workspace Reminders & Meetings
  const [liveReminders, setLiveReminders] = useState(() => loadReminders());
  useEffect(() => {
    return subscribeReminders(() => setLiveReminders(loadReminders()));
  }, []);

  const todayMeetingsList = React.useMemo<TodayMeetingItem[]>(() => {
    const todayStr = new Date().toISOString().split("T")[0];
    const filtered = liveReminders.filter(r => !r.date || r.date.includes(todayStr));
    return filtered.slice(0, 5).map((r, i) => ({
      id: r.id || `rem-${i}`,
      title: r.text || r.pageTitle || "Workspace Alignment & Review",
      time: r.date?.includes(":") ? r.date.split(" ").slice(1).join(" ") || "10:00 AM" : "Scheduled Sync",
      attendees: ["🧑", "👩"],
      link: r.pageId ? `page://${r.pageId}` : undefined
    }));
  }, [liveReminders]);

  const handleScheduleNewMeeting = (item?: { title: string; time: string; category?: string; link?: string }) => {
    if (!item?.title?.trim()) return;
    const todayStr = new Date().toISOString().split("T")[0];
    const newRem = {
      id: `rem-${Date.now()}`,
      text: item.title.trim(),
      date: `${todayStr} ${item.time}`,
      priority: item.category === "deep_work" ? "high" as const : "medium" as const
    };
    const current = loadReminders();
    saveReminders([...current, newRem]);
    if (typeof Notification !== "undefined" && Notification.permission !== "granted") {
      Notification.requestPermission();
    }
    onToast?.(`Scheduled "${item.title.trim()}" for ${item.time}! 📅`);
  };

  const handleDeleteMeeting = (id: string) => {
    const current = loadReminders();
    saveReminders(current.filter(r => r.id !== id));
    onToast?.("Meeting removed from today's schedule");
  };

  const handleCreateReminder = (title: string, time: string) => {
    const todayStr = new Date().toISOString().split("T")[0];
    const newRem = {
      id: `rem-${Date.now()}`,
      text: title.trim(),
      date: `${todayStr} ${time || "09:00"}`,
      priority: "high" as const
    };
    const current = loadReminders();
    saveReminders([...current, newRem]);
    if (typeof Notification !== "undefined" && Notification.permission !== "granted") {
      Notification.requestPermission();
    }
    onToast?.(`Reminder set for ${time || "09:00"}: "${title.trim()}"`);
  };

  const handleRemoveReminder = (id: string) => {
    const current = loadReminders();
    const target = current.find((r) => r.id === id) as (InboxReminder | undefined);
    saveReminders(current.filter((r) => r.id !== id));
    if (target?.dbId) void deleteReminderFromDb(target.dbId);
    onToast?.("Reminder dismissed");
  };

  const allCombinedTasks: TaskItem[] = [...localTasks, ...tasks]
    .filter(t => !taskOverrides[t.id]?.isDeleted)
    .map(t => {
      const override = taskOverrides[t.id];
      if (!override) return t;
      return {
        ...t,
        checked: override.checked !== undefined ? override.checked : t.checked,
        text: override.title !== undefined ? override.title : t.text,
        subtitle: override.subtitle !== undefined ? override.subtitle : (t as any).subtitle,
        due: override.due !== undefined ? override.due : (t as any).due,
        priority: override.priority !== undefined ? override.priority : (t as any).priority,
        editedAt: override.editedAt !== undefined ? override.editedAt : (t as any).editedAt,
      };
    });

  const completedCount = allCombinedTasks.filter(t => t.checked).length;
  const overdueCount = allCombinedTasks.filter(t => isTaskOverdue(t as any)).length;
  const pendingCount = allCombinedTasks.filter(t => !t.checked).length;
  const totalCount = allCombinedTasks.length;

  const currentTabTasks = allCombinedTasks.filter(t => {
    const isOverdue = isTaskOverdue(t as any);
    if (activeTab === 'all') return true;
    if (activeTab === 'completed') return t.checked;
    if (activeTab === 'overdue') return isOverdue;
    return !t.checked && !isOverdue;
  });

  const [activeScope, setActiveScope] = useState<"assignees" | "priority" | "project">("assignees");
  const [activeHorizon, setActiveHorizon] = useState<"today" | "7d" | "30d" | "all">("all");
  const [activeLensFilters, setActiveLensFilters] = useState<{ hideCompleted?: boolean; urgentOnly?: boolean; dueSoon?: boolean }>({});
  const [activeSortBy, setActiveSortBy] = useState<"urgency" | "due" | "name">("urgency");

  const filteredTasks = React.useMemo(() => {
    let result = [...currentTabTasks];

    // Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(t => t.text?.toLowerCase().includes(q) || t.pageTitle?.toLowerCase().includes(q));
    }

    // Smart Lens Filters
    if (activeLensFilters.hideCompleted) {
      result = result.filter(t => !t.checked);
    }
    if (activeLensFilters.urgentOnly) {
      result = result.filter(t => (t as any).priority === 'urgent' || (t as any).priority === 'high');
    }
    if (activeLensFilters.dueSoon) {
      result = result.filter(t => {
        if (!(t as any).due) return false;
        const d = new Date((t as any).due).getTime();
        const now = Date.now();
        return d >= now && d <= now + 7 * 86400000;
      });
    }

    // Date Scrubber Filter
    if (selectedDateIso) {
      result = result.filter(t => {
        if (!(t as any).due) return true;
        return (t as any).due.includes(selectedDateIso) || selectedDateIso.includes((t as any).due);
      });
    }

    // Time Horizon
    if (activeHorizon !== "all") {
      const now = Date.now();
      const horizonMs = activeHorizon === "today" ? 86400000 : activeHorizon === "7d" ? 7 * 86400000 : 30 * 86400000;
      result = result.filter(t => {
        if (!(t as any).due && !t.editedAt) return true;
        const targetTime = (t as any).due ? new Date((t as any).due).getTime() : Number(t.editedAt);
        return Math.abs(targetTime - now) <= horizonMs;
      });
    }

    // Sorting
    result.sort((a, b) => {
      if (activeSortBy === "urgency") {
        const pOrder: Record<string, number> = { urgent: 0, high: 1, medium: 2, low: 3 };
        const pa = pOrder[(a as any).priority || "medium"] ?? 2;
        const pb = pOrder[(b as any).priority || "medium"] ?? 2;
        return pa - pb;
      }
      if (activeSortBy === "due") {
        const da = (a as any).due ? new Date((a as any).due).getTime() : 9999999999999;
        const db = (b as any).due ? new Date((b as any).due).getTime() : 9999999999999;
        return da - db;
      }
      return (a.text || "").localeCompare(b.text || "");
    });

    return result;
  }, [currentTabTasks, searchQuery, activeLensFilters, selectedDateIso, activeHorizon, activeSortBy]);

  const handleInlineSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inlineTitle.trim()) return;
    const isUrgent = activeTab === 'overdue' || inlinePriority === 'urgent';
    const isDone = activeTab === 'completed';
    const newTask: TaskItem = {
      id: `task-local-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      type: 'todo',
      text: inlineTitle.trim(),
      subtitle: inlineSubtitle.trim() || undefined,
      due: inlineDue.trim() || undefined,
      priority: isUrgent ? 'urgent' : inlinePriority,
      checked: isDone,
      pageTitle: 'My Tasks',
      pageIcon: '✓',
      pageId: '',
    } as any;
    setLocalTasks(prev => [newTask, ...prev]);
    recordUserActivity(currentUserId, {
      type: "task_create",
      taskId: newTask.id,
      taskTitle: inlineTitle.trim(),
      priority: isUrgent ? 'urgent' : inlinePriority,
      due: inlineDue.trim() || undefined
    });
    setIntelligenceTick(t => t + 1);
    onToast?.(`Task "${inlineTitle.trim()}" created`);
    setInlineTitle("");
    setInlineSubtitle("");
    setInlineDue("");
    setInlinePriority('medium');
    setIsInlineAdding(false);
  };

  const stackedDispatchedTasks = React.useMemo(() => {
    const uncompleted = allCombinedTasks.filter(t => !t.checked);
    const source = uncompleted.length > 0 ? uncompleted : [];

    // Prioritize user created tasks and high-priority deliverables
    const sorted = [...source].sort((a, b) => {
      const aIsUser = a.id.startsWith("task-local") || a.id.startsWith("task-custom") || (a as any).sourceType === "user_created";
      const bIsUser = b.id.startsWith("task-local") || b.id.startsWith("task-custom") || (b as any).sourceType === "user_created";
      if (aIsUser && !bIsUser) return -1;
      if (!aIsUser && bIsUser) return 1;

      const aUrgent = (a as any).priority === "urgent" ? 2 : (a as any).priority === "high" ? 1 : 0;
      const bUrgent = (b as any).priority === "urgent" ? 2 : (b as any).priority === "high" ? 1 : 0;
      return bUrgent - aUrgent;
    });

    if (sorted.length === 0) {
      return [];
    }

    return sorted.slice(0, 10).map((t) => {
      const isUserCreated = t.id.startsWith("task-local") || t.id.startsWith("task-custom") || (t as any).sourceType === "user_created";
      const isUrgent = (t as any).priority === "urgent";
      const isHigh = (t as any).priority === "high";

      return {
        id: t.id,
        title: t.text || "Workspace Task",
        subtitle: (t as any).subtitle || (isUserCreated ? "Personal deliverable created by you" : t.pageTitle ? `Project: ${t.pageTitle}` : "Workspace action item"),
        assignedAgo: t.editedAt ? timeAgo(String(t.editedAt)) : "Just now",
        type: isUserCreated ? "Created by You" : isUrgent ? "Urgent Action" : isHigh ? "High Priority" : "Task Item",
        sourceType: isUserCreated ? "user_created" : ((t as any).sourceType || "workspace_task"),
        authorName: isUserCreated ? "You" : userName || undefined,
        priority: (t as any).priority || "medium",
        pageId: t.pageId,
        pageTitle: t.pageTitle,
        checked: Boolean(t.checked)
      };
    });
  }, [allCombinedTasks, userName]);

  const stackedCompletedTasks = React.useMemo(() => {
    return allCombinedTasks
      .filter(t => t.checked)
      .map(t => ({
        id: t.id,
        title: t.text || "Untitled task",
        subtitle: (t as any).subtitle || (t.pageTitle ? `From page: ${t.pageTitle}` : "Workspace deliverable"),
        assignedAgo: t.editedAt ? timeAgo(String(t.editedAt)) : "Completed",
        type: (t as any).priority === "urgent" ? "Urgent Action" : "Workspace Task",
        priority: (t as any).priority || "medium",
        pageId: t.pageId,
        pageTitle: t.pageTitle,
        checked: true
      }));
  }, [allCombinedTasks]);

  const totalTaskStats = React.useMemo(() => ({
    total: totalCount,
    completed: completedCount,
    pending: pendingCount,
    urgent: overdueCount + allCombinedTasks.filter(t => !t.checked && ((t as any).priority === 'urgent' || (t as any).priority === 'high')).length,
    high: allCombinedTasks.filter(t => (t as any).priority === 'high').length,
    medium: allCombinedTasks.filter(t => (t as any).priority === 'medium').length,
    low: allCombinedTasks.filter(t => (t as any).priority === 'low').length,
    projectsCount: new Set(allCombinedTasks.map(t => t.pageId).filter(Boolean)).size || 1
  }), [totalCount, completedCount, pendingCount, overdueCount, allCombinedTasks]);

  const intelligenceReport = React.useMemo<IntelligenceReport>(() => {
    return analyzeUserPatterns(currentUserId, allCombinedTasks, routines);
  }, [currentUserId, allCombinedTasks, routines, intelligenceTick]);

  const handleApplyIntelligenceAction = (card: any) => {
    if (card.actionType === "start_focus") {
      const candidateTask = allCombinedTasks.find(t => !t.checked && ((t as any).priority === 'urgent' || (t as any).priority === 'high')) || allCombinedTasks.find(t => !t.checked);
      handleStartFocus(
        candidateTask ? (candidateTask.text || candidateTask.pageTitle) : "Deep Work Sprint",
        candidateTask?.id,
        candidateTask?.pageId,
        25
      );
    } else if (card.actionType === "breakdown_task") {
      if (pastelProjects.length > 0) {
        setInspectingProject(pastelProjects[0]);
      }
      onToast?.(`Inspecting project goals to decompose tasks`);
    } else if (card.actionType === "reschedule_overdue") {
      onToast?.(`Rescheduled overdue items to your peak flow window`);
    } else {
      onToast?.(`Applied proactive recommendation: ${card.title}`);
    }
  };

  const handleDispatcherDone = (st: any) => {
    const matching = allCombinedTasks.find(t => t.id === st.id);
    if (matching) {
      handleToggleTask(matching, { stopPropagation: () => {} } as any);
    } else {
      onToast?.(`Task "${st.title}" marked as completed!`);
    }
  };

  const handleDispatcherReopen = (st: any) => {
    const matching = allCombinedTasks.find(t => t.id === st.id);
    if (matching) {
      handleToggleTask(matching, { stopPropagation: () => {} } as any);
    } else {
      setTaskOverrides(prev => ({
        ...prev,
        [st.id]: {
          ...(prev[st.id] || {}),
          checked: false
        }
      }));
      onToast?.(`Task "${st.title}" reopened to queue`);
    }
  };

  const handleToggleTask = (task: TaskItem, e: React.MouseEvent) => {
    e.stopPropagation();
    const nextChecked = !task.checked;
    setTaskOverrides(prev => ({
      ...prev,
      [task.id]: {
        ...(prev[task.id] || {}),
        checked: nextChecked
      }
    }));
    // Sync live workspace page block in Supabase
    if (onBlockPatch && task.pageId && task.id) {
      onBlockPatch(task.pageId, task.id, { checked: nextChecked });
    }
    if (nextChecked) {
      recordUserActivity(currentUserId, {
        type: "task_complete",
        taskId: task.id,
        taskTitle: task.text,
        priority: (task as any).priority || "medium",
        due: (task as any).due
      });
      setIntelligenceTick(t => t + 1);
    }
    onToast?.(nextChecked ? "Task marked completed ✓" : "Task marked pending");
  };

  const startEditTask = (task: any, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingTaskId(task.id);
    setEditTitle(task.text || "");
    setEditSubtitle((task as any).subtitle || "");
    setEditDue((task as any).due || "");
    setEditPriority((task as any).priority || "medium");
  };

  const saveEditTask = (taskId: string, e: React.FormEvent) => {
    e.preventDefault();
    if (!editTitle.trim()) return;
    setTaskOverrides(prev => ({
      ...prev,
      [taskId]: {
        ...(prev[taskId] || {}),
        checked: prev[taskId]?.checked ?? false,
        title: editTitle.trim(),
        subtitle: editSubtitle.trim() || undefined,
        due: editDue.trim() || undefined,
        priority: editPriority,
        editedAt: Date.now()
      }
    }));
    // Sync to live workspace block
    const matching = allCombinedTasks.find(t => t.id === taskId);
    if (onBlockPatch && matching?.pageId) {
      onBlockPatch(matching.pageId, taskId, {
        text: editTitle.trim(),
        subtitle: editSubtitle.trim() || undefined,
        due: editDue.trim() || undefined,
        priority: editPriority
      });
    }
    setEditingTaskId(null);
    onToast?.("Task updated across workspace");
  };

  const handleDeleteTask = (taskId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setTaskOverrides(prev => ({
      ...prev,
      [taskId]: { ...(prev[taskId] || {}), checked: false, isDeleted: true }
    }));
    onToast?.("Task removed");
  };

  const formatEditedTime = (ts?: number) => {
    if (!ts) return "";
    const d = new Date(ts);
    return `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })} at ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  };

  const projectScopeBreakdown = React.useMemo(() => {
    const map = new Map<string, { id: string; name: string; count: number }>();
    allCombinedTasks.forEach(t => {
      const pId = t.pageId || 'dispatched';
      const pName = t.pageTitle || 'Dispatched Items';
      const existing = map.get(pId) || { id: pId, name: pName, count: 0 };
      existing.count += 1;
      map.set(pId, existing);
    });
    return Array.from(map.values());
  }, [allCombinedTasks]);

  const priorityScopeBreakdown = React.useMemo(() => ({
    urgent: overdueCount + allCombinedTasks.filter(t => (t as any).priority === 'urgent').length,
    high: allCombinedTasks.filter(t => (t as any).priority === 'high').length,
    medium: allCombinedTasks.filter(t => (t as any).priority === 'medium' || !(t as any).priority).length,
    low: allCombinedTasks.filter(t => (t as any).priority === 'low').length,
  }), [overdueCount, allCombinedTasks]);

  // REAL Workspace Projects extracted from workspace pages (Image 1)
  const pastelProjects: ProjectCardData[] = React.useMemo(() => {
    const candidatePages = pages.filter(p => p.blocks && p.blocks.length > 0);
    const sourcePages = candidatePages.length > 0 ? candidatePages : pages;
    if (sourcePages.length > 0) {
      const themes: ("mint" | "lavender" | "peach")[] = ["mint", "lavender", "peach"];
      return sourcePages.slice(0, 6).map((page, idx) => {
        const pageTodos = allCombinedTasks.filter(t => t.pageId === page.id);
        const pageDone = pageTodos.filter(t => t.checked).length;
        const total = pageTodos.length;
        const progress = total > 0 ? Math.round((pageDone / total) * 100) : 0;
        const earliestDue = pageTodos.find(t => (t as any).due)?.due || (page as any).due || "Ongoing";
        return {
          id: page.id,
          title: page.title || "Untitled Project",
          author: userName || "You",
          status: progress === 100 ? "Completed" : "Ongoing",
          priority: pageTodos.some(t => (t as any).priority === 'urgent' || (t as any).priority === 'high') ? "High" : "Medium",
          progress,
          dueDate: earliestDue,
          commentsCount: pageTodos.length,
          membersCount: 1,
          theme: themes[idx % themes.length]
        };
      });
    }
    return [];
  }, [pages, allCombinedTasks, userName]);

  // LIVE Priority Velocity Metrics (Image 3 Pill Bars)
  const velocityMetrics: VelocityMetric[] = React.useMemo(() => {
    const total = totalCount || 1;
    const uCount = priorityScopeBreakdown.urgent;
    const hCount = priorityScopeBreakdown.high;
    const mCount = priorityScopeBreakdown.medium;
    const lCount = priorityScopeBreakdown.low;

    return [
      { label: "Urgent", priorityKey: "urgent", percentage: Math.min(100, Math.round((uCount / total) * 100) || (uCount > 0 ? 48 : 0)), color: "#f7a93b", count: uCount },
      { label: "High", priorityKey: "high", percentage: Math.min(100, Math.round((hCount / total) * 100) || (hCount > 0 ? 33 : 0)), color: "#7e3b2b", count: hCount },
      { label: "Medium", priorityKey: "medium", percentage: Math.min(100, Math.round((mCount / total) * 100) || (mCount > 0 ? 27 : 0)), color: "#7b9e3b", count: mCount },
      { label: "Low", priorityKey: "low", percentage: Math.min(100, Math.round((lCount / total) * 100) || (lCount > 0 ? 40 : 0)), color: "#545c47", count: lCount },
    ];
  }, [totalCount, priorityScopeBreakdown]);

  const liveFormattedDate = React.useMemo(() => {
    return new Intl.DateTimeFormat('en-US', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }).format(new Date());
  }, []);

  const handleSaveReflection = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reflectionText.trim() || !reflectingEntry) return;
    try {
      const key = `noska_reflections_${currentUserId || "default"}${activeWorkspaceId ? `:${activeWorkspaceId}` : ""}`;
      const prev = JSON.parse(localStorage.getItem(key) || "[]");
      prev.unshift({
        id: `refl-${Date.now()}`,
        prompt: reflectingEntry.prompt,
        response: reflectionText.trim(),
        tag: reflectingEntry.tag,
        timestamp: Date.now()
      });
      localStorage.setItem(key, JSON.stringify(prev));
    } catch {}
    onToast?.(`Reflection saved to your mindful workspace journal ✨`);
    setReflectionText("");
    setReflectingEntry(null);
  };

  return (
    <RouteShell
      title={`Hi, ${userName?.split(' ')[0] || 'Creator'} 👋`}
      subtitle={liveFormattedDate}
      actions={
        <div className="flex items-center gap-3">
          <motion.button
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.96 }}
            onClick={() => setIsInlineAdding(true)}
            className="flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-gradient-to-r from-[#2956ff] via-[#434eff] to-[#6042ff] hover:from-[#1e48f0] hover:to-[#5233ef] text-[13px] font-semibold text-white shadow-[0_4px_16px_rgba(67,78,255,0.4)] hover:shadow-[0_6px_22px_rgba(67,78,255,0.55)] transition-all cursor-pointer select-none"
          >
            <Plus size={15} strokeWidth={2.6} />
            <span>New Task</span>
          </motion.button>
        </div>
      }
    >
      <div className="space-y-7 max-w-7xl mx-auto">
        {/* TOP HERO ROW: Lavender Grid Banner + Peach Reminder Banner (Desktop 2-Col Grid) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <HeroProjectGridBanner
            title={pastelProjects[0]?.title ? `Focus: ${pastelProjects[0].title}` : "Workspace Master Sprint"}
            remainingTime={
              focusSession?.active
                ? `${Math.floor(focusSession.remainingSeconds / 60)}:${(focusSession.remainingSeconds % 60).toString().padStart(2, '0')}`
                : pendingCount > 0 ? `${Math.max(1, pendingCount * 25)}m Focus` : "All Done"
            }
            statusText={
              focusSession?.active
                ? `Focus Active • ${focusSession.isPaused ? "Paused" : "Deep Work Sprint"}`
                : pendingCount > 0
                  ? `${pendingCount} active task${pendingCount > 1 ? "s" : ""} in queue • ${overdueCount > 0 ? `${overdueCount} urgent` : "On track"}`
                  : "All workspace deliverables completed"
            }
            onStartFocus={() => {
              if (focusSession?.active) {
                handlePauseResumeFocus();
              } else {
                const topTask = allCombinedTasks.find(t => !t.checked);
                handleStartFocus(
                  topTask ? (topTask.text || topTask.pageTitle) : (pastelProjects[0]?.title || "Deep Work Focus"),
                  topTask?.id,
                  topTask?.pageId,
                  25
                );
              }
            }}
          />
          <PeachReminderBanner
            title="Set a reminder"
            description="Schedule a check-in or routine alert so key deliverables stay on track."
            buttonLabel="Set Reminder"
            reminders={liveReminders}
            onCreateReminder={handleCreateReminder}
            onRemoveReminder={handleRemoveReminder}
          />
        </div>

        {/* 4 Soft Pastel Gradient Glass KPI Metric Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <GlassKpiCard
            count={totalCount}
            label="Total tasks"
            variant="blue"
            active={activeTab === 'all'}
            onClick={() => setActiveTab('all')}
            badgeIcon={<FileText size={16} />}
          />
          <GlassKpiCard
            count={completedCount}
            label="Completed"
            variant="green"
            active={activeTab === 'completed'}
            onClick={() => setActiveTab('completed')}
            badgeIcon={<Check size={16} strokeWidth={2.5} />}
          />
          <GlassKpiCard
            count={pendingCount}
            label="Pending"
            variant="peach"
            active={activeTab === 'upcoming'}
            onClick={() => setActiveTab('upcoming')}
            badgeIcon={<Clock size={16} />}
          />
          <GlassKpiCard
            count={overdueCount}
            label="Overdue / Urgent"
            variant="rose"
            active={activeTab === 'overdue'}
            onClick={() => setActiveTab('overdue')}
            badgeIcon={<AlertTriangle size={16} />}
          />
        </div>

        {/* HORIZONTAL WEEK DATE SCRUBBER & FULL MONTH HEATMAP MATRIX */}
        <div className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-bold text-neutral-400 uppercase tracking-wider">
              Calendar & Timeline Scrubber
            </span>
            {selectedDateIso && (
              <button
                type="button"
                onClick={() => setSelectedDateIso(undefined)}
                className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Clear date filter ✕
              </button>
            )}
          </div>
          <WeekDateScrubber
            selectedDate={selectedDateIso}
            onSelectDate={(iso) => {
              setSelectedDateIso(prev => prev === iso ? undefined : iso);
              onToast?.(`Focused date: ${iso}`);
            }}
            taskCountByDate={{
              [new Date().toISOString().split("T")[0]]: pendingCount
            }}
          />
        </div>

        {/* MAIN DESKTOP 2-COLUMN SPLIT */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          {/* LEFT MAIN COLUMN (Col Span 7) */}
          <div className="lg:col-span-7 space-y-7">
            {/* Pastel Project Cards Showcase (Image 1 Mint & Lavender cards) */}
            <div className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <h3 className="text-base font-extrabold text-neutral-900 dark:text-neutral-100 tracking-tight">
                  Your Projects & Goals
                </h3>
                <span className="text-xs font-semibold text-neutral-400">
                  {pastelProjects.length} Active in workspace
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {pastelProjects.length === 0 ? (
                  <div className="col-span-full p-6 text-center rounded-[24px] bg-[#fafaf9] dark:bg-[#1c1c21] border border-dashed border-[#e7e5e1] dark:border-[#333338] space-y-3">
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">
                      No project documents created yet.
                    </p>
                    <button
                      type="button"
                      onClick={() => onNew("default")}
                      className="px-4 py-2 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-xs font-bold shadow-xs hover:scale-102 transition cursor-pointer"
                    >
                      + Create Project Page
                    </button>
                  </div>
                ) : (
                  pastelProjects.slice(0, 4).map((p) => (
                    <PastelProjectCard
                      key={p.id}
                      project={p}
                      onOpen={() => p.id && onSelect(p.id)}
                      onQuickInspect={() => setInspectingProject(p)}
                      onEdit={() => onToast?.(`Editing project "${p.title}"`)}
                    />
                  ))
                )}
              </div>
            </div>

            {/* "MY TURN" Bento Time-Blocked Habit & Task Grid */}
            <MyTurnBentoGrid
              userId={currentUserId}
              workspaceTasks={allCombinedTasks}
              onToggleWorkspaceTask={(taskId) => {
                const matching = allCombinedTasks.find(t => t.id === taskId);
                if (matching) {
                  handleToggleTask(matching, { stopPropagation: () => {} } as any);
                }
              }}
              onToggleItem={(id, done) => {
                if (done) {
                  recordUserActivity(currentUserId, {
                    type: "routine_toggle",
                    taskId: id,
                    taskTitle: `Turn block ${id}`
                  });
                  setIntelligenceTick(t => t + 1);
                }
              }}
              onToast={onToast}
            />

            {/* Daily Routine Timeline Checklist */}
            <DailyRoutineTimeline
              routines={routines}
              onToggleRoutine={handleToggleRoutine}
              onAddRoutine={handleAddRoutine}
              onEditRoutine={handleEditRoutine}
              onDeleteRoutine={handleDeleteRoutine}
              onResetDay={handleResetRoutinesDay}
            />

            {/* Tactile Tasks Card (Main Interactive Task Board) */}
            <div className="rounded-[28px] border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#17171a] p-7 sm:p-8 shadow-[0_8px_30px_rgb(0,0,0,0.04)] dark:shadow-[0_12px_32px_-4px_rgba(0,0,0,0.45)]">
              {/* Header Row: Tabs & Search */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 border-b border-black/[0.06] dark:border-white/[0.08] pb-3 mb-5">
                {/* Sliding Pill Tabs */}
                <div className="flex items-center gap-6 relative">
                  {([
                    { id: 'all', label: 'All Tasks' },
                    { id: 'upcoming', label: 'Upcoming' },
                    { id: 'overdue', label: 'Overdue' },
                    { id: 'completed', label: 'Completed' }
                  ] as const).map(tab => {
                    const isActive = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={`text-[15px] pb-2 font-medium transition-colors relative cursor-pointer ${
                          isActive
                            ? 'font-bold text-neutral-900 dark:text-neutral-100'
                            : 'text-neutral-400 dark:text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300'
                        }`}
                      >
                        <span>{tab.label}</span>
                        {isActive && (
                          <motion.div
                            layoutId="workspace-tasks-tab-pill-indicator"
                            className="absolute bottom-[-13px] left-1/2 -translate-x-1/2 w-6 h-1 rounded-full bg-neutral-900 dark:bg-neutral-100 z-10"
                            transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Search Input */}
                <div className="relative min-w-[220px]">
                  <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter tasks..."
                    className="w-full rounded-full border border-black/10 dark:border-white/10 bg-neutral-50 dark:bg-neutral-800/60 pl-9 pr-4 py-1.5 text-xs text-[var(--text)] outline-none focus:border-blue-400 placeholder:text-slate-400"
                  />
                </div>
              </div>

              {/* Create Task Row */}
              <div className="mb-4">
                {isInlineAdding ? (
                  <form onSubmit={handleInlineSubmit} className="p-3.5 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-black/[0.08] dark:border-white/[0.1] space-y-2.5">
                    <input
                      type="text"
                      value={inlineTitle}
                      onChange={(e) => setInlineTitle(e.target.value)}
                      placeholder="What needs to be done?"
                      autoFocus
                      className="w-full bg-transparent px-2 text-sm font-medium text-[var(--text)] outline-none placeholder:text-neutral-400"
                    />
                    <input
                      type="text"
                      value={inlineSubtitle}
                      onChange={(e) => setInlineSubtitle(e.target.value)}
                      placeholder="Description or notes (optional)"
                      className="w-full bg-transparent px-2 text-xs text-[var(--secondary)] outline-none placeholder:text-neutral-400"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-black/[0.05] dark:border-white/[0.08]">
                      <div className="flex items-center gap-2">
                        <TactileDuePicker
                          value={inlineDue}
                          onChange={setInlineDue}
                        />
                        <TactilePriorityPicker
                          value={inlinePriority}
                          onChange={setInlinePriority}
                        />
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setIsInlineAdding(false)}
                          className="px-3 py-1 text-xs text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="px-4 py-1.5 rounded-xl bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 text-xs font-semibold shadow-sm cursor-pointer"
                        >
                          Add Task
                        </button>
                      </div>
                    </div>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsInlineAdding(true)}
                    className="flex items-center gap-3.5 py-1 text-left cursor-pointer group select-none"
                  >
                    <div className="size-9 rounded-full bg-gradient-to-br from-neutral-50 to-neutral-100 dark:from-neutral-800 dark:to-neutral-900 border border-black/[0.08] dark:border-white/[0.1] shadow-2xs flex items-center justify-center text-neutral-500 group-hover:scale-105 group-hover:shadow-xs transition-all">
                      <Plus size={15} strokeWidth={2.4} />
                    </div>
                    <span className="text-[15px] font-medium text-neutral-500 dark:text-neutral-400 group-hover:text-neutral-700 dark:group-hover:text-neutral-200 transition-colors">
                      Create Task
                    </span>
                  </button>
                )}
              </div>

              {/* Tasks List */}
              {filteredTasks.length === 0 ? (
                <div className="py-12 text-center">
                  <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-blue-500/10 text-blue-500 border border-blue-500/20 shadow-xs">
                    <CheckSquare size={26} />
                  </div>
                  <h3 className="text-sm font-bold text-[var(--text)] mb-1">No {activeTab} tasks</h3>
                  <p className="text-xs text-[var(--muted)] max-w-sm mx-auto mb-4">
                    Checkboxes created in your documents and notes will automatically sync here.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-dashed divide-black/[0.08] dark:divide-white/[0.08]">
                  {filteredTasks.map((task, idx) => {
                    const isChecked = task.checked;
                    const isUrgent = !isChecked && ((task as any).priority === 'urgent' || task.text?.toLowerCase().includes("urgent"));
                    const badgeTheme = isChecked 
                      ? 'purple' 
                      : isUrgent 
                      ? 'rose' 
                      : idx % 2 === 0 
                      ? 'green' 
                      : 'amber';

                    if (editingTaskId === task.id) {
                      return (
                        <form
                          key={`edit-${task.id}`}
                          onSubmit={(e) => saveEditTask(task.id, e)}
                          className="p-3.5 rounded-2xl bg-neutral-50 dark:bg-neutral-800/80 border border-blue-500/40 space-y-2.5 my-2 shadow-xs"
                        >
                          <input
                            type="text"
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            placeholder="Task title"
                            autoFocus
                            className="w-full bg-transparent px-2 text-sm font-medium text-[var(--text)] outline-none"
                          />
                          <input
                            type="text"
                            value={editSubtitle}
                            onChange={(e) => setEditSubtitle(e.target.value)}
                            placeholder="Description (optional)"
                            className="w-full bg-transparent px-2 text-xs text-[var(--secondary)] outline-none"
                          />
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-black/[0.05] dark:border-white/[0.08]">
                            <div className="flex items-center gap-2">
                              <TactileDuePicker
                                value={editDue}
                                onChange={setEditDue}
                              />
                              <TactilePriorityPicker
                                value={editPriority}
                                onChange={setEditPriority}
                              />
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditingTaskId(null)}
                                className="px-3 py-1 text-xs text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300 cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="submit"
                                className="px-4 py-1.5 rounded-xl bg-blue-600 text-white text-xs font-semibold shadow-sm cursor-pointer"
                              >
                                Save
                              </button>
                            </div>
                          </div>
                        </form>
                      );
                    }

                    return (
                      <motion.div
                        key={`${task.pageId || 'local'}-${task.id}`}
                        layout
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.96 }}
                        onClick={() => task.pageId && onSelect(task.pageId)}
                        className={`flex items-center justify-between gap-4 py-3.5 px-2 group select-none transition-colors rounded-xl ${
                          task.pageId ? 'cursor-pointer hover:bg-black/[0.02] dark:hover:bg-white/[0.03]' : 'hover:bg-black/[0.015] dark:hover:bg-white/[0.02]'
                        }`}
                      >
                        <div className="flex items-center gap-3.5 min-w-0 flex-1">
                          {/* Tactile Circular Badge with Interactive Toggle */}
                          <button
                            type="button"
                            onClick={(e) => handleToggleTask(task, e)}
                            className="shrink-0 cursor-pointer focus:outline-none"
                            title={isChecked ? "Mark pending" : "Mark completed"}
                          >
                            {badgeTheme === 'purple' && (
                              <div className="size-9 rounded-full flex items-center justify-center bg-gradient-to-br from-purple-100 to-purple-200 dark:from-purple-950 dark:to-purple-900 border border-purple-500/30 text-purple-600 dark:text-purple-400 shadow-[0_4px_14px_-1px_rgba(139,92,246,0.35)] group-hover:scale-105 transition-transform">
                                <Check size={14} strokeWidth={3} />
                              </div>
                            )}
                            {badgeTheme === 'green' && (
                              <div className="size-9 rounded-full flex items-center justify-center bg-gradient-to-br from-emerald-50 to-emerald-100 dark:from-emerald-950 dark:to-emerald-900 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 shadow-[0_4px_14px_-1px_rgba(16,185,129,0.3)] group-hover:scale-105 transition-transform relative">
                                <svg className="absolute inset-0 size-full" viewBox="0 0 36 36">
                                  <circle cx="18" cy="18" r="15.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeDasharray="3 3.5" className="text-emerald-500/70" />
                                </svg>
                                <Check size={12} strokeWidth={2.8} className="relative z-10" />
                              </div>
                            )}
                            {badgeTheme === 'amber' && (
                              <div className="size-9 rounded-full flex items-center justify-center bg-gradient-to-br from-amber-50 to-amber-100 dark:from-amber-950 dark:to-amber-900 border border-amber-500/30 text-amber-600 dark:text-amber-400 shadow-[0_4px_14px_-1px_rgba(245,158,11,0.3)] group-hover:scale-105 transition-transform relative">
                                <svg className="absolute inset-0 size-full" viewBox="0 0 36 36">
                                  <circle cx="18" cy="18" r="15.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeDasharray="2.5 3" className="text-amber-500/70" />
                                </svg>
                                <Play size={11} strokeWidth={2.6} className="ml-0.5 relative z-10 fill-amber-600/30" />
                              </div>
                            )}
                            {badgeTheme === 'rose' && (
                              <div className="size-9 rounded-full flex items-center justify-center bg-gradient-to-br from-rose-100 to-rose-200 dark:from-rose-950 dark:to-rose-900 border border-rose-500/30 text-rose-600 dark:text-rose-400 shadow-[0_4px_14px_-1px_rgba(244,63,94,0.3)] group-hover:scale-105 transition-transform">
                                <Clock size={13} strokeWidth={2.6} />
                              </div>
                            )}
                          </button>

                          {/* Title, Subtitle, and Badges */}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className={`text-[15px] font-medium truncate inline-block ${
                                isChecked 
                                  ? 'text-purple-600 dark:text-purple-400 line-through decoration-2 decoration-purple-500/80 dark:decoration-purple-400/80' 
                                  : 'text-neutral-800 dark:text-neutral-200'
                              }`}>
                                {task.text || "Untitled task"}
                              </span>

                              {/* Priority Badge */}
                              {(task as any).priority && (task as any).priority !== 'medium' && (
                                <span className={`px-2 py-0.5 rounded-lg text-[10.5px] font-bold uppercase tracking-wider ${
                                  (task as any).priority === 'urgent'
                                    ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/25'
                                    : (task as any).priority === 'high'
                                    ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/25'
                                    : 'bg-neutral-500/15 text-neutral-600 dark:text-neutral-400 border border-neutral-500/25'
                                }`}>
                                  {(task as any).priority === 'urgent' ? '🔥 Urgent' : (task as any).priority}
                                </span>
                              )}

                              {/* Due Date / Timeline Badge */}
                              {(task as any).due && (
                                <span className={`px-2 py-0.5 rounded-lg text-[11px] font-medium flex items-center gap-1 ${
                                  (task as any).priority === 'urgent'
                                    ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/20'
                                    : 'bg-black/[0.04] dark:bg-white/[0.06] text-neutral-600 dark:text-neutral-300 border border-black/[0.05] dark:border-white/[0.08]'
                                }`}>
                                  <Calendar size={11} />
                                  <span>{(task as any).due}</span>
                                </span>
                              )}

                              {/* Edited timestamp badge */}
                              {(task as any).editedAt && (
                                <span
                                  className="px-2 py-0.5 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 text-[10.5px] font-medium flex items-center gap-1"
                                  title={`Last edited: ${formatEditedTime((task as any).editedAt)}`}
                                >
                                  <Clock size={10} />
                                  <span>Edited</span>
                                </span>
                              )}
                            </div>

                            {(task as any).subtitle && (
                              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5 truncate">
                                {(task as any).subtitle}
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Right: Page Origin & Action Buttons on Hover */}
                        <div className="flex items-center gap-3 shrink-0">
                          <div className="text-xs text-neutral-400 dark:text-neutral-500 flex items-center gap-1.5 shrink-0">
                            <span>{task.pageIcon}</span>
                            <span className="truncate max-w-[120px] hidden sm:inline">{task.pageTitle}</span>
                          </div>

                          <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                            <button
                              type="button"
                              onClick={(e) => startEditTask(task, e)}
                              className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
                              title="Edit task"
                            >
                              <Pencil size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => handleDeleteTask(task.id, e)}
                              className="p-1.5 rounded-lg text-neutral-400 hover:text-rose-600 hover:bg-rose-500/10 transition-colors cursor-pointer"
                              title="Delete task"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Quick Journal & Mindful Reflection Section (Image 3 Quick Journal) */}
            <QuickJournalSection
              onSelectPrompt={(entry) => setReflectingEntry(entry)}
            />
          </div>

          {/* RIGHT SIDEBAR COLUMN (Col Span 5) */}
          <div className="lg:col-span-5 space-y-7">
            {/* Noska Task Intelligence 7-Day Cognitive Engine */}
            <NoskaIntelligenceHub
              cognitiveScore={intelligenceReport.summary.cognitiveHealthScore}
              peakWindow={intelligenceReport.summary.peakProductivityWindow}
              adviceList={intelligenceReport.adviceList}
              actionCards={intelligenceReport.actionCards}
              dayVelocity={intelligenceReport.dayByDayVelocity}
              onApplyCardAction={handleApplyIntelligenceAction}
              onRefreshIntelligence={() => {
                setIntelligenceTick(t => t + 1);
                onToast?.("Noska Intelligence re-analyzed your workspace rhythms ✨");
              }}
            />

            {/* 3D Stacked Task Dispatcher */}
            <StackedTaskDispatcher
              tasks={stackedDispatchedTasks}
              completedTasks={stackedCompletedTasks}
              totalStats={totalTaskStats}
              onDone={handleDispatcherDone}
              onReopenTask={handleDispatcherReopen}
              onRemindLater={(task) => onToast?.(`Reminder snoozed for "${task.title}"`)}
              onDismiss={(task) => onToast?.(`Task "${task.title}" dismissed from queue`)}
              onAddTask={(title, subtitle, priority) => {
                const newTask: TaskItem = {
                  id: `task-local-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
                  type: 'todo',
                  text: title,
                  subtitle: subtitle || undefined,
                  priority: priority || 'high',
                  checked: false,
                  pageTitle: 'Dispatched Items',
                  pageIcon: '✓',
                  pageId: '',
                } as any;
                setLocalTasks(prev => [newTask, ...prev]);
                onToast?.(`Dispatched task "${title}" added to queue`);
              }}
            />

            {/* Workload Velocity & Priority Gauges (Image 3 Pill Bars) */}
            <WorkloadVelocityGauges
              metrics={velocityMetrics}
              completedCount={completedCount}
              pendingCount={pendingCount}
              onSelectPriority={(pKey) => {
                if (pKey === 'urgent') setActiveTab('overdue');
                else onToast?.(`Filtered to ${pKey} priority items`);
              }}
            />

            {/* Today's Meetings & Quick Sync Widget */}
            <TodayMeetingWidget
              meetings={todayMeetingsList}
              onJoinMeet={(m) => {
                if (m.link) window.open(m.link, "_blank");
                else onToast?.(`Connecting to: ${m.title}`);
              }}
              onScheduleNew={handleScheduleNewMeeting}
              onDeleteMeeting={handleDeleteMeeting}
            />

            {/* Quick Scope Filter Capsule */}
            <QuickScopeFilter
              activeScope={activeScope}
              onScopeChange={(scope) => {
                setActiveScope(scope);
                onToast?.(`Tasks scoped by ${scope}`);
              }}
              activeHorizon={activeHorizon}
              onHorizonChange={(h) => {
                setActiveHorizon(h);
                onToast?.(`Time horizon: ${h.toUpperCase()}`);
              }}
              onFilterToggle={(key, active) => {
                setActiveLensFilters(prev => ({ ...prev, [key]: active }));
                onToast?.(`Smart filter updated`);
              }}
              onSortChange={(s) => {
                setActiveSortBy(s);
                onToast?.(`Sorted by ${s}`);
              }}
              assigneeDetails={{
                name: userName ? userName.split(' ')[0] : "You",
                count: allCombinedTasks.length,
                completed: completedCount,
                pending: pendingCount
              }}
              priorityDetails={priorityScopeBreakdown}
              projectDetails={projectScopeBreakdown}
              onSelectPriorityFilter={(p) => {
                if (p === 'urgent') setActiveTab('overdue');
                else if (p) onToast?.(`Filtered by ${p} priority`);
              }}
              onSelectProjectFilter={(pId) => {
                if (pId) {
                  const proj = projectScopeBreakdown.find(p => p.id === pId);
                  onToast?.(`Focused on project: ${proj?.name || pId}`);
                }
              }}
              scopeCounts={{
                assignees: allCombinedTasks.length,
                priority: priorityScopeBreakdown.urgent + priorityScopeBreakdown.high,
                project: projectScopeBreakdown.length || 1
              }}
            />
          </div>
        </div>
      </div>

      {/* Project Goals Inspector Modal (Image 1 Center Phone) */}
      <AnimatePresence>
        {inspectingProject && (
          <ProjectGoalsInspectorModal
            project={inspectingProject}
            tasks={allCombinedTasks.filter(t => t.pageId === inspectingProject.id)}
            onToggleTask={(taskId) => {
              const matching = allCombinedTasks.find(t => t.id === taskId);
              if (matching) {
                handleToggleTask(matching, { stopPropagation: () => {} } as any);
              }
            }}
            onClose={() => setInspectingProject(null)}
          />
        )}
      </AnimatePresence>

      {/* Quick Journal Reflection Modal (Image 3 Quick Journal) */}
      <AnimatePresence>
        {reflectingEntry && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[3px] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-md bg-white dark:bg-[#181926] rounded-[36px] border border-black/10 dark:border-white/10 p-6 sm:p-7 shadow-2xl space-y-4"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  {reflectingEntry.tag} Reflection
                </span>
                <button
                  type="button"
                  onClick={() => setReflectingEntry(null)}
                  className="size-8 rounded-full bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center text-neutral-500 cursor-pointer"
                >
                  <X size={15} />
                </button>
              </div>

              <div>
                <h3 className="text-lg font-black text-neutral-900 dark:text-neutral-100">
                  {reflectingEntry.title}
                </h3>
                <p className="text-xs text-neutral-500 mt-0.5">
                  {reflectingEntry.prompt}
                </p>
              </div>

              <form onSubmit={handleSaveReflection} className="space-y-3">
                <textarea
                  rows={4}
                  value={reflectionText}
                  onChange={(e) => setReflectionText(e.target.value)}
                  placeholder="Capture your reflection..."
                  autoFocus
                  className="w-full p-3.5 rounded-2xl bg-neutral-50 dark:bg-neutral-800/80 border border-black/10 dark:border-white/10 text-xs text-neutral-800 dark:text-neutral-200 outline-none focus:border-amber-500 resize-none"
                />

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setReflectingEntry(null)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-neutral-500 hover:text-neutral-800 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-white text-xs font-bold shadow-md cursor-pointer"
                  >
                    Save Reflection
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {sourcesModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-[var(--sidebar)] border border-[var(--border-strong)] rounded-xl p-6 max-w-sm w-full shadow-2xl space-y-4" onClick={e => e.stopPropagation()}>
            <h3 className="text-lg font-bold text-[var(--text)]">Configure Task Sources</h3>
            <p className="text-xs text-[var(--secondary)]">Select where checklist tasks should be collected from across your workspace.</p>
            <div className="space-y-3">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input type="checkbox" checked={sourceDocPages} onChange={e => setSourceDocPages(e.target.checked)} className="rounded accent-[var(--accent)]" />
                <span className="text-sm font-medium text-[var(--text)]">Document page checklists</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input type="checkbox" checked={sourceDatabases} onChange={e => setSourceDatabases(e.target.checked)} className="rounded accent-[var(--accent)]" />
                <span className="text-sm font-medium text-[var(--text)]">Database block check-items</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input type="checkbox" checked={sourceCalendars} onChange={e => setSourceCalendars(e.target.checked)} className="rounded accent-[var(--accent)]" />
                <span className="text-sm font-medium text-[var(--text)]">Synced Outlook/Google calendars</span>
              </label>
            </div>
            <button
              onClick={() => {
                setSourcesModalOpen(false);
                onToast?.("Task sources updated successfully.");
              }}
              className="w-full bg-[var(--accent)] hover:bg-[var(--accent)] text-white py-2 rounded text-xs font-semibold"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* ── CINEMA AMBIENT FOCUS SPOTLIGHT OVERLAY ── */}
      <AnimatePresence>
        {focusSession?.active && (
          <motion.div
            key="apple-focus-cinema-spotlight"
            initial={{ opacity: 0 }}
            animate={{ opacity: islandExpanded ? 0.45 : 0.22 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.5, ease: "easeOut" }}
            className="pointer-events-none fixed inset-0 z-[85] bg-[radial-gradient(ellipse_75%_45%_at_50%_0%,rgba(255,255,255,0.08),transparent_70%)]"
          />
        )}
      </AnimatePresence>

      {/* ── APPLE PRO MACBOOK NOTCH SPRINT FOCUS UI (TRUE APPLE FLUID MORPHING PHYSICS) ── */}
      <AnimatePresence>
        {focusSession?.active && (
          <>
            {/* Attention Radar Bloom Wave on Launch */}
            <motion.div
              key="notch-radar-bloom"
              initial={{ scaleX: 0.6, scaleY: 0.4, opacity: 0.8 }}
              animate={{ scaleX: 2.2, scaleY: 2.8, opacity: 0 }}
              transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
              className="pointer-events-none fixed top-0 left-1/2 -translate-x-1/2 w-64 h-16 rounded-b-[40px] bg-white/25 blur-xl z-[95]"
            />

            <motion.div
              layout
              key="apple-dynamic-notch-island"
              initial={{ opacity: 0, y: -70, scaleX: 0.75, scaleY: 0.6, filter: "blur(14px)" }}
              animate={{
                opacity: 1,
                y: 0,
                scaleX: 1,
                scaleY: 1,
                filter: "blur(0px)",
                width: islandExpanded ? "min(94vw, 470px)" : "auto",
                borderRadius: islandExpanded ? "0px 0px 38px 38px" : "0px 0px 24px 24px"
              }}
              exit={{
                opacity: 0,
                y: -70,
                scaleX: 0.75,
                scaleY: 0.6,
                filter: "blur(14px)",
                transition: { duration: 0.28, ease: [0.32, 0.72, 0, 1] }
              }}
              transition={{
                type: "spring",
                stiffness: 240,
                damping: 22,
                mass: 0.8
              }}
              drag="y"
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0.35, bottom: 0.04 }}
              onDragEnd={(_, info) => {
                if (info.offset.y < -25 || info.velocity.y < -250) {
                  if (islandExpanded) setIslandExpanded(false);
                  else handleStopFocus();
                }
              }}
              className={`fixed top-0 left-1/2 -translate-x-1/2 z-[100] text-white select-none bg-[#0a0a0c]/96 dark:bg-[#000000]/98 backdrop-blur-3xl border-b border-x border-white/[0.12] shadow-[0_32px_80px_rgba(0,0,0,0.92),0_4px_16px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.22)] overflow-hidden ${
                islandExpanded
                  ? "p-5 pt-3 shadow-[0_48px_120px_rgba(0,0,0,0.98)] ring-1 ring-white/[0.08]"
                  : "px-4 py-2 flex items-center gap-3.5 cursor-pointer hover:border-white/20 active:scale-[0.985] hover:bg-black"
              }`}
              onClick={() => {
                if (!islandExpanded) setIslandExpanded(true);
              }}
            >
            {!islandExpanded ? (
              /* ── 1. APPLE COMPACT NOTCH (MULTI-MODE COMPACT HEADS-UP) ── */
              <motion.div
                key="compact-notch"
                layout
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="relative z-10 flex items-center justify-between w-full gap-4"
              >
                {/* Left Pod: Dynamic per mode */}
                <motion.div layout className="flex items-center gap-2.5 min-w-0">
                  {notchMode === "sprint" && (
                    <>
                      <motion.div
                        layoutId="notch-activity-ring"
                        transition={{ type: "spring", stiffness: 220, damping: 22 }}
                        className="relative size-5.5 flex items-center justify-center shrink-0"
                      >
                        <svg className="size-5.5 -rotate-90" viewBox="0 0 24 24">
                          <circle cx="12" cy="12" r="9" className="stroke-white/[0.12]" strokeWidth="2.5" fill="none" />
                          <circle
                            cx="12"
                            cy="12"
                            r="9"
                            className="stroke-white transition-all duration-700 ease-out drop-shadow-[0_0_4px_rgba(255,255,255,0.4)]"
                            strokeWidth="2.5"
                            strokeDasharray={56.5}
                            strokeDashoffset={56.5 - (56.5 * Math.max(0, Math.min(100, ((focusSession.totalSeconds - focusSession.remainingSeconds) / focusSession.totalSeconds) * 100))) / 100}
                            strokeLinecap="round"
                            fill="none"
                          />
                        </svg>
                        <div className="absolute inset-0 flex items-center justify-center">
                          <Target size={10} className="text-white/80" />
                        </div>
                      </motion.div>
                      <motion.div layoutId="notch-task-title-wrap" className="min-w-0">
                        <span className="text-[13px] font-semibold text-white/95 truncate block max-w-[130px] sm:max-w-[170px] tracking-tight">
                          {focusSession.taskTitle}
                        </span>
                      </motion.div>
                    </>
                  )}

                  {notchMode === "break" && (
                    <>
                      <div className="size-5.5 rounded-full bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center shrink-0 text-indigo-300">
                        <Coffee size={11} />
                      </div>
                      <span className="text-[13px] font-semibold text-white/95 truncate block max-w-[130px] sm:max-w-[170px] tracking-tight">
                        Break & Recharge
                      </span>
                    </>
                  )}

                  {notchMode === "audio" && (
                    <>
                      <div className="flex items-center gap-0.5 size-5.5 justify-center shrink-0">
                        <motion.div animate={{ height: isSoundPlaying ? [4, 14, 6, 12, 4] : 4 }} transition={{ repeat: Infinity, duration: 0.8 }} className="w-0.5 bg-emerald-400 rounded-full" />
                        <motion.div animate={{ height: isSoundPlaying ? [8, 16, 10, 14, 8] : 8 }} transition={{ repeat: Infinity, duration: 0.7, delay: 0.1 }} className="w-0.5 bg-emerald-300 rounded-full" />
                        <motion.div animate={{ height: isSoundPlaying ? [6, 12, 4, 16, 6] : 6 }} transition={{ repeat: Infinity, duration: 0.9, delay: 0.2 }} className="w-0.5 bg-emerald-400 rounded-full" />
                      </div>
                      <span className="text-[13px] font-semibold text-white/95 truncate block max-w-[130px] sm:max-w-[170px] tracking-tight capitalize">
                        {soundPreset === "binaural" ? "40Hz Gamma Focus" : `${soundPreset} soundscape`}
                      </span>
                    </>
                  )}

                  {notchMode === "ai_copilot" && (
                    <>
                      <div className="size-5.5 rounded-full bg-purple-500/20 border border-purple-400/30 flex items-center justify-center shrink-0 text-purple-300">
                        <Sparkles size={11} className="animate-spin" style={{ animationDuration: '4s' }} />
                      </div>
                      <span className="text-[13px] font-semibold text-white/95 truncate block max-w-[130px] sm:max-w-[170px] tracking-tight">
                        YoYo AI Co-Pilot
                      </span>
                    </>
                  )}

                  {notchMode === "queue" && (
                    <>
                      <div className="size-5.5 rounded-full bg-amber-500/20 border border-amber-400/30 flex items-center justify-center shrink-0 text-amber-300">
                        <ListOrdered size={11} />
                      </div>
                      <span className="text-[13px] font-semibold text-white/95 truncate block max-w-[130px] sm:max-w-[170px] tracking-tight">
                        Next: {stackedDispatchedTasks[0]?.title || "Queue Active"}
                      </span>
                    </>
                  )}
                </motion.div>

                {/* Center: TrueTone Optical Camera & Soft Status LED */}
                <motion.div
                  layoutId="notch-camera-pod"
                  transition={{ type: "spring", stiffness: 220, damping: 22 }}
                  className="flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-white/[0.06] border border-white/[0.08] shrink-0"
                >
                  <div className="size-2 rounded-full bg-[#111] border border-white/20 flex items-center justify-center">
                    <div className="size-0.5 rounded-full bg-neutral-600" />
                  </div>
                  <motion.div
                    animate={{
                      opacity: (focusSession.isPaused || isBreakPaused) ? 0.35 : [0.5, 1, 0.5],
                      scale: (focusSession.isPaused || isBreakPaused) ? 0.9 : [0.95, 1.1, 0.95]
                    }}
                    transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
                    className={`size-1.5 rounded-full ${
                      notchMode === "break"
                        ? "bg-indigo-400 shadow-[0_0_6px_rgba(129,140,248,0.8)]"
                        : notchMode === "audio"
                        ? "bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.8)]"
                        : notchMode === "ai_copilot"
                        ? "bg-purple-400 shadow-[0_0_6px_rgba(192,132,252,0.8)]"
                        : notchMode === "queue"
                        ? "bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.8)]"
                        : focusSession.isPaused
                        ? "bg-amber-400/80 shadow-[0_0_6px_rgba(251,191,36,0.5)]"
                        : "bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.8)]"
                    }`}
                  />
                </motion.div>

                {/* Right: Mode-Specific Metric & Expand Button */}
                <motion.div layout className="flex items-center gap-2 shrink-0">
                  {notchMode === "sprint" && (
                    <motion.div
                      layoutId="notch-timer-badge"
                      transition={{ type: "spring", stiffness: 220, damping: 22 }}
                      className="font-mono text-[12px] font-medium text-white tabular-nums tracking-tight bg-white/[0.1] px-2.5 py-0.5 rounded-lg border border-white/[0.08]"
                    >
                      {Math.floor(focusSession.remainingSeconds / 60).toString().padStart(2, '0')}:
                      {(focusSession.remainingSeconds % 60).toString().padStart(2, '0')}
                    </motion.div>
                  )}

                  {notchMode === "break" && (
                    <div className="font-mono text-[12px] font-medium text-indigo-200 tabular-nums tracking-tight bg-indigo-500/20 px-2.5 py-0.5 rounded-lg border border-indigo-400/30">
                      {Math.floor(breakRemainingSeconds / 60).toString().padStart(2, '0')}:
                      {(breakRemainingSeconds % 60).toString().padStart(2, '0')}
                    </div>
                  )}

                  {notchMode === "audio" && (
                    <div className="text-[11px] font-medium text-emerald-300 bg-emerald-500/20 px-2 py-0.5 rounded-lg border border-emerald-400/30 flex items-center gap-1">
                      <Headphones size={10} />
                      <span>{isSoundPlaying ? "Active" : "Muted"}</span>
                    </div>
                  )}

                  {notchMode === "ai_copilot" && (
                    <div className="text-[11px] font-medium text-purple-300 bg-purple-500/20 px-2 py-0.5 rounded-lg border border-purple-400/30 flex items-center gap-1">
                      <Bot size={10} />
                      <span>Synced</span>
                    </div>
                  )}

                  {notchMode === "queue" && (
                    <div className="text-[11px] font-medium text-amber-300 bg-amber-500/20 px-2 py-0.5 rounded-lg border border-amber-400/30">
                      {stackedDispatchedTasks.length} queued
                    </div>
                  )}

                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.1 }}
                    whileTap={{ scale: 0.9 }}
                    onClick={(e) => {
                      e.stopPropagation();
                      setIslandExpanded(true);
                    }}
                    className="size-6 rounded-full bg-white/[0.08] hover:bg-white/[0.18] flex items-center justify-center text-white/70 hover:text-white transition cursor-pointer"
                    title="Expand Dynamic Island"
                  >
                    <ChevronDown size={12} />
                  </motion.button>
                </motion.div>
              </motion.div>
            ) : (
              /* ── 2. APPLE EXPANDED MULTI-TEMPLATE WORKSTATION ── */
              <motion.div
                key="expanded-notch"
                layout
                initial="hidden"
                animate="visible"
                exit="hidden"
                variants={{
                  hidden: { opacity: 0 },
                  visible: {
                    opacity: 1,
                    transition: {
                      staggerChildren: 0.05,
                      delayChildren: 0.04
                    }
                  }
                }}
                className="relative z-10 space-y-4 pt-1 w-full"
              >
                {/* Center Hardware Camera Pod */}
                <motion.div
                  layoutId="notch-camera-pod"
                  transition={{ type: "spring", stiffness: 220, damping: 22 }}
                  className="flex items-center justify-center -mt-1 mb-2"
                >
                  <div className="flex items-center gap-1.5 px-3 py-0.5 rounded-lg bg-white/[0.06] border border-white/[0.08] shadow-inner">
                    <div className="size-2 rounded-full bg-[#111] border border-white/20 flex items-center justify-center">
                      <div className="size-0.5 rounded-full bg-neutral-600" />
                    </div>
                    <div className="size-1 rounded-full bg-neutral-800" />
                    <motion.div
                      animate={{
                        opacity: (focusSession.isPaused || isBreakPaused) ? 0.35 : [0.5, 1, 0.5],
                        scale: (focusSession.isPaused || isBreakPaused) ? 0.9 : [0.95, 1.1, 0.95]
                      }}
                      transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
                      className={`size-1.5 rounded-full ${
                        notchMode === "break" ? "bg-indigo-400" : notchMode === "audio" ? "bg-emerald-400" : notchMode === "ai_copilot" ? "bg-purple-400" : "bg-[var(--surface-1)]"
                      } shadow-[0_0_6px_rgba(255,255,255,0.8)]`}
                    />
                  </div>
                </motion.div>

                {/* Top Mode Selector Tabs (Apple Frosted Segmented Control) */}
                <motion.div
                  variants={{
                    hidden: { opacity: 0, y: -6 },
                    visible: { opacity: 1, y: 0, transition: { duration: 0.25, ease: [0.16, 1, 0.3, 1] } }
                  }}
                  className="flex items-center justify-between gap-2 px-1"
                >
                  {/* Mode Tabs */}
                  <div className="flex items-center gap-1 bg-white/[0.06] p-1 rounded-xl border border-white/[0.08] overflow-x-auto">
                    {[
                      { key: "sprint", label: "Sprint", icon: <Target size={11} /> },
                      { key: "break", label: "Break", icon: <Coffee size={11} /> },
                      { key: "audio", label: "Audio", icon: <Headphones size={11} /> },
                      { key: "ai_copilot", label: "YoYo AI", icon: <Bot size={11} /> },
                      { key: "queue", label: "Queue", icon: <ListOrdered size={11} /> },
                    ].map((tab) => {
                      const isActive = notchMode === tab.key;
                      return (
                        <button
                          key={tab.key}
                          type="button"
                          onClick={() => {
                            setNotchMode(tab.key as any);
                            playAppleHapticSound("tap");
                          }}
                          className={`relative px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                            isActive
                              ? "text-black bg-white shadow-xs font-bold"
                              : "text-white/60 hover:text-white hover:bg-white/[0.08]"
                          }`}
                        >
                          {tab.icon}
                          <span>{tab.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Window Actions */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <motion.button
                      type="button"
                      whileHover={{ scale: 1.08 }}
                      whileTap={{ scale: 0.9 }}
                      onClick={() => setIslandExpanded(false)}
                      className="size-7 rounded-full bg-white/[0.08] hover:bg-white/[0.16] flex items-center justify-center text-white/70 hover:text-white transition cursor-pointer border border-white/[0.06]"
                      title="Collapse Island"
                    >
                      <Minimize2 size={12} />
                    </motion.button>
                    <motion.button
                      type="button"
                      whileHover={{ scale: 1.08 }}
                      whileTap={{ scale: 0.9 }}
                      onClick={() => {
                        stopSoundscape();
                        handleStopFocus();
                      }}
                      className="size-7 rounded-full bg-white/[0.08] hover:bg-white/[0.18] hover:text-white flex items-center justify-center text-white/70 transition cursor-pointer border border-white/[0.06]"
                      title="Close Dynamic Island"
                    >
                      <X size={13} />
                    </motion.button>
                  </div>
                </motion.div>

                {/* ── TEMPLATE 1: DEEP SPRINT FOCUS ── */}
                {notchMode === "sprint" && (
                  <motion.div
                    key="template-sprint"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    className="space-y-3.5"
                  >
                    {/* Main Hero Card: Grand Digital Timer + Activity Ring */}
                    <div className="flex items-center justify-between bg-white/[0.04] p-4.5 px-5 rounded-[24px] border border-white/[0.06]">
                      <div className="flex flex-col">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-white/40">
                          Remaining Sprint
                        </span>
                        <motion.div
                          layoutId="notch-timer-badge"
                          transition={{ type: "spring", stiffness: 220, damping: 22 }}
                          className="font-mono text-3xl sm:text-4xl font-semibold text-white tracking-tight tabular-nums mt-0.5"
                        >
                          {Math.floor(focusSession.remainingSeconds / 60).toString().padStart(2, '0')}:
                          {(focusSession.remainingSeconds % 60).toString().padStart(2, '0')}
                        </motion.div>
                        <span className="text-[11.5px] text-white/45 font-medium mt-1 flex items-center gap-1.5">
                          <Flame size={12} className="text-white/60 fill-current" />
                          <span>Deep Work Focus Block</span>
                        </span>
                      </div>

                      <motion.div
                        layoutId="notch-activity-ring"
                        transition={{ type: "spring", stiffness: 220, damping: 22 }}
                        className="relative size-16 sm:size-18 flex items-center justify-center shrink-0"
                      >
                        <svg className="size-16 sm:size-18 -rotate-90" viewBox="0 0 48 48">
                          <circle cx="24" cy="24" r="19" className="stroke-white/[0.08]" strokeWidth="4.5" fill="none" />
                          <circle
                            cx="24"
                            cy="24"
                            r="19"
                            className="stroke-white transition-all duration-700 ease-out drop-shadow-[0_0_8px_rgba(255,255,255,0.4)]"
                            strokeWidth="4.5"
                            strokeDasharray={119.38}
                            strokeDashoffset={119.38 - (119.38 * Math.max(0, Math.min(100, ((focusSession.totalSeconds - focusSession.remainingSeconds) / focusSession.totalSeconds) * 100))) / 100}
                            strokeLinecap="round"
                            fill="none"
                          />
                        </svg>
                        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                          <span className="text-[13px] sm:text-[14px] font-bold text-white tabular-nums tracking-tight">
                            {Math.round(((focusSession.totalSeconds - focusSession.remainingSeconds) / focusSession.totalSeconds) * 100)}%
                          </span>
                        </div>
                      </motion.div>
                    </div>

                    {/* Deliverable Task Banner Strip */}
                    <div className="flex items-center justify-between bg-white/[0.03] px-4 py-3 rounded-2xl border border-white/[0.06]">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="size-8 rounded-xl bg-white/[0.08] border border-white/[0.12] flex items-center justify-center shrink-0 text-white/80">
                          <Target size={15} />
                        </div>
                        <div className="min-w-0">
                          <span className="text-[13.5px] font-semibold text-white/95 truncate block tracking-tight">
                            {focusSession.taskTitle}
                          </span>
                          <span className="text-[11.5px] text-white/40 block truncate">
                            Active Deliverable • Sprint Mode
                          </span>
                        </div>
                      </div>
                      <div className="shrink-0 pl-3">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.06] border border-white/[0.1] text-white/70 text-[11px] font-medium">
                          <Trophy size={11} className="text-white/60" />
                          <span>+100 XP</span>
                        </span>
                      </div>
                    </div>

                    {/* Timeline Progress Scrubber */}
                    <div className="space-y-1.5 pt-0.5">
                      <div className="relative h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
                        <motion.div
                          className="h-full bg-white/80 rounded-full transition-all duration-1000 ease-linear shadow-[0_0_8px_rgba(255,255,255,0.3)]"
                          style={{
                            width: `${Math.max(0, Math.min(100, ((focusSession.totalSeconds - focusSession.remainingSeconds) / focusSession.totalSeconds) * 100))}%`
                          }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] font-mono text-white/40 px-0.5">
                        <span>Elapsed: {Math.floor((focusSession.totalSeconds - focusSession.remainingSeconds) / 60)}:{((focusSession.totalSeconds - focusSession.remainingSeconds) % 60).toString().padStart(2, '0')}</span>
                        <span>Remaining: -{Math.floor(focusSession.remainingSeconds / 60)}:{(focusSession.remainingSeconds % 60).toString().padStart(2, '0')}</span>
                      </div>
                    </div>

                    {/* Sprint Controls */}
                    <div className="grid grid-cols-4 gap-2 pt-1">
                      <motion.button
                        whileTap={{ scale: 0.92 }}
                        whileHover={{ scale: 1.02 }}
                        type="button"
                        onClick={() => {
                          setFocusSession(prev => {
                            if (!prev) return null;
                            const nextSecs = Math.max(60, prev.remainingSeconds - 300);
                            return { ...prev, remainingSeconds: nextSecs };
                          });
                          onToast?.("Sprint adjusted (-5 min)");
                        }}
                        className="h-11 rounded-2xl bg-white/[0.08] hover:bg-white/[0.14] text-white/80 hover:text-white transition cursor-pointer border border-white/[0.06] flex items-center justify-center gap-1.5 text-[12px] font-medium"
                      >
                        <Coffee size={13} className="text-white/70" />
                        <span>-5m</span>
                      </motion.button>

                      <motion.button
                        whileTap={{ scale: 0.92 }}
                        whileHover={{ scale: 1.02 }}
                        type="button"
                        onClick={handlePauseResumeFocus}
                        className="h-11 rounded-2xl bg-white hover:bg-white/95 text-black font-semibold text-[13px] flex items-center justify-center gap-1.5 transition cursor-pointer shadow-[0_4px_16px_rgba(255,255,255,0.18)]"
                      >
                        {focusSession.isPaused ? (
                          <>
                            <Play size={13} className="fill-black" />
                            <span>Resume</span>
                          </>
                        ) : (
                          <>
                            <Pause size={13} className="fill-black" />
                            <span>Pause</span>
                          </>
                        )}
                      </motion.button>

                      <motion.button
                        whileTap={{ scale: 0.92 }}
                        whileHover={{ scale: 1.02 }}
                        type="button"
                        onClick={() => handleAddFocusTime(5)}
                        className="h-11 rounded-2xl bg-white/[0.08] hover:bg-white/[0.14] text-white/80 hover:text-white transition cursor-pointer border border-white/[0.06] flex items-center justify-center gap-1.5 text-[12px] font-medium"
                      >
                        <Clock size={13} className="text-white/70" />
                        <span>+5m</span>
                      </motion.button>

                      <motion.button
                        whileTap={{ scale: 0.92 }}
                        whileHover={{ scale: 1.02 }}
                        type="button"
                        onClick={handleCompleteFocusTask}
                        className="h-11 rounded-2xl bg-white/[0.12] hover:bg-white/[0.18] text-white border border-white/[0.16] flex items-center justify-center gap-1.5 text-[12px] font-semibold transition cursor-pointer"
                      >
                        <Check size={13} strokeWidth={2.5} />
                        <span>Finish</span>
                      </motion.button>
                    </div>
                  </motion.div>
                )}

                {/* ── TEMPLATE 2: BREAK & RECHARGE ── */}
                {notchMode === "break" && (
                  <motion.div
                    key="template-break"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    className="space-y-3.5"
                  >
                    <div className="bg-gradient-to-br from-indigo-950/40 via-purple-950/20 to-black/60 p-5 rounded-[24px] border border-indigo-500/20 flex items-center justify-between">
                      <div>
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-300">
                          Bio-Break & Recharge
                        </span>
                        <div className="font-mono text-4xl font-semibold text-white tracking-tight mt-1">
                          {Math.floor(breakRemainingSeconds / 60).toString().padStart(2, '0')}:
                          {(breakRemainingSeconds % 60).toString().padStart(2, '0')}
                        </div>
                        <p className="text-[12px] text-indigo-200/70 mt-1 flex items-center gap-1.5">
                          <Droplets size={12} className="text-indigo-400" />
                          <span>Hydrate with water and relax your eyes</span>
                        </p>
                      </div>

                      <div className="size-16 rounded-full bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300 shadow-[0_0_24px_rgba(99,102,241,0.25)]">
                        <Coffee size={28} />
                      </div>
                    </div>

                    {/* Next Deliverable in Line */}
                    <div className="bg-white/[0.04] p-3.5 px-4 rounded-2xl border border-white/[0.06] flex items-center justify-between">
                      <div className="min-w-0">
                        <span className="text-[11px] font-semibold text-white/40 uppercase">Up Next in Sprint</span>
                        <div className="text-[13px] font-medium text-white truncate mt-0.5">
                          {focusSession.taskTitle}
                        </div>
                      </div>
                      <span className="text-[11px] font-medium text-indigo-300 bg-indigo-500/20 px-2 py-0.5 rounded-lg border border-indigo-400/30">
                        Queued
                      </span>
                    </div>

                    {/* Break Controls */}
                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setBreakRemainingSeconds(prev => prev + 120);
                          onToast?.("Added +2 min to break");
                        }}
                        className="h-11 rounded-2xl bg-white/[0.08] hover:bg-white/[0.14] text-white/90 font-medium text-[12px] flex items-center justify-center gap-1.5 transition cursor-pointer border border-white/[0.08]"
                      >
                        <Clock size={13} />
                        <span>+2m Rest</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setIsBreakPaused(!isBreakPaused)}
                        className="h-11 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-[12px] flex items-center justify-center gap-1.5 transition cursor-pointer shadow-md"
                      >
                        {isBreakPaused ? <Play size={13} className="fill-white" /> : <Pause size={13} className="fill-white" />}
                        <span>{isBreakPaused ? "Resume" : "Pause"}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setNotchMode("sprint");
                          playAppleHapticSound("start");
                          onToast?.("Resumed deep work sprint");
                        }}
                        className="h-11 rounded-2xl bg-white/[0.12] hover:bg-white/[0.2] text-white font-semibold text-[12px] flex items-center justify-center gap-1.5 transition cursor-pointer border border-white/[0.15]"
                      >
                        <Zap size={13} />
                        <span>End Break</span>
                      </button>
                    </div>
                  </motion.div>
                )}

                {/* ── TEMPLATE 3: AMBIENT SOUNDSCAPES / BINAURAL AUDIO ── */}
                {notchMode === "audio" && (
                  <motion.div
                    key="template-audio"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    className="space-y-3.5"
                  >
                    <div className="bg-gradient-to-br from-emerald-950/40 via-teal-950/20 to-black/60 p-4.5 rounded-[24px] border border-emerald-500/20 space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <div className="size-9 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-300">
                            <Headphones size={18} />
                          </div>
                          <div>
                            <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                              Ambient Audio Generator
                            </span>
                            <div className="text-[14px] font-semibold text-white capitalize">
                              {soundPreset === "binaural" ? "40Hz Gamma Focus" : `${soundPreset} soundscape`}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            if (isSoundPlaying) stopSoundscape();
                            else startSoundscape(soundPreset, soundVolume);
                          }}
                          className={`px-3.5 py-1.5 rounded-lg text-[12px] font-bold flex items-center gap-1.5 transition cursor-pointer ${
                            isSoundPlaying ? "bg-emerald-500 text-black shadow-[0_0_16px_rgba(52,211,153,0.4)]" : "bg-white/[0.1] text-white hover:bg-white/[0.2]"
                          }`}
                        >
                          {isSoundPlaying ? <Pause size={12} className="fill-black" /> : <Play size={12} className="fill-white" />}
                          <span>{isSoundPlaying ? "Playing" : "Start"}</span>
                        </button>
                      </div>

                      {/* Sound Preset Selector */}
                      <div className="grid grid-cols-4 gap-1.5 pt-1">
                        {[
                          { id: "binaural", name: "40Hz Gamma", desc: "Brainwave sync" },
                          { id: "brown", name: "Brown Noise", desc: "Deep rumble" },
                          { id: "rain", name: "Soft Rain", desc: "Calm showers" },
                          { id: "lofi", name: "Lo-Fi Drone", desc: "Warm harmonic" },
                        ].map((p) => {
                          const isSel = soundPreset === p.id;
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => startSoundscape(p.id as any, soundVolume)}
                              className={`p-2 rounded-xl text-left transition cursor-pointer border ${
                                isSel
                                  ? "bg-emerald-500/20 border-emerald-400/40 text-emerald-200"
                                  : "bg-white/[0.04] border-white/[0.06] text-white/60 hover:text-white hover:bg-white/[0.08]"
                              }`}
                            >
                              <div className="text-[11.5px] font-semibold leading-tight">{p.name}</div>
                              <div className="text-[9.5px] text-white/40 mt-0.5">{p.desc}</div>
                            </button>
                          );
                        })}
                      </div>

                      {/* Volume Slider */}
                      <div className="flex items-center gap-3 pt-2">
                        <VolumeX size={14} className="text-white/40 shrink-0" />
                        <input
                          type="range"
                          min="0"
                          max="1"
                          step="0.05"
                          value={soundVolume}
                          onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
                          className="w-full accent-emerald-400 h-1.5 bg-white/10 rounded-lg cursor-pointer"
                        />
                        <Volume2 size={14} className="text-white/80 shrink-0" />
                        <span className="text-[11px] font-mono text-white/60 shrink-0 w-8 text-right">
                          {Math.round(soundVolume * 100)}%
                        </span>
                      </div>
                    </div>
                  </motion.div>
                )}

                {/* ── TEMPLATE 4: AI CO-PILOT (YOYO AI AGENT) ── */}
                {notchMode === "ai_copilot" && (
                  <motion.div
                    key="template-ai"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    className="space-y-3.5"
                  >
                    <div className="bg-gradient-to-br from-purple-950/40 via-indigo-950/20 to-black/60 p-4.5 rounded-[24px] border border-purple-500/20 space-y-3">
                      <div className="flex items-center gap-3">
                        <div className="size-10 rounded-2xl bg-purple-500/20 border border-purple-400/30 flex items-center justify-center text-purple-300 shrink-0 shadow-[0_0_20px_rgba(168,85,247,0.3)]">
                          <Bot size={20} />
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-[13px] font-bold text-white">YoYo Workspace Intelligence</span>
                            <span className="text-[10px] font-semibold text-purple-300 bg-purple-500/30 px-1.5 py-0.2 rounded-md">LIVE</span>
                          </div>
                          <p className="text-[11.5px] text-purple-200/70 mt-0.5">
                            Active session co-pilot monitoring project blockers & flow
                          </p>
                        </div>
                      </div>

                      {/* Proactive Action Pills */}
                      <div className="space-y-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            if (pastelProjects.length > 0) setInspectingProject(pastelProjects[0]);
                            onToast?.("YoYo: Decomposing project milestones into sprint subtasks");
                          }}
                          className="w-full text-left p-2.5 px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-[12px] text-white/90 flex items-center justify-between transition cursor-pointer"
                        >
                          <span className="flex items-center gap-2">
                            <Sparkles size={13} className="text-purple-400" />
                            <span>Decompose current project milestones</span>
                          </span>
                          <ChevronRight size={13} className="text-white/40" />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            onToast?.("YoYo: Generated velocity summary for today's deliverables");
                          }}
                          className="w-full text-left p-2.5 px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-[12px] text-white/90 flex items-center justify-between transition cursor-pointer"
                        >
                          <span className="flex items-center gap-2">
                            <FileText size={13} className="text-purple-400" />
                            <span>Draft end-of-day sprint summary</span>
                          </span>
                          <ChevronRight size={13} className="text-white/40" />
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}

                {/* ── TEMPLATE 5: SPRINT QUEUE & DISPATCH TICKER ── */}
                {notchMode === "queue" && (
                  <motion.div
                    key="template-queue"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    className="space-y-2.5"
                  >
                    <div className="flex items-center justify-between px-1">
                      <span className="text-[11px] font-semibold text-white/50 uppercase tracking-wider">
                        Immediate Queue ({stackedDispatchedTasks.length} pending)
                      </span>
                      <span className="text-[11px] text-amber-300 font-medium">1-Click Dispatch</span>
                    </div>

                    <div className="space-y-1.5 max-h-[190px] overflow-y-auto pr-1">
                      {stackedDispatchedTasks.slice(0, 4).map((task, idx) => (
                        <div
                          key={task.id}
                          className="bg-white/[0.04] hover:bg-white/[0.08] p-2.5 px-3 rounded-xl border border-white/[0.06] flex items-center justify-between gap-2 transition"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="size-5 rounded-full bg-white/[0.08] flex items-center justify-center text-[10px] font-bold text-white/60 shrink-0">
                              {idx + 1}
                            </span>
                            <div className="min-w-0">
                              <div className="text-[12.5px] font-medium text-white truncate">
                                {task.title}
                              </div>
                              <div className="text-[10.5px] text-white/40 truncate">
                                {task.type} • {task.subtitle}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                handleStartFocus(task.title, task.id, task.pageId, 25);
                                setNotchMode("sprint");
                              }}
                              className="px-2 py-1 rounded-lg bg-white/[0.08] hover:bg-white text-[11px] font-medium text-white/80 hover:text-black transition cursor-pointer"
                              title="Focus this task"
                            >
                              Focus
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDispatcherDone(task)}
                              className="size-7 rounded-lg bg-emerald-500/20 hover:bg-emerald-500 text-emerald-300 hover:text-black flex items-center justify-center transition cursor-pointer"
                              title="Mark task done"
                            >
                              <Check size={12} strokeWidth={2.5} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </motion.div>
                )}
              </motion.div>
            )}
          </motion.div>
          </>
        )}
      </AnimatePresence>
    </RouteShell>
  );
}

interface ChatsRouteProps {
  aiChats: AIChat[];
  onAI: () => void;
  onOpenChat?: (chatId: string) => void;
}

function ChatsRoute({ aiChats, onAI, onOpenChat }: ChatsRouteProps) {
  return (
    <RouteShell title="Chat" subtitle="Noska AI agents and saved conversations">
      <div className="mb-7 flex items-center gap-5">
        <AgentCard name="YoYo" active />
        <button onClick={onAI} className="grid h-24 w-24 place-items-center rounded-xl border border-dashed border-[var(--border-strong)] text-[var(--secondary)] hover:bg-[var(--surface)]"><Plus size={26} /></button>
      </div>
      <div className="mb-3 text-sm font-semibold text-[var(--secondary)]">Conversations</div>
      <div className="max-w-xl divide-y divide-[var(--border)]">
        {aiChats.length === 0 && <button onClick={onAI} className="rounded-md px-3 py-3 text-left text-sm text-[var(--secondary)] hover:bg-[var(--surface)]">Start your first AI chat</button>}
        {aiChats.map((chat) => (
          <button key={chat.id} onClick={() => onOpenChat?.(chat.id)} className="flex w-full items-center gap-3 rounded-md px-3 py-3 text-left hover:bg-[var(--surface)]">
            <MessageSquare size={18} className="text-[var(--secondary)]" />
            <span className="min-w-0 flex-1 truncate font-semibold text-[var(--secondary)]">{(chat as ChatDisplay).title || "AI Chat"}</span>
            <span className="text-xs text-[var(--muted)]">{timeAgo(chat.updatedAt)}</span>
          </button>
        ))}
      </div>
    </RouteShell>
  );
}

interface AgentCardProps {
  name: string;
  // `active` is passed by ChatsRoute's call site below but was never
  // destructured/read by this component even before this migration
  // (pre-existing dead prop, same category as CommandPalette.tsx's
  // documented dead `context` props) — typed as optional so the call
  // site still type-checks, without inventing a behavior for it.
  active?: boolean;
}

function AgentCard({ name }: AgentCardProps) {
  return (
    <div className="grid h-28 w-28 place-items-center rounded-xl bg-[var(--hover)] text-center">
      <div className="grid h-14 w-14 place-items-center rounded-full bg-[var(--surface)] text-3xl">◔</div>
      <div className="text-sm text-[var(--secondary)]">{name}</div>
    </div>
  );
}

interface MeetingsRouteProps {
  pages?: Page[];
  activeWorkspaceId?: string | null;
  onNew: (template: string) => void;
  onAI?: () => void;
  onToast?: (message: string) => void;
  apiKey?: string;
  aiProvider?: string;
  nvidiaKey?: string;
}

function MeetingsRoute({
  pages = [],
  activeWorkspaceId = null,
  onNew,
  onAI = () => {},
  onToast,
  apiKey,
  aiProvider,
  nvidiaKey,
}: MeetingsRouteProps) {
  return (
    <section className="relative min-h-0 flex-1 overflow-y-auto bg-[var(--surface)] text-[var(--text)] p-6 sm:p-8 scrollbar-thin flex flex-col">
      <div className="mx-auto w-full max-w-6xl flex-1 flex flex-col">
          <React.Suspense fallback={<ViewLoadingFallback />}>
            <MeetingsHub
              pages={pages}
              activeWorkspaceId={activeWorkspaceId}
              onNew={onNew}
              onAI={onAI}
              onToast={onToast}
              apiKey={apiKey}
              aiProvider={aiProvider}
              nvidiaKey={nvidiaKey}
            />
          </React.Suspense>
      </div>
    </section>
  );
}

interface MeetingNoteRouteProps {
  onNew: (template: string) => void;
  onAI: () => void;
  onToast?: (message: string) => void;
  apiKey?: string;
  aiProvider?: string;
  nvidiaKey?: string;
  pages?: Page[];
}

function MeetingNoteRoute({ onNew, onAI, onToast, apiKey, aiProvider, nvidiaKey, pages }: MeetingNoteRouteProps) {
  return <React.Suspense fallback={<ViewLoadingFallback />}><MeetingWorkspace onNew={onNew} onAI={onAI} onToast={onToast} apiKey={apiKey} aiProvider={aiProvider} nvidiaKey={nvidiaKey} pages={pages || []} /></React.Suspense>;
}

// Canonical store & InboxReminder type live in src/lib/reminders.ts.
function loadInboxReminders(): InboxReminder[] {
  return loadReminders();
}


function InboxNotificationRow({ record, pending, selectable = false, selected = false, onOpen, onToggleRead, onToggleArchive, onToggleSelect }: {
  record: NotificationRecord;
  pending: boolean;
  selectable?: boolean;
  selected?: boolean;
  onOpen: (id: string) => void;
  onToggleRead: (record: NotificationRecord) => void;
  onToggleArchive: (record: NotificationRecord) => void;
  onToggleSelect?: (id: string) => void;
}) {
  const unread = isUnread(record);
  const archived = isArchived(record);
  return (
    <motion.div
      data-notification-row
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          const rows = [...(e.currentTarget.closest("[data-notification-feed]")?.querySelectorAll<HTMLElement>("[data-notification-row]") || [])];
          rows[rows.indexOf(e.currentTarget) + (e.key === "ArrowDown" ? 1 : -1)]?.focus();
        }
        if (e.key === "Enter") onOpen(record.id);
        if (e.key === "r") onToggleRead(record);
        if (e.key === "e") onToggleArchive(record);
        if (e.key === " ") { e.preventDefault(); onToggleSelect?.(record.id); }
      }}
      className={`group flex items-start gap-3.5 rounded-2xl border p-3.5 hover:shadow-xs transition-all outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
        selected
          ? "border-indigo-500/40 bg-indigo-500/[0.06] dark:bg-indigo-500/[0.08]"
          : "border-black/[0.04] dark:border-white/[0.06] bg-white/60 dark:bg-white/[0.04] hover:bg-white/90 dark:hover:bg-white/[0.08] hover:border-black/10 dark:hover:border-white/15"
      }`}
    >
      {selectable && (
        <button
          type="button"
          role="checkbox"
          aria-checked={selected}
          aria-label={`Select ${record.title}`}
          onClick={() => onToggleSelect?.(record.id)}
          className={`mt-1 h-4 w-4 shrink-0 rounded border-2 flex items-center justify-center transition cursor-pointer ${
            selected ? "border-indigo-500 bg-indigo-500 text-white" : "border-slate-300 dark:border-slate-600 text-transparent hover:border-indigo-400"
          }`}
        >
          <Check size={10} strokeWidth={3.5} />
        </button>
      )}
      <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${unread ? "bg-indigo-500 shadow-[0_0_0_3px_rgba(99,102,241,0.15)]" : "bg-black/10 dark:bg-white/10"}`} />
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-3">
          <button
            onClick={() => onOpen(record.id)}
            className={`text-left text-xs sm:text-sm leading-relaxed text-[var(--text)] truncate ${unread ? "font-semibold" : "font-medium"}`}
          >
            {record.title}
          </button>
          <div className="flex items-center gap-1.5 shrink-0">
            {record.priority === "urgent" && (
              <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-rose-100/80 dark:bg-rose-950/60 text-rose-600 dark:text-rose-300 border border-rose-200 dark:border-rose-900/40">Urgent</span>
            )}
            <span className="px-2 py-0.5 rounded-lg text-[10px] font-semibold capitalize bg-black/[0.04] dark:bg-white/[0.06] text-[var(--muted)] border border-black/[0.05] dark:border-white/[0.08]">{record.category}</span>
          </div>
        </div>
        {(record.body || record.message) && (
          <p className="mt-1 text-xs text-[var(--secondary)] leading-relaxed line-clamp-2">{record.body || record.message}</p>
        )}
        {(() => {
          const ctaUrl = (record.action_url || (typeof record.metadata?.action_url === "string" ? record.metadata.action_url : "") || "").trim();
          const ctaLabel = (record.action_label || (typeof record.metadata?.action_label === "string" ? record.metadata.action_label : "") || "").trim();
          const isValidExternal = /^https:\/\/[^\s/$.?#].[^\s]*$/i.test(ctaUrl);
          const isValidInternal = ctaUrl.startsWith("/") && !ctaUrl.startsWith("//");
          if (!ctaUrl || (!isValidExternal && !isValidInternal) || (!ctaLabel && !record.metadata?.action_url)) return null;
          return (
            <div className="mt-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (unread) onToggleRead(record);
                  if (isValidExternal) {
                    window.open(ctaUrl, "_blank", "noopener,noreferrer");
                  } else {
                    onOpen(record.id);
                  }
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-black/10 dark:border-white/15 bg-black/[0.04] dark:bg-white/[0.08] px-2.5 py-1 text-xs font-medium text-[var(--text)] transition-colors hover:bg-black/[0.08] dark:hover:bg-white/[0.14] cursor-pointer"
              >
                <span>{ctaLabel || "Open"}</span>
                {isValidExternal && <ArrowUpRight className="h-3 w-3 opacity-70" />}
              </button>
            </div>
          );
        })()}
        <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-[var(--muted)]">
          <time dateTime={record.created_at} title={new Date(record.created_at).toLocaleString()}>{timeAgo(record.created_at)}</time>
          <div className="flex items-center gap-2 opacity-80 group-hover:opacity-100 transition">
            <button disabled={pending} onClick={() => onToggleRead(record)} className="hover:text-blue-600 dark:hover:text-blue-400 hover:underline cursor-pointer disabled:opacity-40">{unread ? "Mark read" : "Mark unread"}</button>
            <span>·</span>
            <button disabled={pending} onClick={() => onToggleArchive(record)} className="hover:text-blue-600 dark:hover:text-blue-400 hover:underline cursor-pointer disabled:opacity-40">{archived ? "Restore" : "Archive"}</button>
          </div>
        </div>
      </div>
    </motion.div>
  );
}

const NOTIFICATION_HISTORY_ORDER = ["Today", "Yesterday", "Earlier this week", "This month", "Older"] as const;

function notificationHistoryLabel(createdAt: string): string {
  const time = new Date(createdAt).getTime();
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (time >= startOfToday) return "Today";
  if (time >= startOfToday - 86_400_000) return "Yesterday";
  if (time >= startOfToday - 7 * 86_400_000) return "Earlier this week";
  if (time >= startOfToday - 30 * 86_400_000) return "This month";
  return "Older";
}

function groupNotificationsByDate(records: NotificationRecord[]): Array<[string, NotificationRecord[]]> {
  const groups = new Map<string, NotificationRecord[]>();
  for (const record of records) {
    const key = notificationHistoryLabel(record.created_at);
    const bucket = groups.get(key);
    if (bucket) bucket.push(record); else groups.set(key, [record]);
  }
  return NOTIFICATION_HISTORY_ORDER.filter(key => groups.has(key)).map(key => [key, groups.get(key)!]);
}

const NOTIFICATION_TYPE_FILTERS: Array<{ value: string; label: string; match: (n: NotificationRecord) => boolean }> = [
  { value: "all", label: "All types", match: () => true },
  { value: "mentions", label: "Mentions", match: n => n.type === "mention" || n.category === "mention" },
  { value: "comments", label: "Comments", match: n => ["comment", "reply", "reaction"].includes(n.type) || n.category === "comment" },
  { value: "tasks", label: "Tasks", match: n => n.category === "task" || n.entity_type === "task" || n.type === "assignment" },
  { value: "reminders", label: "Reminders", match: n => n.type === "reminder" || n.type === "reminder.due" || n.category === "reminder" },
  { value: "invites", label: "Invites", match: n => n.category === "invite" || n.type === "invite" },
  { value: "ai", label: "AI & automation", match: n => n.category === "ai" || n.category === "automation" || n.type.startsWith("agent.run") || n.type.startsWith("automation.run") },
  { value: "workspace", label: "Workspace", match: n => ["workspace", "broadcast", "system", "integration"].includes(n.category) },
];

function matchesNotificationType(record: NotificationRecord, filter: string): boolean {
  return NOTIFICATION_TYPE_FILTERS.find(option => option.value === filter)?.match(record) ?? true;
}

interface InboxRouteProps {
  pages?: Page[];
  onSelect?: (pageId: string) => void;
  onNew?: (template: string) => void;
  onToast?: (message: string) => void;
  pendingInvites?: Tables<"page_invites">[];
  onAcceptInvite?: (inviteId: string) => void;
  onDeclineInvite?: (inviteId: string) => void;
}

function InboxRoute({
  pages = [],
  onSelect,
  onNew,
  onToast,
  pendingInvites = [],
  onAcceptInvite,
  onDeclineInvite,
}: InboxRouteProps) {
  const [reminders, setReminders] = useState<InboxReminder[]>(loadInboxReminders);
  const [respondingId, setRespondingId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"all" | "notifications" | "invites" | "reminders" | "archived">("all");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [typeFilter, setTypeFilter] = useState("all");
  const [bulkMode, setBulkMode] = useState(false);
  const [selectedNotifications, setSelectedNotifications] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState("");
  const platform = useNotificationPlatform();
  const [isAddingReminder, setIsAddingReminder] = useState(false);
  const [newReminderText, setNewReminderText] = useState("");
  const [newReminderDate, setNewReminderDate] = useState("");
  const [newReminderPriority, setNewReminderPriority] = useState<"high" | "medium" | "low">("medium");
  const [newReminderEmailNotify, setNewReminderEmailNotify] = useState(true);
  const [newReminderEmailRecipient, setNewReminderEmailRecipient] = useState("");
  const [sendingEmailIds, setSendingEmailIds] = useState<Set<string>>(() => new Set());

  let teamInvites: Array<{ id: string; inviter_user_id?: string; teams?: { name: string; icon?: string | null }; created_at?: string | null }> = [];
  let acceptTeamInvite: ((id: string) => Promise<void>) | undefined;
  let declineTeamInvite: ((id: string) => Promise<void>) | undefined;
  try {
    const teamsCtx = useTeams();
    teamInvites = teamsCtx.pendingInvites || [];
    acceptTeamInvite = teamsCtx.acceptInvite;
    declineTeamInvite = teamsCtx.declineInvite;
  } catch { /* Graceful fallback if TeamContext not in scope */ }

  useEffect(() => {
    let cancelled = false;
    void fetchRemindersFromDb().then((rows) => {
      if (!cancelled) setReminders(rows as InboxReminder[]);
    });
    return () => { cancelled = true; };
  }, []);

  // Pick up reminders created elsewhere (AI agent's create_reminder tool)
  // without triggering a write-back loop.
  useEffect(() => subscribeReminders(() => {
    setReminders(loadInboxReminders());
  }), []);

  const respond = async (inviteId: string, action: "accept" | "decline") => {
    setRespondingId(inviteId);
    try {
      if (action === "accept") { await onAcceptInvite?.(inviteId); onToast?.("Invitation accepted!"); }
      else { await onDeclineInvite?.(inviteId); onToast?.("Invitation declined."); }
    } finally { setRespondingId(null); }
  };

  const completeReminder = (id: string) => {
    const target = reminders.find((r) => r.id === id);
    const next = reminders.map(r => r.id === id ? { ...r, dismissed: true } : r);
    saveReminders(next);
    setReminders(next);
    if (target) void syncReminderToDb({ ...target, dismissed: true });
    onToast?.("Marked as completed!");
  };
  const deleteReminderPermanently = (id: string) => {
    const target = reminders.find((r) => r.id === id);
    const next = reminders.filter(r => r.id !== id);
    saveReminders(next);
    setReminders(next);
    if (target?.dbId) void deleteReminderFromDb(target.dbId);
    onToast?.("Reminder deleted.");
  };
  const restoreReminder = (id: string) => {
    const target = reminders.find((r) => r.id === id);
    const next = reminders.map(r => r.id === id ? { ...r, dismissed: false } : r);
    saveReminders(next);
    setReminders(next);
    // Dismissing deleted the DB row when dbId was set, so clear stale dbId on restore to re-insert in DB
    if (target) void syncReminderToDb({ ...target, dbId: undefined, dismissed: false });
    onToast?.("Reminder restored.");
  };
  const snoozeReminder = (id: string, hours: number) => {
    const newTarget = new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();
    const target = reminders.find((r) => r.id === id);
    const next = reminders.map(r =>
      r.id === id ? { ...r, date: newTarget, dismissed: false, notifiedAt: undefined, emailSentAt: undefined } : r
    );
    saveReminders(next);
    setReminders(next);
    if (target) void syncReminderToDb({ ...target, date: newTarget, dismissed: false });
    onToast?.(`Snoozed for ${hours >= 24 ? `${hours / 24} day(s)` : `${hours} hour(s)`}.`);
  };

  const handleSendReminderEmailNow = async (rem: InboxReminder) => {
    setSendingEmailIds((prev) => new Set(prev).add(rem.id));
    try {
      const res = await sendReminderEmail(rem);
      if (res.ok) {
        setReminders(loadInboxReminders());
        onToast?.(`Email reminder sent${res.to ? ` to ${res.to}` : ""}`);
      } else {
        onToast?.(res.error || "Could not send reminder email");
      }
    } finally {
      setSendingEmailIds((prev) => {
        const next = new Set(prev);
        next.delete(rem.id);
        return next;
      });
    }
  };

  const handleTestAppNotification = async () => {
    const granted = await ensureNotificationPermission();
    if (!granted) {
      onToast?.("Please allow browser/desktop notifications in your system settings");
      return;
    }
    await sendAppNotification("Noska Reminders Active", "Web and Desktop reminder alerts are ready.");
    onToast?.("Test notification sent");
  };

  const handleAddReminder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newReminderText.trim()) return;
    const dueIso = newReminderDate ? new Date(newReminderDate).toISOString() : new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const created = addReminder({
      text: newReminderText.trim(),
      date: dueIso,
      priority: newReminderPriority,
      emailNotify: newReminderEmailNotify,
      emailRecipient: newReminderEmailRecipient.trim() || undefined,
    });
    setReminders(loadInboxReminders());
    void ensureNotificationPermission();
    setNewReminderText("");
    setNewReminderDate("");
    setNewReminderEmailRecipient("");
    setIsAddingReminder(false);
    onToast?.(`Reminder created${created.emailNotify ? " (email + app alert enabled)" : ""}`);
  };

  const setPresetDate = (type: "today_evening" | "tomorrow_morning" | "two_days" | "next_week") => {
    const d = new Date();
    if (type === "today_evening") d.setHours(18, 0, 0, 0);
    else if (type === "tomorrow_morning") { d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); }
    else if (type === "two_days") { d.setDate(d.getDate() + 2); d.setHours(9, 0, 0, 0); }
    else if (type === "next_week") { d.setDate(d.getDate() + 7); d.setHours(9, 0, 0, 0); }
    setNewReminderDate(d.toISOString().slice(0, 16));
  };

  const activeReminders = reminders.filter(r => !r.dismissed);
  const archivedReminders = reminders.filter(r => r.dismissed);
  const activeNotifications = useMemo(() => platform.notifications.filter(n => !isArchived(n)), [platform.notifications]);
  const archivedNotifications = useMemo(() => platform.notifications.filter(isArchived), [platform.notifications]);
  const unreadNotifications = useMemo(() => platform.notifications.filter(isUnread), [platform.notifications]);
  const totalInvites = teamInvites.length + pendingInvites.length;
  const totalActiveItems = activeReminders.length + totalInvites + activeNotifications.length;
  const completedCount = archivedReminders.length + archivedNotifications.length;

  const filterQuery = searchQuery.trim().toLowerCase();
  const matchesQuery = (text: string | null | undefined) => !filterQuery || (text || "").toLowerCase().includes(filterQuery);
  const filteredTeamInvites = teamInvites.filter(t => !filterQuery || t.teams?.name?.toLowerCase().includes(filterQuery) || t.inviter_user_id?.toLowerCase().includes(filterQuery));
  const filteredPageInvites = pendingInvites.filter(p => !filterQuery || p.page_title?.toLowerCase().includes(filterQuery) || p.inviter_username?.toLowerCase().includes(filterQuery));
  const filteredReminders = activeReminders.filter(r => !filterQuery || r.text.toLowerCase().includes(filterQuery));
  const filteredArchived = archivedReminders.filter(r => !filterQuery || r.text.toLowerCase().includes(filterQuery));
  const filteredNotifications = (unreadOnly ? unreadNotifications : activeNotifications)
    .filter(n => matchesNotificationType(n, typeFilter))
    .filter(n => matchesQuery(`${n.title} ${n.body || n.message || ""}`));
  const filteredArchivedNotifications = archivedNotifications
    .filter(n => matchesNotificationType(n, typeFilter))
    .filter(n => matchesQuery(`${n.title} ${n.body || n.message || ""}`));
  const visibleNotifications = activeTab === "all" ? filteredNotifications.slice(0, 6) : filteredNotifications;
  const notificationsFilterActive = unreadOnly || typeFilter !== "all";

  useEffect(() => {
    // Keep FocusStack listContext synced with rendered inbox order for voice ("open first", "next", "previous").
    import("../core/actions/focusStack").then(({ setListContext }) => {
      setListContext({
        kind: "inbox",
        orderedIds: visibleNotifications.map((n) => n.id),
        focusedIndex: -1,
      });
    }).catch(() => {});
  }, [visibleNotifications.map((n) => n.id).join(",")]);

  const searchEmpty = Boolean(searchQuery) && (
    activeTab === "all" ? filteredTeamInvites.length + filteredPageInvites.length + filteredReminders.length + filteredNotifications.length === 0
      : activeTab === "notifications" ? filteredNotifications.length === 0
      : activeTab === "invites" ? filteredTeamInvites.length + filteredPageInvites.length === 0
      : activeTab === "reminders" ? filteredReminders.length === 0
      : filteredArchived.length + filteredArchivedNotifications.length === 0
  );

  const toggleNotificationRead = (n: NotificationRecord) => { void platform.mark({ ids: [n.id], read: isUnread(n) }); };
  const toggleNotificationArchived = (n: NotificationRecord) => { void platform.mark({ ids: [n.id], archived: !isArchived(n) }); };
  const toggleNotificationSelection = (id: string) => setSelectedNotifications(prev => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const exitBulkMode = () => { setBulkMode(false); setSelectedNotifications(new Set()); };
  const bulkMarkNotifications = async (change: { read?: boolean; archived?: boolean }) => {
    const ids = [...selectedNotifications];
    if (!ids.length) return;
    if (await platform.mark({ ids, ...change })) {
      exitBulkMode();
      onToast?.(change.archived ? "Selected notifications archived." : "Selected notifications updated.");
    }
  };

  useEffect(() => { setBulkMode(false); setSelectedNotifications(new Set()); }, [activeTab]);

  const formatDueDateStatus = (dateStr?: string) => {
    if (!dateStr) return null;
    const due = new Date(dateStr);
    const now = new Date();
    const isOverdue = due.getTime() < now.getTime();
    const isToday = due.toDateString() === now.toDateString();
    const formatted = due.toLocaleDateString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
    if (isOverdue) return { label: `Overdue (${formatted})`, tone: "danger" };
    if (isToday) return { label: `Today at ${due.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`, tone: "warning" };
    return { label: formatted, tone: "muted" };
  };

  return (
    <RouteShell
      title="Inbox"
      subtitle="Realtime notifications, team invitations & synchronized tasks"
      actions={
        <div className="flex items-center gap-2.5">
          {platform.countReady && platform.unreadCount > 0 && (
            <button
              onClick={() => void platform.markAllRead()}
              disabled={platform.pending}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-black/[0.03] dark:bg-white/[0.04] hover:bg-black/[0.06] border border-black/[0.06] dark:border-white/[0.08] rounded-xl transition cursor-pointer disabled:opacity-40"
            >
              <CheckCheck size={13} className="text-indigo-500" />
              <span>Mark all read</span>
            </button>
          )}
          {activeReminders.length > 0 && (
            <button
              onClick={() => {
                const next = reminders.map((r) => ({ ...r, dismissed: true }));
                saveReminders(next);
                setReminders(next);
                for (const r of reminders) {
                  if (!r.dismissed) void syncReminderToDb({ ...r, dismissed: true });
                }
                onToast?.("All reminders marked as completed.");
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-black/[0.03] dark:bg-white/[0.04] hover:bg-black/[0.06] border border-black/[0.06] dark:border-white/[0.08] rounded-xl transition cursor-pointer"
            >
              <CheckCheck size={13} className="text-emerald-500" />
              <span>Complete all</span>
            </button>
          )}
          <button
            onClick={() => setIsAddingReminder(true)}
            className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100 rounded-xl shadow-xs transition active:scale-95 cursor-pointer"
          >
            <Plus size={13} strokeWidth={2.2} />
            <span>New reminder</span>
          </button>
        </div>
      }
    >
      <div className="w-full max-w-6xl mx-auto space-y-6 pb-16">
        {/* 4 Soft Pastel Gradient Glass KPI Metric Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <GlassKpiCard
            count={totalActiveItems}
            label="Total items"
            variant="blue"
            badgeIcon={<Bell size={16} />}
            active={activeTab === "all"}
            onClick={() => setActiveTab("all")}
          />
          <GlassKpiCard
            count={totalInvites}
            label="Invitations"
            variant="purple"
            badgeIcon={<Mail size={16} />}
            active={activeTab === "invites"}
            onClick={() => setActiveTab("invites")}
          />
          <GlassKpiCard
            count={activeReminders.length}
            label="Reminders"
            variant="peach"
            badgeIcon={<Clock size={16} />}
            active={activeTab === "reminders"}
            onClick={() => setActiveTab("reminders")}
          />
          <GlassKpiCard
            count={completedCount}
            label="Completed"
            variant="green"
            badgeIcon={<CheckCircle2 size={16} />}
            active={activeTab === "archived"}
            onClick={() => setActiveTab("archived")}
          />
        </div>

        {/* Quick Add Reminder Drawer */}
        {isAddingReminder && (
          <motion.div initial={{ opacity: 0, y: -10, scale: 0.99 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -10, scale: 0.99 }}
            className="rounded-2xl border border-black/10 dark:border-white/10 bg-white/90 dark:bg-[#15171e]/90 backdrop-blur-xl p-5 shadow-xl">
            <form onSubmit={handleAddReminder} className="space-y-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-[var(--text)]">New Reminder</span>
                </div>
                <button type="button" onClick={() => setIsAddingReminder(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 h-6 w-6 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 grid place-items-center transition cursor-pointer"><X size={13} /></button>
              </div>
              <input type="text" autoFocus value={newReminderText} onChange={(e) => setNewReminderText(e.target.value)} placeholder="What would you like to be reminded of?"
                className="w-full rounded-xl border border-black/10 dark:border-white/10 bg-white/70 dark:bg-black/20 px-3.5 py-2.5 text-xs text-[var(--text)] outline-none focus:border-slate-400 placeholder:text-slate-400 transition" />
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span className="text-[11px] font-medium text-slate-400 mr-1">Presets:</span>
                {[
                  { type: "today_evening" as const, label: "Today 6 PM" },
                  { type: "tomorrow_morning" as const, label: "Tomorrow 9 AM" },
                  { type: "two_days" as const, label: "In 2 Days" },
                  { type: "next_week" as const, label: "Next Mon" },
                ].map((p) => (
                  <button key={p.type} type="button" onClick={() => setPresetDate(p.type)}
                    className="rounded-lg border border-black/8 dark:border-white/8 bg-black/[0.02] dark:bg-white/[0.03] px-2.5 py-0.5 text-[11px] font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white hover:border-black/20 transition cursor-pointer">{p.label}</button>
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-black/6 dark:border-white/6">
                <div className="flex flex-wrap items-center gap-2">
                  <input type="datetime-local" value={newReminderDate} onChange={(e) => setNewReminderDate(e.target.value)}
                    className="rounded-lg border border-black/10 dark:border-white/10 bg-white/70 dark:bg-black/20 px-2.5 py-1 text-[11px] text-[var(--text)] outline-none" />
                  <div className="flex items-center gap-1 bg-black/[0.04] dark:bg-white/[0.06] p-0.5 rounded-lg">
                    {(["low", "medium", "high"] as const).map((p) => (
                      <button key={p} type="button" onClick={() => setNewReminderPriority(p)}
                        className={`rounded-md px-2 py-0.5 text-[11px] font-medium capitalize transition cursor-pointer ${newReminderPriority === p ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs" : "text-slate-400 hover:text-slate-600"}`}>{p}</button>
                    ))}
                  </div>
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--secondary)] cursor-pointer px-1.5">
                    <input
                      type="checkbox"
                      checked={newReminderEmailNotify}
                      onChange={(e) => setNewReminderEmailNotify(e.target.checked)}
                    />
                    <span>Email notification</span>
                  </label>
                  {newReminderEmailNotify && (
                    <input
                      type="email"
                      value={newReminderEmailRecipient}
                      onChange={(e) => setNewReminderEmailRecipient(e.target.value)}
                      placeholder="Recipient email (optional, defaults to account)"
                      className="rounded-lg border border-black/10 dark:border-white/10 bg-white/70 dark:bg-black/20 px-2.5 py-1 text-[11px] text-[var(--text)] outline-none min-w-[210px]"
                    />
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => setIsAddingReminder(false)} className="rounded-lg px-3 py-1.5 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition cursor-pointer">Cancel</button>
                  <button type="submit" disabled={!newReminderText.trim()} className="rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100 px-3.5 py-1.5 text-xs font-medium text-white disabled:opacity-40 shadow-xs transition active:scale-95 cursor-pointer">Save</button>
                </div>
              </div>
            </form>
          </motion.div>
        )}

        {/* Minimalist Apple-style Segmented Control Bar & Search */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-black/[0.04] dark:bg-white/[0.05] border border-black/[0.05] dark:border-white/[0.06] overflow-x-auto scrollbar-none">
            {[
              { id: "all" as const, label: "All Items", count: totalActiveItems },
              { id: "notifications" as const, label: "Notifications", count: unreadNotifications.length },
              { id: "invites" as const, label: "Invitations", count: totalInvites },
              { id: "reminders" as const, label: "Reminders", count: activeReminders.length },
              { id: "archived" as const, label: "Completed", count: completedCount },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`relative flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all duration-150 cursor-pointer shrink-0 ${
                  activeTab === tab.id
                    ? "bg-white dark:bg-[#1a1d26] text-slate-900 dark:text-white shadow-2xs font-semibold"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <span>{tab.label}</span>
                {tab.count > 0 && (
                  <span
                    className={`px-1.5 py-0.2 rounded-lg text-[10px] font-semibold ${
                      activeTab === tab.id
                        ? "bg-slate-100 dark:bg-slate-700 text-slate-800 dark:text-slate-200"
                        : "bg-black/[0.04] dark:bg-white/10 text-slate-400"
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            ))}
          </div>

          <div className="relative min-w-[240px]">
            <Search size={13} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search notifications & tasks..."
              className="w-full rounded-xl border border-black/8 dark:border-white/8 bg-white/70 dark:bg-[#15171e]/70 backdrop-blur-md pl-9 pr-7 py-1.5 text-xs text-[var(--text)] outline-none focus:border-slate-400 placeholder:text-slate-400 shadow-2xs transition"
            />
            {searchQuery && (
              <button onClick={() => setSearchQuery("")} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer">
                <X size={12} />
              </button>
            )}
          </div>
        </div>

        {/* Content Feed */}
        <div className="space-y-5">
          {/* Live Notifications */}
          {(activeTab === "all" || activeTab === "notifications") && (platform.loading || platform.error || filteredNotifications.length > 0 || (unreadOnly && activeNotifications.length > 0) || (activeTab === "notifications" && activeNotifications.length === 0)) && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                  <Bell size={13} className="text-indigo-500" />
                  <span>Notifications{unreadNotifications.length > 0 ? ` · ${unreadNotifications.length} unread` : ""}</span>
                </div>
                <div className="flex items-center gap-2">
                  {filteredNotifications.length > 0 && (
                    <button
                      onClick={() => (bulkMode ? exitBulkMode() : setBulkMode(true))}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${bulkMode ? "border-indigo-500/40 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300" : "border-black/[0.06] dark:border-white/[0.08] bg-black/[0.02] dark:bg-white/[0.03] text-slate-500 hover:text-slate-900 dark:hover:text-white"}`}
                    >
                      {bulkMode ? "Cancel" : "Select"}
                    </button>
                  )}
                  <select
                    value={typeFilter}
                    onChange={e => setTypeFilter(e.target.value)}
                    aria-label="Filter notifications by type"
                    className="rounded-lg border border-black/[0.06] dark:border-white/[0.08] bg-black/[0.02] dark:bg-[#15171e] px-2 py-1 text-[11px] font-medium text-slate-500 dark:text-slate-300 outline-none cursor-pointer"
                  >
                    {NOTIFICATION_TYPE_FILTERS.map(option => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                  {(unreadNotifications.length > 0 || unreadOnly) && (
                    <button
                      onClick={() => setUnreadOnly(v => !v)}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${unreadOnly ? "border-indigo-500/40 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300" : "border-black/[0.06] dark:border-white/[0.08] bg-black/[0.02] dark:bg-white/[0.03] text-slate-500 hover:text-slate-900 dark:hover:text-white"}`}
                    >
                      Unread only
                    </button>
                  )}
                  <button
                    onClick={() => void platform.refresh()}
                    disabled={platform.loading}
                    title="Refresh notifications"
                    className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-black/[0.05] dark:hover:bg-white/[0.06] disabled:opacity-40 transition cursor-pointer"
                  >
                    <RotateCw size={13} className={platform.loading ? "animate-spin" : ""} />
                  </button>
                </div>
              </div>
              {platform.error && (
                <div role="alert" className="rounded-2xl border border-red-500/30 bg-red-500/5 p-3.5 text-xs text-[var(--text)]">
                  {platform.error} <button className="underline cursor-pointer" onClick={() => void platform.refresh()}>Retry</button>
                </div>
              )}
              {platform.loading && !platform.notifications.length && (
                <NotificationInboxSkeleton />
              )}
              {bulkMode && filteredNotifications.length > 0 && (
                <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-indigo-500/20 bg-indigo-500/[0.04] p-3 text-xs">
                  <label className="flex items-center gap-2 font-medium text-[var(--secondary)] cursor-pointer">
                    <input
                      type="checkbox"
                      aria-label="Select loaded notifications"
                      checked={visibleNotifications.length > 0 && visibleNotifications.every(n => selectedNotifications.has(n.id))}
                      onChange={e => setSelectedNotifications(new Set(e.target.checked ? visibleNotifications.map(n => n.id) : []))}
                    />
                    Select loaded
                  </label>
                  <span className="text-[var(--muted)]">{selectedNotifications.size} selected</span>
                  <div className="ml-auto flex items-center gap-2">
                    <button disabled={!selectedNotifications.size || platform.pending} onClick={() => void bulkMarkNotifications({ read: true })} className="rounded-lg px-2.5 py-1 font-medium hover:bg-black/[0.05] dark:hover:bg-white/[0.08] disabled:opacity-40 cursor-pointer transition">Mark read</button>
                    <button disabled={!selectedNotifications.size || platform.pending} onClick={() => void bulkMarkNotifications({ read: false })} className="rounded-lg px-2.5 py-1 font-medium hover:bg-black/[0.05] dark:hover:bg-white/[0.08] disabled:opacity-40 cursor-pointer transition">Mark unread</button>
                    <button disabled={!selectedNotifications.size || platform.pending} onClick={() => void bulkMarkNotifications({ archived: true })} className="rounded-lg px-2.5 py-1 font-medium hover:bg-black/[0.05] dark:hover:bg-white/[0.08] disabled:opacity-40 cursor-pointer transition">Archive</button>
                    <button onClick={exitBulkMode} className="rounded-lg border border-black/[0.06] dark:border-white/[0.08] px-2.5 py-1 font-medium text-[var(--secondary)] hover:text-[var(--text)] cursor-pointer transition">Done</button>
                  </div>
                </div>
              )}
              {activeTab === "all" && !platform.error && !platform.loading && filteredNotifications.length === 0 && activeNotifications.length > 0 && (
                <p className="py-8 text-center text-xs text-[var(--muted)]">No notifications match this view.</p>
              )}
              {!platform.error && visibleNotifications.length > 0 && (
                <div data-notification-feed className="rounded-3xl border border-white/60 dark:border-white/10 bg-white/70 dark:bg-[#15171e]/70 backdrop-blur-2xl p-4 sm:p-6 shadow-xl space-y-4">
                  {groupNotificationsByDate(visibleNotifications).map(([label, records]) => (
                    <div key={label} className="space-y-2.5">
                      <p className="px-1 text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">{label}</p>
                      {records.map(n => (
                        <InboxNotificationRow
                          key={n.id}
                          record={n}
                          pending={platform.pending}
                          selectable={bulkMode}
                          selected={selectedNotifications.has(n.id)}
                          onOpen={requestNotificationOpen}
                          onToggleRead={toggleNotificationRead}
                          onToggleArchive={toggleNotificationArchived}
                          onToggleSelect={toggleNotificationSelection}
                        />
                      ))}
                    </div>
                  ))}
                </div>
              )}
              {activeTab === "all" && filteredNotifications.length > visibleNotifications.length && (
                <button
                  onClick={() => setActiveTab("notifications")}
                  className="w-full rounded-2xl border border-[var(--border)] p-2.5 text-xs font-medium text-[var(--secondary)] hover:text-[var(--text)] hover:bg-black/[0.02] dark:hover:bg-white/[0.04] transition cursor-pointer"
                >
                  View all {filteredNotifications.length} notifications
                </button>
              )}
              {activeTab === "notifications" && platform.hasMore && (
                <button
                  disabled={platform.loadingMore}
                  onClick={() => void platform.loadMore()}
                  className="w-full rounded-2xl border border-[var(--border)] p-2.5 text-xs font-medium text-[var(--secondary)] hover:text-[var(--text)] hover:bg-black/[0.02] dark:hover:bg-white/[0.04] transition disabled:opacity-40 cursor-pointer"
                >
                  {platform.loadingMore ? "Loading…" : "Load older notifications"}
                </button>
              )}
              {activeTab === "notifications" && visibleNotifications.length > 0 && (
                <p className="text-center text-[10px] text-[var(--muted)]">Keyboard: ↑↓ move · Enter open · Space select · R read/unread · E archive/restore</p>
              )}
              {activeTab === "notifications" && !searchQuery && !platform.error && !platform.loading && filteredNotifications.length === 0 && (
                <div className="flex flex-col items-center justify-center py-16 px-4 text-center rounded-3xl border border-dashed border-[var(--border)] bg-[var(--surface)]/30">
                  <div className="h-14 w-14 rounded-2xl bg-indigo-500/10 text-indigo-500 grid place-items-center mb-3.5 shadow-xs"><Bell size={24} /></div>
                  <h4 className="text-base font-bold text-[var(--text)]">
                    {notificationsFilterActive ? "No matching notifications" : "You're all caught up"}
                  </h4>
                  <p className="text-xs text-[var(--secondary)] max-w-sm mt-1 leading-relaxed">
                    {notificationsFilterActive
                      ? "No notifications match the active filters. Reset them to browse your full history."
                      : "Mentions, task updates and workspace activity will appear here in real time."}
                  </p>
                  {notificationsFilterActive && activeNotifications.length > 0 && (
                    <button
                      onClick={() => { setUnreadOnly(false); setTypeFilter("all"); }}
                      className="mt-4 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 shadow-sm transition active:scale-95 cursor-pointer"
                    >
                      Reset filters
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Realtime Team Invitations */}
          {(activeTab === "all" || activeTab === "invites") && filteredTeamInvites.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[var(--muted)] px-1">
                <span className="flex items-center gap-2"><Mail size={13} className="text-indigo-500" />Team Space Invitations ({filteredTeamInvites.length})</span>
              </div>
              <div className="grid gap-3">
                {filteredTeamInvites.map((inv) => (
                  <TeamInvitation key={inv.id} inviterName={inv.inviter_user_id || "Team Admin"} teamName={inv.teams?.name || "Workspace Team"}
                    timeAgoText={inv.created_at ? `Invited ${timeAgo(inv.created_at)}` : "Invited recently"}
                    onAccept={async () => { if (acceptTeamInvite) { await acceptTeamInvite(inv.id); onToast?.(`Joined ${inv.teams?.name || "team"}!`); } }}
                    onDecline={async () => { if (declineTeamInvite) { await declineTeamInvite(inv.id); onToast?.("Invitation declined."); } }}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Page Invitations */}
          {(activeTab === "all" || activeTab === "invites") && filteredPageInvites.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[var(--muted)] px-1">
                <span className="flex items-center gap-2"><FileText size={13} className="text-emerald-500" />Document Access Invites ({filteredPageInvites.length})</span>
              </div>
              <div className="grid gap-3">
                {filteredPageInvites.map((inv) => {
                  const isResponding = respondingId === inv.id;
                  return (
                    <motion.div key={inv.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
                      className="flex items-start gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)]/70 backdrop-blur-xl p-4 shadow-xs hover:border-[var(--accent)]/40 transition-all">
                      <span className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-indigo-500/20 to-purple-500/20 text-sm font-bold text-indigo-500">
                        {(inv.inviter_username || "?")[0]?.toUpperCase()}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm text-[var(--text)]">
                          <span className="font-bold text-[var(--text)]">@{inv.inviter_username || "Workspace Member"}</span> invited you to{" "}
                          <span className="font-semibold text-[var(--accent)]">{inv.role === "viewer" ? "view" : inv.role === "commenter" ? "comment on" : "collaborate & edit"}</span>
                        </div>
                        <div className="mt-1.5 flex items-center gap-2 text-xs text-[var(--secondary)] font-medium">
                          <FileText size={13} className="text-[var(--muted)]" /><span className="truncate">{inv.page_title || "Untitled Document"}</span>
                        </div>
                        <div className="mt-3.5 flex items-center gap-2.5">
                          <button onClick={() => respond(inv.id, "accept")} disabled={isResponding}
                            className="rounded-xl bg-[var(--accent)] px-4 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-40 shadow-xs flex items-center gap-1.5 transition cursor-pointer">
                            {isResponding ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}<span>Accept Invite</span>
                          </button>
                          <button onClick={() => respond(inv.id, "decline")} disabled={isResponding}
                            className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-1.5 text-xs font-semibold text-[var(--secondary)] hover:text-red-500 hover:border-red-500/30 disabled:opacity-40 flex items-center gap-1.5 transition cursor-pointer">
                            <X size={13} /><span>Decline</span>
                          </button>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Tab Empty: Invitations */}
          {activeTab === "invites" && !searchQuery && filteredTeamInvites.length === 0 && filteredPageInvites.length === 0 && (
            <div className="flex flex-col items-center justify-center py-16 px-4 text-center rounded-3xl border border-dashed border-[var(--border)] bg-[var(--surface)]/30">
              <div className="h-14 w-14 rounded-2xl bg-indigo-500/10 text-indigo-500 grid place-items-center mb-3.5 shadow-xs"><Mail size={24} /></div>
              <h4 className="text-base font-bold text-[var(--text)]">No pending invitations</h4>
              <p className="text-xs text-[var(--secondary)] max-w-sm mt-1 leading-relaxed">When teammates invite you to pages or workspaces in real-time, they will automatically appear here.</p>
            </div>
          )}

          {/* Scheduled Reminders */}
          {(activeTab === "all" || activeTab === "reminders") && filteredReminders.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[var(--muted)] px-1 flex-wrap gap-2">
                <span className="flex items-center gap-2"><Clock3 size={13} className="text-amber-500" />Scheduled Reminders ({filteredReminders.length})</span>
                <button
                  type="button"
                  onClick={() => void handleTestAppNotification()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium normal-case tracking-normal text-[var(--text)] hover:bg-[var(--hover)] cursor-pointer"
                >
                  <Bell size={12} />
                  <span>Test Web & Desktop Alert</span>
                </button>
              </div>
              <div className="rounded-3xl border border-white/60 dark:border-white/10 bg-white/70 dark:bg-[#15171e]/70 backdrop-blur-2xl p-4 sm:p-6 shadow-xl space-y-2.5">
                {filteredReminders.map((rem) => {
                  const dueInfo = formatDueDateStatus(rem.date);
                  const isHigh = rem.priority === "high";
                  const isLow = rem.priority === "low";

                  return (
                    <motion.div
                      key={rem.id}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.96 }}
                      className="group flex items-start gap-3.5 rounded-2xl border border-black/[0.04] dark:border-white/[0.06] bg-white/60 dark:bg-white/[0.04] hover:bg-white/90 dark:hover:bg-white/[0.08] hover:border-black/10 dark:hover:border-white/15 p-3.5 hover:shadow-xs transition-all"
                    >
                      <button
                        onClick={() => completeReminder(rem.id)}
                        title="Mark as completed"
                        className="mt-0.5 h-5 w-5 rounded-full border-2 border-slate-300 dark:border-slate-600 hover:border-emerald-500 hover:bg-emerald-500/15 flex items-center justify-center text-transparent hover:text-emerald-500 transition active:scale-90 cursor-pointer shrink-0"
                      >
                        <Check size={11} strokeWidth={3} />
                      </button>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-3">
                          <p className="text-xs sm:text-sm font-semibold text-[var(--text)] leading-relaxed">{rem.text}</p>
                          {rem.priority && (
                            <span
                              className={`px-2.5 py-0.5 rounded-lg text-[10.5px] font-bold tracking-wide capitalize shrink-0 ${
                                isHigh
                                  ? "bg-rose-100/80 dark:bg-rose-950/60 text-rose-600 dark:text-rose-300 border border-rose-200 dark:border-rose-900/40"
                                  : isLow
                                  ? "bg-blue-100/80 dark:bg-blue-950/60 text-blue-600 dark:text-blue-300 border border-blue-200 dark:border-blue-900/40"
                                  : "bg-amber-100/80 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-900/40"
                              }`}
                            >
                              {isHigh ? "High" : isLow ? "Low" : "Med"}
                            </span>
                          )}
                        </div>

                        <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                          {dueInfo && (
                            <span className={`flex items-center gap-1.5 font-medium ${dueInfo.tone === "danger" ? "text-red-500 font-semibold" : dueInfo.tone === "warning" ? "text-amber-600 font-semibold" : "text-[var(--muted)]"}`}>
                              <CalendarDays size={13} />
                              <span>{dueInfo.label}</span>
                            </span>
                          )}

                          <div className="flex items-center gap-2 opacity-80 group-hover:opacity-100 transition text-[11px] text-[var(--muted)] flex-wrap">
                            <button onClick={() => snoozeReminder(rem.id, 3)} className="hover:text-blue-600 dark:hover:text-blue-400 hover:underline cursor-pointer">+3 hrs</button>
                            <span>·</span>
                            <button onClick={() => snoozeReminder(rem.id, 24)} className="hover:text-blue-600 dark:hover:text-blue-400 hover:underline cursor-pointer">+1 day</button>
                            <span>·</span>
                            <button
                              type="button"
                              disabled={sendingEmailIds.has(rem.id)}
                              onClick={() => void handleSendReminderEmailNow(rem)}
                              className="inline-flex items-center gap-1 hover:text-indigo-600 dark:hover:text-indigo-400 hover:underline cursor-pointer disabled:opacity-50"
                            >
                              <Mail size={11} />
                              <span>{sendingEmailIds.has(rem.id) ? "Sending..." : rem.emailSentAt ? "Email sent (resend)" : "Send Email"}</span>
                            </button>
                            <span>·</span>
                            <button onClick={() => deleteReminderPermanently(rem.id)} className="hover:text-red-500 hover:underline cursor-pointer">Delete</button>
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Tab Empty: Reminders */}
          {activeTab === "reminders" && !searchQuery && filteredReminders.length === 0 && (
            <div className="flex flex-col items-center justify-center py-16 px-4 text-center rounded-3xl border border-dashed border-[var(--border)] bg-[var(--surface)]/30">
              <div className="h-14 w-14 rounded-2xl bg-amber-500/10 text-amber-500 grid place-items-center mb-3.5 shadow-xs"><Clock3 size={24} /></div>
              <h4 className="text-base font-bold text-[var(--text)]">No active reminders</h4>
              <p className="text-xs text-[var(--secondary)] max-w-sm mt-1 leading-relaxed">Stay focused and organized by creating reminders with due dates and priority tags.</p>
              <button onClick={() => setIsAddingReminder(true)} className="mt-4 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 shadow-sm transition active:scale-95 cursor-pointer">+ Add Reminder</button>
            </div>
          )}

          {/* Archived Items */}
          {activeTab === "archived" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[var(--muted)] px-1">
                <span>Completed History ({filteredArchived.length + filteredArchivedNotifications.length})</span>
                {filteredArchived.length > 0 && (
                  <button onClick={() => {
                    const removed = reminders.filter((r) => r.dismissed);
                    const next = reminders.filter((r) => !r.dismissed);
                    saveReminders(next);
                    setReminders(next);
                    for (const r of removed) {
                      if (r.dbId) void deleteReminderFromDb(r.dbId);
                    }
                    onToast?.("Cleared completed history.");
                  }}
                    className="text-xs text-red-500 hover:underline cursor-pointer">Clear all history</button>
                )}
              </div>
              {filteredArchived.length === 0 && filteredArchivedNotifications.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 px-4 text-center rounded-3xl border border-dashed border-[var(--border)] bg-[var(--surface)]/30">
                  <div className="h-14 w-14 rounded-2xl bg-emerald-500/10 text-emerald-500 grid place-items-center mb-3.5 shadow-xs"><CheckCircle2 size={24} /></div>
                  <h4 className="text-base font-bold text-[var(--text)]">No completed items</h4>
                  <p className="text-xs text-[var(--secondary)] max-w-sm mt-1 leading-relaxed">Completed reminders and notifications will be safely archived here for your records.</p>
                </div>
              ) : (
                <>
                  {filteredArchived.length > 0 && (
                    <div className="grid gap-2.5">
                      {filteredArchived.map((rem) => (
                        <div key={rem.id} className="flex items-center justify-between gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)]/50 p-4">
                          <div className="flex items-center gap-3 min-w-0 opacity-60">
                            <CheckCircle2 size={18} className="text-emerald-500 shrink-0" />
                            <span className="text-xs font-medium text-[var(--text)] line-through truncate">{rem.text}</span>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <button onClick={() => restoreReminder(rem.id)} className="flex items-center gap-1.5 text-xs text-[var(--accent)] hover:underline cursor-pointer font-medium"><RotateCcw size={12} /><span>Restore</span></button>
                            <button onClick={() => deleteReminderPermanently(rem.id)} className="text-xs text-[var(--muted)] hover:text-red-500 cursor-pointer p-1"><Trash2 size={13} /></button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  {filteredArchivedNotifications.length > 0 && (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[var(--muted)] px-1">
                        <span className="flex items-center gap-2"><Bell size={13} className="text-indigo-500" />Archived notifications ({filteredArchivedNotifications.length})</span>
                        <button
                          onClick={() => void platform.mark({ ids: filteredArchivedNotifications.map(n => n.id), archived: false })}
                          disabled={platform.pending}
                          className="text-xs font-semibold normal-case tracking-normal text-[var(--accent)] hover:underline cursor-pointer disabled:opacity-40"
                        >
                          Restore all
                        </button>
                      </div>
                      <div data-notification-feed className="rounded-3xl border border-white/60 dark:border-white/10 bg-white/70 dark:bg-[#15171e]/70 backdrop-blur-2xl p-4 sm:p-6 shadow-xl space-y-4">
                        {groupNotificationsByDate(filteredArchivedNotifications).map(([label, records]) => (
                          <div key={label} className="space-y-2.5">
                            <p className="px-1 text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">{label}</p>
                            {records.map(n => (
                              <InboxNotificationRow
                                key={n.id}
                                record={n}
                                pending={platform.pending}
                                onOpen={requestNotificationOpen}
                                onToggleRead={toggleNotificationRead}
                                onToggleArchive={toggleNotificationArchived}
                              />
                            ))}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* Search Empty State */}
          {searchEmpty && (
            <div className="flex flex-col items-center justify-center py-16 px-4 text-center rounded-3xl border border-dashed border-[var(--border)] bg-[var(--surface)]/30">
              <Search size={24} className="text-[var(--muted)] mb-2.5" />
              <h4 className="text-base font-bold text-[var(--text)]">No results found</h4>
              <p className="text-xs text-[var(--secondary)] max-w-sm mt-1">No items or notifications matching "{searchQuery}".</p>
              <button onClick={() => setSearchQuery("")} className="mt-3.5 text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer">Clear search filter</button>
            </div>
          )}

          {/* Zero-Inbox Minimalist Empty State */}
          {!searchQuery && activeTab === "all" && totalActiveItems === 0 && !platform.loading && !platform.error && (
            <motion.div
              initial={{ opacity: 0, scale: 0.99 }}
              animate={{ opacity: 1, scale: 1 }}
              className="relative overflow-hidden rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-white/70 dark:bg-[#15171e]/70 backdrop-blur-xl p-8 sm:p-12 text-center shadow-xs mt-2 flex flex-col items-center justify-center"
            >
              {/* Minimal Clean Glyph */}
              <div className="h-13 w-13 rounded-2xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border border-blue-100 dark:border-blue-900/40 grid place-items-center mb-3.5 shadow-2xs">
                <CheckCircle2 size={24} strokeWidth={2} />
              </div>

              <h3 className="text-base sm:text-lg font-bold text-[var(--text)] tracking-tight">All caught up</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto mt-1 leading-relaxed">
                Zero pending notifications or invitations in your workspace. You have reached Inbox Zero.
              </p>

              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  onClick={() => setIsAddingReminder(true)}
                  className="flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100 px-4 py-2 text-xs font-medium shadow-xs transition active:scale-95 cursor-pointer"
                >
                  <Plus size={13} strokeWidth={2.2} />
                  <span>New reminder</span>
                </button>

                <button
                  onClick={() => onNew?.("blank")}
                  className="rounded-xl border border-black/8 dark:border-white/8 bg-black/[0.02] hover:bg-black/[0.05] dark:bg-white/[0.03] dark:hover:bg-white/[0.06] px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 transition active:scale-95 cursor-pointer"
                >
                  New document
                </button>
              </div>
            </motion.div>
          )}
        </div>
      </div>
    </RouteShell>
  );
}

interface MarketplaceItem {
  name: string;
  type: "agent" | "template";
  desc: string;
  uses: string;
}

const MARKETPLACE_ITEMS: MarketplaceItem[] = [
  { name: "OKR Coach", type: "agent", desc: "Sets and tracks Objectives and Key Results across your workspace.", uses: "2.6K" },
  { name: "Course Study Coach", type: "agent", desc: "Creates study plans, flashcards, and progress tracking.", uses: "1.8K" },
  { name: "Walt: Weekly Briefing Agent", type: "agent", desc: "Summarizes your week into a structured briefing report.", uses: "3.2K" },
  { name: "Task Triager", type: "agent", desc: "Automatically categorizes and prioritizes incoming tasks.", uses: "1.1K" },
  { name: "HubSpot Sales Reporter", type: "agent", desc: "Pulls HubSpot data into structured sales reports.", uses: "924" },
  { name: "Finance Tracker", type: "template", desc: "Track income, expenses, and budgets with auto-calculations.", uses: "5.4K" },
  { name: "Budget Tracker", type: "template", desc: "Monthly budget planning with category breakdowns.", uses: "3.7K" },
  { name: "Content Machine", type: "template", desc: "Pipeline for brainstorming, drafting, and publishing content.", uses: "2.9K" },
  { name: "Intern Workspace", type: "template", desc: "Structured onboarding workspace for new team members.", uses: "1.4K" },
  { name: "The Yearly Reset", type: "template", desc: "Annual review and goal-setting framework.", uses: "2.1K" },
];

const MARKETPLACE_CATEGORIES = ["All", "AI Agents", "Templates", "Workspaces", "Planning & Standup", "Wiki & Docs"];

interface MarketplaceRouteProps {
  onNew: (template: string) => void;
  onToast?: (message: string) => void;
}

// Not currently reachable from WorkspaceView's own view-dispatch (which
// routes "marketplace" straight to the real MarketplacePage from
// src/features/marketplace/MarketplacePage.tsx instead — see the
// `if (view === "marketplace") return <MarketplacePage .../>` early
// return above), and not imported anywhere else in the app (grepped) —
// pre-existing dead/unreachable component, kept as-is (same "type in
// place, don't remove" scope boundary as the other documented quirks
// in this file).
function MarketplaceRoute({ onNew, onToast }: MarketplaceRouteProps) {
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [showSearch, setShowSearch] = useState(false);
  const [modalOpen, setModalOpen] = useState<"profile" | "purchased" | null>(null);

  const filtered = MARKETPLACE_ITEMS.filter(item => {
    if (searchQuery.trim() && !item.name.toLowerCase().includes(searchQuery.toLowerCase())) return false;
    if (selectedCategory === "AI Agents" && item.type !== "agent") return false;
    if (selectedCategory === "Templates" && item.type !== "template") return false;
    if (selectedCategory === "All") return true;
    return true;
  });

  return (
    <section className="min-h-0 flex-1 overflow-y-auto bg-[var(--surface)] px-8 py-6 scrollbar-thin">
      <div className="mx-auto max-w-7xl">
        {/* Compact Header */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-base font-semibold text-[var(--text)]">
            <span className="grid h-5 w-5 place-items-center rounded bg-[var(--accent)] text-xs">▲</span>
            Marketplace
          </div>
          <div className="flex items-center gap-4">
            {showSearch ? (
              <div className="flex items-center gap-1 border border-[var(--border-strong)] rounded bg-[var(--surface)] px-2 py-1">
                <input autoFocus value={searchQuery} onChange={e => setSearchQuery(e.target.value)} placeholder="Search..." className="bg-transparent text-xs text-[var(--text)] outline-none w-24" />
                <button onClick={() => { setSearchQuery(""); setShowSearch(false); }} className="text-xs text-[var(--muted)] hover:text-[var(--text)]">✕</button>
              </div>
            ) : (
              <button onClick={() => setShowSearch(true)} className="flex items-center gap-1 text-[11px] text-[var(--secondary)] hover:text-[var(--accent)]">
                <Search size={13} />Search
              </button>
            )}
            <button onClick={() => setModalOpen("profile")} className="text-[11px] text-[var(--secondary)] hover:text-[var(--accent)]">Profile</button>
            <button onClick={() => setModalOpen("purchased")} className="text-[11px] text-[var(--secondary)] hover:text-[var(--accent)] font-semibold">Purchased</button>
          </div>
        </div>

        {/* Compact Category Chips */}
        <div className="mb-6 flex flex-wrap gap-1.5">
          {MARKETPLACE_CATEGORIES.map(chip => (
            <button key={chip} onClick={() => setSelectedCategory(chip)}
              className={`shrink-0 rounded-lg border px-3 py-1 text-[11px] font-semibold transition ${
                selectedCategory === chip
                  ? "border-[var(--warning)] bg-[var(--warning)]/20 text-[var(--warning)]"
                  : "border-[var(--border)] bg-[var(--panel)] text-[var(--text)] hover:bg-[var(--hover)]"
              }`}
            >
              {chip}
            </button>
          ))}
        </div>

        {/* Empty State */}
        {filtered.length === 0 && (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <div className="text-3xl mb-3 opacity-30">🏪</div>
            <div className="text-sm text-[var(--muted)]">No results found</div>
            <div className="text-[10px] text-[var(--muted)] mt-1">Try a different category or search term</div>
            <button onClick={() => { setSelectedCategory("All"); setSearchQuery(""); }} className="mt-3 text-xs text-[var(--accent)] hover:underline">Reset filters</button>
          </div>
        )}

        {/* Item Grid */}
        {filtered.length > 0 && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 mb-8">
            {filtered.map((item, i) => (
              <button key={item.name} onClick={() => onToast?.(`"${item.name}" — use the New Page button to create from this template or deploy this agent.`)}
                className="overflow-hidden rounded-xl bg-[var(--surface)] border border-transparent hover:border-[var(--accent)] text-left transition-all group"
              >
                <div className="h-32 bg-[var(--surface)] flex items-center justify-center text-4xl group-hover:scale-105 transition-transform">
                  {item.type === 'agent' ? '🤖' : '📋'}
                </div>
                <div className="p-3">
                  <div className="font-bold text-[13px] text-[var(--text)]">{item.name}</div>
                  <div className="mt-1 text-[10px] text-[var(--secondary)] line-clamp-2">{item.desc}</div>
                  <div className="mt-2 flex items-center justify-between">
                    <span className="text-[9px] text-[var(--muted)]">{item.uses} uses</span>
                    <span className="rounded bg-[var(--active)] px-2 py-0.5 text-[9px] font-semibold">{item.type === 'agent' ? 'Deploy' : 'Free'}</span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}

        {/* Create from template quick link */}
        <div className="text-center pb-8">
          <button onClick={() => onNew("blank")} className="text-xs text-[var(--accent)] hover:underline">
            Or create a new blank page to get started
          </button>
        </div>
      </div>

      {modalOpen === "profile" && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4" onClick={() => setModalOpen(null)}>
          <div className="bg-[var(--sidebar)] border border-[var(--border-strong)] rounded-xl p-6 max-w-sm w-full shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-bold text-[var(--text)]">Marketplace Profile</h3>
              <button onClick={() => setModalOpen(null)} className="text-[var(--secondary)] hover:text-[var(--text)]">&times;</button>
            </div>
            <div className="flex items-center gap-3 mb-4">
              <div className="h-10 w-10 rounded-full bg-[var(--active)] flex items-center justify-center font-bold text-[var(--text)] text-sm">
                {(window.realtimeCollab as RealtimeCollabLike | undefined)?.getUser?.()?.userName?.[0] || (window.realtimeCollab as RealtimeCollabLike | undefined)?.getUser?.()?.userId?.[0] || '?'}
              </div>
              <div>
                <div className="font-bold text-sm text-[var(--text)]">{(window.realtimeCollab as RealtimeCollabLike | undefined)?.getUser?.()?.userName || 'Workspace User'}</div>
                <div className="text-xs text-[var(--muted)]">{(window.realtimeCollab as RealtimeCollabLike | undefined)?.getUser?.()?.userId || 'Local workspace'}</div>
              </div>
            </div>
            <div className="text-xs text-[var(--secondary)] leading-relaxed mb-4">
              Free tier — all marketplace items are currently free to use.
            </div>
            <button onClick={() => setModalOpen(null)} className="w-full bg-[var(--accent)] hover:bg-[var(--accent)] text-white py-1.5 rounded text-xs font-semibold">Done</button>
          </div>
        </div>
      )}
      {modalOpen === "purchased" && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4" onClick={() => setModalOpen(null)}>
          <div className="bg-[var(--sidebar)] border border-[var(--border-strong)] rounded-xl p-6 max-w-sm w-full shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-bold text-[var(--text)]">Purchased</h3>
              <button onClick={() => setModalOpen(null)} className="text-[var(--secondary)] hover:text-[var(--text)]">&times;</button>
            </div>
            <div className="text-center py-6 text-[var(--secondary)]">
              <p className="text-sm">No purchases yet</p>
              <p className="text-xs text-[var(--muted)] mt-2">All standard community templates and agents are currently free.</p>
            </div>
            <button onClick={() => setModalOpen(null)} className="w-full bg-[var(--accent)] hover:bg-[var(--accent)] text-white py-1.5 rounded text-xs font-semibold">Close</button>
          </div>
        </div>
      )}
    </section>
  );
}

function viewTitle(view: string, workspaceName?: string): string {
  return ({
    home: "Home",
    calendar: "Calendar",
    inbox: "Inbox",
    library: "Library",
    tasks: "My Tasks",
    marketplace: "Marketplace",
    chats: "Chats",
    meetings: "Meetings",
    meetingNote: "AI meeting note",
    shared: "Shared",
    teamspace: workspaceName
  } as Record<string, string | undefined>)[view] || "Home";
}

function viewSubtitle(view: string): string {
  return ({
    home: "A working dashboard for pages, tasks, and AI actions.",
    calendar: "Pages organized by last edited date.",
    inbox: "Action items collected from your pages.",
    library: "Browse every page in the workspace.",
    tasks: "All to-do blocks across notes.",
    marketplace: "Create useful pages from templates.",
    chats: "Saved AI conversations you can reopen and continue.",
    meetings: "Calendar connection, upcoming meetings, and meeting-note workflows.",
    meetingNote: "Create separated AI meeting notes, agendas, and action trackers.",
    shared: "Collaboration-ready workspace pages.",
    teamspace: "Teamspace overview and page library."
  } as Record<string, string | undefined>)[view] || "";
}

interface PanelProps {
  title: string;
  children: React.ReactNode;
}

function Panel({ title, children }: PanelProps) {
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 shadow-sm transition hover:shadow-md">
      <div className="mb-4 text-sm font-bold tracking-tight text-[var(--text)]">{title}</div>
      {children}
    </div>
  );
}

interface MetricProps {
  label: string;
  value: React.ReactNode;
}

function Metric({ label, value }: MetricProps) {
  return (
    <div className="mb-2 rounded-md bg-[var(--surface)] p-3">
      <div className="text-xs text-[var(--secondary)]">{label}</div>
      <div className="mt-1 text-2xl font-semibold text-[var(--text)]">{value}</div>
    </div>
  );
}

interface PageCardProps {
  page: Page;
  onSelect: (pageId: string) => void;
  scopeInfo?: PageScopeInfo;
  showScopeBadge?: boolean;
}

function CalendarGrid({ pages, onSelect }: { pages: Page[]; onSelect: (pageId: string) => void }) {
  return <React.Suspense fallback={<CalendarViewSkeleton />}><MonthCalendar pages={pages} onSelect={onSelect} /></React.Suspense>;
}

function PageCard({ page, onSelect, scopeInfo, showScopeBadge = true }: PageCardProps) {
  const { teams } = useTeams();
  let companyCtx: ReturnType<typeof useCompany> | null = null;
  try {
    companyCtx = useCompany();
  } catch (e) {
    companyCtx = null;
  }
  const effectiveScope = scopeInfo || getPageScopeInfo(page, [], teams, companyCtx?.currentCompany);

  return (
    <motion.button
      whileHover={{ scale: 1.015, y: -3 }}
      whileTap={{ scale: 0.985 }}
      transition={{ type: "spring", stiffness: 420, damping: 28 }}
      onClick={() => onSelect(page.id)}
      className="group relative rounded-2xl border border-[var(--border)]/75 bg-gradient-to-b from-[var(--surface)] to-[var(--surface)]/85 p-4 text-left shadow-[0_2px_12px_rgba(0,0,0,0.03)] hover:shadow-[0_12px_28px_-6px_rgba(0,0,0,0.1)] hover:border-[var(--accent)]/60 hover:bg-[var(--surface-2)]/50 backdrop-blur-md w-full block transition-all duration-200 cursor-pointer overflow-hidden"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-[var(--surface-2)] border border-[var(--border)]/60 text-xs shadow-2xs">
            <PageIcon icon={page.icon} size={15} fallback="FileText" />
          </div>
          <span className="truncate text-xs sm:text-sm font-bold tracking-tight text-[var(--text)] group-hover:text-[var(--accent)] transition-colors">
            {page.title || "Untitled"}
          </span>
          {page.isEncrypted && <Lock size={12} className="text-[var(--danger)] shrink-0" />}
          {page.favorite && <Star size={12} className="fill-amber-400 text-amber-500 shrink-0" />}
        </div>
        {showScopeBadge && effectiveScope && (
          <span className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-semibold border backdrop-blur-md shadow-2xs ${effectiveScope.badgeClass}`}>
            <effectiveScope.icon size={10} />
            <span className="truncate max-w-[85px]">{effectiveScope.badgeLabel}</span>
          </span>
        )}
      </div>

      <div className="mt-2.5 line-clamp-2 text-xs leading-5 text-[var(--secondary)] min-h-[38px]">
        {plainText(page).slice(0, 140) || <span className="italic text-[var(--muted)]/80">Empty page</span>}
      </div>

      <div className="mt-3 flex items-center justify-between border-t border-[var(--border)]/50 pt-2 text-[10px] text-[var(--muted)] font-medium">
        <span className="flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-[var(--muted)]/40 group-hover:bg-[var(--accent)] transition-colors" />
          {page.blocks?.length || 0} {page.blocks?.length === 1 ? "block" : "blocks"}
        </span>
        <span>{timeAgo(page.updatedAt)}</span>
      </div>
    </motion.button>
  );
}

interface TemplateCard {
  id: string;
  title: string;
  icon: LucideIcon;
  tone: string;
  description: string;
}

const templateCards: TemplateCard[] = [
  { id: "blank", title: "Empty page", icon: FileText, tone: "border-[var(--border)] bg-[var(--bg)]", description: "Start from a blank page." },
  { id: "database", title: "Empty database", icon: Database, tone: "border-[var(--border)] bg-[var(--bg)]", description: "Start from a database shell." },
  { id: "tasks", title: "Tasks Tracker", icon: CheckSquare, tone: "border-[var(--success)]/70 bg-[var(--success)]/15", description: "Stay organized with tasks, your way." },
  { id: "projects", title: "Projects", icon: Search, tone: "border-[var(--accent)]/70 bg-[var(--accent)]/15", description: "Manage projects start to finish." },
  { id: "docs", title: "Document Hub", icon: FileText, tone: "border-[var(--danger)]/70 bg-[var(--danger)]/15", description: "Collaborate on docs in one hub." },
  { id: "brainstorm", title: "Brainstorm Session", icon: Sparkles, tone: "border-[var(--warning)]/70 bg-[var(--warning)]/20", description: "Spark new ideas together." },
  { id: "standup", title: "Meeting Notes", icon: CalendarDays, tone: "border-[var(--warning)]/70 bg-[var(--warning)]/20", description: "Turn meetings into action." },
  { id: "goals", title: "Goals Tracker", icon: CheckSquare, tone: "border-[var(--accent)]/70 bg-[var(--accent)]/15", description: "Set team goals, achieve together." }
];

interface TemplatePickerProps {
  onClose: () => void;
  onCreate: (templateId: string) => void;
}

export function TemplatePicker({ onClose, onCreate }: TemplatePickerProps) {
  const [search, setSearch] = useState("");
  const visible = templateCards.filter((card) => `${card.title} ${card.description}`.toLowerCase().includes(search.toLowerCase()));
  return (
    <div className="fixed inset-0 z-50 bg-black/70 p-8" onMouseDown={onClose}>
      <div className="mx-auto flex h-[calc(100vh-64px)] max-w-6xl flex-col overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg)] shadow-2xl" onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex h-20 shrink-0 items-center gap-4 border-b border-[var(--border)] px-7">
          <IconButton icon={X} label="Close templates" onClick={onClose} />
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--secondary)]">Add to <Lock size={15} /> <span className="text-[var(--text)]">Private</span><ChevronDown size={14} /></div>
          <div className="mx-auto flex h-12 w-[372px] items-center gap-2 rounded-xl border-2 border-[var(--accent)] bg-[var(--panel)] px-3">
            <Search size={18} className="text-[var(--muted)]" />
            <input autoFocus value={search} onChange={(e) => setSearch(e.target.value)} className="min-w-0 flex-1 bg-transparent text-base text-[var(--text)] outline-none placeholder:text-[var(--muted)]" placeholder="Search" />
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-10 py-8 scrollbar-thin">
          <div className="mb-10 grid grid-cols-2 gap-5">
            {visible.slice(0, 2).map((card) => <TemplateTile key={card.id} card={card} onCreate={onCreate} compact />)}
          </div>
          <div className="mb-5 text-base font-semibold text-[var(--secondary)]">Suggested</div>
          <div className="grid grid-cols-2 gap-5">
            {visible.slice(2).map((card) => <TemplateTile key={card.id} card={card} onCreate={onCreate} />)}
          </div>
          <div className="py-8 text-base font-semibold text-[var(--secondary)]">More templates</div>
        </div>
      </div>
    </div>
  );
}

interface TemplateTileProps {
  card: TemplateCard;
  onCreate: (templateId: string) => void;
  compact?: boolean;
}

function TemplateTile({ card, onCreate, compact }: TemplateTileProps) {
  const Icon = card.icon;
  return (
    <motion.button
      whileHover={{ scale: 1.015, y: -1 }}
      whileTap={{ scale: 0.985 }}
      transition={{ type: "spring", stiffness: 450, damping: 25 }}
      onClick={() => onCreate(card.id === "database" ? "tasks" : card.id)}
      className={`overflow-hidden rounded-xl border p-5 text-left transition hover:border-[var(--accent)] ${card.tone} w-full block`}
    >
      <Icon size={compact ? 18 : 20} className="text-[var(--secondary)]" />
      <div className="mt-5 text-lg font-semibold text-[var(--text)]">{card.title}</div>
      <div className="mt-1 text-sm text-[var(--secondary)]">{card.description}</div>
      {!compact && (
        <div className="mt-4 rounded-md bg-black/15 p-4">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-[var(--text)]"><Icon size={15} />{card.title}</div>
          <div className="grid grid-cols-3 gap-3 text-[11px] text-[var(--secondary)]">
            {["Name", "Status", "Owner"].map((h) => <div key={h}>{h}</div>)}
            {Array.from({ length: 9 }, (_, i) => <div key={i} className="h-2 rounded bg-[var(--surface)]" />)}
          </div>
        </div>
      )}
    </motion.button>
  );
}

interface AIHomeViewProps {
  onAI?: () => void;
  onPrompt?: () => void;
  onSettings?: () => void;
}

export function AIHomeView({ onAI, onPrompt, onSettings }: AIHomeViewProps) {
  return (
    <section className="relative flex min-h-0 flex-1 flex-col bg-[var(--surface)]">
      <div className="flex flex-1 flex-col items-center justify-center px-6">
        <div className="flex flex-col items-center text-center max-w-sm">
          <div className="w-14 h-14 rounded-2xl bg-[var(--accent-lavender)] flex items-center justify-center mb-4">
            <NoskaAITwinkleIcon size={26} className="text-[var(--accent-lavender-ink)]" />
          </div>
          <h2 className="font-serif text-[26px] font-normal text-[var(--text)] mb-1.5">Welcome to Noska AI</h2>
          <p className="text-sm text-[var(--muted)] mb-6 leading-relaxed">
            Ask anything, edit pages, generate content, analyze your workspace.
          </p>
          <button
            onClick={() => { onAI?.(); }}
            className="group/ai flex items-center gap-2 rounded-full bg-[var(--text)] text-[var(--surface)] px-5 py-2.5 text-sm font-medium hover:opacity-90 transition-opacity cursor-pointer"
          >
            <NoskaAITwinkleIcon size={15} />
            Open AI Workspace
          </button>
          <button
            onClick={() => onSettings?.()}
            className="mt-3 text-[11px] text-[var(--muted)] hover:text-[var(--text-secondary)] transition"
          >
            Configure API key in Settings
          </button>
        </div>
      </div>
    </section>
  );
}

interface NewPageOverlayProps {
  page: Page;
  onClose: () => void;
  onPagePatch: (patch: Partial<Page>) => void;
  onShare: () => void;
  onFavorite: () => void;
  onMore: () => void;
  onAction: (action: string) => void;
  onToast?: (message: string) => void;
}

export function NewPageOverlay({ page, onClose, onPagePatch, onShare, onFavorite, onMore, onAction, onToast }: NewPageOverlayProps) {
  const titleRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    titleRef.current?.focus();
  }, []);

  const starters = [
    { id: "ai", icon: Sparkles, label: "Ask AI" },
    { id: "meeting", icon: Mic, label: "AI Meeting Notes" },
    { id: "database", icon: Database, label: "Database" },
    { id: "canvas", icon: LayoutGrid, label: "Canvas Mode" },
    { id: "graph", icon: Search, label: "Graph View" },
    { id: "project", icon: CheckSquare, label: "Project Tracker" },
    { id: "import", icon: FileText, label: "Import File" },
    { id: "templates", icon: SlidersHorizontal, label: "Templates" }
  ];

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      const title = file.name.replace(/\.[^/.]+$/, "");
      let blocks: Block[] = [];
      
      if (file.name.endsWith(".json")) {
        try {
          const parsed = JSON.parse(content);
          blocks = parsed.blocks || parsed;
        } catch (err) {
          onToast?.("Invalid JSON format");
          return;
        }
      } else {
        const lines = content.split("\n");
        for (let line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          if (trimmed.startsWith("# ")) {
            blocks.push({ id: uid(), type: "h1", text: trimmed.slice(2) } as Block);
          } else if (trimmed.startsWith("## ")) {
            blocks.push({ id: uid(), type: "h2", text: trimmed.slice(3) } as Block);
          } else if (trimmed.startsWith("### ")) {
            blocks.push({ id: uid(), type: "h3", text: trimmed.slice(4) } as Block);
          } else if (trimmed.startsWith("- [ ]") || trimmed.startsWith("- [ ] ")) {
            blocks.push({ id: uid(), type: "todo", text: trimmed.replace(/^-\s*\[\s*\]\s*/, ""), checked: false } as Block);
          } else if (trimmed.startsWith("- [x]") || trimmed.startsWith("- [x] ")) {
            blocks.push({ id: uid(), type: "todo", text: trimmed.replace(/^-\s*\[\s*x\s*\]\s*/, ""), checked: true } as Block);
          } else if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
            blocks.push({ id: uid(), type: "bullet", text: trimmed.slice(2) } as Block);
          } else if (trimmed.startsWith("> ")) {
            blocks.push({ id: uid(), type: "quote", text: trimmed.slice(2) } as Block);
          } else {
            blocks.push({ id: uid(), type: "text", text: trimmed } as Block);
          }
        }
      }
      
      if (blocks.length === 0) {
        blocks.push({ id: uid(), type: "text", text: "" } as Block);
      }
      
      onPagePatch({ title, blocks });
      onAction("close");
    };
    reader.readAsText(file);
  };

  return (
    <div className="fixed inset-0 z-40 bg-black/45" onMouseDown={onClose}>
      <input
        type="file"
        ref={fileInputRef}
        accept=".md,.txt,.json"
        className="hidden"
        onChange={handleFileImport}
      />
      <div
        className="mx-auto mt-[7vh] flex h-[min(78vh,720px)] w-[min(760px,calc(100vw-48px))] flex-col overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg)] shadow-2xl fade-in"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex h-11 shrink-0 items-center gap-1 border-b border-[var(--border)] px-3">
          <IconButton icon={ArrowUpRight} label="Open full page" onClick={() => onAction("close")} />
          <button className="flex h-7 items-center gap-1.5 rounded-md px-2 text-[13px] text-[var(--secondary)] hover:bg-[var(--hover)] border-0 bg-transparent outline-none">
            Add to
            <PageIcon icon={page.icon} size={14} fallback="FileText" />
            <span className="max-w-[140px] truncate text-[var(--text)]">{page.title || "New page"}</span>
            <ChevronDown size={12} />
          </button>
          <div className="flex-1" />
          <button onClick={onShare} className="flex h-7 items-center gap-1 rounded-md px-2 text-[13px] text-[var(--secondary)] hover:bg-[var(--hover)] border-0 bg-transparent outline-none cursor-pointer"><Lock size={14} />Share</button>
          <IconButton icon={Link2} label="Copy link" onClick={onShare} />
          <IconButton icon={Star} label="Favorite" onClick={onFavorite} />
          <IconButton icon={MoreHorizontal} label="More" onClick={onMore} />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-16 py-10 scrollbar-thin">
          <input
            ref={titleRef}
            value={page.title}
            onChange={(e) => onPagePatch({ title: e.target.value })}
            onKeyDown={(e) => { if (e.key === "Enter") onAction("close"); }}
            className="w-full bg-transparent text-[40px] font-bold leading-tight text-[var(--text)] outline-none placeholder:text-[var(--muted)]"
            placeholder="New page"
          />
        </div>
        <div className="shrink-0 border-t border-[var(--border)] px-6 py-4">
          <div className="mb-3 text-xs text-[var(--muted)]">Get started with</div>
          <div className="flex flex-wrap items-center gap-2">
            {starters.map(({ id, icon: Icon, label }) => (
              <button
                key={id}
                onClick={() => {
                  if (id === "import") {
                    fileInputRef.current?.click();
                  } else {
                    onAction(id);
                  }
                }}
                className="flex items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1.5 text-sm text-[var(--text)] transition hover:border-[var(--border-strong)] hover:bg-[var(--hover)] cursor-pointer"
              >
                <Icon size={15} className="text-[var(--secondary)]" />
                {label}
              </button>
            ))}
            <button onClick={onMore} className="grid h-8 w-8 place-items-center rounded-full border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--secondary)] hover:bg-[var(--hover)] cursor-pointer">
              <MoreHorizontal size={15} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* --- Daily Brief ---
 * Deterministic command-center summary computed from live workspace
 * state (reviews via computeAnalytics, tasks, recent pages). No AI, no
 * fake data � every line is derived from what the user actually has. */

function DailyBrief({ pages, openTasks, dueReviews, onStartReview, onSelect }: {
  pages: Page[];
  openTasks: number;
  dueReviews: number;
  onStartReview?: () => void;
  onSelect: (pageId: string) => void;
}) {
  const hour = new Date().getHours();
  const greeting = hour < 5 ? "Working late" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  const brief = React.useMemo(() => {
    const a = computeAnalytics(pages);
    const lastEdited = [...pages]
      .filter((p) => !p.trashed)
      .sort((x, y) => new Date(y.updatedAt).getTime() - new Date(x.updatedAt).getTime())[0];
    const weakest = a.weakTopics[0];
    return { a, lastEdited, weakest };
  }, [pages]);

  const { a, lastEdited, weakest } = brief;

  return (
    <section className="rounded-xl border border-[var(--border)] bg-gradient-to-br from-[var(--panel)] to-[var(--surface)] p-5">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sparkles size={14} className="text-[var(--accent)]" />
          <h2 className="text-sm font-semibold text-[var(--text)]">Daily Brief</h2>
        </div>
        <span className="text-[10px] uppercase tracking-wider text-[var(--muted)]">{greeting}</span>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {dueReviews > 0 ? (
          <button onClick={() => onStartReview?.()} className="flex items-center gap-3 rounded-lg bg-[var(--danger)]/[0.07] px-3 py-2.5 text-left transition-colors hover:bg-[var(--danger)]/[0.12] cursor-pointer">
            <Brain size={15} className="shrink-0 text-[var(--danger)]" />
            <div className="min-w-0">
              <div className="truncate text-xs font-semibold text-[var(--text)]">{dueReviews} card{dueReviews === 1 ? "" : "s"} ready for review</div>
              <div className="truncate text-[10px] text-[var(--muted)]">{a.overdue > 0 ? `${a.overdue} overdue` : "Keep the streak alive"}{a.streakDays > 0 ? ` � ${a.streakDays}d streak` : ""}</div>
            </div>
          </button>
        ) : (
          <div className="flex items-center gap-3 rounded-lg bg-[var(--success)]/[0.07] px-3 py-2.5">
            <CheckCircle2 size={15} className="shrink-0 text-[var(--success)]" />
            <div className="min-w-0">
              <div className="truncate text-xs font-semibold text-[var(--text)]">Review queue clear</div>
              <div className="truncate text-[10px] text-[var(--muted)]">{a.totalCards} card{a.totalCards === 1 ? "" : "s"} on schedule</div>
            </div>
          </div>
        )}
        <div className="flex items-center gap-3 rounded-lg bg-[var(--surface)] px-3 py-2.5">
          <ListTodo size={15} className="shrink-0 text-[var(--accent)]" />
          <div className="min-w-0">
            <div className="truncate text-xs font-semibold text-[var(--text)]">{openTasks} open task{openTasks === 1 ? "" : "s"}</div>
            <div className="truncate text-[10px] text-[var(--muted)]">across your workspace</div>
          </div>
        </div>
        {weakest && (
          <button
            onClick={() => {
              const target = pages.find((p) => !p.trashed && ((Array.isArray(p.tags) && p.tags[0] === weakest.topic) || p.title === weakest.topic));
              if (target) onSelect(target.id);
            }}
            className="flex items-center gap-3 rounded-lg bg-[var(--warning)]/[0.07] px-3 py-2.5 text-left transition-colors hover:bg-[var(--warning)]/[0.12] cursor-pointer"
          >
            <TrendingDown size={15} className="shrink-0 text-[var(--warning)]" />
            <div className="min-w-0">
              <div className="truncate text-xs font-semibold text-[var(--text)]">{weakest.topic} needs attention</div>
              <div className="truncate text-[10px] text-[var(--muted)]">{weakest.struggling} struggling card{weakest.struggling === 1 ? "" : "s"}</div>
            </div>
          </button>
        )}
        {lastEdited && (
          <button onClick={() => onSelect(lastEdited.id)} className="flex items-center gap-3 rounded-lg bg-[var(--surface)] px-3 py-2.5 text-left transition-colors hover:bg-[var(--hover)] cursor-pointer">
            <FileText size={15} className="shrink-0 text-[var(--secondary)]" />
            <div className="min-w-0">
              <div className="truncate text-xs font-semibold text-[var(--text)] flex items-center gap-1.5"><PageIcon icon={lastEdited.icon} size={14} fallback="FileText" /> {lastEdited.title || "Untitled"}</div>
              <div className="truncate text-[10px] text-[var(--muted)]">continue where you left off - {timeAgo(lastEdited.updatedAt)}</div>
            </div>
          </button>
        )}
      </div>
    </section>
  );
}

/* --- Workspace Health (curator UI) ---
 * Renders the deterministic findings from src/utils/curator.ts. Collapsed
 * by default when clean; every finding navigates to its page. */

const HEALTH_ICONS: Record<string, typeof AlertTriangle> = {
  duplicate: Copy,
  orphan: Unlink,
  stale: Clock3,
  empty: FileText,
};

function WorkspaceHealthPanel({ pages, onSelect }: { pages: Page[]; onSelect: (pageId: string) => void }) {
  const issues = React.useMemo(() => curateWorkspace(pages), [pages]);

  if (issues.length === 0) {
    return (
      <div className="mt-2 flex items-center gap-2 rounded-lg bg-[var(--success)]/[0.07] px-3 py-2.5">
        <CheckCircle2 size={14} className="text-[var(--success)] shrink-0" />
        <span className="text-xs font-medium text-[var(--text)]">Everything looks healthy</span>
      </div>
    );
  }

  return (
    <div className="mt-2 space-y-1.5 max-h-[260px] overflow-y-auto scrollbar-thin">
      {issues.slice(0, 8).map((issue, i) => {
        const Icon = HEALTH_ICONS[issue.kind] ?? AlertTriangle;
        return (
          <button
            key={i}
            onClick={() => issue.pageIds[0] && onSelect(issue.pageIds[0])}
            className="flex w-full items-start gap-2 rounded-lg bg-[var(--surface)] px-2.5 py-2 text-left hover:bg-[var(--hover)] transition-colors"
          >
            <Icon size={12} className={`mt-0.5 shrink-0 ${issue.kind === "stale" ? "text-[var(--warning)]" : "text-[var(--accent)]"}`} />
            <span className="min-w-0">
              <span className="block truncate text-xs font-medium text-[var(--text)]">{issue.label}</span>
              <span className="block text-[10px] text-[var(--muted)] truncate">{issue.detail}</span>
            </span>
          </button>
        );
      })}
      {issues.length > 8 && (
        <p className="text-center text-[10px] text-[var(--muted)]">+{issues.length - 8} more findings</p>
      )}
    </div>
  );
}

// ── Calendar Route ──────────────────────────────────────────────────
interface CalendarRouteProps {
  pages: Page[];
  onSelect: (pageId: string) => void;
  onNew: (template: string) => void;
  onToast?: (message: string) => void;
  activeWorkspaceId?: string | null;
}

function CalendarRoute({ pages, onSelect, onNew, onToast, activeWorkspaceId = null }: CalendarRouteProps) {
  const { user } = useUser();
  const { isSynced } = useCalendarSync();
  const { enabled: autoPagesEnabled } = useAutoPagesInCalendarSetting();
  const [calendarView, setCalendarView] = useState<"month" | "agenda" | "timeline" | "timelines">("month");
  const reducedMotion = usePrefersReducedMotion();

  const calendarStorageKey = calendarKeyFor(activeWorkspaceId);
  const [storedEvents, setStoredEvents] = useState<Event[]>(() => loadCalendarEvents(calendarStorageKey));
  const [meetings, setMeetings] = useState<MeetingRecord[]>(() => loadMeetings(activeWorkspaceId));
  const [reminders, setReminders] = useState<InboxReminder[]>(() => loadReminders() as InboxReminder[]);
  const [gcalConnected, setGcalConnected] = useState<boolean>(
    () => ecosystemManager.getGatewayConnection("google-calendar")?.status === "connected"
  );
  const [gcalSyncing, setGcalSyncing] = useState(false);
  const [gcalStatus, setGcalStatus] = useState<GoogleCalendarSyncStatus>(() => loadGoogleCalendarSyncStatus());
  const [selectedGcalIds, setSelectedGcalIds] = useState<string[] | null>(() => getSelectedGoogleCalendarIds());
  const [showGcalPicker, setShowGcalPicker] = useState(false);
  const [gcalConflict, setGcalConflict] = useState<{
    localEvent: Event;
    remoteEvent: Event;
    updates: Partial<Event>;
  } | null>(null);
  const [gcalRecurringDeleteTarget, setGcalRecurringDeleteTarget] = useState<Event | null>(null);
  const [showNewGcalModal, setShowNewGcalModal] = useState(false);
  const [newGcalTitle, setNewGcalTitle] = useState("");
  const [newGcalCalId, setNewGcalCalId] = useState("primary");
  const [newGcalStart, setNewGcalStart] = useState(() => {
    const d = new Date();
    d.setHours(d.getHours() + 1, 0, 0, 0);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  });
  const [newGcalEnd, setNewGcalEnd] = useState(() => {
    const d = new Date();
    d.setHours(d.getHours() + 2, 0, 0, 0);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  });
  const [newGcalLocation, setNewGcalLocation] = useState("");
  const [newGcalDesc, setNewGcalDesc] = useState("");
  const [newGcalAttendees, setNewGcalAttendees] = useState("");
  const [newGcalRecurrence, setNewGcalRecurrence] = useState("");
  const [newGcalMeet, setNewGcalMeet] = useState(true);
  const [newGcalReminder, setNewGcalReminder] = useState(15);
  const [newGcalBusy, setNewGcalBusy] = useState(false);

  // Phase 3: Search, per-calendar visibility toggle, Find a Time (free/busy)
  const [calSearchQuery, setCalSearchQuery] = useState("");
  const [hiddenGcalIds, setHiddenGcalIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem("noska_gcal_hidden_calendars_v1");
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const toggleCalendarVisibility = React.useCallback((calId: string) => {
    setHiddenGcalIds((prev) => {
      const next = prev.includes(calId) ? prev.filter((id) => id !== calId) : [...prev, calId];
      try {
        localStorage.setItem("noska_gcal_hidden_calendars_v1", JSON.stringify(next));
      } catch { /* ignore */ }
      return next;
    });
  }, []);
  const [showFindTimeModal, setShowFindTimeModal] = useState(false);
  const [findTimeDuration, setFindTimeDuration] = useState(30);
  const [findTimeAttendees, setFindTimeAttendees] = useState("");
  const [suggestedSlots, setSuggestedSlots] = useState<SuggestedTimeSlot[]>([]);
  const [findTimeLoading, setFindTimeLoading] = useState(false);

  const handleSyncGoogleCalendar = React.useCallback(
    async (overrideCalIds?: string[]) => {
      setGcalSyncing(true);
      try {
        const res = await syncGoogleCalendarEvents({
          workspaceId: activeWorkspaceId,
          calendarIds: overrideCalIds ?? selectedGcalIds ?? undefined,
        });
        const rows = await fetchCalendarEventsFromDb(activeWorkspaceId);
        setStoredEvents(rows);
        onToast?.(
          res.syncedCount > 0
            ? `Synced ${res.syncedCount} Google Calendar event${res.syncedCount === 1 ? "" : "s"}`
            : "Google Calendar is up to date"
        );
      } catch (err: any) {
        onToast?.(err?.message || "Google Calendar sync failed");
      } finally {
        setGcalSyncing(false);
      }
    },
    [activeWorkspaceId, onToast, selectedGcalIds]
  );

  useEffect(() => {
    const updateConn = () => {
      const conn = ecosystemManager.getGatewayConnection("google-calendar");
      const connected = conn?.status === "connected";
      setGcalConnected(connected);
      if (connected && isGoogleCalendarSyncStale()) {
        void handleSyncGoogleCalendar();
      }
    };
    updateConn();
    void ecosystemManager.refreshConnections().then(updateConn);
    const unsubEco = ecosystemManager.subscribe(updateConn);
    const unsubSync = subscribeGoogleCalendarSync(() => {
      setGcalStatus(loadGoogleCalendarSyncStatus());
      setSelectedGcalIds(getSelectedGoogleCalendarIds());
    });
    return () => {
      unsubEco();
      unsubSync();
    };
  }, [handleSyncGoogleCalendar]);

  useEffect(() => {
    let cancelled = false;
    setStoredEvents(loadCalendarEvents(calendarStorageKey));
    void fetchCalendarEventsFromDb(activeWorkspaceId).then((rows) => {
      if (!cancelled) setStoredEvents(rows);
    });
    const unsubLocal = subscribeCalendarEvents(() => {
      if (!cancelled) setStoredEvents(loadCalendarEvents(calendarStorageKey));
    });
    const unsubRealtime = subscribeCalendarRealtime(activeWorkspaceId, () => {
      void fetchCalendarEventsFromDb(activeWorkspaceId).then((rows) => {
        if (!cancelled) setStoredEvents(rows);
      });
    });
    return () => {
      cancelled = true;
      unsubLocal();
      unsubRealtime();
    };
  }, [calendarStorageKey, activeWorkspaceId]);

  useEffect(() => {
    let cancelled = false;
    setMeetings(loadMeetings(activeWorkspaceId));
    void fetchMeetingsFromDb(activeWorkspaceId).then((rows) => {
      if (!cancelled) setMeetings(rows);
    });
    const unsub = subscribeMeetings(() => {
      if (!cancelled) setMeetings(loadMeetings(activeWorkspaceId));
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, [activeWorkspaceId]);

  useEffect(() => {
    let cancelled = false;
    setReminders(loadReminders() as InboxReminder[]);
    void fetchRemindersFromDb().then((rows) => {
      if (!cancelled) setReminders(rows as InboxReminder[]);
    });
    const unsub = subscribeReminders(() => {
      if (!cancelled) setReminders(loadReminders() as InboxReminder[]);
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, []);

  const buildDerivedCalendarEvents = React.useCallback((sourcePages: Page[], baseStoredEvents: Event[]): Event[] => {
    const extractedEvents: Event[] = [];

    // Derive ONLY real dated todo blocks and spaced-repetition reviews (never page updatedAt timestamps)
    const seenIds = new Set(baseStoredEvents.map((e) => e.id));
    const seenKeys = new Set<string>();
    for (const e of baseStoredEvents) {
      if (typeof e.title !== "string" || !e.title.trim()) continue;
      const dt = new Date(e.startTime);
      if (Number.isNaN(dt.getTime())) continue;
      seenKeys.add(`${e.pageId || ""}|${e.title.toLowerCase()}|${dt.toISOString().slice(0, 16)}`);
    }

    sourcePages.filter(p => !p.trashed).forEach(p => {
      (p.blocks || []).forEach(b => {
        if (b.type === "todo" && b.text && (b as any).due) {
          const dueTime = new Date((b as any).due);
          if (!isNaN(dueTime.getTime())) {
            const id = `task-${p.id}-${b.id}`;
            const dedupKey = `${p.id}|${b.text.toLowerCase()}|${dueTime.toISOString().slice(0, 16)}`;
            if (!seenIds.has(id) && !seenKeys.has(dedupKey)) {
              const isDone = !!b.checked;
              extractedEvents.push({
                id,
                title: b.text,
                description: `From page: ${p.title || "Document"}`,
                startTime: dueTime,
                endTime: new Date(dueTime.getTime() + 1800000),
                color: isDone ? "green" : (b as any).priority === "urgent" ? "rose" : "purple",
                category: "Tasks",
                status: isDone ? "done" : "todo",
                reminder: (b as any).priority === "urgent",
                pageId: p.id,
              });
              seenIds.add(id);
              seenKeys.add(dedupKey);
            }
          }
        }

        const review = (b as any).review;
        if (review && review.nextReview) {
          const revDate = new Date(review.nextReview);
          if (!isNaN(revDate.getTime())) {
            const id = `rev-${p.id}-${b.id}`;
            if (!seenIds.has(id)) {
              extractedEvents.push({
                id,
                title: `Review: ${b.text?.slice(0, 30) || p.title || "Flashcard"}`,
                description: `Spaced repetition review session`,
                startTime: revDate,
                endTime: new Date(revDate.getTime() + 1800000),
                color: "amber",
                category: "Review",
                status: "confirmed",
                pageId: p.id,
              });
              seenIds.add(id);
            }
          }
        }
      });
    });

    return [...baseStoredEvents, ...extractedEvents];
  }, []);

  const calendarEvents: Event[] = React.useMemo(() => {
    const base = buildDerivedCalendarEvents(pages, storedEvents);
    const hiddenSet = new Set(hiddenGcalIds);
    const q = calSearchQuery.trim().toLowerCase();
    return base.filter((ev) => {
      const anyEv = ev as any;
      if (anyEv.source === "google" && anyEv.sourceCalendarId && hiddenSet.has(String(anyEv.sourceCalendarId))) {
        return false;
      }
      if (!q) return true;
      const titleMatch = ev.title?.toLowerCase().includes(q);
      const descMatch = ev.description?.toLowerCase().includes(q);
      const locMatch = typeof anyEv.location === "string" && anyEv.location.toLowerCase().includes(q);
      const attMatch = Array.isArray(ev.attendees) && ev.attendees.some((a) => String(a).toLowerCase().includes(q));
      return Boolean(titleMatch || descMatch || locMatch || attMatch);
    });
  }, [buildDerivedCalendarEvents, calSearchQuery, hiddenGcalIds, pages, storedEvents]);

  const expandedCalendarEvents = React.useMemo(() => {
    const now = new Date();
    const rangeStart = new Date(now.getFullYear(), now.getMonth() - 2, 1);
    const rangeEnd = new Date(now.getFullYear(), now.getMonth() + 6, 0);
    return expandRecurringEvents(calendarEvents, rangeStart, rangeEnd);
  }, [calendarEvents]);

  // Surface upcoming Google Meet link (within next 24h)
  const nextGoogleMeetEvent = React.useMemo(() => {
    const now = Date.now();
    const horizon = now + 24 * 3600_000;
    return calendarEvents
      .filter((ev) => {
        const anyEv = ev as any;
        if (!anyEv.meetingUrl) return false;
        const ms = new Date(ev.startTime).getTime();
        return Number.isFinite(ms) && ms >= now - 15 * 60_000 && ms <= horizon;
      })
      .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime())[0];
  }, [calendarEvents]);

  // Surface reminders/notifications for upcoming events (Noska + Google) via existing sendAppNotification
  useEffect(() => {
    const now = Date.now();
    for (const ev of expandedCalendarEvents) {
      if (ev.reminder === false) continue;
      const startMs = new Date(ev.startTime).getTime();
      const remMs = (ev.reminderMinutes ?? 15) * 60_000;
      if (Number.isFinite(startMs) && startMs > now && startMs - now <= remMs) {
        const key = `noska_event_notified_${ev.id}`;
        try {
          if (sessionStorage.getItem(key)) continue;
          sessionStorage.setItem(key, "1");
        } catch { /* ignore */ }
        void sendAppNotification(
          `Upcoming: ${ev.title}`,
          `Starts at ${new Date(ev.startTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
        );
      }
    }
  }, [expandedCalendarEvents]);

  const handleCreateUnifiedEvent = React.useCallback(
    async (e: Omit<Event, "id"> & { id?: string }) => {
      if (gcalConnected && ((e as any).source === "google" || e.category === "Google Calendar")) {
        try {
          await createGoogleCalendarEvent({
            summary: e.title,
            startTime: new Date(e.startTime),
            endTime: new Date(e.endTime),
            calendarId: (e as any).sourceCalendarId || "primary",
            description: e.description,
            location: (e as any).location,
            attendeeEmails: Array.isArray(e.attendees) ? e.attendees : undefined,
            recurrenceRule: (e as any).recurrenceRule,
            reminderMinutes: e.reminder ? (e.reminderMinutes ?? 15) : undefined,
            workspaceId: activeWorkspaceId,
          });
          onToast?.(`Created "${e.title}" in Google Calendar`);
        } catch (err: any) {
          onToast?.(err?.message || "Failed to create event in Google Calendar");
        }
        return;
      }
      saveCalendarEvent(e, calendarStorageKey, activeWorkspaceId);
      onToast?.(`Scheduled "${e.title}"`);
    },
    [activeWorkspaceId, calendarStorageKey, gcalConnected, onToast]
  );

  const handleUpdateUnifiedEvent = React.useCallback(
    async (id: string, updated: Partial<Event>): Promise<boolean> => {
      const existing = storedEvents.find((ev) => ev.id === id);
      if (existing && (existing as any).source === "google") {
        try {
          await updateGoogleCalendarEvent({
            existingEvent: existing,
            updates: updated,
            workspaceId: activeWorkspaceId,
          });
          onToast?.("Updated in Google Calendar");
          return true;
        } catch (err: any) {
          if (err instanceof GoogleCalendarConflictError) {
            setGcalConflict({
              localEvent: err.localEvent,
              remoteEvent: err.remoteEvent,
              updates: updated,
            });
            return false;
          }
          onToast?.(err?.message || "Failed to update Google Calendar event");
          return false;
        }
      }
      const ok = await updateCalendarEvent(id, updated, calendarStorageKey, activeWorkspaceId);
      onToast?.("Event updated");
      return ok;
    },
    [activeWorkspaceId, calendarStorageKey, onToast, storedEvents]
  );

  const handleDeleteUnifiedEvent = React.useCallback(
    async (id: string) => {
      const existing = storedEvents.find((ev) => ev.id === id);
      if (existing && (existing as any).source === "google") {
        const anyEv = existing as any;
        if (anyEv.recurrenceRule || anyEv.recurring) {
          setGcalRecurringDeleteTarget(existing);
          return;
        }
        try {
          await deleteGoogleCalendarEvent({
            existingEvent: existing,
            scope: "single",
            workspaceId: activeWorkspaceId,
          });
          onToast?.("Deleted from Google Calendar");
        } catch (err: any) {
          onToast?.(err?.message || "Failed to delete Google Calendar event");
        }
        return;
      }
      deleteCalendarEvent(id, calendarStorageKey);
      onToast?.("Event removed");
    },
    [activeWorkspaceId, calendarStorageKey, onToast, storedEvents]
  );

  // Real Workspace Tracks derived dynamically ONLY from pages added to Calendar
  const workspaceTracks = React.useMemo(() => {
    const active = pages.filter(p => !p.trashed && (p.inCalendar === true || isSynced(p.id)));
    const colors = ["purple", "cyan", "green", "rose", "blue", "amber"];
    return active.map((p, idx) => {
      const todos = (p.blocks || []).filter(b => b.type === "todo");
      const doneTodos = todos.filter(b => b.checked);
      const totalBlocks = (p.blocks || []).length;
      const progress = todos.length > 0 
        ? Math.round((doneTodos.length / todos.length) * 100)
        : totalBlocks > 0 
          ? Math.min(100, Math.round((totalBlocks / 10) * 100))
          : 0;

      return {
        id: p.id,
        title: p.title || "Untitled Document",
        category: (p as any).category || (todos.length > 0 ? "Tasks & Notes" : "Document"),
        subtitle: todos.length > 0 
          ? `${doneTodos.length}/${todos.length} tasks` 
          : `${totalBlocks} blocks · Updated`,
        progress,
        color: colors[idx % colors.length]
      };
    });
  }, [pages, isSynced]);

  // Real user profile stats
  const workspaceStats = React.useMemo(() => {
    const activePages = pages.filter(p => !p.trashed);
    const totalTodos = activePages.reduce((acc, p) => acc + (p.blocks || []).filter(b => b.type === "todo").length, 0);
    const doneTodos = activePages.reduce((acc, p) => acc + (p.blocks || []).filter(b => b.type === "todo" && b.checked).length, 0);
    const completionRate = totalTodos > 0 ? Math.round((doneTodos / totalTodos) * 100) : (activePages.length > 0 ? 100 : 0);

    const fullName = user?.fullName || (user?.firstName ? `${user.firstName} ${user.lastName || ""}`.trim() : null) || "Workspace Admin";
    const email = user?.primaryEmailAddress?.emailAddress || user?.emailAddresses?.[0]?.emailAddress || "active.workspace@noska.app";
    const joinDate = user?.createdAt 
      ? new Date(user.createdAt).toLocaleDateString([], { month: "2-digit", day: "2-digit", year: "numeric" }) 
      : new Date().toLocaleDateString([], { month: "2-digit", day: "2-digit", year: "numeric" });
    const initials = fullName.split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase();

    return {
      userName: fullName,
      userEmail: email,
      signUpDate: joinDate,
      userInitials: initials,
      avatarUrl: user?.imageUrl,
      completionRate,
      completedTasks: doneTodos,
      totalPages: activePages.length,
      activeReviews: activePages.reduce((acc, p) => acc + (p.blocks || []).filter((b: any) => b.review?.nextReview).length, 0)
    };
  }, [user, pages]);

  // Real Workspace Milestones
  const workspaceMilestones = React.useMemo(() => {
    const activePages = pages.filter(p => !p.trashed);
    const totalBlocks = activePages.reduce((acc, p) => acc + (p.blocks || []).length, 0);
    const totalTodos = activePages.reduce((acc, p) => acc + (p.blocks || []).filter(b => b.type === "todo").length, 0);
    const doneTodos = activePages.reduce((acc, p) => acc + (p.blocks || []).filter(b => b.type === "todo" && b.checked).length, 0);
    const flashcards = activePages.reduce((acc, p) => acc + (p.blocks || []).filter((b: any) => b.review?.nextReview).length, 0);

    return [
      {
        title: "Workspace Knowledge Base",
        description: `${activePages.length} active documents · ${totalBlocks} blocks`,
        badge: "Active",
        type: "knowledge"
      },
      {
        title: "Action Items & Execution",
        description: `${doneTodos}/${totalTodos} tasks completed`,
        badge: `${totalTodos > 0 ? Math.round((doneTodos / totalTodos) * 100) : 100}% Done`,
        type: "tasks"
      },
      {
        title: "Spaced Repetition Mastery",
        description: `${flashcards} review cycles scheduled`,
        badge: "Review",
        type: "review"
      }
    ];
  }, [pages]);

  return (
    <RouteShell
      title="Calendar"
      actions={
        (calendarView === "month" || calendarView === "agenda") ? (
          <div className="flex flex-wrap items-center gap-2">
          <div className="flex h-8 items-center gap-1.5 rounded-[10px] border border-[var(--border)] bg-[var(--surface-1)] px-3 text-xs">
            <Search size={12.5} className="text-[var(--muted)] shrink-0" />
            <input
              type="text"
              value={calSearchQuery}
              onChange={(e) => setCalSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && gcalConnected && calSearchQuery.trim()) {
                  void searchGoogleCalendarEvents({ query: calSearchQuery }).then((hits) => {
                    if (hits.length > 0) {
                      onToast?.(`Found ${hits.length} matching Google Calendar event${hits.length === 1 ? "" : "s"}`);
                    }
                  }).catch(() => {});
                }
              }}
              placeholder="Search title, attendee..."
              className="w-36 sm:w-44 bg-transparent text-[12px] text-[var(--text)] outline-none placeholder:text-[var(--muted)]"
            />
            {calSearchQuery && (
              <button type="button" onClick={() => setCalSearchQuery("")} className="text-[var(--muted)] hover:text-[var(--text)] cursor-pointer">
                <X size={11} />
              </button>
            )}
          </div>
          {gcalConnected && (
            <div className="relative flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setSuggestedSlots([]);
                  setShowFindTimeModal(true);
                }}
                title="Find a Time"
                aria-label="Find a Time"
                className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] border border-[var(--border)] bg-[var(--surface-1)] text-[var(--text)] hover:bg-[var(--hover)] transition-colors cursor-pointer"
              >
                <TimeFinderIcon size={14} />
              </button>
              <button
                type="button"
                disabled={gcalSyncing}
                onClick={() => void handleSyncGoogleCalendar()}
                className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] border border-[var(--border)] bg-[var(--surface-1)] text-[var(--text)] hover:bg-[var(--hover)] disabled:opacity-50 transition-colors cursor-pointer"
                title={gcalStatus.lastSyncedAt ? `Sync Google · Last synced ${new Date(gcalStatus.lastSyncedAt).toLocaleTimeString()}` : "Sync Google Calendar"}
                aria-label={gcalSyncing ? "Syncing Google Calendar" : "Sync Google Calendar"}
              >
                <RefreshCw size={13.5} className={gcalSyncing ? "animate-spin" : ""} />
              </button>
              {gcalStatus.calendars.length > 1 && (
                <button
                  type="button"
                  onClick={() => setShowGcalPicker((v) => !v)}
                  className="inline-flex h-8 items-center gap-1 rounded-[10px] border border-[var(--border)] bg-[var(--surface-1)] px-3 text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--hover)] transition-colors cursor-pointer"
                >
                  <span>Calendars ({selectedGcalIds ? selectedGcalIds.length : gcalStatus.calendars.length})</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowNewGcalModal(true)}
                className="inline-flex h-8 items-center gap-1.5 rounded-[10px] bg-[var(--text)] text-[var(--surface)] px-3.5 text-[12px] font-medium hover:opacity-90 transition-opacity cursor-pointer"
              >
                <Plus size={13} />
                <span>New Google Event</span>
              </button>
              {showGcalPicker && gcalStatus.calendars.length > 0 && (
                <div className="absolute right-0 top-10 z-30 w-64 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-xl space-y-2">
                  <div className="text-[11px] font-semibold text-[var(--text)]">Synced Google Calendars</div>
                  <div className="max-h-48 overflow-y-auto space-y-1">
                    {gcalStatus.calendars.map((cal) => {
                      const activeList = selectedGcalIds ?? gcalStatus.calendars.map((c) => c.id);
                      const checked = activeList.includes(cal.id);
                      return (
                        <label key={cal.id} className="flex items-center gap-2 text-xs text-[var(--text)] cursor-pointer py-1">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              const next = e.target.checked
                                ? [...activeList, cal.id]
                                : activeList.filter((id) => id !== cal.id);
                              setSelectedGoogleCalendarIds(next);
                              setSelectedGcalIds(next);
                              void handleSyncGoogleCalendar(next);
                            }}
                          />
                          <span className="truncate">{cal.summary}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
        ) : (calendarView === "timelines" || calendarView === "timeline") ? (
          <div id="calendar-route-actions" className="flex flex-wrap items-center justify-end gap-1.5" />
        ) : null
      }
    >
      {/* Underlined Wispr-style view tabs + connected calendar pills */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)]">
        <div className="flex items-center gap-6">
          {(
            [
              { id: "month" as const, label: "Month" },
              { id: "agenda" as const, label: "Agenda" },
              { id: "timeline" as const, label: "Schedule & Events" },
              { id: "timelines" as const, label: "Timelines" },
            ] as const
          ).map((tab) => {
            const active = calendarView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCalendarView(tab.id)}
                className={`relative pb-2.5 text-[13px] transition-colors cursor-pointer ${
                  active
                    ? "font-medium text-[var(--text)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text)]"
                }`}
              >
                <span>{tab.label}</span>
                {active && (
                  <span className="absolute bottom-0 left-0 right-0 h-[2px] rounded-full bg-[var(--text)]" />
                )}
              </button>
            );
          })}
        </div>

        {(calendarView === "month" || calendarView === "agenda") && gcalConnected && (gcalStatus.calendars.length > 0 || nextGoogleMeetEvent) && (
          <div className="flex flex-wrap items-center gap-1.5 pb-2">
            {(() => {
              let chipMode: CalendarFilterChipVariant | "none" = "icon-only";
              try {
                const param = new URLSearchParams(window.location.search).get("chipVariant");
                if (param === "short-name" || param === "action-label" || param === "icon-only" || param === "none") {
                  chipMode = param;
                }
              } catch { /* ignore */ }
              if (chipMode === "none") return null;
              return gcalStatus.calendars.map((cal) => (
                <CalendarFilterChip
                  key={cal.id}
                  calendar={cal}
                  visible={!hiddenGcalIds.includes(cal.id)}
                  variant={chipMode}
                  onToggle={() => toggleCalendarVisibility(cal.id)}
                />
              ));
            })()}
            {nextGoogleMeetEvent && (
              <a
                href={(nextGoogleMeetEvent as any).meetingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-[10px] border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 transition"
              >
                <span>Join Meet: {nextGoogleMeetEvent.title}</span>
                <ArrowUpRight size={12} />
              </a>
            )}
          </div>
        )}
      </div>
      {(calendarView === "month" || calendarView === "agenda") && gcalStatus.lastError && gcalConnected && (
        <div className="mb-3 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-3.5 py-2 text-xs text-[var(--text-secondary)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="size-1.5 rounded-full bg-rose-500 shrink-0" />
            <span className="truncate">Google Calendar sync issue: {gcalStatus.lastError}</span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {gcalStatus.lastDiagnostics && (
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(gcalStatus.lastDiagnostics || "").then(() => {
                    onToast?.("Diagnostics copied");
                  }).catch(() => {});
                }}
                className="underline opacity-80 hover:opacity-100 cursor-pointer"
              >
                Copy diagnostics
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                gcalStatus.needsReconnect
                  ? void ecosystemManager.connectEcosystem("google-workspace", "oauth", { gatewaySlug: "google-calendar" })
                  : void handleSyncGoogleCalendar()
              }
              className="underline font-semibold cursor-pointer"
            >
              {gcalStatus.needsReconnect ? "Reconnect Google Calendar" : "Retry"}
            </button>
          </div>
        </div>
      )}
      {(calendarView === "month" || calendarView === "agenda") && !gcalStatus.lastError && gcalStatus.skipNote && gcalConnected && (
        <div className="mb-3 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-3.5 py-2 text-xs text-[var(--text-secondary)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="size-1.5 rounded-full bg-amber-500 shrink-0" />
            <span className="truncate">{gcalStatus.skipNote}</span>
          </div>
          {gcalStatus.lastDiagnostics && (
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(gcalStatus.lastDiagnostics || "").then(() => {
                  onToast?.("Diagnostics copied");
                }).catch(() => {});
              }}
              className="underline opacity-80 hover:opacity-100 cursor-pointer shrink-0"
            >
              Copy diagnostics
            </button>
          )}
        </div>
      )}
      <AnimatePresence mode="wait" initial={false}>
        {calendarView === "month" ? (
          <motion.div
            key="calendar-month"
            initial={reducedMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? undefined : { opacity: 0, y: -6 }}
            transition={{ duration: reducedMotion ? 0 : 0.22, ease: [0.16, 1, 0.3, 1] }}
          >
            <React.Suspense fallback={<CalendarViewSkeleton />}>
              <MonthCalendar
                pages={pages}
                events={expandedCalendarEvents}
                meetings={meetings}
                reminders={reminders}
                onSelect={onSelect}
                onCreateEvent={(e) => void handleCreateUnifiedEvent(e)}
                onUpdateEvent={(id, updated) => void handleUpdateUnifiedEvent(id, updated)}
                onDeleteEvent={(id) => void handleDeleteUnifiedEvent(id)}
                onAddReminder={(rem) => {
                  addReminder(rem);
                  onToast?.(`Reminder set: "${rem.text}"`);
                }}
              />
            </React.Suspense>
          </motion.div>
        ) : calendarView === "agenda" ? (
          <motion.div
            key="calendar-agenda"
            initial={reducedMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? undefined : { opacity: 0, y: -6 }}
            transition={{ duration: reducedMotion ? 0 : 0.22, ease: [0.16, 1, 0.3, 1] }}
          >
            <React.Suspense fallback={<CalendarViewSkeleton />}>
              <EditorialCalendarAgenda
                events={expandedCalendarEvents}
                meetings={meetings}
                reminders={reminders}
                pages={pages}
                onSelectPage={onSelect}
                onCreateEvent={(e) => void handleCreateUnifiedEvent(e)}
                onUpdateEvent={(id, updated) => void handleUpdateUnifiedEvent(id, updated)}
                onDeleteEvent={(id) => void handleDeleteUnifiedEvent(id)}
                onToast={onToast}
              />
            </React.Suspense>
          </motion.div>
        ) : calendarView === "timelines" ? (
          <motion.div
            key="calendar-timelines"
            initial={reducedMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? undefined : { opacity: 0, y: -6 }}
            transition={{ duration: reducedMotion ? 0 : 0.22, ease: [0.16, 1, 0.3, 1] }}
          >
            <React.Suspense fallback={<CalendarViewSkeleton />}>
              <TimelineWorkspace onToast={onToast} />
            </React.Suspense>
          </motion.div>
        ) : (
          <motion.div
            key="calendar-timeline"
            initial={reducedMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? undefined : { opacity: 0, y: -6 }}
            transition={{ duration: reducedMotion ? 0 : 0.22, ease: [0.16, 1, 0.3, 1] }}
          >
            <React.Suspense fallback={<CalendarViewSkeleton />}>
              <EventManager
                events={expandedCalendarEvents}
                defaultView="week"
                workspaceTracks={workspaceTracks}
                workspaceStats={workspaceStats}
                workspaceMilestones={workspaceMilestones}
                onSelectTrack={(trackId) => onSelect(trackId)}
                onSyncEvents={async () => {
                  if (gcalConnected) {
                    await handleSyncGoogleCalendar();
                  }
                  const freshStored = await fetchCalendarEventsFromDb(activeWorkspaceId);
                  return buildDerivedCalendarEvents(pages, freshStored);
                }}
                onEventCreate={(e) => void handleCreateUnifiedEvent(e)}
                onEventUpdate={(id, updated) => handleUpdateUnifiedEvent(id, updated)}
                onEventDelete={(id) => void handleDeleteUnifiedEvent(id)}
              />
            </React.Suspense>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Google Calendar Phase 2 Modals: Create / Conflict / Recurring Delete */}
      {showNewGcalModal && (
        <div className="fixed inset-0 z-[10050] flex items-center justify-center bg-black/55 backdrop-blur-sm p-4" onClick={() => setShowNewGcalModal(false)}>
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newGcalTitle.trim()) return;
              setNewGcalBusy(true);
              try {
                const attendeeEmails = newGcalAttendees
                  .split(/[,\s]+/)
                  .map((s) => s.trim())
                  .filter((s) => s.includes("@"));
                await createGoogleCalendarEvent({
                  summary: newGcalTitle.trim(),
                  startTime: new Date(newGcalStart),
                  endTime: new Date(newGcalEnd),
                  calendarId: newGcalCalId || "primary",
                  location: newGcalLocation.trim() || undefined,
                  description: newGcalDesc.trim() || undefined,
                  attendeeEmails,
                  recurrenceRule: newGcalRecurrence || undefined,
                  addGoogleMeetUrl: newGcalMeet,
                  reminderMinutes: newGcalReminder,
                  workspaceId: activeWorkspaceId,
                });
                onToast?.(`Created "${newGcalTitle.trim()}" in Google Calendar`);
                setNewGcalTitle("");
                setNewGcalLocation("");
                setNewGcalDesc("");
                setNewGcalAttendees("");
                setShowNewGcalModal(false);
              } catch (err: any) {
                onToast?.(err?.message || "Failed to create Google Calendar event");
              } finally {
                setNewGcalBusy(false);
              }
            }}
            className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[var(--text)]">New Google Calendar Event</h3>
              <button type="button" onClick={() => setShowNewGcalModal(false)} className="text-[var(--muted)] hover:text-[var(--text)] cursor-pointer">
                <X size={15} />
              </button>
            </div>
            <input
              type="text"
              required
              value={newGcalTitle}
              onChange={(e) => setNewGcalTitle(e.target.value)}
              placeholder="Event title"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 py-2 text-xs text-[var(--text)] outline-none"
            />
            {gcalStatus.calendars.length > 0 && (
              <select
                value={newGcalCalId}
                onChange={(e) => setNewGcalCalId(e.target.value)}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 py-2 text-xs text-[var(--text)] outline-none"
              >
                {gcalStatus.calendars.map((c) => (
                  <option key={c.id} value={c.id}>{c.summary}</option>
                ))}
              </select>
            )}
            <div className="grid grid-cols-2 gap-2">
              <input type="datetime-local" value={newGcalStart} onChange={(e) => setNewGcalStart(e.target.value)} className="rounded-xl border border-[var(--border)] bg-[var(--panel)] px-2.5 py-1.5 text-xs text-[var(--text)]" />
              <input type="datetime-local" value={newGcalEnd} onChange={(e) => setNewGcalEnd(e.target.value)} className="rounded-xl border border-[var(--border)] bg-[var(--panel)] px-2.5 py-1.5 text-xs text-[var(--text)]" />
            </div>
            <input
              type="text"
              value={newGcalLocation}
              onChange={(e) => setNewGcalLocation(e.target.value)}
              placeholder="Location (optional)"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 py-2 text-xs text-[var(--text)] outline-none"
            />
            <input
              type="text"
              value={newGcalAttendees}
              onChange={(e) => setNewGcalAttendees(e.target.value)}
              placeholder="Attendees (comma-separated emails)"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 py-2 text-xs text-[var(--text)] outline-none"
            />
            <div className="grid grid-cols-2 gap-2">
              <select value={newGcalRecurrence} onChange={(e) => setNewGcalRecurrence(e.target.value)} className="rounded-xl border border-[var(--border)] bg-[var(--panel)] px-2.5 py-1.5 text-xs text-[var(--text)]">
                <option value="">Does not repeat</option>
                <option value="RRULE:FREQ=DAILY">Daily</option>
                <option value="RRULE:FREQ=WEEKLY">Weekly</option>
                <option value="RRULE:FREQ=MONTHLY">Monthly</option>
              </select>
              <select value={newGcalReminder} onChange={(e) => setNewGcalReminder(Number(e.target.value))} className="rounded-xl border border-[var(--border)] bg-[var(--panel)] px-2.5 py-1.5 text-xs text-[var(--text)]">
                <option value={10}>10m before</option>
                <option value={15}>15m before</option>
                <option value={30}>30m before</option>
                <option value={60}>1h before</option>
              </select>
            </div>
            <textarea
              rows={2}
              value={newGcalDesc}
              onChange={(e) => setNewGcalDesc(e.target.value)}
              placeholder="Description (optional)"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 py-2 text-xs text-[var(--text)] outline-none"
            />
            <label className="flex items-center gap-2 text-xs text-[var(--text)] cursor-pointer">
              <input type="checkbox" checked={newGcalMeet} onChange={(e) => setNewGcalMeet(e.target.checked)} />
              <span>Add Google Meet video link</span>
            </label>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setShowNewGcalModal(false)} className="rounded-xl border border-[var(--border)] px-3 py-1.5 text-xs text-[var(--text)] cursor-pointer">Cancel</button>
              <button type="submit" disabled={newGcalBusy} className="rounded-xl bg-[var(--text)] text-[var(--bg)] px-4 py-1.5 text-xs font-semibold disabled:opacity-50 cursor-pointer">
                {newGcalBusy ? "Creating..." : "Create Event"}
              </button>
            </div>
          </form>
        </div>
      )}

      {gcalConflict && (
        <div className="fixed inset-0 z-[10050] flex items-center justify-center bg-black/55 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl space-y-3">
            <h3 className="text-sm font-semibold text-[var(--text)]">Google Calendar Conflict</h3>
            <p className="text-xs text-[var(--secondary)]">
              &ldquo;{gcalConflict.localEvent.title}&rdquo; was modified in Google Calendar since your last sync. Choose which version to keep:
            </p>
            <div className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-3 text-xs space-y-1">
              <div><strong>Google&apos;s version:</strong> {gcalConflict.remoteEvent.title} ({new Date(gcalConflict.remoteEvent.startTime).toLocaleString()})</div>
              <div><strong>Your edit:</strong> {gcalConflict.updates.title ?? gcalConflict.localEvent.title}</div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={async () => {
                  await updateCalendarEvent(gcalConflict.localEvent.id, gcalConflict.remoteEvent, calendarStorageKey, activeWorkspaceId);
                  setGcalConflict(null);
                  onToast?.("Kept Google Calendar's version");
                }}
                className="rounded-xl border border-[var(--border)] px-3 py-1.5 text-xs font-medium text-[var(--text)] cursor-pointer"
              >
                Keep Google&apos;s
              </button>
              <button
                type="button"
                onClick={async () => {
                  await updateGoogleCalendarEvent({
                    existingEvent: gcalConflict.localEvent,
                    updates: gcalConflict.updates,
                    forceOverwrite: true,
                    workspaceId: activeWorkspaceId,
                  });
                  setGcalConflict(null);
                  onToast?.("Saved your edit to Google Calendar");
                }}
                className="rounded-xl bg-[var(--text)] text-[var(--bg)] px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
              >
                Keep Mine
              </button>
            </div>
          </div>
        </div>
      )}

      {gcalRecurringDeleteTarget && (
        <div className="fixed inset-0 z-[10050] flex items-center justify-center bg-black/55 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl space-y-3">
            <h3 className="text-sm font-semibold text-[var(--text)]">Delete Recurring Google Event</h3>
            <p className="text-xs text-[var(--secondary)]">
              &ldquo;{gcalRecurringDeleteTarget.title}&rdquo; is part of a recurring series. Delete just this occurrence or the entire series?
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={async () => {
                  await deleteGoogleCalendarEvent({ existingEvent: gcalRecurringDeleteTarget, scope: "single", workspaceId: activeWorkspaceId });
                  setGcalRecurringDeleteTarget(null);
                  onToast?.("Deleted this occurrence from Google Calendar");
                }}
                className="rounded-xl border border-[var(--border)] px-3 py-2 text-xs font-medium text-[var(--text)] hover:bg-[var(--hover)] cursor-pointer"
              >
                Delete This Event Only
              </button>
              <button
                type="button"
                onClick={async () => {
                  await deleteGoogleCalendarEvent({ existingEvent: gcalRecurringDeleteTarget, scope: "series", workspaceId: activeWorkspaceId });
                  setGcalRecurringDeleteTarget(null);
                  onToast?.("Deleted entire series from Google Calendar");
                }}
                className="rounded-xl bg-rose-600 text-white px-3 py-2 text-xs font-semibold hover:bg-rose-700 cursor-pointer"
              >
                Delete Entire Series
              </button>
              <button
                type="button"
                onClick={() => setGcalRecurringDeleteTarget(null)}
                className="rounded-xl px-3 py-1.5 text-xs text-[var(--muted)] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {showFindTimeModal && (
        <div className="fixed inset-0 z-[10050] flex items-center justify-center bg-black/55 backdrop-blur-sm p-4" onClick={() => setShowFindTimeModal(false)}>
          <div className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[var(--text)]">Find a Free Time (Google Free/Busy)</h3>
              <button type="button" onClick={() => setShowFindTimeModal(false)} className="text-[var(--muted)] hover:text-[var(--text)] cursor-pointer">
                <X size={15} />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={findTimeDuration}
                onChange={(e) => setFindTimeDuration(Number(e.target.value))}
                className="rounded-xl border border-[var(--border)] bg-[var(--panel)] px-2.5 py-1.5 text-xs text-[var(--text)]"
              >
                <option value={15}>15 minutes</option>
                <option value={30}>30 minutes</option>
                <option value={45}>45 minutes</option>
                <option value={60}>60 minutes</option>
              </select>
              <button
                type="button"
                disabled={findTimeLoading}
                onClick={async () => {
                  setFindTimeLoading(true);
                  try {
                    const emails = findTimeAttendees.split(/[,\s]+/).map((s) => s.trim()).filter((s) => s.includes("@"));
                    const start = new Date();
                    const end = new Date(start.getTime() + 7 * 86_400_000);
                    const slots = await suggestGoogleCalendarTimes({
                      durationMinutes: findTimeDuration,
                      startTime: start,
                      endTime: end,
                      attendeeEmails: emails,
                      existingEvents: calendarEvents,
                    });
                    setSuggestedSlots(slots);
                  } finally {
                    setFindTimeLoading(false);
                  }
                }}
                className="rounded-xl bg-[var(--text)] text-[var(--bg)] px-3 py-1.5 text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {findTimeLoading ? "Checking..." : "Find Free Slots"}
              </button>
            </div>
            <input
              type="text"
              value={findTimeAttendees}
              onChange={(e) => setFindTimeAttendees(e.target.value)}
              placeholder="Attendee emails (optional, comma-separated)"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 py-2 text-xs text-[var(--text)] outline-none"
            />
            {suggestedSlots.length > 0 && (
              <div className="space-y-1.5 max-h-56 overflow-y-auto">
                {suggestedSlots.map((slot, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 py-2 text-xs">
                    <span className="text-[var(--text)]">
                      {slot.startTime.toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                      {" – "}
                      {slot.endTime.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const fmt = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
                        setNewGcalStart(fmt(slot.startTime));
                        setNewGcalEnd(fmt(slot.endTime));
                        setNewGcalAttendees(findTimeAttendees);
                        setShowFindTimeModal(false);
                        setShowNewGcalModal(true);
                      }}
                      className="rounded-lg bg-[var(--text)] text-[var(--bg)] px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                    >
                      Schedule
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </RouteShell>
  );
}

// ── Shared Route ────────────────────────────────────────────────────
interface SharedRouteProps {
  sharedPages: Page[];
  onNew: (template: string) => void;
  onSelect: (pageId: string) => void;
  onToast?: (message: string) => void;
}

function SharedRoute({ sharedPages, onNew, onSelect }: SharedRouteProps) {
  const [query, setQuery] = useState("");
  const visibleShared = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sharedPages;
    return sharedPages.filter((p) => (p.title || "Untitled").toLowerCase().includes(q));
  }, [sharedPages, query]);

  return (
    <section className="min-h-0 flex-1 overflow-y-auto bg-[var(--surface)] text-[var(--text)] p-8 scrollbar-thin">
      <div className="mx-auto max-w-5xl space-y-8">
        {/* Editorial Header */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#e8e4db] pb-6">
          <div>
            <h1 className="text-[30px] font-normal font-serif tracking-tight text-[#1c1b18]">
              Collaboration Hub
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-[#706c64]">
              Co-edit shared documents, track threaded comments, and manage page access.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNew("blank")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1c1b18] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#33312c] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1c1b18]"
          >
            <Plus size={14} />
            <span>New shared page</span>
          </button>
        </div>

        {/* 3-Column Collaboration Capabilities */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {[
            {
              icon: Users,
              title: "Multiplayer co-editing",
              desc: "Live presence, activity log, and versioned sync across every shared page.",
            },
            {
              icon: MessageSquare,
              title: "Threaded comments",
              desc: "Discuss specific blocks, resolve feedback, and notify teammates.",
            },
            {
              icon: Lock,
              title: "Per-page permissions",
              desc: "Grant view, comment, or edit access from any document header.",
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-2xl border border-[#e8e4db] bg-[#f8f6f0] p-5 space-y-2"
              >
                <span className="grid h-8 w-8 place-items-center rounded-xl border border-[#e8e4db] bg-[var(--surface-1)] text-[#1c1b18]">
                  <Icon size={15} />
                </span>
                <h2 className="text-sm font-semibold text-[#1c1b18]">{item.title}</h2>
                <p className="text-xs leading-relaxed text-[#706c64]">{item.desc}</p>
              </div>
            );
          })}
        </div>

        <AccessRequestInbox />

        {/* Shared Documents List */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-normal font-serif text-[#1c1b18]">
              Shared with you ({sharedPages.length})
            </h2>
            {sharedPages.length > 0 && (
              <div className="relative">
                <Search size={13} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#8c887f]" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter shared pages..."
                  aria-label="Filter shared pages"
                  className="rounded-xl border border-[#e8e4db] bg-[#f8f6f0] py-1.5 pl-8 pr-3 text-xs text-[#1c1b18] outline-none placeholder:text-[#8c887f] focus:border-[#1c1b18] focus:bg-[var(--surface-1)]"
                />
              </div>
            )}
          </div>

          {sharedPages.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#e8e4db] bg-[#f8f6f0]/60 py-14 px-6 text-center space-y-3">
              <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border border-[#e8e4db] bg-[var(--surface-1)] text-[#1c1b18]">
                <Inbox size={20} />
              </div>
              <div className="text-base font-normal font-serif text-[#1c1b18]">No pages shared yet</div>
              <p className="mx-auto max-w-sm text-xs leading-relaxed text-[#706c64]">
                When teammates share documents with you, they will appear here with live access.
              </p>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => onNew("blank")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#e8e4db] bg-[var(--surface-1)] px-4 py-2 text-xs font-semibold text-[#1c1b18] transition hover:bg-[#ede8df] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1c1b18]"
                >
                  <Plus size={13} />
                  <span>Create shared document</span>
                </button>
              </div>
            </div>
          ) : visibleShared.length === 0 ? (
            <div className="rounded-2xl border border-[#e8e4db] bg-[#f8f6f0] py-10 text-center text-xs text-[#706c64]">
              No shared pages match &ldquo;{query.trim()}&rdquo;.
            </div>
          ) : (
            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              {visibleShared.map((page) => (
                <PageCard key={page.id} page={page} onSelect={onSelect} />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
