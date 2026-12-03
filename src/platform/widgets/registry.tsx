/**
 * Widget registry — the single source of truth for what this build can
 * render. Powers the picker, the layout normalizer, the config sheets and
 * availability resolution.
 */
import type { WidgetCategory, WidgetDefinition } from "./types";
import {
  MyTasksWidget,
  MY_TASKS_CONFIG_SCHEMA,
  QuickCreateWidget,
  RecentPagesWidget,
  UpcomingTasksWidget,
  StickyNoteWidget,
} from "./widgets/productivity";
import {
  FavoritesWidget,
  PinnedItemsWidget,
  RecentActivityWidget,
  WorkspaceOverviewWidget,
} from "./widgets/workspace";
import {
  AiActivityWidget,
  AiQuickAskWidget,
  AiUsageWidget,
  AiNeuralHubWidget,
  AiInsightsWidget,
  AiWorkspaceHealthWidget,
} from "./widgets/ai";
import {
  AttentionRequiredWidget,
  MentionsWidget,
  UnreadNotificationsWidget,
} from "./widgets/notifications";
import {
  MilestonesWidget,
  ProjectProgressWidget,
  SprintVelocityWidget,
} from "./widgets/projects";
import {
  ConnectionStatusWidget,
  SyncStatusWidget,
  WorldClockWidget,
  AmbientSoundscapesWidget,
} from "./widgets/system";
import {
  AppleAnalogClockWidget,
  TimeZoneScrubberWidget,
  AppearanceGlassWidget,
  PlannerSplitGlassWidget,
} from "./widgets/appleGlass";
import { TodayWidget, NoskaIslandWidget } from "./widgets/todayAndIsland";
import { IntegrationsHubWidget } from "./widgets/integrations";
import {
  StreakTrackerWidget,
  FocusTimerWidget,
  ActivityGraphWidget,
  ProgressRingsWidget,
  VitalityBatteryWidget,
  HabitMatrixWidget,
} from "./widgets/gamified";
import {
  WorkspaceKpiWidget,
  TaskVelocityChartWidget,
  ProjectDistributionDonutWidget,
  QuickCalculatorWidget,
} from "./widgets/analytics";
import {
  GitHubPrsWidget,
  GitHubIssuesWidget,
  GoogleCalendarWidget,
  GoogleDriveFilesWidget,
  FigmaPreviewWidget,
  ExternalEmbedWidget,
} from "./widgets/connected";
import { ActionButtonsWidget } from "./widgets/automation";
import {
  QuickCaptureWidget,
  DatabaseSummaryWidget,
  WritingStatsWidget,
  CountdownWidget,
  COUNTDOWN_CONFIG_SCHEMA,
} from "./widgets/noskaNative";
import { CustomWidgetRenderer } from "./widgets/CustomWidgetRenderer";
import {
  customWidgetRegistryId,
  readCachedCustomWidgets,
  type CustomWidgetRecord,
} from "./customWidgets";

export const WIDGET_CATEGORIES: WidgetCategory[] = [
  "productivity",
  "gamified",
  "ai",
  "workspace",
  "project",
  "analytics",
  "notifications",
  "integrations",
  "automation",
  "system",
  "embed",
];

