import { useEffect, useRef } from "react";
import { aiManager } from "../../ai/AIManager";
import { isDesktop } from "../../lib/desktop/platform";
import { closeAllSpaceWidgets, isNoskaSpacesEnabled, syncNoskaSpacesServerFlag } from "./spacesClient";
import {
  CALENDAR_STORAGE_KEY,
  DEFAULT_FOCUS_DURATIONS,
  OpIdDeduplicator,
  SPACES_AUTH_STATE_EVENT,
  SPACES_DATA_SYNC_EVENT,
  SPACES_FOCUS_STORAGE_KEY,
  SPACES_GOALS_STORAGE_KEY,
  SPACES_MUTATION_EVENT,
  SPACES_NAVIGATE_EVENT,
  SPACES_SNAPSHOT_STORAGE_KEY,
  buildUntrustedNotePrompt,
  computeFocusRemainingSec,
  computeGoalsProgress,
  createInitialFocusState,
  extractSpaceCalendarEvents,
  extractSpaceNotes,
  extractSpaceTasks,
  hasNoteConflict,
  parseProposedTasks,
  type PageLike,
  type SpaceAiResponse,
  type SpaceFocusState,
  type SpacesAuthState,
  type SpacesDataSnapshot,
  type SpacesMutationPayload,
} from "./spacesSync";

interface SpacesHubBridgeProps {
  pages: PageLike[];
  isSignedIn: boolean;
  userId: string | null;
  workspaceId?: string | null;
  onDeltaRefresh?: (sinceIso: string | null) => Promise<void> | void;
  onBlockPatch: (pageId: string, blockId: string, patch: Record<string, unknown>) => void;
  onUpdatePage: (id: string, patch: Record<string, unknown>) => void;
  onAddPage: (template?: string) => string | void;
  onCommitPages: (nextPages: any[]) => void;
  onSelectPage: (pageId: string) => void;
  onSelectView: (view: string) => void;
}

function loadStoredFocus(): SpaceFocusState {
  const today = new Date().toISOString().slice(0, 10);
  try {
    const raw = localStorage.getItem(SPACES_FOCUS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SpaceFocusState;
      const completedToday = parsed.lastSessionDate === today ? parsed.completedToday : 0;
      return { ...createInitialFocusState(today), ...parsed, completedToday, lastSessionDate: today };
    }
  } catch {
    // ignore
  }
  return createInitialFocusState(today);
}

