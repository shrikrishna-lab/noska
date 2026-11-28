import React, { useEffect, useRef, useState } from "react";
import { X, Pin, PinOff, ExternalLink, Lock, WifiOff } from "lucide-react";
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
import TasksWidget from "./TasksWidget";
import NotesWidget from "./NotesWidget";
import CalendarWidget from "./CalendarWidget";
import FocusWidget from "./FocusWidget";
import GoalsWidget from "./GoalsWidget";
import AiWidget from "./AiWidget";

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
  const [alwaysOnTop, setAlwaysOnTop] = useState(false);
  const [opacity, setOpacity] = useState(1);
  const [snapshot, setSnapshot] = useState<SpacesDataSnapshot>(loadCachedSnapshot);
  const [signedIn, setSignedIn] = useState(true);
  const [online, setOnline] = useState(() => (typeof navigator !== "undefined" ? navigator.onLine : true));
  const [queuedCount, setQueuedCount] = useState(() => offlineQueue.size());
  // Keep a stable ref to the latest online value inside async flush
  const onlineRef = useRef(online);
  onlineRef.current = online;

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

        const u1 = await listen<{ alwaysOnTop?: boolean; opacity?: number }>(
          "spaces://options-updated",
          (e) => {
            if (typeof e.payload?.alwaysOnTop === "boolean") setAlwaysOnTop(e.payload.alwaysOnTop);
            if (typeof e.payload?.opacity === "number") setOpacity(e.payload.opacity);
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

        if (disposed) {
          u1();
          u2();
          u3();
        } else {
          unlisteners.push(u1, u2, u3);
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

  return (
    <div
      style={{ opacity }}
      className="flex h-full w-full flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] shadow-xl select-none"
    >
      <header
        data-tauri-drag-region
        className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--surface-2)]/70 px-3 py-2 cursor-move"
      >
        <div className="flex items-center gap-2 min-w-0" data-tauri-drag-region>
          <span className="h-2 w-2 rounded-full bg-[var(--accent)] shrink-0" />
          <span className="truncate text-xs font-semibold capitalize">{widgetType}</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => void openInMain()}
            title="Open in Noska"
            aria-label="Open in Noska"
            className="grid h-6 w-6 place-items-center rounded-md text-[var(--text-secondary)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <ExternalLink size={12} />
          </button>
          <span
            title={alwaysOnTop ? "Pinned on top" : "Not pinned"}
            className="grid h-6 w-6 place-items-center rounded-md text-[var(--text-secondary)]"
          >
            {alwaysOnTop ? <Pin size={12} /> : <PinOff size={12} />}
          </span>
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
        ) : (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)]/40 p-3">
            <p className="font-medium text-[var(--text)] capitalize">{widgetType} Space</p>
            <p className="mt-1 text-[11px] opacity-80">Widget ID: {widgetId || "standalone"}</p>
          </div>
        )}
      </main>
    </div>
  );
}
