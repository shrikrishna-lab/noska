import { maskSecrets } from "../noskaGuard";

export type RunVerdict = "confirmed" | "warning" | "blocked" | "partial";

export interface ProcessRunLogEntry {
  runId: string;
  workspaceId: string;
  requestHash: string;
  requestSummary: string;
  verdict: RunVerdict;
  dateIso: string;
  tier: "fast" | "balanced" | "max";
  skills: string[];
  outputPreview: string;
}

const LOG_STORAGE_KEY = "noska_memory_process_log_v1";
const MAX_LOG_ENTRIES = 100;
let memoryRunLog: ProcessRunLogEntry[] = [];

function hasWorkingStorage(): boolean {
  try {
    if (typeof localStorage === "undefined" || typeof localStorage.getItem !== "function" || typeof localStorage.setItem !== "function") {
      return false;
    }
    localStorage.setItem("__noska_proc_probe__", "1");
    localStorage.removeItem("__noska_proc_probe__");
    return true;
  } catch {
    return false;
  }
}

export function normalizeRequestHash(workspaceId: string, requestText: string): string {
  const canonical = `${workspaceId}::${maskSecrets(requestText).masked.trim().toLowerCase().replace(/\s+/g, " ")}`;
  let hash = 2166136261;
  for (let i = 0; i < canonical.length; i++) {
    hash ^= canonical.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `req_${(hash >>> 0).toString(36)}`;
}

export function readProcessLog(workspaceId?: string): ProcessRunLogEntry[] {
  let list = memoryRunLog;
  if (hasWorkingStorage()) {
    try {
      const raw = localStorage.getItem(LOG_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          list = parsed;
          memoryRunLog = parsed;
        }
      }
    } catch {
      // fallback to memoryRunLog
    }
  }
  return workspaceId ? list.filter((e) => e.workspaceId === workspaceId) : [...list];
}

function saveProcessLog(entries: ProcessRunLogEntry[]): void {
  const capped = entries.slice(-MAX_LOG_ENTRIES);
  memoryRunLog = capped;
  if (hasWorkingStorage()) {
    try {
      localStorage.setItem(LOG_STORAGE_KEY, JSON.stringify(capped));
    } catch {
      // ignore storage quota
    }
  }
}

export function appendProcessLog(entry: Omit<ProcessRunLogEntry, "requestHash" | "requestSummary" | "outputPreview"> & {
  requestText: string;
  outputText: string;
}): ProcessRunLogEntry {
  const safeReq = maskSecrets(entry.requestText).masked.trim().slice(0, 140);
  const safeOut = maskSecrets(entry.outputText).masked.trim().slice(0, 240);
  const record: ProcessRunLogEntry = {
    runId: entry.runId,
    workspaceId: entry.workspaceId,
    requestHash: normalizeRequestHash(entry.workspaceId, entry.requestText),
    requestSummary: safeReq,
    verdict: entry.verdict,
    dateIso: entry.dateIso,
    tier: entry.tier,
    skills: [...entry.skills],
    outputPreview: safeOut,
  };
  const current = readProcessLog();
  saveProcessLog([...current.filter((e) => e.runId !== record.runId), record]);
  return record;
}

/**
 * Checks memory/process.md run log for an identical prior request in the same workspace
 * that already completed cleanly (`confirmed`), preventing re-execution & verdict drift.
 */
export function findCompletedRunInLog(
  workspaceId: string,
  requestText: string,
): ProcessRunLogEntry | null {
  const hash = normalizeRequestHash(workspaceId, requestText);
  const entries = readProcessLog(workspaceId);
  for (let i = entries.length - 1; i >= 0; i--) {
    if (entries[i].requestHash === hash && entries[i].verdict === "confirmed") {
      return entries[i];
    }
  }
  return null;
}

/** Formats the virtual per-workspace `memory/process.md` document. */
export function renderProcessMarkdown(workspaceId = "default"): string {
  const entries = readProcessLog(workspaceId);
  const lines = [
    `# memory/process.md (Workspace: ${workspaceId})`,
    "",
    "| Date | Run ID | Tier | Verdict | Skills | Request |",
    "| --- | --- | --- | --- | --- | --- |",
  ];
  for (const e of entries) {
    lines.push(
      `| ${e.dateIso} | ${e.runId} | ${e.tier} | ${e.verdict} | ${e.skills.join(", ") || "general-assistant"} | ${e.requestSummary.replace(/\|/g, "\\|")} |`,
    );
  }
  return lines.join("\n");
}

export function clearProcessLog(): void {
  memoryRunLog = [];
  if (hasWorkingStorage()) {
    try {
      localStorage.removeItem(LOG_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
}
