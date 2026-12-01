import { supabase } from "./supabase";
import type { RealtimeChannel } from "@supabase/supabase-js";
import type { CollaborationStatus } from "../../types/enums";

export interface CollabUser {
  userId: string;
  userName: string;
  userAvatar: string;
  userColor: string;
}

interface PresenceTrackPayload extends CollabUser {
  pageId: string;
  status: CollaborationStatus | string;
  currentBlockId?: string | null;
  onlineAt: number;
}

interface PresenceUser extends Partial<CollabUser> {
  id: string;
  [key: string]: unknown;
}

/** Payload shapes broadcast/emitted per event name — kept as a lookup
 * record rather than a strict discriminated union, since `_emit`/`on` are
 * called generically by event-name string throughout this file and the
 * event name itself is what selects the shape (not a `type` field on the
 * payload, as a discriminated union would expect). */
interface CollabEventMap {
  "workspace:join": Record<string, never>;
  "workspace:leave": Record<string, never>;
  "presence:sync": { pageId: string; users: PresenceUser[] };
  "presence:join": { pageId: string; user: PresenceUser };
  "presence:leave": { pageId: string; userId: string };
  "block:edit": { pageId: string; userId: string; blockId: string; [key: string]: unknown };
  "block:edit-stop": { pageId: string; userId: string; blockId: string; [key: string]: unknown };
  "typing": { pageId: string; userId: string; userName?: string; userAvatar?: string; userColor?: string; [key: string]: unknown };
}

type CollabEventName = keyof CollabEventMap;
type CollabListener<E extends CollabEventName> = (data: CollabEventMap[E]) => void;

class RealtimeCollab {
  private channels = new Map<string, RealtimeChannel>();
  private userId: string | null = null;
  private userName: string | null = null;
  private userAvatar: string | null = null;
  private userColor: string | null = null;
  private listeners = new Map<string, Set<(data: unknown) => void>>();
  private _joinedWorkspace = false;
  /** Per-page join refcount: usePresence and session.ts may both
   * join the same page — channels must survive until the LAST consumer
   * leaves, not the first. */
  private _pageRefs = new Map<string, number>();
  private _lastTypingSend = 0;
  private static readonly TYPING_THROTTLE_MS = 1000;

  private static _getColor(id: string): string {
    const colors = [
      "#7c3aed", "#ec4899", "#06b6d4", "#f59e0b", "#10b981",
      "#ef4444", "#8b5cf6", "#14b8a6", "#f97316", "#6366f1",
    ];
    let hash = 0;
    for (let i = 0; i < id.length; i++) hash = (hash << 5) - hash + id.charCodeAt(i);
    return colors[Math.abs(hash) % colors.length];
  }

  initUser(userId: string | null, userName: string | null, userAvatar: string | null): void {
    this.userId = userId || `anon-${Math.random().toString(36).slice(2, 11)}`;
    this.userName = userName || "Anonymous";
    this.userAvatar = userAvatar || "👤";
    this.userColor = RealtimeCollab._getColor(this.userId);
    const stored = localStorage.getItem("noska_workspace_joined");
    this._joinedWorkspace = stored === "true";
  }

  getUser(): CollabUser {
    return {
      userId: this.userId as string,
      userName: this.userName as string,
      userAvatar: this.userAvatar as string,
      userColor: this.userColor as string,
    };
  }

  /** Identity fields merged into every broadcast payload so receivers can
   * render names/colors without a second presence lookup. */
  private _identity(): CollabUser {
    return {
      userId: this.userId as string,
      userName: this.userName as string,
      userAvatar: this.userAvatar as string,
      userColor: this.userColor as string,
    };
  }

  isJoined(): boolean {
    return this._joinedWorkspace;
  }

  joinWorkspace(): void {
    this._joinedWorkspace = true;
    localStorage.setItem("noska_workspace_joined", "true");
    this._emit("workspace:join", {});
  }

  leaveWorkspace(): void {
    this._joinedWorkspace = false;
    localStorage.setItem("noska_workspace_joined", "false");
    this.destroy();
    this._emit("workspace:leave", {});
  }

  private _channel(key: string): RealtimeChannel | undefined {
    return this.channels.get(key);
  }
  private _setChannel(key: string, ch: RealtimeChannel): void {
    this.channels.set(key, ch);
  }
  private _delChannel(key: string): void {
    const ch = this.channels.get(key);
    if (ch) supabase.removeChannel(ch);
    this.channels.delete(key);
  }

