import { supabase, getAuthUserId } from "../../lib/supabase";
import { DEFAULT_GRAPH_SETTINGS, type GraphSettings } from "./graphModel";

export interface SyncedGraphState {
  positions: Record<string, { x: number; y: number }>;
  settings: GraphSettings;
  updatedAt: string;
}

const FALLBACK_KEY_PREFIX = "noska_graph_state_v2:";

function fallbackKey(workspaceId: string): string {
  return `${FALLBACK_KEY_PREFIX}${workspaceId || "default"}`;
}

export function mergeSettings(partial?: Partial<GraphSettings> | null): GraphSettings {
  if (!partial) return DEFAULT_GRAPH_SETTINGS;
  return {
    ...DEFAULT_GRAPH_SETTINGS,
    ...partial,
    filters: {
      ...DEFAULT_GRAPH_SETTINGS.filters,
      ...(partial.filters ?? {}),
      edgeTypes: {
        ...DEFAULT_GRAPH_SETTINGS.filters.edgeTypes,
        ...(partial.filters?.edgeTypes ?? {}),
      },
    },
    display: {
      ...DEFAULT_GRAPH_SETTINGS.display,
      ...(partial.display ?? {}),
    },
    forces: {
      ...DEFAULT_GRAPH_SETTINGS.forces,
      ...(partial.forces ?? {}),
    },
    groups: Array.isArray(partial.groups) ? partial.groups : DEFAULT_GRAPH_SETTINGS.groups,
    clusterNames: partial.clusterNames ?? DEFAULT_GRAPH_SETTINGS.clusterNames,
    dismissedSuggestions: Array.isArray(partial.dismissedSuggestions)
      ? partial.dismissedSuggestions
      : DEFAULT_GRAPH_SETTINGS.dismissedSuggestions,
  };
}

export function readLocalGraphFallback(workspaceId = "default"): SyncedGraphState {
  try {
    const raw = localStorage.getItem(fallbackKey(workspaceId));
    if (!raw) {
      return { positions: {}, settings: DEFAULT_GRAPH_SETTINGS, updatedAt: new Date(0).toISOString() };
    }
    const parsed = JSON.parse(raw) as Partial<SyncedGraphState>;
    return {
      positions: parsed.positions && typeof parsed.positions === "object" ? parsed.positions : {},
      settings: mergeSettings(parsed.settings),
      updatedAt: parsed.updatedAt ?? new Date(0).toISOString(),
    };
  } catch {
    return { positions: {}, settings: DEFAULT_GRAPH_SETTINGS, updatedAt: new Date(0).toISOString() };
  }
}

export function writeLocalGraphFallback(workspaceId: string, state: SyncedGraphState): void {
  try {
    localStorage.setItem(fallbackKey(workspaceId), JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Loads graph layout + settings from Supabase `user_graph_state` (RLS-private per user).
 * Merges offline local additions without ever overwriting synced remote positions.
 */
export async function loadSyncedGraphState(workspaceId = "default"): Promise<SyncedGraphState> {
  const local = readLocalGraphFallback(workspaceId);
  try {
    const uid = await getAuthUserId();
    if (!uid || !supabase) return local;

    const sb = supabase as unknown as { from(t: string): any };
    const { data, error } = await sb
      .from("user_graph_state")
      .select("positions, settings, updated_at")
      .eq("user_id", uid)
      .eq("workspace_id", workspaceId)
      .maybeSingle();

    if (error || !data) {
      // Signed in with no remote row yet: seed remote from local if non-empty
      if (Object.keys(local.positions).length > 0) {
        await saveSyncedGraphState(workspaceId, local);
      }
      return local;
    }

    const remotePositions = (data.positions ?? {}) as Record<string, { x: number; y: number }>;
    // Merge: remote wins on every node it already has; local only fills missing nodes
    const mergedPositions: Record<string, { x: number; y: number }> = {
      ...local.positions,
      ...remotePositions,
    };

    const merged: SyncedGraphState = {
      positions: mergedPositions,
      settings: mergeSettings(data.settings as Partial<GraphSettings> | undefined),
      updatedAt: String(data.updated_at ?? new Date().toISOString()),
    };
    writeLocalGraphFallback(workspaceId, merged);
    return merged;
  } catch {
    return local;
  }
}

export async function saveSyncedGraphState(
  workspaceId: string,
  state: SyncedGraphState
): Promise<void> {
  writeLocalGraphFallback(workspaceId, state);
  try {
    const uid = await getAuthUserId();
    if (!uid || !supabase) return;
    const sb = supabase as unknown as { from(t: string): any };
    await sb.from("user_graph_state").upsert(
      {
        user_id: uid,
        workspace_id: workspaceId,
        positions: state.positions,
        settings: state.settings,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,workspace_id" }
    );
  } catch {
    // offline fallback already persisted locally
  }
}
