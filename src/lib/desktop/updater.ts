// Auto-update plumbing (Tauri updater). Dev builds never touch production
// update infrastructure; release builds check the signed latest.json manifest
// published alongside GitHub releases.

import { isDesktop } from "./platform";

export const UPDATE_CHECK_TIMEOUT_MS = 10_000;

export interface AppUpdate {
  version: string;
  notes?: string;
  install: () => Promise<void>;
}

interface RawUpdate {
  version: string;
  body?: string;
  downloadAndInstall: () => Promise<void>;
}

export interface CheckForUpdateOptions {
  timeoutMs?: number;
  checkFn?: () => Promise<RawUpdate | null>;
  windowLabel?: string;
  isOnline?: boolean;
  skipDevGuard?: boolean;
}

async function resolveCurrentWindowLabel(): Promise<string> {
  try {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    return getCurrentWindow().label;
  } catch {
    return "main";
  }
}

export async function checkForUpdate(options: CheckForUpdateOptions = {}): Promise<AppUpdate | null> {
  if (!isDesktop()) return null;
  if (import.meta.env.DEV && !options.skipDevGuard) return null;

  const label = options.windowLabel ?? (await resolveCurrentWindowLabel());
  if (label.startsWith("widget-")) {
    throw new Error("Update checks are only permitted from the main Noska window.");
  }

  const online =
    options.isOnline ?? (typeof navigator !== "undefined" ? navigator.onLine : true);
  if (!online) {
    throw new Error("You are offline. Connect to the internet to check for updates.");
  }

  const timeoutMs = options.timeoutMs ?? UPDATE_CHECK_TIMEOUT_MS;
  const runCheck =
    options.checkFn ??
    (async () => {
      const { check } = await import("@tauri-apps/plugin-updater");
      return (await check()) as RawUpdate | null;
    });

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error("Update check timed out. Check your connection and try again."));
    }, timeoutMs);
  });

  let update: RawUpdate | null;
  try {
    update = await Promise.race([runCheck(), timeoutPromise]);
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err ?? "Update check failed.");
    if (/404|not found|valid release json/i.test(raw)) {
      throw new Error("No update release manifest published yet for this channel.");
    }
    throw err instanceof Error ? err : new Error(raw || "Update check failed.");
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }

  if (!update) return null;
  return {
    version: update.version,
    notes: update.body,
    install: async () => {
      if (update.body) {
        try {
          localStorage.setItem("noska_pending_update_notes", update.body);
        } catch {}
      }
      if (update.version) {
        try {
          localStorage.setItem("noska_pending_update_version", update.version);
        } catch {}
      }
      await update.downloadAndInstall();
      const { relaunch } = await import("@tauri-apps/plugin-process");
      await relaunch();
    },
  };
}
