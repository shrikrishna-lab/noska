/**
 * WidgetDashboard — the primary widget surface (Home). Renders the user's
 * layout through the engine, with the add-widget picker, per-widget
 * configuration, layout restore, global dashboard filters, AI dashboard generation,
 * metric explainability, and the in-app Notification Center.
 */
import React, { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Bell,
  LayoutGrid,
  Plus,
  RotateCcw,
  Sparkles,
  Flame,
  SlidersHorizontal,
  Filter,
  X,
  RefreshCw,
  Zap,
} from "lucide-react";
import { WidgetEngineProvider, useWidgetEngine } from "../engine";
import { timeAgo } from "../../../utils/helpers";
import { NotificationProvider, useNotifications } from "../notifications/engine";
import { NotificationCenter } from "../notifications/NotificationCenter";
import { WidgetGrid } from "./WidgetGrid";
import { WidgetPicker } from "./WidgetPicker";
import { WidgetConfigSheet } from "./WidgetConfigSheet";
import { WidgetExplainModal, type MetricExplainData } from "./WidgetExplainModal";
import { AIDashboardModal } from "./AIDashboardModal";
import { CustomWidgetBuilderModal } from "./CustomWidgetBuilderModal";
import { GlobalFilterProvider, useGlobalFilters } from "../data/globalFilters";
import { getWidgetDefinition, registerCustomWidgets } from "../registry";
import { customWidgetRegistryId, fetchUserWidgets } from "../customWidgets";
import { ProviderSyncManager } from "../providers/syncManager";
import { supabase } from "../../../lib/supabase";
import type { WidgetInstance, WidgetRuntimeContext } from "../types";
import type { Page } from "../../../lib/supabaseService";

function getGreeting(name?: string): string {
  const hour = new Date().getHours();
  let timeStr = "Good morning";
  if (hour >= 12 && hour < 17) timeStr = "Good afternoon";
  else if (hour >= 17) timeStr = "Good evening";

  return name ? `${timeStr}, ${name}` : timeStr;
}

