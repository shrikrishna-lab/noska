/**
 * Dialogue State / Focus Stack for cross-turn voice & UI context resolution.
 * Keeps transient in-memory state (never persisted to disk by default).
 */

export interface ListContext {
  kind: "inbox" | "pages" | "tasks" | "search" | "agents" | "automations";
  orderedIds: string[];
  /** Optional display labels parallel to orderedIds for spoken summaries. */
  labels?: Record<string, string>;
  focusedIndex: number;
}

export interface OpenItemContext {
  kind: "notification" | "comment_thread" | "page" | "agent_run" | "task";
  id: string;
  title?: string;
  pageId?: string;
  blockId?: string;
  commentId?: string;
  parentCommentId?: string;
  authorName?: string;
  canReply?: boolean;
  expiresAt: number;
}

export interface PendingDictationContext {
  targetKind: "inbox_reply" | "comment" | "editor_block";
  targetRef: {
    pageId: string;
    parentCommentId?: string;
    blockId?: string;
    notificationId?: string;
    recipientLabel?: string;
  };
  buffer: string;
  mode: "dictating" | "awaiting_send_confirm";
}

export interface PendingConfirmationContext {
  actionName: string;
  params: Record<string, unknown>;
  spokenPrompt: string;
  expiresAt: number;
}

export interface PendingDisambiguationContext {
  actionName: string;
  paramKey: string;
  baseParams: Record<string, unknown>;
  candidates: Array<{ id: string; label: string }>;
  spokenPrompt: string;
  expiresAt: number;
}

export interface UndoToken {
  actionName: string;
  undo: () => Promise<void>;
  label: string;
}

export interface FocusStackState {
  screen: { view: string; pageId?: string | null; modal?: string | null };
  workspaceId: string;
  listContext: ListContext | null;
  openItem: OpenItemContext | null;
  pendingDictation: PendingDictationContext | null;
  lastAction: { actionName: string; undoToken?: UndoToken; timestamp: number } | null;
  pendingConfirmation: PendingConfirmationContext | null;
  pendingDisambiguation: PendingDisambiguationContext | null;
}

const OPEN_ITEM_TTL_MS = 5 * 60_000;
const CONFIRMATION_TTL_MS = 25_000;

let state: FocusStackState = {
  screen: { view: "page", pageId: null, modal: null },
  workspaceId: "",
  listContext: null,
  openItem: null,
  pendingDictation: null,
  lastAction: null,
  pendingConfirmation: null,
  pendingDisambiguation: null,
};

const listeners = new Set<(s: FocusStackState) => void>();

function emit() {
  for (const fn of listeners) {
    try {
      fn(state);
    } catch {
      // listener error must not break state updates
    }
  }
}

export function getFocusStack(): FocusStackState {
  expireStaleContext();
  return state;
}