const DEFINITIONS: WidgetDefinition[] = [
  // ── Productivity ──
  {
    id: "quick-create",
    name: "Quick Create",
    description: "Start a page, task, document, database or AI generation in one click.",
    category: "productivity",
    widgetClass: "native",
    supportedSizes: ["small", "medium", "large"],
    defaultSize: "small",
    enabledByDefault: true,
    component: QuickCreateWidget,
  },
  {
    id: "my-tasks",
    name: "My Tasks",
    description: "Tasks due today, overdue counts and quick complete.",
    category: "productivity",
    widgetClass: "native",
    supportedSizes: ["small", "medium", "large"],
    defaultSize: "medium",
    defaultConfig: { showOverdue: true, sortBy: "priority" },
    configSchema: MY_TASKS_CONFIG_SCHEMA,
    enabledByDefault: true,
    explain: {
      dataSource: "Todo blocks across your pages, including shared pages",
      formula: "Overdue = due date before today and not completed · Due today = due date is today",
    },
    component: MyTasksWidget,
  },
  {
    id: "upcoming-tasks",
    name: "Upcoming Tasks",
    description: "What's due today, tomorrow and beyond, with quick actions.",
    category: "productivity",
    widgetClass: "native",
    supportedSizes: ["small", "medium", "large"],
    defaultSize: "medium",
    enabledByDefault: true,
    explain: {
      dataSource: "Todo blocks with a due date on your pages",
      formula: "Grouped by day: overdue, today, tomorrow, then the next 7 days",
    },
    component: UpcomingTasksWidget,
  },
  {
    id: "recent-pages",
    name: "Recent Pages",
    description: "Jump back into recently opened or edited pages.",
    category: "productivity",
    widgetClass: "native",
    supportedSizes: ["small", "medium", "large"],
    defaultSize: "medium",
    enabledByDefault: true,
    explain: {
      dataSource: "Pages sorted by last opened or edited timestamp",
      formula: "Most recent workspace activity first",
    },
    component: RecentPagesWidget,
  },
  {
    id: "sticky-note",
    name: "Sticky Note",
    description: "Tactile pastel notepad for quick brain dumps with one-click page conversion.",
    category: "productivity",
    widgetClass: "native",
    supportedSizes: ["small", "medium", "large"],
    defaultSize: "small",
    enabledByDefault: true,
    component: StickyNoteWidget,
  },

  // ── Gamified & Dynamic Visuals ──
  {
    id: "streak-tracker",
    name: "Streak Tracker",
    description: "Noska daily streak tracker with dynamic 3D flame, weekly shields & celebration particles.",
    category: "gamified",
    widgetClass: "native",
    supportedSizes: ["small", "medium", "large"],
    defaultSize: "small",
    enabledByDefault: true,
    explain: {
      dataSource: "Your daily check-ins stored on this device",
      formula: "Consecutive days with a completed check-in · streak shields cover missed days",
    },
    component: StreakTrackerWidget,
  },
  {
    id: "focus-timer",
    name: "Liquid Focus Timer",
    description: "Liquid glowing focus ring with 15m Sprint, 25m Deep Work, and 50m Flow modes.",
    category: "gamified",
    widgetClass: "native",
    supportedSizes: ["small", "medium", "large"],
    defaultSize: "small",
    enabledByDefault: true,
    component: FocusTimerWidget,
  },
  {
    id: "vitality-battery",
    name: "Vitality Battery",
    description: "Dynamic cognitive energy meter paced by focus sprints and break rhythms.",
    category: "gamified",
    widgetClass: "native",
    supportedSizes: ["small", "medium", "large"],
    defaultSize: "small",
    enabledByDefault: true,
    explain: {
      dataSource: "Page Lineage events recorded today",
      formula: "100 − 3 × today's tracked activity events (min 20), plus break boosts",
    },
    component: VitalityBatteryWidget,
  },
  {
    id: "habit-matrix",
    name: "Daily Habits",
    description: "Track essential daily micro-habits with spring bounce checkmarks.",
    category: "gamified",
    widgetClass: "native",
    supportedSizes: ["small", "medium", "large"],
    defaultSize: "medium",
    enabledByDefault: true,
    explain: {
      dataSource: "Habits you check off in this widget today",
      formula: "Checked habits ÷ total habits for today",
    },
    component: HabitMatrixWidget,
  },
  {
    id: "activity-graph",
    name: "Activity Graph",
    description: "Animated bar graph of your pages and tasks touched each day this week.",
    category: "gamified",
    widgetClass: "native",
    supportedSizes: ["small", "medium", "large"],
    defaultSize: "small",
    enabledByDefault: true,
    explain: {
      dataSource: "Page Lineage event timestamps",
      formula: "Tracked workspace events per day for the last 7 days",
    },
    component: ActivityGraphWidget,
  },
  {
    id: "progress-rings",
    name: "Progress Rings",
    description: "Triple dynamic progress rings for pages, tasks, and deep focus.",
    category: "gamified",
    widgetClass: "native",
    supportedSizes: ["small", "medium", "large"],
    defaultSize: "medium",
    enabledByDefault: false,
    explain: {
      dataSource: "Pages, todo blocks and Lineage activity (last 7 days)",
      formula: "Pages touched, tasks completed and active days as ratios of 7-day targets",
    },
    component: ProgressRingsWidget,
  },

  // ── AI ──
  {
    id: "ai-neural-hub",
    name: "AI Neural Co-Pilot",
    description: "Pulsing 3D neural sphere with soundwave equalizer and quick prompt runner.",
    category: "ai",
    widgetClass: "native",
    supportedSizes: ["small", "medium", "large"],
    defaultSize: "medium",
    enabledByDefault: true,
    component: AiNeuralHubWidget,
  },
  {
    id: "ai-insights",
    name: "AI Workspace Insights",
    description: "Autonomous synthesis of recent docs, project velocity, and key blockers.",
    category: "ai",
    widgetClass: "native",
    supportedSizes: ["small", "medium", "large"],
    defaultSize: "medium",
    enabledByDefault: true,
    explain: {
      dataSource: "Pages updated in the last 24h and open todo blocks",
      formula: "Documents changed now, open tasks, overdue tasks (due before today) and blockers",
    },
    component: AiInsightsWidget,
  },
  {
    id: "ai-health",
    name: "AI Health Diagnostic",
    description: "Real-time sprint velocity score and risk radar for workspace projects.",
    category: "ai",
    widgetClass: "native",
    supportedSizes: ["small", "medium", "large"],
    defaultSize: "small",
    enabledByDefault: true,
    explain: {
      dataSource: "Todo completion and due dates across your pages",
      formula: "Completion share minus overdue penalty (capped at 40%) · shows — when no tasks exist",
    },
    component: AiWorkspaceHealthWidget,
  },
  {
    id: "ai-activity",
    name: "AI Activity",
    description: "Running, completed and failing agents and automations.",
    category: "ai",
    widgetClass: "native",
    supportedSizes: ["small", "medium", "large"],
    defaultSize: "medium",
    enabledByDefault: false,
    component: AiActivityWidget,
  },
  {
    id: "ai-quick-ask",
    name: "AI Quick Ask",
    description: "Compact AI prompt entry point for the workspace.",
    category: "ai",
    widgetClass: "native",
    supportedSizes: ["small", "medium", "large"],
    defaultSize: "small",
    enabledByDefault: false,
    component: AiQuickAskWidget,
  },
  {
    id: "ai-usage",
    name: "AI Usage",
    description: "Your requests, tokens and latency at a glance.",
    category: "ai",
    widgetClass: "native",
    supportedSizes: ["small", "medium", "large"],
    defaultSize: "small",
    enabledByDefault: false,
    explain: {
      dataSource: "user_ai_usage_stats for your signed-in account",
      formula: "Requests, tokens, latency and top model recorded by your AI usage",
    },
    component: AiUsageWidget,
  },

  // ── Analytics & Metrics ──
  {
    id: "workspace-kpi",
    name: "Tasks KPI Metric",
    description: "Weekly completion progress with delta trend and explainability provenance.",
    category: "analytics",
    widgetClass: "native",
    supportedSizes: ["small", "medium", "large"],
    defaultSize: "small",
    enabledByDefault: true,
    explain: {
      dataSource: "Todo blocks across your pages",
      formula: "Completed todos ÷ total todos · delta compares the previous period",
    },
    component: WorkspaceKpiWidget,
  },
  {
    id: "task-velocity-chart",
    name: "Task Velocity Chart",
    description: "Animated daily velocity bar chart tracking completion volume.",
    category: "analytics",
    widgetClass: "native",
    supportedSizes: ["small", "medium", "large"],
    defaultSize: "medium",
    enabledByDefault: true,
    explain: {
      dataSource: "Page updatedAt timestamps",
      formula: "Pages updated per day over the last 7 days",
    },
    component: TaskVelocityChartWidget,
  },
  {
    id: "project-distribution-donut",
    name: "Project Work Donut",
    description: "Breakdown of tasks and pages categorized across workspace projects.",
    category: "analytics",
    widgetClass: "native",
    supportedSizes: ["small", "medium", "large"],
    defaultSize: "medium",
    enabledByDefault: false,
    explain: {
      dataSource: "Todo blocks grouped by page or favorite project",
      formula: "Share of completed todos per project grouping",
    },
    component: ProjectDistributionDonutWidget,
  },
  {
    id: "quick-calculator",
    name: "Quick Calculator",
    description: "Interactive arithmetic calculator with instantaneous evaluation.",
    category: "analytics",
    widgetClass: "native",
    supportedSizes: ["small", "medium", "large"],
    defaultSize: "small",
    enabledByDefault: false,
    component: QuickCalculatorWidget,
  },
  {
    id: "quick-capture",
    name: "Quick Capture",
    description: "Zero-friction inbox to capture quick notes or tasks anytime.",
    category: "productivity",
    widgetClass: "native",
    supportedSizes: ["small", "medium"],
    defaultSize: "medium",
    enabledByDefault: false,
    explain: {
      dataSource: "Local quick-capture queue synced with workspace creation actions",
      formula: "Captures stored locally until promoted to a page or task",
    },
    component: QuickCaptureWidget,
  },
  {
    id: "database-summary",
    name: "Database Summary",
    description: "Row counts and completion progress across your inline databases.",
    category: "analytics",
    widgetClass: "native",
    supportedSizes: ["small", "medium", "large"],
    defaultSize: "medium",
    enabledByDefault: false,
    explain: {
      dataSource: "Inline database blocks across your non-trashed pages",
      formula: "Total rows and completed status rows per database",
    },
    component: DatabaseSummaryWidget,
  },
  {
    id: "writing-stats",
    name: "Writing & Word Count",
    description: "Total word count, reading time, and top documents across your workspace.",
    category: "analytics",
    widgetClass: "native",
    supportedSizes: ["small", "medium"],
    defaultSize: "small",
    enabledByDefault: false,
    explain: {
      dataSource: "Text blocks across all non-trashed pages",
      formula: "Sum of whitespace-delimited words; reading time ≈ words ÷ 200 wpm",
    },
    component: WritingStatsWidget,
  },
  {
    id: "countdown",
    name: "Countdown",
    description: "Live countdown to your next due task or a custom milestone date.",
    category: "productivity",
    widgetClass: "native",
    supportedSizes: ["small", "medium"],
    defaultSize: "small",
    configSchema: COUNTDOWN_CONFIG_SCHEMA,
    enabledByDefault: false,
    explain: {
      dataSource: "Configured milestone date or nearest open task due date",
      formula: "Remaining days and hours from current clock to target timestamp",
    },
    component: CountdownWidget,
  },

  // ── Connected Provider Widgets ──
  {
    id: "github-prs",
    name: "GitHub Pull Requests",
    description: "Open pull requests, review statuses and CI checks from connected repositories.",
    category: "integrations",
    widgetClass: "connected",
    requiredIntegration: "github",
    supportedSizes: ["small", "medium", "large"],
    defaultSize: "medium",
    enabledByDefault: true,
    component: GitHubPrsWidget,
  },
  {
    id: "github-issues",
    name: "GitHub Issues",
    description: "Assigned issues, milestone trackers and priority bug triage.",
    category: "integrations",
    widgetClass: "connected",
    requiredIntegration: "github",
    supportedSizes: ["small", "medium", "large"],
    defaultSize: "medium",
    enabledByDefault: false,
    component: GitHubIssuesWidget,
  },
  {
    id: "google-calendar",
    name: "Google Calendar",
    description: "Upcoming meetings, team events and 1-click Google Meet joins.",
    category: "integrations",
    widgetClass: "connected",
    requiredIntegration: "google",
    supportedSizes: ["small", "medium", "large"],
    defaultSize: "medium",
    enabledByDefault: true,
    component: GoogleCalendarWidget,
  },
  {
    id: "google-drive",
    name: "Google Drive Recent",
    description: "Recently modified Docs, Sheets, and Presentations.",
    category: "integrations",
    widgetClass: "connected",
    requiredIntegration: "google",
    supportedSizes: ["small", "medium", "large"],
    defaultSize: "medium",
    enabledByDefault: false,
    component: GoogleDriveFilesWidget,
  },
  {
    id: "figma-preview",
    name: "Figma Live Canvas",
    description: "Interactive Figma prototype and design canvas embed.",
    category: "integrations",
    widgetClass: "embed",
    supportedSizes: ["medium", "large", "wide"],
    defaultSize: "large",
    enabledByDefault: false,
    component: FigmaPreviewWidget,
  },

  // ── Automation ──
  {
    id: "action-buttons",
    name: "Action Hub",
    description: "Custom workflow triggers, build webhooks, and AI prompt shortcuts.",
    category: "automation",
    widgetClass: "native",
    supportedSizes: ["small", "medium", "large"],
    defaultSize: "medium",
    enabledByDefault: true,
    component: ActionButtonsWidget,
  },

  // ── Embed ──
  {
    id: "external-embed",
    name: "Sandboxed Web Embed",
    description: "Secure CSP-isolated iframe for external tools, dashboards and prototypes.",
    category: "embed",
    widgetClass: "embed",
    supportedSizes: ["medium", "large", "wide"],
    defaultSize: "medium",
    enabledByDefault: false,
    component: ExternalEmbedWidget,
  },

  // ── Workspace ──
  {
    id: "workspace-overview",
    name: "Workspace Overview",
    description: "Name, pages, tasks and recent activity at a glance.",
    category: "workspace",
    widgetClass: "native",
    supportedSizes: ["small", "medium", "large", "wide"],
    defaultSize: "medium",
    enabledByDefault: true,
    explain: {
      dataSource: "Pages, task counts and favorites in your workspace",
      formula: "Live counts — no cached or sample numbers",
    },
    component: WorkspaceOverviewWidget,
  },
  {
    id: "recent-activity",
    name: "Recent Activity",
    description: "Edits, comments and task changes across the workspace.",
    category: "workspace",
    widgetClass: "native",
    supportedSizes: ["small", "medium", "large", "wide"],
    defaultSize: "wide",
    enabledByDefault: false,
    explain: {
      dataSource: "Page Lineage events across your workspace",
      formula: "Most recent tracked events first",
    },
    component: RecentActivityWidget,
  },
  {
    id: "favorites",
    name: "Favorites",
    description: "Your starred pages and documents.",
    category: "workspace",
    widgetClass: "native",
    supportedSizes: ["small", "medium", "large"],
    defaultSize: "small",
    enabledByDefault: true,
    explain: {
      dataSource: "Pages you marked as favorite",
      formula: "Live list sorted by favorite order",
    },
    component: FavoritesWidget,
  },
  {
    id: "pinned-items",
    name: "Pinned Items",
    description: "Pin the resources you reach for constantly.",
    category: "workspace",
    widgetClass: "native",
    supportedSizes: ["small", "medium", "large"],
    defaultSize: "small",
    enabledByDefault: false,
    component: PinnedItemsWidget,
  },

  // ── Notifications ──
  {
    id: "unread-notifications",
    name: "Notifications",
    description: "Unread notifications with quick mark-as-read.",
    category: "notifications",
    widgetClass: "native",
    supportedSizes: ["small", "medium", "large"],
    defaultSize: "small",
    enabledByDefault: false,
    component: UnreadNotificationsWidget,
  },
  {
    id: "mentions",
    name: "Mentions",
    description: "Recent comments and mentions of you, one click to jump.",
    category: "notifications",
    widgetClass: "native",
    supportedSizes: ["small", "medium", "large"],
    defaultSize: "medium",
    enabledByDefault: false,
    component: MentionsWidget,
  },
  {
    id: "attention-required",
    name: "Attention Required",
    description: "Overdue tasks, failed automations and pending approvals that need you.",
    category: "notifications",
    widgetClass: "native",
    supportedSizes: ["small", "medium", "large"],
    defaultSize: "medium",
    enabledByDefault: false,
    component: AttentionRequiredWidget,
  },

  // ── Projects ──
  {
    id: "sprint-velocity",
    name: "Sprint Velocity",
    description: "Sprint completion progress bar and velocity points tracker.",
    category: "project",
    widgetClass: "native",
    supportedSizes: ["small", "medium", "large"],
    defaultSize: "medium",
    enabledByDefault: true,
    explain: {
      dataSource: "Checked todos across all pages",
      formula: "Checked todos ÷ total todos for the current sprint window",
    },
    component: SprintVelocityWidget,
  },
  {
    id: "project-progress",
    name: "Project Progress",
    description: "Completion and health for your project databases.",
    category: "project",
    widgetClass: "native",
    supportedSizes: ["small", "medium", "large"],
    defaultSize: "medium",
    enabledByDefault: false,
    explain: {
      dataSource: "Todo completion across your project pages",
      formula: "Completed todos ÷ total todos per project, with health flag thresholds",
    },
    component: ProjectProgressWidget,
  },
  {
    id: "milestones",
    name: "Milestones",
    description: "Next milestone, due date and completion count.",
    category: "project",
    widgetClass: "native",
    supportedSizes: ["small", "medium", "large"],
    defaultSize: "small",
    enabledByDefault: false,
    explain: {
      dataSource: "Todo blocks with due dates in your projects",
      formula: "Next due todo and completion counts per project",
    },
    component: MilestonesWidget,
  },

  // ── System & Ambient ──
  {
    id: "world-clock",
    name: "World Clock",
    description: "Analog chronometer with rotating sweep hand and multi-timezone cities.",
    category: "system",
    widgetClass: "native",
    supportedSizes: ["small", "medium", "large"],
    defaultSize: "medium",
    enabledByDefault: true,
    component: WorldClockWidget,
  },
  {
    id: "ambient-soundscapes",
    name: "Ambient Soundscapes",
    description: "Lofi rain, deep forest, cozy cafe, and ocean wave sound generator.",
    category: "system",
    widgetClass: "native",
    supportedSizes: ["small", "medium", "large"],
    defaultSize: "medium",
    enabledByDefault: true,
    component: AmbientSoundscapesWidget,
  },
  {
    id: "sync-status",
    name: "Sync Status",
    description: "Whether this workspace is synced, syncing or offline.",
    category: "system",
    widgetClass: "native",
    supportedSizes: ["small", "medium", "large"],
    defaultSize: "small",
    enabledByDefault: false,
    component: SyncStatusWidget,
  },
  {
    id: "connection-status",
    name: "Connection",
    description: "Online and offline indicator.",
    category: "system",
    widgetClass: "native",
    supportedSizes: ["small", "medium", "large"],
    defaultSize: "small",
    enabledByDefault: false,
    component: ConnectionStatusWidget,
  },
  {
    id: "integrations-hub",
    name: "Integrations Hub",
    description: "Status and live token health of your connected integrations.",
    category: "integrations",
    widgetClass: "connected",
    supportedSizes: ["small", "medium", "large"],
    defaultSize: "small",
    enabledByDefault: false,
    component: IntegrationsHubWidget,
  },
  {
    id: "apple-analog-clock",
    name: "Precision Analog Clock",
    description: "Frosted Apple-style analog & digital timepiece.",
    category: "system",
    widgetClass: "native",
    supportedSizes: ["small", "medium"],
    defaultSize: "small",
    enabledByDefault: true,
    component: AppleAnalogClockWidget,
  },
  {
    id: "timezone-scrubber",
    name: "Time Zone Scrubber",
    description: "Compare time zones with an interactive hour scrubber.",
    category: "system",
    widgetClass: "native",
    supportedSizes: ["small", "medium"],
    defaultSize: "small",
    enabledByDefault: false,
    component: TimeZoneScrubberWidget,
  },
  {
    id: "appearance-widget",
    name: "Appearance Switch",
    description: "Toggle Day & Night mode directly from your Space.",
    category: "system",
    widgetClass: "native",
    supportedSizes: ["small"],
    defaultSize: "small",
    enabledByDefault: false,
    component: AppearanceGlassWidget,
  },
  {
    id: "planner-split-glass",
    name: "Planner & Clock",
    description: "Split frosted glass calendar, tasks, and live clock.",
    category: "productivity",
    widgetClass: "native",
    supportedSizes: ["medium", "large"],
    defaultSize: "medium",
    enabledByDefault: false,
    component: PlannerSplitGlassWidget,
  },
  {
    id: "today",
    name: "Today",
    description: "Native daily agenda combining today's tasks, overdue items, and calendar events.",
    category: "productivity",
    widgetClass: "native",
    supportedSizes: ["small", "medium", "large"],
    defaultSize: "medium",
    enabledByDefault: false,
    defaultConfig: {
      showCompleted: false,
      showOverdue: true,
      maxItems: 7,
    },
    configSchema: [
      { key: "showCompleted", label: "Show completed tasks", type: "toggle", defaultValue: false },
      { key: "showOverdue", label: "Highlight overdue items", type: "toggle", defaultValue: true },
      { key: "maxItems", label: "Max items", type: "number", defaultValue: 7 },
    ],
    explain: {
      dataSource: "Todo blocks across your pages + local calendar events",
      formula: "Open tasks due today or earlier, ordered by overdue priority",
    },
    component: TodayWidget,
  },
  {
    id: "noska-island",
    name: "Noska Island",
    description: "Expandable Dynamic Island pill for agenda, focus timer, quick capture, and sync status.",
    category: "system",
    widgetClass: "native",
    supportedSizes: ["small", "medium"],
    defaultSize: "small",
    enabledByDefault: false,
    defaultConfig: {
      showAgenda: true,
      showFocus: true,
      showCapture: true,
      showStatus: true,
      theme: "obsidian",
    },
    configSchema: [
      { key: "showAgenda", label: "Agenda module", type: "toggle", defaultValue: true },
      { key: "showFocus", label: "Focus timer module", type: "toggle", defaultValue: true },
      { key: "showCapture", label: "Quick capture module", type: "toggle", defaultValue: true },
      { key: "showStatus", label: "Sync status module", type: "toggle", defaultValue: true },
      {
        key: "theme",
        label: "Pill theme",
        type: "select",
        defaultValue: "obsidian",
        options: [
          { value: "obsidian", label: "Obsidian" },
          { value: "frosted", label: "Frosted Glass" },
          { value: "amber", label: "Warm Amber" },
        ],
      },
    ],
    explain: {
      dataSource: "Live workspace tasks, focus timer state, and quick-note storage",
      formula: "Cycles enabled modules in a single expandable pill",
    },
    component: NoskaIslandWidget,
  },
];