function GlobalFilterToolbar() {
  const { filters, setFilters, clearFilters, isFiltering } = useGlobalFilters();
  const [open, setOpen] = useState(false);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <button
          onClick={() => setOpen(!open)}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition border ${
            isFiltering
              ? "bg-indigo-500/10 border-indigo-500/30 text-indigo-600 dark:text-indigo-400"
              : "bg-black/[0.02] dark:bg-white/[0.03] border-black/[0.06] dark:border-white/[0.08] text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white"
          }`}
        >
          <Filter size={13} />
          <span>Dashboard Filters</span>
          {isFiltering && (
            <span className="size-2 rounded-full bg-indigo-500 shadow-2xs" />
          )}
        </button>

        {isFiltering && (
          <button
            onClick={clearFilters}
            className="flex items-center gap-1 text-[11px] font-semibold text-neutral-400 hover:text-rose-500 transition cursor-pointer"
          >
            <X size={12} /> Clear all filters
          </button>
        )}
      </div>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3 rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-black/[0.015] dark:bg-white/[0.02]">
              {/* Project Filter */}
              <div>
                <label className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block mb-1">
                  Project Scope
                </label>
                <select
                  value={filters.projectId || "all"}
                  onChange={(e) => setFilters({ projectId: e.target.value === "all" ? null : e.target.value })}
                  className="w-full text-xs rounded-lg border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#151820] p-1.5 text-neutral-800 dark:text-neutral-200 outline-none"
                >
                  <option value="all">All Projects</option>
                  <option value="noska-core">Noska Core</option>
                  <option value="mobile-app">Mobile App</option>
                  <option value="ai-engine">AI Engine</option>
                </select>
              </div>

              {/* Assignee Filter */}
              <div>
                <label className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block mb-1">
                  Assignee
                </label>
                <select
                  value={filters.assigneeId || "all"}
                  onChange={(e) => setFilters({ assigneeId: e.target.value === "all" ? null : e.target.value })}
                  className="w-full text-xs rounded-lg border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#151820] p-1.5 text-neutral-800 dark:text-neutral-200 outline-none"
                >
                  <option value="all">Everyone</option>
                  <option value="@me">Assigned to Me (@me)</option>
                  <option value="unassigned">Unassigned</option>
                </select>
              </div>

              {/* Timeframe Filter */}
              <div>
                <label className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block mb-1">
                  Timeframe
                </label>
                <select
                  value={filters.timeframe || "all"}
                  onChange={(e) => setFilters({ timeframe: e.target.value === "all" ? null : (e.target.value as any) })}
                  className="w-full text-xs rounded-lg border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#151820] p-1.5 text-neutral-800 dark:text-neutral-200 outline-none"
                >
                  <option value="all">All Time</option>
                  <option value="today">Today (@today)</option>
                  <option value="this_week">This Week (@this_week)</option>
                  <option value="last_30_days">Last 30 Days</option>
                </select>
              </div>

              {/* Status Filter */}
              <div>
                <label className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block mb-1">
                  Status
                </label>
                <select
                  value={filters.status || "all"}
                  onChange={(e) => setFilters({ status: e.target.value === "all" ? null : e.target.value })}
                  className="w-full text-xs rounded-lg border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#151820] p-1.5 text-neutral-800 dark:text-neutral-200 outline-none"
                >
                  <option value="all">All Statuses</option>
                  <option value="todo">To Do</option>
                  <option value="in_progress">In Progress</option>
                  <option value="completed">Completed</option>
                </select>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function DashboardBody({ ctx }: { ctx: WidgetRuntimeContext }) {
  const { layout, ready, online, resetLayout, configureWidget, isAvailable, addWidget } = useWidgetEngine();
  const { unreadCount } = useNotifications();
  const { filters } = useGlobalFilters();

  const [pickerOpen, setPickerOpen] = useState(false);
  const [customBuilderOpen, setCustomBuilderOpen] = useState(false);
  const [customVersion, setCustomVersion] = useState(0);
  const [centerOpen, setCenterOpen] = useState(false);
  const [aiDashboardOpen, setAiDashboardOpen] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [configuring, setConfiguring] = useState<{ instanceId: string; config: Record<string, unknown> } | null>(null);
  const [explaining, setExplaining] = useState<MetricExplainData | null>(null);

  React.useEffect(() => {
    let active = true;
    void fetchUserWidgets().then((rows) => {
      if (!active) return;
      registerCustomWidgets(rows);
      setCustomVersion((v) => v + 1);
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  const visible = useMemo(
    () => layout.widgets.filter((w) => isAvailable(w.widgetId)),
    [layout.widgets, isAvailable, customVersion],
  );

  const configuringDef = configuring
    ? getWidgetDefinition(layout.widgets.find((w) => w.id === configuring.instanceId)?.widgetId ?? "")
    : null;

  // Widgets (e.g. Notifications) can request the Notification Center.
  React.useEffect(() => {
    const open = () => setCenterOpen(true);
    window.addEventListener("noska:open-notifications", open);
    return () => window.removeEventListener("noska:open-notifications", open);
  }, []);

  const handleGlobalSync = async () => {
    setIsSyncing(true);
    try {
      await ProviderSyncManager.refreshAll();
      ctx.actions.onToast?.("All connected data & widgets synchronized ✓");
    } finally {
      setTimeout(() => setIsSyncing(false), 600);
    }
  };

  const handleExplain = (instance: WidgetInstance) => {
    const def = getWidgetDefinition(instance.widgetId);
    const latest = ctx.pages.reduce((acc, p) => {
      const t = new Date(p.updatedAt).getTime();
      return isNaN(t) ? acc : Math.max(acc, t);
    }, 0);
    setExplaining({
      title: def?.name || "Widget Metric",
      metricValue: "Live",
      dataSource: def?.explain?.dataSource || "Your live workspace — pages, tasks, activity & AI stats (realtime-synced)",
      filterSummary: filters.projectId ? `Project scope: ${filters.projectId}` : "None — all workspace data included",
      calculationFormula: def?.explain?.formula || "Computed live from workspace data — no sample or placeholder values",
      lastUpdatedText: latest > 0 ? `Realtime · last workspace update ${timeAgo(new Date(latest).toISOString())}` : "Realtime sync · no workspace updates yet",
    });
  };

  const handleApplyAiDashboard = (widgets: WidgetInstance[], name: string) => {
    for (const w of widgets) {
      addWidget(w.widgetId);
    }
    ctx.actions.onToast?.(`Applied ${name} dashboard! ✨`);
  };

  // Real streak state — written by the Streak Tracker widget's daily check-in.
  const streakDays = (() => {
    try {
      const raw = localStorage.getItem("noska_streak_days");
      const n = raw ? Number(raw) : 0;
      return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
    } catch {
      return 0;
    }
  })();

  React.useEffect(() => {
    const openPicker = () => setPickerOpen(true);
    window.addEventListener("noska:open-widget-picker", openPicker);
    const ch = supabase
      .channel("widget_catalog_live")
      .on("postgres_changes", { event: "*", schema: "public", table: "widget_catalog" }, () => {
        window.dispatchEvent(new CustomEvent("noska:widget-catalog-updated"));
      })
      .subscribe();
    return () => {
      window.removeEventListener("noska:open-widget-picker", openPicker);
      void supabase.removeChannel(ch);
    };
  }, []);

  return (
    <div className="space-y-4 pb-8 select-none font-sans">
      {/* Noska Header & Greeting Banner */}
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-4 rounded-3xl border border-black/[0.06] dark:border-white/[0.08] bg-white/70 dark:bg-[#151820]/75 backdrop-blur-2xl shadow-[0_4px_20px_-4px_rgba(0,0,0,0.04)] dark:shadow-[0_4px_24px_-4px_rgba(0,0,0,0.3)]"
      >
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <h1 className="text-base font-extrabold tracking-tight text-neutral-900 dark:text-white">
              {getGreeting(ctx.currentUserName)}
            </h1>
            {streakDays > 0 && (
              <span className="flex items-center gap-1 rounded-full bg-gradient-to-r from-amber-500/15 to-orange-500/15 border border-amber-500/30 px-2 py-0.5 text-[10.5px] font-bold text-amber-700 dark:text-amber-300 shadow-2xs">
                <Flame size={12} className="text-amber-500" fill="currentColor" /> {streakDays}d Streak
              </span>
            )}
            {!online && (
              <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-400">
                Offline
              </span>
            )}
          </div>
          <p className="text-xs text-neutral-400 dark:text-neutral-500">
            Your personal hub — high-velocity productivity, AI agents & ambient focus.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Centralized Sync Pulse Button */}
          <button
            onClick={handleGlobalSync}
            disabled={isSyncing}
            title="Synchronize All Providers & Widgets"
            className="rounded-2xl border border-black/[0.08] dark:border-white/[0.08] bg-black/[0.02] dark:bg-white/[0.03] hover:bg-black/[0.05] dark:hover:bg-white/[0.06] p-2.5 text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white transition-all active:scale-95 cursor-pointer shadow-2xs"
          >
            <RefreshCw size={15} className={isSyncing ? "animate-spin text-indigo-500" : ""} />
          </button>

          {/* AI Dashboard Generator Button */}
          <button
            onClick={() => setAiDashboardOpen(true)}
            title="Generate AI Dashboard"
            className="flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--panel)] hover:bg-[var(--hover)] text-[var(--text)] px-3.5 py-2 text-xs font-semibold transition-all active:scale-95 cursor-pointer"
          >
            <Sparkles size={13.5} className="text-[var(--muted)]" />
            <span className="hidden sm:inline">AI Dashboard</span>
          </button>

          {/* Notifications Center */}
          <button
            onClick={() => setCenterOpen(true)}
            title="Notification Center"
            className="relative rounded-2xl border border-black/[0.08] dark:border-white/[0.08] bg-black/[0.02] dark:bg-white/[0.03] hover:bg-black/[0.05] dark:hover:bg-white/[0.06] p-2.5 text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white transition-all active:scale-95 cursor-pointer shadow-2xs"
          >
            <Bell size={15} />
            {unreadCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white shadow-2xs">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </button>

          {/* Restore Defaults */}
          <button
            onClick={resetLayout}
            title="Restore default layout"
            className="rounded-2xl border border-black/[0.08] dark:border-white/[0.08] bg-black/[0.02] dark:bg-white/[0.03] hover:bg-black/[0.05] dark:hover:bg-white/[0.06] p-2.5 text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white transition-all active:scale-95 cursor-pointer shadow-2xs"
          >
            <RotateCcw size={15} />
          </button>

          {/* Add Widget */}
          <button
            onClick={() => setPickerOpen(true)}
            className="flex items-center gap-1.5 rounded-2xl bg-neutral-900 dark:bg-white hover:bg-neutral-800 dark:hover:bg-neutral-100 text-white dark:text-neutral-900 px-4 py-2.5 text-xs font-bold shadow-xs transition-all active:scale-95 cursor-pointer"
          >
            <Plus size={14} strokeWidth={2.5} />
            <span>Add Widget</span>
          </button>
        </div>
      </motion.div>

      {/* Global Filter Toolbar */}
      <GlobalFilterToolbar />

      {/* Grid */}
      {ready ? (
        visible.length > 0 ? (
          <WidgetGrid
            widgets={visible}
            ctx={ctx}
            globalFilters={filters}
            onConfigure={(instanceId, config) => setConfiguring({ instanceId, config })}
            onExplain={handleExplain}
          />
        ) : (
          <div className="flex flex-col items-center justify-center gap-2.5 rounded-3xl border border-dashed border-black/[0.1] dark:border-white/[0.12] bg-black/[0.01] dark:bg-white/[0.02] py-16 text-center">
            <div className="size-12 rounded-2xl bg-black/[0.04] dark:bg-white/[0.06] flex items-center justify-center text-neutral-400">
              <LayoutGrid size={24} />
            </div>
            <p className="text-sm font-bold text-neutral-900 dark:text-white">Your dashboard is empty</p>
            <p className="max-w-[280px] text-xs text-neutral-400 dark:text-neutral-500">
              Add widgets to track tasks, AI agents, focus sprints, and daily habits in one place.
            </p>
            <button
              onClick={() => setPickerOpen(true)}
              className="mt-1 flex items-center gap-1.5 rounded-2xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 px-4 py-2 text-xs font-bold hover:bg-neutral-800 dark:hover:bg-neutral-100 cursor-pointer shadow-xs transition active:scale-95"
            >
              <Plus size={14} /> Add widget
            </button>
          </div>
        )
      ) : (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-36 animate-pulse rounded-3xl bg-black/[0.03] dark:bg-white/[0.04]"
              style={{ animationDelay: `${i * 100}ms` }}
            />
          ))}
        </div>
      )}

      {/* Overlays */}
      <WidgetPicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onOpenAIDashboard={() => setAiDashboardOpen(true)}
        onOpenCustomBuilder={() => setCustomBuilderOpen(true)}
      />
      <CustomWidgetBuilderModal
        open={customBuilderOpen}
        onClose={() => setCustomBuilderOpen(false)}
        ctx={ctx}
        onCreated={(created) => {
          setCustomVersion((v) => v + 1);
          addWidget(customWidgetRegistryId(created.id));
          ctx.actions.onToast?.(`Created custom widget "${created.name}"`);
        }}
      />
      <AIDashboardModal
        open={aiDashboardOpen}
        onClose={() => setAiDashboardOpen(false)}
        onApplyLayout={handleApplyAiDashboard}
      />
      <NotificationCenter open={centerOpen} onClose={() => setCenterOpen(false)} ctx={ctx} />
      {explaining && (
        <WidgetExplainModal
          open={!!explaining}
          onClose={() => setExplaining(null)}
          data={explaining}
        />
      )}
      {configuring && configuringDef && (
        <WidgetConfigSheet
          definition={configuringDef}
          initialConfig={configuring.config}
          onSave={(newConfig) => {
            configureWidget(configuring.instanceId, newConfig);
            setConfiguring(null);
          }}
          onClose={() => setConfiguring(null)}
        />
      )}
    </div>
  );
}

export type WidgetDashboardProps =
  | { ctx: WidgetRuntimeContext; [key: string]: unknown }
  | {
      ctx?: undefined;
      pages: Page[];
      sharedPages?: Page[];
      pendingInvites?: Record<string, unknown>[];
      currentUserId?: string;
      currentUserName?: string;
      workspaceName?: string;
      onSelect: (pageId: string) => void;
      onNew: (template: string) => void;
      onAI: () => void;
      onOpenChat?: (chatId: string) => void;
      onBlockPatch?: (pageId: string, blockId: string, patch: Record<string, unknown>) => void;
      onView?: (view: string) => void;
      onToast?: (message: string) => void;
    };

export function WidgetDashboard(props: WidgetDashboardProps) {
  const runtimeCtx: WidgetRuntimeContext = useMemo(() => {
    if ("ctx" in props && props.ctx) return props.ctx;
    const flat = props as Extract<WidgetDashboardProps, { pages: Page[] }>;
    return {
      pages: flat.pages || [],
      sharedPages: flat.sharedPages || [],
      pendingInvites: flat.pendingInvites || [],
      currentUserId: flat.currentUserId,
      currentUserName: flat.currentUserName,
      workspaceName: flat.workspaceName,
      actions: {
        onSelect: flat.onSelect,
        onNew: flat.onNew,
        onAI: flat.onAI,
        onOpenChat: flat.onOpenChat,
        onBlockPatch: flat.onBlockPatch,
        onView: flat.onView,
        onToast: flat.onToast,
      },
    };
  }, [props]);

  return (
    <WidgetEngineProvider ctx={runtimeCtx}>
      <NotificationProvider ctx={runtimeCtx}>
        <GlobalFilterProvider>
          <DashboardBody ctx={runtimeCtx} />
        </GlobalFilterProvider>
      </NotificationProvider>
    </WidgetEngineProvider>
  );
}


