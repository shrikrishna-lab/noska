import { supabase } from "./supabase";

const STUDIO_STATE_KEYS = [
  "noska_studio_custom_skills",
  "noska_studio_custom_categories",
  "noska_studio_category_order",
  "noska_studio_skill_order",
  "noska_studio_skill_moves",
  "noska_studio_category_renames",
  "noska_studio_hidden_categories",
  "noska_studio_settings",
  "noska_orchestrator_settings",
  "noska_studio_project_memory",
  "noska_studio_user_style",
  "noska_harness_feedback_v1",
  "noska_skill_analytics_v2",
] as const;

export type StudioStateSnapshot = Record<string, unknown>;

let syncTimer: ReturnType<typeof setTimeout> | null = null;

function readStudioSnapshot(): StudioStateSnapshot {
  const out: StudioStateSnapshot = {};
  if (typeof localStorage === "undefined") return out;
  for (const key of STUDIO_STATE_KEYS) {
    try {
      const raw = localStorage.getItem(key);
      if (raw !== null) {
        out[key] = JSON.parse(raw);
      }
    } catch {
      // ignore malformed entries
    }
  }
  return out;
}

export async function pushStudioStateToDbNow(): Promise<boolean> {
  try {
    const { data: userData } = await supabase.auth.getUser();
    const userId = userData?.user?.id;
    if (!userId) return false;

    const snapshot = readStudioSnapshot();
    const { error } = await (supabase as unknown as {
      from: (t: string) => {
        upsert: (
          row: Record<string, unknown>,
          opts?: { onConflict?: string },
        ) => Promise<{ error: unknown }>;
      };
    })
      .from("user_settings")
      .upsert(
        {
          user_id: userId,
          studio_state: snapshot,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" },
      );

    return !error;
  } catch {
    return false;
  }
}

export function scheduleStudioDbSync(): void {
  if (typeof window === "undefined") return;
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    syncTimer = null;
    void pushStudioStateToDbNow();
  }, 400);
}

export async function hydrateStudioStateFromDb(): Promise<boolean> {
  try {
    if (typeof localStorage === "undefined") return false;
    const { data: userData } = await supabase.auth.getUser();
    const userId = userData?.user?.id;
    if (!userId) return false;

    const { data, error } = await (supabase as unknown as {
      from: (t: string) => {
        select: (cols: string) => {
          eq: (col: string, val: string) => {
            maybeSingle: () => Promise<{ data: { studio_state?: unknown } | null; error: unknown }>;
          };
        };
      };
    })
      .from("user_settings")
      .select("studio_state")
      .eq("user_id", userId)
      .maybeSingle();

    if (error || !data?.studio_state || typeof data.studio_state !== "object") {
      return false;
    }

    const remote = data.studio_state as Record<string, unknown>;
    let applied = false;
    for (const key of STUDIO_STATE_KEYS) {
      if (key in remote && remote[key] !== undefined) {
        localStorage.setItem(key, JSON.stringify(remote[key]));
        applied = true;
      }
    }
    return applied;
  } catch {
    return false;
  }
}
