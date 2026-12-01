/**
 * Custom Widgets Store & Validation — declarative JSON widget definitions
 * persisted per-user in `public.user_widgets` via RLS-enforced RPCs, with a
 * localStorage mirror for instant startup.
 */
import { supabase } from "../../lib/supabase";
import type { WidgetSize } from "./types";

export const CUSTOM_WIDGET_SOURCES = [
  "pages",
  "tasks",
  "databases",
  "focus",
  "streaks",
  "calendar",
] as const;

export type CustomWidgetSource = (typeof CUSTOM_WIDGET_SOURCES)[number];

export const CUSTOM_WIDGET_VISUALIZATIONS = [
  "metric",
  "ring",
  "chart",
  "list",
  "countdown",
] as const;

export type CustomWidgetVisualization = (typeof CUSTOM_WIDGET_VISUALIZATIONS)[number];

export interface CustomWidgetConfig {
  accentColor?: string;
  filterStatus?: "all" | "open" | "done";
  limit?: number;
  targetDate?: string;
  label?: string;
  goal?: number;
}

export interface CustomWidgetRecord {
  id: string;
  user_id?: string;
  workspace_id: string;
  name: string;
  description: string;
  data_source: CustomWidgetSource;
  visualization: CustomWidgetVisualization;
  default_size: WidgetSize;
  config: CustomWidgetConfig;
  version: number;
  created_at?: string;
  updated_at?: string;
}

export interface CreateCustomWidgetInput {
  name: string;
  description?: string;
  data_source: CustomWidgetSource;
  visualization: CustomWidgetVisualization;
  default_size?: WidgetSize;
  config?: CustomWidgetConfig;
  workspace_id?: string;
}

const LOCAL_CACHE_KEY = "noska:custom-widgets:v1";

export function customWidgetRegistryId(id: string): string {
  return id.startsWith("custom:") ? id : `custom:${id}`;
}

export function isCustomWidgetId(widgetId: string): boolean {
  return widgetId.startsWith("custom:");
}

export function sanitizeCustomConfig(raw: Record<string, unknown> | undefined): CustomWidgetConfig {
  if (!raw || typeof raw !== "object") return {};
  const clean: CustomWidgetConfig = {};
  if (typeof raw.accentColor === "string" && /^#[0-9a-fA-F]{3,8}$/.test(raw.accentColor.trim())) {
    clean.accentColor = raw.accentColor.trim();
  }
  if (raw.filterStatus === "all" || raw.filterStatus === "open" || raw.filterStatus === "done") {
    clean.filterStatus = raw.filterStatus;
  }
  if (typeof raw.limit === "number" && Number.isFinite(raw.limit)) {
    clean.limit = Math.min(20, Math.max(1, Math.floor(raw.limit)));
  }
  if (typeof raw.targetDate === "string" && raw.targetDate.trim().length <= 32) {
    clean.targetDate = raw.targetDate.trim();
  }
  if (typeof raw.label === "string" && raw.label.trim().length <= 80) {
    clean.label = raw.label.trim();
  }
  if (typeof raw.goal === "number" && Number.isFinite(raw.goal) && raw.goal > 0) {
    clean.goal = Math.min(10000, Math.floor(raw.goal));
  }
  return clean;
}

export function readCachedCustomWidgets(): CustomWidgetRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CustomWidgetRecord[]) : [];
  } catch {
    return [];
  }
}

function writeCachedCustomWidgets(rows: CustomWidgetRecord[]): void {
  try {
    localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(rows));
  } catch {
    /* ignore storage quota */
  }
}

type TypedRpc = <T>(
  fn: string,
  args?: Record<string, unknown>,
) => Promise<{ data: T | null; error: { message?: string } | null }>;

const callRpc: TypedRpc = (fn, args) =>
  (supabase.rpc as unknown as TypedRpc)(fn, args);

export async function fetchUserWidgets(workspaceId?: string): Promise<CustomWidgetRecord[]> {
  const { data, error } = await callRpc<CustomWidgetRecord[]>("list_user_widgets", {
    p_workspace_id: workspaceId ?? null,
  });
  if (error || !Array.isArray(data)) {
    return readCachedCustomWidgets();
  }
  const rows = data as unknown as CustomWidgetRecord[];
  writeCachedCustomWidgets(rows);
  return rows;
}

export async function createUserWidget(input: CreateCustomWidgetInput): Promise<CustomWidgetRecord> {
  const name = input.name.trim();
  if (!name) throw new Error("Widget name is required.");
  if (!CUSTOM_WIDGET_SOURCES.includes(input.data_source)) {
    throw new Error("Unsupported data source.");
  }
  if (!CUSTOM_WIDGET_VISUALIZATIONS.includes(input.visualization)) {
    throw new Error("Unsupported visualization.");
  }
  const { data, error } = await callRpc<CustomWidgetRecord>("create_user_widget", {
    p_name: name,
    p_description: (input.description ?? "").trim(),
    p_data_source: input.data_source,
    p_visualization: input.visualization,
    p_default_size: input.default_size ?? "medium",
    p_config: sanitizeCustomConfig(input.config as Record<string, unknown> | undefined),
    p_workspace_id: input.workspace_id ?? "personal",
  });
  if (error || !data) {
    throw new Error(error?.message || "Failed to create custom widget.");
  }
  const created = data as unknown as CustomWidgetRecord;
  const cached = readCachedCustomWidgets().filter((w) => w.id !== created.id);
  writeCachedCustomWidgets([created, ...cached]);
  return created;
}

export async function updateUserWidget(
  id: string,
  patch: Partial<CreateCustomWidgetInput>,
): Promise<CustomWidgetRecord> {
  const cleanId = id.replace(/^custom:/, "");
  const { data, error } = await callRpc<CustomWidgetRecord>("update_user_widget", {
    p_id: cleanId,
    p_name: patch.name?.trim() ?? null,
    p_description: patch.description?.trim() ?? null,
    p_data_source: patch.data_source ?? null,
    p_visualization: patch.visualization ?? null,
    p_default_size: patch.default_size ?? null,
    p_config: patch.config
      ? sanitizeCustomConfig(patch.config as Record<string, unknown>)
      : null,
  });
  if (error || !data) {
    throw new Error(error?.message || "Failed to update custom widget.");
  }
  const updated = data as unknown as CustomWidgetRecord;
  const cached = readCachedCustomWidgets().map((w) => (w.id === updated.id ? updated : w));
  writeCachedCustomWidgets(cached);
  return updated;
}

export async function deleteUserWidget(id: string): Promise<boolean> {
  const cleanId = id.replace(/^custom:/, "");
  const { data, error } = await callRpc<boolean>("delete_user_widget", { p_id: cleanId });
  if (error) {
    throw new Error(error.message || "Failed to delete custom widget.");
  }
  const cached = readCachedCustomWidgets().filter((w) => w.id !== cleanId);
  writeCachedCustomWidgets(cached);
  return Boolean(data);
}
