import { orchestrateRequest, type OrchestrateOptions, type OrchestrateResult } from "../noskaOrchestrator";
import type { ReasoningEffortBand } from "./capabilities";

export interface ScheduledHarnessTask {
  id: string;
  name: string;
  instruction: string;
  schedule: string; // cron or human schedule
  folderScope: string; // e.g. "folder_notes"
  permissions: {
    mode: "read_only" | "staged_writes";
    explicitlyApproved?: boolean;
  };
  enabled: boolean;
  lastScheduledAt?: string;
}

export interface ScheduledRunRecord {
  taskId: string;
  taskName: string;
  status: "completed" | "blocked_unapproved_write" | "missed";
  reason?: string;
  timestamp: string;
  runId?: string;
}

const MISSED_RUNS_KEY = "noska_scheduled_missed_runs_v1";
const SCHEDULE_HISTORY_KEY = "noska_scheduled_history_v1";
let memoryMissed: ScheduledRunRecord[] = [];
let memoryHistory: ScheduledRunRecord[] = [];

function hasWorkingStorage(): boolean {
  try {
    if (typeof localStorage === "undefined" || typeof localStorage.getItem !== "function" || typeof localStorage.setItem !== "function") {
      return false;
    }
    localStorage.setItem("__noska_sch_probe__", "1");
    localStorage.removeItem("__noska_sch_probe__");
    return true;
  } catch {
    return false;
  }
}

export function getMissedScheduledRuns(): ScheduledRunRecord[] {
  if (hasWorkingStorage()) {
    try {
      const raw = localStorage.getItem(MISSED_RUNS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) memoryMissed = parsed;
      }
    } catch {
      // fallback
    }
  }
  return [...memoryMissed];
}

export function recordMissedScheduledRun(task: Pick<ScheduledHarnessTask, "id" | "name">, scheduledForIso: string): ScheduledRunRecord {
  const rec: ScheduledRunRecord = {
    taskId: task.id,
    taskName: task.name,
    status: "missed",
    reason: `Environment unavailable at scheduled window (${scheduledForIso}); backlog NOT auto-executed.`,
    timestamp: scheduledForIso,
  };
  memoryMissed = [...memoryMissed.slice(-49), rec];
  if (hasWorkingStorage()) {
    try {
      localStorage.setItem(MISSED_RUNS_KEY, JSON.stringify(memoryMissed));
    } catch {
      // ignore
    }
  }
  return rec;
}

export function recordScheduledRunHistory(rec: ScheduledRunRecord): void {
  memoryHistory = [...memoryHistory.slice(-99), rec];
  if (hasWorkingStorage()) {
    try {
      localStorage.setItem(SCHEDULE_HISTORY_KEY, JSON.stringify(memoryHistory));
    } catch {
      // ignore
    }
  }
}

export function getScheduledRunHistory(): ScheduledRunRecord[] {
  return [...memoryHistory];
}

export function clearScheduledHarnessRuns(): void {
  memoryMissed = [];
  memoryHistory = [];
  if (hasWorkingStorage()) {
    try {
      localStorage.removeItem(MISSED_RUNS_KEY);
      localStorage.removeItem(SCHEDULE_HISTORY_KEY);
    } catch {
      // ignore
    }
  }
}

/**
 * Executes an opt-in scheduled Harness task through the exact same Chokepoint -> Context ->
 * Skill -> Verification pipeline as manual runs. A scheduled run can NEVER silently mutate
 * workspace pages without explicit user approval.
 */
export async function runScheduledHarnessTask(opts: {
  task: ScheduledHarnessTask;
  environmentUp: boolean;
  scheduledForIso?: string;
  pages?: Array<{ id?: string; title: string; content: string; canUseAi?: boolean }>;
  runConfig?: { tier: "fast" | "balanced" | "max"; reasoningEffort: ReasoningEffortBand };
  runWorkerStream: OrchestrateOptions["runWorkerStream"];
  routerAdapterOverride?: OrchestrateOptions["routerAdapterOverride"];
  criticAdapterOverride?: OrchestrateOptions["criticAdapterOverride"];
}): Promise<{
  record: ScheduledRunRecord;
  result?: OrchestrateResult;
}> {
  const nowIso = opts.scheduledForIso ?? new Date().toISOString();

  // Honest offline check: record missed run, never pretend it ran or execute backlog automatically
  if (!opts.environmentUp || !opts.task.enabled) {
    const missed = recordMissedScheduledRun(opts.task, nowIso);
    recordScheduledRunHistory(missed);
    return { record: missed };
  }

  // Run through the full deterministic Harness (Chokepoint -> Context -> Skill -> Verification)
  const result = await orchestrateRequest({
    input: opts.task.instruction,
    surface: "workspace-chat",
    workspaceId: `sched_${opts.task.folderScope || "default"}`,
    baseSystemPrompt: `Scheduled Harness Task "${opts.task.name}" (scope: ${opts.task.folderScope}, permissions: ${opts.task.permissions.mode}).`,
    pages: opts.pages,
    allowedPageId: opts.pages?.[0]?.id,
    history: [],
    runConfig: opts.runConfig,
    isScheduledRun: true,
    routerAdapterOverride: opts.routerAdapterOverride,
    criticAdapterOverride: opts.criticAdapterOverride,
    runWorkerStream: opts.runWorkerStream,
  });

  // Never permit unapproved silent workspace mutations on scheduled runs
  const attemptedWrite =
    Boolean(result.pendingWriteBatch) ||
    result.risk === "writes" ||
    result.risk === "destructive";

  if (attemptedWrite && (opts.task.permissions.mode === "read_only" || !opts.task.permissions.explicitlyApproved)) {
    const blocked: ScheduledRunRecord = {
      taskId: opts.task.id,
      taskName: opts.task.name,
      status: "blocked_unapproved_write",
      reason: "Scheduled write blocked: user approval is required before mutating workspace state.",
      timestamp: nowIso,
      runId: result.flowTrace.harnessTrace?.runId,
    };
    recordScheduledRunHistory(blocked);
    return { record: blocked, result };
  }

  const completed: ScheduledRunRecord = {
    taskId: opts.task.id,
    taskName: opts.task.name,
    status: "completed",
    timestamp: nowIso,
    runId: result.flowTrace.harnessTrace?.runId,
  };
  recordScheduledRunHistory(completed);
  return { record: completed, result };
}