function saveStoredFocus(state: SpaceFocusState) {
  try {
    localStorage.setItem(SPACES_FOCUS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

function loadStoredGoals() {
  try {
    const raw = localStorage.getItem(SPACES_GOALS_STORAGE_KEY);
    if (raw) return JSON.parse(raw) as Record<string, number>;
  } catch {
    // ignore
  }
  return {};
}

function loadRawCalendarEvents(): Array<Record<string, unknown>> {
  try {
    const raw = localStorage.getItem(CALENDAR_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

function bodyTextToBlocks(body: string) {
  const lines = body.split(/\r?\n/);
  return lines.map((line, index) => {
    const id = `blk-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`;
    if (line.startsWith("[x] ") || line.startsWith("[X] ")) {
      return { id, type: "todo", text: line.slice(4), checked: true };
    }
    if (line.startsWith("[ ] ")) {
      return { id, type: "todo", text: line.slice(4), checked: false };
    }
    if (line.startsWith("- ")) {
      return { id, type: "bullet", text: line.slice(2) };
    }
    if (line.startsWith("## ")) {
      return { id, type: "h2", text: line.slice(3) };
    }
    if (line.startsWith("# ")) {
      return { id, type: "h1", text: line.slice(2) };
    }
    return { id, type: "text", text: line };
  });
}

export default function SpacesHubBridge({
  pages,
  isSignedIn,
  userId,
  workspaceId = null,
  onDeltaRefresh,
  onBlockPatch,
  onUpdatePage,
  onAddPage,
  onCommitPages,
  onSelectPage,
  onSelectView,
}: SpacesHubBridgeProps) {
  const dedupRef = useRef(new OpIdDeduplicator(500));
  const lastSyncedAtRef = useRef<string | null>(null);
  const pendingAckRef = useRef<{
    ackOpId?: string;
    conflict?: SpacesDataSnapshot["conflict"];
    aiResult?: SpaceAiResponse;
  }>({});
  const stateRef = useRef({
    pages,
    isSignedIn,
    userId,
    workspaceId,
    onDeltaRefresh,
    onBlockPatch,
    onUpdatePage,
    onAddPage,
    onCommitPages,
    onSelectPage,
    onSelectView,
  });
  stateRef.current = {
    pages,
    isSignedIn,
    userId,
    workspaceId,
    onDeltaRefresh,
    onBlockPatch,
    onUpdatePage,
    onAddPage,
    onCommitPages,
    onSelectPage,
    onSelectView,
  };

  const broadcastSnapshot = async () => {
    const { pages: currentPages, isSignedIn: signedIn } = stateRef.current;
    if (!signedIn || !isNoskaSpacesEnabled()) return;
    const { ackOpId, conflict, aiResult } = pendingAckRef.current;
    pendingAckRef.current = {};

    const tasks = extractSpaceTasks(currentPages);
    const focus = loadStoredFocus();
    const syncedAt = new Date().toISOString();
    lastSyncedAtRef.current = syncedAt;
    const snapshot: SpacesDataSnapshot = {
      tasks,
      notes: extractSpaceNotes(currentPages),
      calendarEvents: extractSpaceCalendarEvents(loadRawCalendarEvents(), tasks),
      focus,
      goals: computeGoalsProgress(tasks, focus, loadStoredGoals()),
      aiResult,
      ackOpId,
      conflict,
      syncedAt,
    };

    try {
      localStorage.setItem(SPACES_SNAPSHOT_STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
      // ignore quota errors
    }

    if (!isDesktop() || !isNoskaSpacesEnabled()) return;
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("spaces_broadcast_to_widgets", {
        event: SPACES_DATA_SYNC_EVENT,
        payload: snapshot,
      });
    } catch {
      // ignore when no widget windows or outside Tauri
    }
  };

  // Sync server-side kill switch + broadcast auth state; close widgets on logout or kill switch
  useEffect(() => {
    // Clear per-session / per-workspace transient caches on auth or workspace change
    dedupRef.current = new OpIdDeduplicator(500);
    pendingAckRef.current = {};

    const authPayload: SpacesAuthState = { signedIn: isSignedIn, userId };
    if (!isSignedIn) {
      lastSyncedAtRef.current = null;
      try {
        localStorage.removeItem(SPACES_SNAPSHOT_STORAGE_KEY);
      } catch {
        // ignore
      }
    }

    if (!isDesktop()) return;
    void (async () => {
      try {
        if (isSignedIn) {
          const killState = await syncNoskaSpacesServerFlag();
          if (!killState.enabled) {
            await closeAllSpaceWidgets().catch(() => {});
            return;
          }
        }
        if (!isNoskaSpacesEnabled()) return;
        const { invoke } = await import("@tauri-apps/api/core");
        await invoke("spaces_broadcast_to_widgets", {
          event: SPACES_AUTH_STATE_EVENT,
          payload: authPayload,
        });
        if (!isSignedIn) {
          await closeAllSpaceWidgets();
        }
      } catch {
        // ignore
      }
    })();
  }, [isSignedIn, userId, workspaceId]);

  // Coalesced hub -> widgets data sync whenever pages or workspace change
  useEffect(() => {
    if (!isSignedIn || !isNoskaSpacesEnabled()) return;
    const timer = window.setTimeout(() => {
      void broadcastSnapshot();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [pages, isSignedIn, workspaceId]);

  // Delta fetch on reconnect, window focus, or visibility resume
  useEffect(() => {
    if (!isSignedIn || !isNoskaSpacesEnabled()) return;
    let deltaTimer: number | null = null;
    const triggerDelta = () => {
      if (deltaTimer !== null) window.clearTimeout(deltaTimer);
      deltaTimer = window.setTimeout(() => {
        deltaTimer = null;
        void (async () => {
          const killState = await syncNoskaSpacesServerFlag();
          if (!killState.enabled) {
            await closeAllSpaceWidgets().catch(() => {});
            return;
          }
          await stateRef.current.onDeltaRefresh?.(lastSyncedAtRef.current);
          await broadcastSnapshot();
        })();
      }, 100);
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") triggerDelta();
    };
    window.addEventListener("online", triggerDelta);
    window.addEventListener("focus", triggerDelta);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      if (deltaTimer !== null) window.clearTimeout(deltaTimer);
      window.removeEventListener("online", triggerDelta);
      window.removeEventListener("focus", triggerDelta);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [isSignedIn, workspaceId]);

  // Listen for widget mutations and "Open in Noska" navigation requests
  // Re-binds cleanly on logout / workspace switch and tears down previous listeners.
  useEffect(() => {
    if (!isDesktop() || !isSignedIn || !isNoskaSpacesEnabled()) return;
    let disposed = false;
    const unlisteners: Array<() => void> = [];

    void (async () => {
      const { listen } = await import("@tauri-apps/api/event");
      if (disposed) return;

      const unlistenNav = await listen<{ view?: string | null; pageId?: string | null }>(
        SPACES_NAVIGATE_EVENT,
        (event) => {
          const { pageId, view } = event.payload ?? {};
          if (pageId) {
            stateRef.current.onSelectPage(pageId);
          } else if (view) {
            stateRef.current.onSelectView(view);
          }
        }
      );

      if (disposed) {
        unlistenNav();
        return;
      }

      const unlistenRequestSync = await listen("spaces://request-sync", () => {
        void broadcastSnapshot();
      });

      const unlistenMutation = await listen<SpacesMutationPayload>(
        SPACES_MUTATION_EVENT,
        (event) => {
          const payload = event.payload;
          if (!payload || !payload.opId) return;

          if (payload.type === "request-sync") {
            void broadcastSnapshot();
            return;
          }

          if (!stateRef.current.isSignedIn) return;
          if (!dedupRef.current.record(payload.opId)) return;

          pendingAckRef.current = { ackOpId: payload.opId };

          switch (payload.type) {
            case "toggle-task": {
              stateRef.current.onBlockPatch(payload.pageId, payload.blockId, {
                checked: payload.checked,
              });
              break;
            }
            case "update-task": {
              stateRef.current.onBlockPatch(payload.pageId, payload.blockId, payload.patch);
              break;
            }
            case "add-task": {
              const currentPages = stateRef.current.pages;
              const targetPage =
                (payload.pageId && currentPages.find((p) => p.id === payload.pageId && !p.trashed)) ||
                currentPages.find((p) => !p.trashed && (p.title || "").toLowerCase().includes("task")) ||
                currentPages.find((p) => !p.trashed);

              const newBlock = {
                id: `todo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                type: "todo",
                text: payload.text.trim(),
                checked: false,
                ...(payload.priority ? { priority: payload.priority } : {}),
                ...(payload.dueDate ? { dueDate: payload.dueDate } : {}),
              };

              if (targetPage) {
                const updatedPages = currentPages.map((p) =>
                  p.id === targetPage.id
                    ? {
                        ...p,
                        updatedAt: new Date().toISOString(),
                        blocks: [...(p.blocks ?? []), newBlock],
                      }
                    : p
                );
                stateRef.current.onCommitPages(updatedPages);
              } else {
                const newId = stateRef.current.onAddPage("blank");
                if (typeof newId === "string") {
                  stateRef.current.onUpdatePage(newId, {
                    title: "Quick Tasks",
                    blocks: [newBlock],
                  });
                }
              }
              break;
            }
            case "create-note": {
              const newId = stateRef.current.onAddPage("blank");
              if (typeof newId === "string") {
                stateRef.current.onUpdatePage(newId, {
                  title: payload.title?.trim() || "Quick Note",
                  blocks: bodyTextToBlocks(payload.body ?? ""),
                });
              }
              break;
            }
            case "update-note": {
              const existing = stateRef.current.pages.find((p) => p.id === payload.pageId);
              if (!existing) break;
              if (
                !payload.force &&
                hasNoteConflict(existing, payload.baseUpdatedAt, payload.baseVersion)
              ) {
                pendingAckRef.current = {
                  ackOpId: payload.opId,
                  conflict: {
                    opId: payload.opId,
                    pageId: payload.pageId,
                    reason: "This note was updated in another window.",
                  },
                };
                void broadcastSnapshot();
                return;
              }
              stateRef.current.onUpdatePage(payload.pageId, {
                title: payload.title,
                blocks: bodyTextToBlocks(payload.body),
                updatedAt: new Date().toISOString(),
              });
              break;
            }
            case "toggle-note-pin": {
              stateRef.current.onUpdatePage(payload.pageId, {
                favorited: payload.pinned,
              });
              break;
            }
            case "create-calendar-event": {
              const existing = loadRawCalendarEvents();
              existing.push({
                id: `user-evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                title: payload.title.trim(),
                startTime: payload.startTime,
                endTime: payload.endTime,
                category: payload.category || "Personal",
              });
              try {
                localStorage.setItem(CALENDAR_STORAGE_KEY, JSON.stringify(existing));
              } catch {
                // ignore
              }
              void broadcastSnapshot();
              break;
            }
            case "focus-start": {
              const current = loadStoredFocus();
              const mode = payload.mode ?? current.mode;
              const durationSec = payload.durationSec ?? current.durationSec ?? DEFAULT_FOCUS_DURATIONS[mode];
              const nowMs = Date.now();
              const remaining =
                current.status === "paused" && current.mode === mode
                  ? current.remainingOnPauseSec
                  : durationSec;
              const next: SpaceFocusState = {
                ...current,
                status: "running",
                mode,
                durationSec,
                startedAtMs: nowMs - (durationSec - remaining) * 1000,
                remainingOnPauseSec: remaining,
              };
              saveStoredFocus(next);
              void broadcastSnapshot();
              break;
            }
            case "focus-pause": {
              const current = loadStoredFocus();
              const remaining = computeFocusRemainingSec(current, Date.now());
              const next: SpaceFocusState = {
                ...current,
                status: "paused",
                startedAtMs: null,
                remainingOnPauseSec: remaining,
              };
              saveStoredFocus(next);
              void broadcastSnapshot();
              break;
            }
            case "focus-reset": {
              const current = loadStoredFocus();
              const mode = payload.mode ?? current.mode;
              const durationSec = payload.durationSec ?? DEFAULT_FOCUS_DURATIONS[mode];
              const next: SpaceFocusState = {
                ...current,
                status: "idle",
                mode,
                durationSec,
                startedAtMs: null,
                remainingOnPauseSec: durationSec,
              };
              saveStoredFocus(next);
              void broadcastSnapshot();
              break;
            }
            case "focus-complete": {
              const current = loadStoredFocus();
              if (current.lastCompletedStartedAtMs === payload.startedAtMs) break;
              const next: SpaceFocusState = {
                ...current,
                status: "idle",
                startedAtMs: null,
                remainingOnPauseSec: current.durationSec,
                completedToday: current.completedToday + 1,
                completedTotal: current.completedTotal + 1,
                lastCompletedStartedAtMs: payload.startedAtMs,
              };
              saveStoredFocus(next);
              void broadcastSnapshot();
              break;
            }
            case "update-goals": {
              const stored = loadStoredGoals();
              const next = {
                dailyTaskTarget: payload.dailyTaskTarget ?? stored.dailyTaskTarget ?? 5,
                weeklyTaskTarget: payload.weeklyTaskTarget ?? stored.weeklyTaskTarget ?? 20,
                dailyFocusTarget: payload.dailyFocusTarget ?? stored.dailyFocusTarget ?? 4,
                bonusProgress: Math.max(0, (stored.bonusProgress ?? 0) + (payload.bonusDelta ?? 0)),
              };
              try {
                localStorage.setItem(SPACES_GOALS_STORAGE_KEY, JSON.stringify(next));
              } catch {
                // ignore
              }
              void broadcastSnapshot();
              break;
            }
            case "ai-request": {
              const targetNote = payload.noteId
                ? extractSpaceNotes(stateRef.current.pages).find((n) => n.id === payload.noteId)
                : undefined;

              pendingAckRef.current = {
                ackOpId: payload.opId,
                aiResult: {
                  opId: payload.opId,
                  status: "pending",
                  mode: payload.mode,
                  text: "",
                },
              };
              void broadcastSnapshot();

              const { system, prompt } = buildUntrustedNotePrompt(
                payload.mode,
                payload.prompt,
                targetNote?.title,
                targetNote?.body
              );

              void aiManager
                .send({ system, prompt, maxTokens: 600 })
                .then((res) => {
                  const text = typeof res === "string" ? res : "";
                  pendingAckRef.current = {
                    ackOpId: payload.opId,
                    aiResult: {
                      opId: payload.opId,
                      status: "done",
                      mode: payload.mode,
                      text,
                      proposedTasks:
                        payload.mode === "extract-tasks" ? parseProposedTasks(text) : undefined,
                    },
                  };
                  void broadcastSnapshot();
                })
                .catch((err) => {
                  pendingAckRef.current = {
                    ackOpId: payload.opId,
                    aiResult: {
                      opId: payload.opId,
                      status: "error",
                      mode: payload.mode,
                      text: "",
                      error: err instanceof Error ? err.message : "AI request failed",
                    },
                  };
                  void broadcastSnapshot();
                });
              break;
            }
          }
        }
      );

      if (disposed) {
        unlistenNav();
        unlistenRequestSync();
        unlistenMutation();
      } else {
        unlisteners.push(unlistenNav, unlistenRequestSync, unlistenMutation);
      }
    })();

    return () => {
      disposed = true;
      unlisteners.forEach((fn) => fn());
    };
  }, [isSignedIn, workspaceId]);

  return null;
}
