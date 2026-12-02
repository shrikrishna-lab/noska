/**
 * Frontend client for Noska Spaces floating desktop widgets.
 * Wraps Tauri IPC commands with safe web fallbacks and feature-flag gating.
 */

import { isDesktop } from "../../platform";
import { getAllWidgetDefinitions } from "../../platform/widgets/registry";

export type SpaceWidgetType = string;

export interface SpaceWidgetConfig {
  id: string;
  widgetType: SpaceWidgetType;
  title: string;
  enabled: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  alwaysOnTop: boolean;
  skipTaskbar: boolean;
  opacity: number;
  clickThrough: boolean;
  settings: Record<string, unknown>;
}

export interface SpacesLayout {
  deviceId: string;
  widgets: SpaceWidgetConfig[];
}

export interface SpaceCatalogItem {
  type: SpaceWidgetType;
  name: string;
  description: string;
  defaultSize: string;
  accentHint: string;
  category?: string;
}

const SIZE_LABEL: Record<string, string> = {
  small: "280 × 280",
  medium: "340 × 360",
  large: "440 × 420",
  wide: "520 × 340",
};

/** Unified desktop widget catalog: platform registry widgets + legacy Spaces shortcuts. */
export function getUnifiedSpaceCatalog(): SpaceCatalogItem[] {
  const legacyById = new Map(SPACE_CATALOG.map((item) => [item.type, item]));
  const items: SpaceCatalogItem[] = [];
  const seen = new Set<string>();

  for (const def of getAllWidgetDefinitions()) {
    seen.add(def.id);
    items.push({
      type: def.id,
      name: def.name,
      description: def.description,
      defaultSize: SIZE_LABEL[def.defaultSize] ?? "320 × 360",
      accentHint: def.category,
      category: def.category,
    });
  }

  for (const [id, item] of legacyById.entries()) {
    if (!seen.has(id)) items.push(item);
  }
  return items;
}

export const SPACE_CATALOG: SpaceCatalogItem[] = [
  {
    type: "tasks",
    name: "Tasks",
    description: "Today & overdue checklist, quick add, and instant completion synced with your workspace.",
    defaultSize: "320 × 400",
    accentHint: "Today & Overdue",
  },
  {
    type: "notes",
    name: "Quick Notes",
    description: "Instant scratchpad with debounced autosave, pin toggle, and 1-click open in full editor.",
    defaultSize: "340 × 380",
    accentHint: "Autosaved",
  },
  {
    type: "calendar",
    name: "Calendar",
    description: "Compact agenda & month view from your pages, due tasks, spaced reviews, and local events.",
    defaultSize: "340 × 420",
    accentHint: "Agenda + Month",
  },
  {
    type: "focus",
    name: "Focus Timer",
    description: "Timestamp-backed Pomodoro timer that survives restarts and sleep with native alerts.",
    defaultSize: "280 × 260",
    accentHint: "Pomodoro",
  },
  {
    type: "goals",
    name: "Goals",
    description: "Track daily and weekly progress from your workspace habits and goal targets.",
    defaultSize: "320 × 300",
    accentHint: "Daily & Weekly",
  },
  {
    type: "ai",
    name: "Noska AI",
    description: "Compact BYOK assistant via ai-proxy to summarize notes and turn notes into tasks.",
    defaultSize: "360 × 440",
    accentHint: "ai-proxy",
  },
];

export const SPACES_LOCAL_FLAG_KEY = "noska_flag_spaces_v1";
export const SPACES_SERVER_FLAG_KEY = "noska_spaces_server_enabled_v1";
export const SPACES_SERVER_REASON_KEY = "noska_spaces_server_reason_v1";

/**
 * Checks whether Noska Spaces is enabled.
 * Precedence:
 *  1. Server-side kill switch (`ai_kill_switches` where `scope = 'noska_spaces'`, `enabled = false`)
 *     disables the feature for all users.
 *  2. Local override (`localStorage["noska_flag_spaces_v1"] = "false" | "0"`) disables locally.
 */