export const WIDGET_REGISTRY: Map<string, WidgetDefinition> = new Map(
  DEFINITIONS.map((def) => [def.id, def]),
);

const CUSTOM_REGISTRY: Map<string, WidgetDefinition> = new Map();

export function toCustomWidgetDefinition(record: CustomWidgetRecord): WidgetDefinition {
  const regId = customWidgetRegistryId(record.id);
  const Component: React.ComponentType<import("./types").WidgetProps> = (props) => (
    <CustomWidgetRenderer {...props} definition={record} />
  );
  return {
    id: regId,
    name: record.name,
    description: record.description || `Custom ${record.visualization} from ${record.data_source}`,
    category: "productivity",
    widgetClass: "native",
    supportedSizes: ["small", "medium", "large", "wide"],
    defaultSize: record.default_size,
    defaultConfig: record.config as Record<string, unknown>,
    enabledByDefault: false,
    explain: {
      dataSource: `Custom widget (${record.data_source})`,
      formula: `Declarative ${record.visualization} view over live ${record.data_source}`,
    },
    component: Component,
  };
}

export function registerCustomWidgets(records: CustomWidgetRecord[]): void {
  CUSTOM_REGISTRY.clear();
  for (const record of records) {
    const def = toCustomWidgetDefinition(record);
    CUSTOM_REGISTRY.set(def.id, def);
  }
}

export function upsertCustomWidgetInRegistry(record: CustomWidgetRecord): WidgetDefinition {
  const def = toCustomWidgetDefinition(record);
  CUSTOM_REGISTRY.set(def.id, def);
  return def;
}

export function unregisterCustomWidget(id: string): void {
  CUSTOM_REGISTRY.delete(customWidgetRegistryId(id));
}

// Seed from localStorage cache immediately so cold-start layouts resolve custom widgets.
registerCustomWidgets(readCachedCustomWidgets());

export function getWidgetDefinition(id: string): WidgetDefinition | undefined {
  return WIDGET_REGISTRY.get(id) ?? CUSTOM_REGISTRY.get(id);
}

export function getAllWidgetDefinitions(): WidgetDefinition[] {
  return [...CUSTOM_REGISTRY.values(), ...DEFINITIONS];
}