  on<E extends CollabEventName>(event: E, cb: CollabListener<E>): () => void {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event)!.add(cb as (data: unknown) => void);
    return () => this.listeners.get(event)?.delete(cb as (data: unknown) => void);
  }

  private _emit<E extends CollabEventName>(event: E, data: CollabEventMap[E]): void {
    this.listeners.get(event)?.forEach((cb) => {
      try {
        cb(data);
      } catch (e) {
        console.warn("realtimeCollab: listener error", e);
      }
    });
  }

  joinPage(pageId: string): void {
    if (!this._joinedWorkspace) return;
    // Refcount: if another consumer already joined this page, keep channels
    // alive and just bump the count instead of tearing them down early.
    if (this._channel(`presence:${pageId}`) && this._channel(`broadcast:${pageId}`)) {
      this._pageRefs.set(pageId, (this._pageRefs.get(pageId) ?? 0) + 1);
      return;
    }
    this._pageRefs.set(pageId, Math.max(this._pageRefs.get(pageId) ?? 0, 1));

    const pres = supabase.channel(`presence:${pageId}`, {
      config: { presence: { key: this.userId as string } },
    });

    pres.on("presence", { event: "sync" }, () => {
      const state = pres.presenceState<PresenceUser>();
      const users = Object.entries(state).map(([id, sessions]) => ({ id, ...sessions[0] }));
      this._emit("presence:sync", { pageId, users });
    });

    pres.on("presence", { event: "join" }, ({ key, newPresences }) => {
      this._emit("presence:join", { pageId, user: { id: key, ...(newPresences[0] as object) } });
    });

    pres.on("presence", { event: "leave" }, ({ key }) => {
      this._emit("presence:leave", { pageId, userId: key });
    });

    pres.subscribe(async (status) => {
      if (status === "SUBSCRIBED") {
        try {
          // Full identity — consumers (usePresenceUsers, CollabPresenceBar,
          // CollabPanel People tab) read userName/userAvatar/userColor directly.
          const payload: PresenceTrackPayload = {
            ...this._identity(),
            pageId,
            status: "viewing",
            currentBlockId: null,
            onlineAt: Date.now(),
          };
          await pres.track(payload);
        } catch (e) {
          console.warn("realtimeCollab: track failed", e);
        }
      }
    });

    this._setChannel(`presence:${pageId}`, pres);

    const bc = supabase.channel(`broadcast:${pageId}`);

    bc.on("broadcast", { event: "block:edit" }, ({ payload }) => {
      if (payload.userId !== this.userId) this._emit("block:edit", { pageId, ...payload });
    });

    bc.on("broadcast", { event: "block:edit-stop" }, ({ payload }) => {
      if (payload.userId !== this.userId) this._emit("block:edit-stop", { pageId, ...payload });
    });

    bc.on("broadcast", { event: "typing" }, ({ payload }) => {
      if (payload.userId !== this.userId) this._emit("typing", { pageId, ...payload });
    });

    bc.subscribe((status) => {
      if (status === "SUBSCRIBED") return;
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        console.warn(`realtimeCollab: broadcast channel ${pageId} subscription failed: ${status}`);
      }
    });
    this._setChannel(`broadcast:${pageId}`, bc);
  }

  leavePage(pageId: string): void {
    const remaining = (this._pageRefs.get(pageId) ?? 1) - 1;
    if (remaining > 0) {
      this._pageRefs.set(pageId, remaining);
      return;
    }
    this._pageRefs.delete(pageId);
    this._delChannel(`presence:${pageId}`);
    this._delChannel(`broadcast:${pageId}`);
  }

  async updateStatus(pageId: string, status: string, blockId: string | null = null): Promise<void> {
    const ch = this._channel(`presence:${pageId}`);
    if (!ch) return;
    try {
      const payload: PresenceTrackPayload = {
        userId: this.userId as string,
        userName: this.userName as string,
        userAvatar: this.userAvatar as string,
        userColor: this.userColor as string,
        pageId,
        status,
        currentBlockId: blockId,
        onlineAt: Date.now(),
      };
      await ch.track(payload);
    } catch (e) {
      console.warn("realtimeCollab: status track failed", e);
    }
  }

  sendBlockEditStop(pageId: string, blockId: string): void {
    const ch = this._channel(`broadcast:${pageId}`);
    if (!ch) return;
    // Minimal payload
    ch.send({
      type: "broadcast",
      event: "block:edit-stop",
      payload: { userId: this.userId, blockId },
    }).catch((e) => {
      console.warn("realtimeCollab: sendBlockEditStop failed", e);
    });
  }

  getPresenceUsers(pageId: string): PresenceUser[] {
    const ch = this._channel(`presence:${pageId}`);
    if (!ch) return [];
    const state = ch.presenceState();
    return Object.entries(state).map(([key, entries]) => ({
      id: key,
      ...((entries[0] as Record<string, unknown>) || {}),
    }));
  }

  sendTyping(pageId: string): void {
    const now = Date.now();
    if (now - this._lastTypingSend < RealtimeCollab.TYPING_THROTTLE_MS) return;
    this._lastTypingSend = now;
    const ch = this._channel(`broadcast:${pageId}`);
    if (!ch) return;
    ch.send({
      type: "broadcast",
      event: "typing",
      payload: { ...this._identity() },
    }).catch((e) => {
      console.warn("realtimeCollab: sendTyping failed", e);
    });
  }

  destroy(): void {
    for (const key of this.channels.keys()) this._delChannel(key);
    this.channels.clear();
    this._pageRefs.clear();
    this.listeners.clear();
  }
}

const realtimeInstance = new RealtimeCollab();

export const realtimeCollab = realtimeInstance;