export function isNoskaSpacesEnabled(): boolean {
  try {
    const serverEnabled = localStorage.getItem(SPACES_SERVER_FLAG_KEY);
    if (serverEnabled === "false") return false;
    const localFlag = localStorage.getItem(SPACES_LOCAL_FLAG_KEY);
    if (localFlag === "false" || localFlag === "0") return false;
  } catch {
    // ignore
  }
  return true;
}

export function getNoskaSpacesKillReason(): string | null {
  try {
    if (localStorage.getItem(SPACES_SERVER_FLAG_KEY) === "false") {
      return localStorage.getItem(SPACES_SERVER_REASON_KEY) || "Noska Spaces is temporarily disabled.";
    }
  } catch {
    // ignore
  }
  return null;
}

/**
 * Syncs the server-side kill switch from `public.ai_kill_switches` (scope = 'noska_spaces').
 * Safe to call offline or before auth — keeps the last known server state on network error.
 */
export async function syncNoskaSpacesServerFlag(): Promise<{ enabled: boolean; reason?: string }> {
  try {
    const { supabase } = await import("../../lib/supabase");
    // `ai_kill_switches` is defined in migration 20261127010000 and may not be in generated Database types yet.
    const { data, error } = await (supabase as unknown as {
      from: (table: string) => {
        select: (cols: string) => {
          eq: (col: string, val: string) => {
            maybeSingle: () => Promise<{
              data: { enabled?: boolean; reason?: string | null } | null;
              error: unknown;
            }>;
          };
        };
      };
    })
      .from("ai_kill_switches")
      .select("enabled,reason")
      .eq("scope", "noska_spaces")
      .maybeSingle();

    if (error) {
      return { enabled: isNoskaSpacesEnabled() };
    }

    const enabled = data ? data.enabled !== false : true;
    const reason = typeof data?.reason === "string" ? data.reason : undefined;
    try {
      localStorage.setItem(SPACES_SERVER_FLAG_KEY, enabled ? "true" : "false");
      if (reason) localStorage.setItem(SPACES_SERVER_REASON_KEY, reason);
      else localStorage.removeItem(SPACES_SERVER_REASON_KEY);
    } catch {
      // ignore storage errors
    }
    return { enabled, reason };
  } catch {
    return { enabled: isNoskaSpacesEnabled() };
  }
}

async function invokeTauri<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  if (!isDesktop()) {
    throw new Error("Noska Spaces floating windows require the Noska Desktop app.");
  }
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(cmd, args);
}

export async function getSpacesLayout(): Promise<SpacesLayout> {
  if (!isDesktop()) {
    return { deviceId: "web-preview", widgets: [] };
  }
  return invokeTauri<SpacesLayout>("spaces_get_layout");
}

export async function openSpaceWidget(
  widgetType: SpaceWidgetType,
  title?: string,
  id?: string,
): Promise<SpaceWidgetConfig> {
  return invokeTauri<SpaceWidgetConfig>("spaces_open_widget", { widgetType, title, id });
}

export async function closeSpaceWidget(
  widgetType: SpaceWidgetType,
  id: string,
  remove = false,
): Promise<void> {
  return invokeTauri<void>("spaces_close_widget", { widgetType, id, remove });
}

export async function closeAllSpaceWidgets(): Promise<void> {
  return invokeTauri<void>("spaces_close_all_widgets");
}

export async function restoreSpaceSession(): Promise<SpaceWidgetConfig[]> {
  return invokeTauri<SpaceWidgetConfig[]>("spaces_restore_session");
}

export async function updateSpaceWidgetOptions(
  widgetType: SpaceWidgetType,
  id: string,
  opts: {
    alwaysOnTop?: boolean;
    skipTaskbar?: boolean;
    opacity?: number;
    clickThrough?: boolean;
    settings?: Record<string, unknown>;
  },
): Promise<SpaceWidgetConfig> {
  return invokeTauri<SpaceWidgetConfig>("spaces_update_widget_options", {
    widgetType,
    id,
    alwaysOnTop: opts.alwaysOnTop,
    skipTaskbar: opts.skipTaskbar,
    opacity: opts.opacity,
    clickThrough: opts.clickThrough,
    settings: opts.settings,
  });
}
