import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { X, Pin, PinOff, ExternalLink, Lock, WifiOff, Clock, Sparkles, MousePointerClick } from "lucide-react";
import {
  SPACES_AUTH_STATE_EVENT,
  SPACES_DATA_SYNC_EVENT,
  SPACES_SNAPSHOT_STORAGE_KEY,
  createOpId,
  type SpacesAuthState,
  type SpacesDataSnapshot,
  type SpacesMutationPayload,
} from "../features/spaces/spacesSync";
import { offlineQueue } from "../features/spaces/spacesOfflineQueue";
import { getWidgetDefinition } from "../platform/widgets/registry";
import type { WidgetRuntimeContext } from "../platform/widgets/types";
import type { Page } from "../lib/supabaseService";
import TasksWidget from "./TasksWidget";
import NotesWidget from "./NotesWidget";
import CalendarWidget from "./CalendarWidget";
import FocusWidget from "./FocusWidget";
import GoalsWidget from "./GoalsWidget";
import AiWidget from "./AiWidget";

export type WidgetPreset = "clean" | "focus" | "playful";
const PRESET_ORDER: WidgetPreset[] = ["clean", "focus", "playful"];

function parseWidgetRoute(): { widgetType: string; widgetId: string } {
  const hash = window.location.hash.replace(/^#\/?/, "");
  const [widgetType = "tasks", widgetId = ""] = hash.split("/");
  return { widgetType, widgetId };
}

function loadCachedSnapshot(): SpacesDataSnapshot {
  try {
    const raw = localStorage.getItem(SPACES_SNAPSHOT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SpacesDataSnapshot>;
      return {
        tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
        notes: Array.isArray(parsed.notes) ? parsed.notes : [],
        syncedAt: typeof parsed.syncedAt === "string" ? parsed.syncedAt : "",
      };
    }
  } catch {
    // ignore invalid cache
  }
  return { tasks: [], notes: [], syncedAt: "" };
}

export default function WidgetShell() {
  const [{ widgetType, widgetId }] = useState(parseWidgetRoute);
  const prefersReducedMotion = useReducedMotion();
  const [alwaysOnTop, setAlwaysOnTop] = useState(false);
  const [clickThrough, setClickThrough] = useState(false);
  const [opacity, setOpacity] = useState(1);
  const [preset, setPreset] = useState<WidgetPreset>("clean");
  const [dragging, setDragging] = useState(false);
  const [hidden, setHidden] = useState(() => (typeof document !== "undefined" ? document.visibilityState === "hidden" : false));
  const [snapshot, setSnapshot] = useState<SpacesDataSnapshot>(loadCachedSnapshot);
  const [signedIn, setSignedIn] = useState(true);
  const [online, setOnline] = useState(() => (typeof navigator !== "undefined" ? navigator.onLine : true));
  const [queuedCount, setQueuedCount] = useState(() => offlineQueue.size());
  // Keep a stable ref to the latest online value inside async flush
  const onlineRef = useRef(online);
  onlineRef.current = online;

  useEffect(() => {
    const onVis = () => setHidden(document.visibilityState === "hidden");
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  const updateOwnOptions = async (patch: {
    alwaysOnTop?: boolean;
    clickThrough?: boolean;
    opacity?: number;
    settings?: Record<string, unknown>;
  }) => {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("spaces_update_widget_options", {
        widgetType,
        id: widgetId,
        alwaysOnTop: patch.alwaysOnTop,
        clickThrough: patch.clickThrough,
        opacity: patch.opacity,
        settings: patch.settings,
      });
    } catch {
      // Fallback for non-Tauri preview
    }
  };

  const togglePin = () => {
    const next = !alwaysOnTop;
    setAlwaysOnTop(next);
    void updateOwnOptions({ alwaysOnTop: next });
  };

  const toggleClickThrough = () => {
    const next = !clickThrough;
    setClickThrough(next);
    void updateOwnOptions({ clickThrough: next });
  };

  const cyclePreset = () => {
    const idx = PRESET_ORDER.indexOf(preset);
    const next = PRESET_ORDER[(idx + 1) % PRESET_ORDER.length];
    setPreset(next);
    void updateOwnOptions({ settings: { preset: next } });
  };

  const closeWindow = async () => {
    try {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      await getCurrentWindow().close();
    } catch {
      window.close();
    }
  };

  useEffect(() => {
    const onOnline = () => {
      setOnline(true);
      // Flush queued mutations now that we're back online
      void (async () => {
        try {
          const { invoke } = await import("@tauri-apps/api/core");
          const dispatchFn = async (payload: SpacesMutationPayload) => {
            await invoke("spaces_dispatch_mutation", { payload });
          };
          await offlineQueue.flush(dispatchFn);
          setQueuedCount(offlineQueue.size());
          // Request a fresh sync after flush
          if (offlineQueue.size() === 0) {
            await invoke("spaces_dispatch_mutation", {
              payload: { opId: createOpId(), type: "request-sync" },
            }).catch(() => {});
          }
        } catch {
          // outside Tauri — just clear count
          offlineQueue.clear();
          setQueuedCount(0);
        }
      })();
    };
    const onOffline = () => setOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  useEffect(() => {
    let disposed = false;
    const unlisteners: Array<() => void> = [];

    void (async () => {
      try {
        const [{ listen }, { invoke }] = await Promise.all([
          import("@tauri-apps/api/event"),
          import("@tauri-apps/api/core"),
        ]);
        if (disposed) return;

        const u1 = await listen<{
          alwaysOnTop?: boolean;
          clickThrough?: boolean;
          opacity?: number;
          settings?: { preset?: WidgetPreset };
        }>(
          "spaces://options-updated",
          (e) => {
            if (typeof e.payload?.alwaysOnTop === "boolean") setAlwaysOnTop(e.payload.alwaysOnTop);
            if (typeof e.payload?.clickThrough === "boolean") setClickThrough(e.payload.clickThrough);
            if (typeof e.payload?.opacity === "number") setOpacity(e.payload.opacity);
            if (e.payload?.settings?.preset && PRESET_ORDER.includes(e.payload.settings.preset)) {
              setPreset(e.payload.settings.preset);
            }
          }
        );

        const u2 = await listen<SpacesDataSnapshot>(SPACES_DATA_SYNC_EVENT, (e) => {
          if (e.payload) setSnapshot(e.payload);
        });

        const u3 = await listen<SpacesAuthState>(SPACES_AUTH_STATE_EVENT, (e) => {
          const isAuth = Boolean(e.payload?.signedIn);
          setSignedIn(isAuth);
          if (!isAuth) {
            setSnapshot({ tasks: [], notes: [], syncedAt: "" });
            offlineQueue.clear();
            setQueuedCount(0);
            void closeWindow();
          }
        });

        const { getCurrentWindow } = await import("@tauri-apps/api/window");
        const win = getCurrentWindow();
        let boundsTimer: ReturnType<typeof setTimeout> | undefined;
        const scheduleBoundsReport = () => {
          if (boundsTimer) clearTimeout(boundsTimer);
          boundsTimer = setTimeout(async () => {
            try {
              const [pos, size] = await Promise.all([win.outerPosition(), win.outerSize()]);
              await invoke("spaces_report_bounds", {
                x: pos.x,
                y: pos.y,
                width: size.width,
                height: size.height,
              });
            } catch {
              // ignore outside Tauri
            }
          }, 220);
        };
        const u4 = await win.onMoved(scheduleBoundsReport);
        const u5 = await win.onResized(scheduleBoundsReport);

        if (disposed) {
          u1();
          u2();
          u3();
          u4();
          u5();
        } else {
          unlisteners.push(u1, u2, u3, u4, u5);
          await invoke("spaces_dispatch_mutation", {
            payload: { opId: createOpId(), type: "request-sync" },
          }).catch(() => {});
        }
      } catch {
        // outside Tauri
      }
    })();

    return () => {
      disposed = true;
      unlisteners.forEach((fn) => fn());
    };
  }, []);

  // dispatchMutation: enqueues when offline, forwards to Tauri hub when online.
  // Returns Promise<void> to satisfy child widget prop types.
  const dispatchMutation = async (payload: SpacesMutationPayload): Promise<void> => {
    if (!onlineRef.current) {
      offlineQueue.enqueue(payload);
      setQueuedCount(offlineQueue.size());
      return;
    }
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("spaces_dispatch_mutation", { payload });
    } catch {
      // Tauri unavailable (web preview) or transient error — enqueue
      offlineQueue.enqueue(payload);
      setQueuedCount(offlineQueue.size());
    }
  };

  const openInMain = async (view?: string, pageId?: string | null) => {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("spaces_open_in_main", {
        view: view ?? (widgetType === "tasks" ? "tasks" : "home"),
        pageId: pageId ?? null,
      });
    } catch {
      // ignore outside Tauri
    }
  };

  const platformDef = useMemo(() => getWidgetDefinition(widgetType), [widgetType]);

  const platformCtx = useMemo<WidgetRuntimeContext>(() => {
    const pagesById = new Map<string, Page>();
    for (const note of snapshot.notes) {
      pagesById.set(note.id, {
        id: note.id,
        title: note.title || "Untitled",
        icon: note.icon || "FileText",
        blocks: note.body ? [{ id: `${note.id}-body`, type: "paragraph", text: note.body }] : [],
        updatedAt: note.updatedAt,
        favorite: note.pinned,
        version: note.version,
      } as unknown as Page);
    }
    for (const task of snapshot.tasks) {
      let page = pagesById.get(task.pageId);
      if (!page) {
        page = {
          id: task.pageId,
          title: task.pageTitle || "Tasks",
          icon: task.pageIcon || "CheckSquare",
          blocks: [],
          updatedAt: task.updatedAt || snapshot.syncedAt || new Date().toISOString(),
        } as unknown as Page;
        pagesById.set(task.pageId, page);
      }
      page.blocks = [
        ...(page.blocks ?? []),
        {
          id: task.id,
          type: "todo",
          text: task.text,
          checked: task.checked,
          dueDate: task.dueDate,
          priority: task.priority,
        } as unknown as Page["blocks"][number],
      ];
    }

    return {
      pages: Array.from(pagesById.values()),
      sharedPages: [],
      pendingInvites: [],
      actions: {
        onSelect: (pageId) => void openInMain("page", pageId),
        onNew: () => void openInMain("new"),
        onAI: () => void openInMain("ai"),
        onView: (view) => void openInMain(view),
        onBlockPatch: (pageId, blockId, patch) => {
          if (typeof patch.checked === "boolean") {
            void dispatchMutation({
              opId: createOpId(),
              type: "toggle-task",
              pageId,
              blockId,
              checked: patch.checked,
            });
          } else {
            void dispatchMutation({
              opId: createOpId(),
              type: "update-task",
              pageId,
              blockId,
              patch,
            });
          }
        },
      },
    };
  }, [snapshot]);

  const headerTitle = platformDef?.name ?? widgetType;
  const presetBorder =
    preset === "focus"
      ? "border-black/20 dark:border-white/25"
      : preset === "playful"
        ? "border-amber-500/30"
        : "border-[var(--border)]";

  const isStale = !snapshot.syncedAt;

  return (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.96, y: 6 }}
      animate={{
        opacity,
        scale: dragging && !prefersReducedMotion ? 1.015 : 1,
        y: 0,
      }}
      transition={
        prefersReducedMotion || hidden
          ? { duration: 0 }
          : { type: "spring", stiffness: 360, damping: 28, mass: 0.7 }
      }
      style={{ opacity }}
      className={`flex h-full w-full flex-col overflow-hidden rounded-2xl border ${presetBorder} bg-[var(--surface)]/95 backdrop-blur-xl text-[var(--text)] shadow-xl select-none`}
    >
      <header
        data-tauri-drag-region
        onMouseDown={() => setDragging(true)}
        onMouseUp={() => setDragging(false)}
        onMouseLeave={() => setDragging(false)}
        className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--surface-2)]/70 px-3 py-2 cursor-move"
      >
        <div className="flex items-center gap-2 min-w-0" data-tauri-drag-region>
          <span className="h-2 w-2 rounded-full bg-[var(--accent)] shrink-0" />
          <span className="truncate text-xs font-semibold capitalize">{headerTitle}</span>
          {isStale && online && (
            <span
              title="Showing cached data while syncing"
              className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] px-1.5 py-0.5 text-[9px] text-[var(--text-secondary)]"
            >
              <Clock size={9} /> Cached
            </span>
          )}
        </div>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={cyclePreset}
            title={`Style preset: ${preset} (click to switch)`}
            aria-label={`Style preset: ${preset}`}
            className="grid h-6 w-6 place-items-center rounded-md text-[var(--text-secondary)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <Sparkles size={11} />
          </button>
          <button
            type="button"
            onClick={toggleClickThrough}
            title={clickThrough ? "Disable click-through" : "Enable click-through"}
            aria-label={clickThrough ? "Disable click-through" : "Enable click-through"}
            className={`grid h-6 w-6 place-items-center rounded-md cursor-pointer ${
              clickThrough
                ? "bg-[var(--text)] text-[var(--surface)]"
                : "text-[var(--text-secondary)] hover:bg-black/5 dark:hover:bg-white/10"
            }`}
          >
            <MousePointerClick size={11} />
          </button>
          <button
            type="button"
            onClick={() => void openInMain()}
            title="Open in Noska"
            aria-label="Open in Noska"
            className="grid h-6 w-6 place-items-center rounded-md text-[var(--text-secondary)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <ExternalLink size={12} />
          </button>
          <button
            type="button"
            onClick={togglePin}
            title={alwaysOnTop ? "Unpin from top" : "Pin always on top"}
            aria-label={alwaysOnTop ? "Unpin from top" : "Pin always on top"}
            className={`grid h-6 w-6 place-items-center rounded-md cursor-pointer ${
              alwaysOnTop
                ? "bg-[var(--text)] text-[var(--surface)]"
                : "text-[var(--text-secondary)] hover:bg-black/5 dark:hover:bg-white/10"
            }`}
          >
            {alwaysOnTop ? <Pin size={12} /> : <PinOff size={12} />}
          </button>
          <button
            type="button"
            onClick={() => void closeWindow()}
            title="Close widget"
            aria-label="Close widget"
            className="grid h-6 w-6 place-items-center rounded-md text-[var(--text-secondary)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X size={13} />
          </button>
        </div>
      </header>

      {!online && (
        <div className="flex items-center gap-1.5 border-b border-amber-500/30 bg-amber-500/10 px-3 py-1 text-[10px] text-amber-800 dark:text-amber-200">
          <WifiOff size={11} />
          <span>
            Offline{queuedCount > 0 ? ` — ${queuedCount} change${queuedCount === 1 ? "" : "s"} queued` : " — changes will sync when reconnected"}
          </span>
        </div>
      )}

      <main className="min-h-0 flex-1 overflow-hidden p-3 text-xs text-[var(--text-secondary)]">
        {!signedIn ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
            <Lock size={18} />
            <p className="font-medium text-[var(--text)]">Signed out</p>
            <p className="text-[11px]">Sign in to Noska to unlock this widget.</p>
          </div>
        ) : widgetType === "tasks" ? (
          <TasksWidget
            tasks={snapshot.tasks}
            onMutate={dispatchMutation}
            onOpenInNoska={(view, pageId) => openInMain(view, pageId)}
          />
        ) : widgetType === "notes" ? (
          <NotesWidget
            notes={snapshot.notes}
            conflict={snapshot.conflict}
            onMutate={dispatchMutation}
            onOpenInNoska={(view, pageId) => openInMain(view, pageId)}
          />
        ) : widgetType === "calendar" ? (
          <CalendarWidget
            events={snapshot.calendarEvents ?? []}
            onMutate={dispatchMutation}
            onOpenInNoska={(view, pageId) => openInMain(view, pageId)}
          />
        ) : widgetType === "focus" ? (
          <FocusWidget focus={snapshot.focus} onMutate={dispatchMutation} />
        ) : widgetType === "goals" ? (
          <GoalsWidget goals={snapshot.goals} onMutate={dispatchMutation} />
        ) : widgetType === "ai" ? (
          <AiWidget
            notes={snapshot.notes}
            aiResult={snapshot.aiResult}
            onMutate={dispatchMutation}
          />
        ) : platformDef ? (
          <div className="h-full overflow-y-auto scrollbar-thin">
            <platformDef.component
              config={platformDef.defaultConfig ?? {}}
              size={platformDef.defaultSize}
              ctx={platformCtx}
              instanceId={widgetId || `floating-${widgetType}`}
            />
          </div>
        ) : (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)]/40 p-3">
            <p className="font-medium text-[var(--text)] capitalize">{widgetType} Space</p>
            <p className="mt-1 text-[11px] opacity-80">Widget ID: {widgetId || "standalone"}</p>
          </div>
        )}
      </main>
    </motion.div>
  );
}