export function subscribeFocusStack(fn: (s: FocusStackState) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function expireStaleContext(now = Date.now()): void {
  let changed = false;
  if (state.openItem && state.openItem.expiresAt <= now) {
    state = { ...state, openItem: null };
    changed = true;
  }
  if (state.pendingConfirmation && state.pendingConfirmation.expiresAt <= now) {
    state = { ...state, pendingConfirmation: null };
    changed = true;
  }
  if (state.pendingDisambiguation && state.pendingDisambiguation.expiresAt <= now) {
    state = { ...state, pendingDisambiguation: null };
    changed = true;
  }
  if (changed) emit();
}

export function setScreenContext(
  screen: { view: string; pageId?: string | null; modal?: string | null },
  workspaceId?: string,
): void {
  const prevView = state.screen.view;
  const prevPage = state.screen.pageId;
  const navigatedAway =
    prevView !== screen.view || (screen.view === "page" && prevPage && prevPage !== screen.pageId);

  // Preserve openItem when navigating from inbox -> target page of that notification
  const keepOpenItem =
    state.openItem &&
    state.openItem.kind === "notification" &&
    screen.view === "page" &&
    state.openItem.pageId === screen.pageId;

  state = {
    ...state,
    screen,
    workspaceId: workspaceId ?? state.workspaceId,
    listContext: prevView !== screen.view && !keepOpenItem ? null : state.listContext,
    openItem: navigatedAway && !keepOpenItem ? null : state.openItem,
  };
  emit();
}

export function setListContext(listContext: ListContext | null): void {
  state = { ...state, listContext };
  emit();
}

export function setOpenItem(item: Omit<OpenItemContext, "expiresAt"> | null): void {
  state = {
    ...state,
    openItem: item ? { ...item, expiresAt: Date.now() + OPEN_ITEM_TTL_MS } : null,
  };
  emit();
}

export function moveListFocus(delta: -1 | 1): { id: string; index: number } | null {
  const list = state.listContext;
  if (!list || list.orderedIds.length === 0) return null;
  const base = list.focusedIndex < 0 ? (delta > 0 ? -1 : list.orderedIds.length) : list.focusedIndex;
  const next = Math.max(0, Math.min(list.orderedIds.length - 1, base + delta));
  state = {
    ...state,
    listContext: { ...list, focusedIndex: next },
  };
  emit();
  return { id: list.orderedIds[next], index: next };
}

export function startDictation(dictation: PendingDictationContext): void {
  state = { ...state, pendingDictation: dictation };
  emit();
}

export function appendDictation(text: string): string {
  if (!state.pendingDictation) return "";
  const sep = state.pendingDictation.buffer && !state.pendingDictation.buffer.endsWith(" ") ? " " : "";
  const next = `${state.pendingDictation.buffer}${sep}${text.trim()}`.trim();
  state = {
    ...state,
    pendingDictation: { ...state.pendingDictation, buffer: next },
  };
  emit();
  return next;
}

export function setDictationBuffer(buffer: string, mode?: PendingDictationContext["mode"]): void {
  if (!state.pendingDictation) return;
  state = {
    ...state,
    pendingDictation: {
      ...state.pendingDictation,
      buffer,
      mode: mode ?? state.pendingDictation.mode,
    },
  };
  emit();
}

export function clearDictation(): void {
  if (!state.pendingDictation) return;
  state = { ...state, pendingDictation: null };
  emit();
}

export function setLastAction(actionName: string, undoToken?: UndoToken): void {
  state = {
    ...state,
    lastAction: { actionName, undoToken, timestamp: Date.now() },
  };
  emit();
}

export function setPendingConfirmation(
  actionName: string,
  params: Record<string, unknown>,
  spokenPrompt: string,
): void {
  state = {
    ...state,
    pendingConfirmation: {
      actionName,
      params,
      spokenPrompt,
      expiresAt: Date.now() + CONFIRMATION_TTL_MS,
    },
  };
  emit();
}

export function clearPendingConfirmation(): void {
  if (!state.pendingConfirmation) return;
  state = { ...state, pendingConfirmation: null };
  emit();
}

export function setPendingDisambiguation(
  actionName: string,
  paramKey: string,
  baseParams: Record<string, unknown>,
  candidates: Array<{ id: string; label: string }>,
  spokenPrompt: string,
): void {
  state = {
    ...state,
    pendingDisambiguation: {
      actionName,
      paramKey,
      baseParams,
      candidates,
      spokenPrompt,
      expiresAt: Date.now() + CONFIRMATION_TTL_MS,
    },
  };
  emit();
}

export function clearPendingDisambiguation(): void {
  if (!state.pendingDisambiguation) return;
  state = { ...state, pendingDisambiguation: null };
  emit();
}

export function resetFocusStack(): void {
  state = {
    screen: { view: "page", pageId: null, modal: null },
    workspaceId: "",
    listContext: null,
    openItem: null,
    pendingDictation: null,
    lastAction: null,
    pendingConfirmation: null,
    pendingDisambiguation: null,
  };
  emit();
}
