/**
 * Local reload & chunk-failure diagnostics (stored in sessionStorage only —
 * never phones home). Helps diagnose any unexpected refresh or chunk error.
 */
export interface ReloadDiagnosticEvent {
  at: string;
  kind: "navigation" | "chunk_error" | "unhandled_rejection" | "error_boundary";
  detail: string;
}

const DIAG_KEY = "noska_reload_diagnostics_v1";

export function recordReloadDiagnostic(event: Omit<ReloadDiagnosticEvent, "at">): void {
  try {
    const raw = sessionStorage.getItem(DIAG_KEY);
    const prev: ReloadDiagnosticEvent[] = raw ? JSON.parse(raw) : [];
    const next = [{ ...event, at: new Date().toISOString() }, ...prev].slice(0, 30);
    sessionStorage.setItem(DIAG_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export function getReloadDiagnostics(): ReloadDiagnosticEvent[] {
  try {
    const raw = sessionStorage.getItem(DIAG_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function installReloadDiagnostics(): () => void {
  if (typeof window === "undefined") return () => {};
  try {
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    if (nav && nav.type === "reload") {
      recordReloadDiagnostic({ kind: "navigation", detail: `type=reload path=${window.location.pathname}` });
    }
  } catch {
    // ignore
  }

  const onErr = (e: ErrorEvent) => {
    const msg = e.message || String(e.error || "");
    if (/ChunkLoadError|Loading chunk|dynamically imported module/i.test(msg)) {
      recordReloadDiagnostic({ kind: "chunk_error", detail: msg.slice(0, 180) });
    }
  };
  const onRej = (e: PromiseRejectionEvent) => {
    const msg = e.reason instanceof Error ? e.reason.message : String(e.reason || "");
    if (/ChunkLoadError|Loading chunk|dynamically imported module/i.test(msg)) {
      recordReloadDiagnostic({ kind: "unhandled_rejection", detail: msg.slice(0, 180) });
    }
  };

  window.addEventListener("error", onErr);
  window.addEventListener("unhandledrejection", onRej);
  return () => {
    window.removeEventListener("error", onErr);
    window.removeEventListener("unhandledrejection", onRej);
  };
}
