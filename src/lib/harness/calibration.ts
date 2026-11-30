import { maskSecrets } from "../noskaGuard";
import { readProcessLog, type ProcessRunLogEntry, type RunVerdict } from "./runLog";

export interface CalibrationRule {
  id: string;
  version: number;
  summary: string;
  appliesTo: "all" | string; // "all" or skillId
  mustIncludePattern?: string;
  mustAvoidPattern?: string;
  approvedByUser: boolean;
  createdAt: string;
  approvedAt?: string;
  rationale: string;
}

export interface CalibrationProposal {
  proposalId: string;
  rule: CalibrationRule;
  whyWrong: string;
  awaitingUserApproval: true;
  retroactiveDiff: Array<{
    runId: string;
    requestSummary: string;
    previousVerdict: RunVerdict;
    projectedVerdict: RunVerdict;
  }>;
}

const CALIBRATION_STORAGE_KEY = "noska_harness_calibration_v1";
const CALIBRATION_VERSION = 1;
let memoryCalibrationRules: CalibrationRule[] = [];

function hasWorkingStorage(): boolean {
  try {
    if (typeof localStorage === "undefined" || typeof localStorage.getItem !== "function" || typeof localStorage.setItem !== "function") {
      return false;
    }
    localStorage.setItem("__noska_cal_probe__", "1");
    localStorage.removeItem("__noska_cal_probe__");
    return true;
  } catch {
    return false;
  }
}

export function loadApprovedCalibrationRules(): CalibrationRule[] {
  let list = memoryCalibrationRules;
  if (hasWorkingStorage()) {
    try {
      const raw = localStorage.getItem(CALIBRATION_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { rules?: CalibrationRule[] };
        if (Array.isArray(parsed?.rules)) {
          list = parsed.rules;
          memoryCalibrationRules = parsed.rules;
        }
      }
    } catch {
      // fallback to memoryCalibrationRules
    }
  }
  return list.filter((r) => r.approvedByUser === true);
}

function saveCalibrationRules(rules: CalibrationRule[]): void {
  memoryCalibrationRules = rules;
  if (hasWorkingStorage()) {
    try {
      localStorage.setItem(
        CALIBRATION_STORAGE_KEY,
        JSON.stringify({ schemaVersion: CALIBRATION_VERSION, rules }),
      );
    } catch {
      // ignore storage errors
    }
  }
}

/**
 * Human-only calibration proposal step: analyzes why the verdict failed, generalizes a rule,
 * computes retroactive impact on past runs, and STOPS awaiting explicit user approval.
 */
export function proposeCalibrationRule(opts: {
  initiatedBy: "user" | "model";
  correctionText: string;
  failingOutput: string;
  skillId?: string;
  mustAvoidPattern?: string;
  mustIncludePattern?: string;
  workspaceId?: string;
}): CalibrationProposal {
  if (opts.initiatedBy !== "user") {
    throw new Error("Harness violation: Calibration may only be initiated by the user, never autonomously by a model.");
  }

  const safeCorrection = maskSecrets(opts.correctionText).masked.trim();
  const safeOutput = maskSecrets(opts.failingOutput).masked.trim();
  const whyWrong = `Previous output (${safeOutput.slice(0, 90) || "empty"}) contradicted user correction: "${safeCorrection.slice(0, 120)}".`;
  const rule: CalibrationRule = {
    id: `cal_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    version: CALIBRATION_VERSION,
    summary: safeCorrection.slice(0, 180),
    appliesTo: opts.skillId || "all",
    mustIncludePattern: opts.mustIncludePattern,
    mustAvoidPattern: opts.mustAvoidPattern,
    approvedByUser: false, // Must remain false until user explicitly calls approveCalibrationRule
    createdAt: new Date().toISOString(),
    rationale: whyWrong,
  };

  const pastRuns = readProcessLog(opts.workspaceId);
  const retroactiveDiff = evaluateRulesAgainstHistory([rule], pastRuns);

  return {
    proposalId: `prop_${rule.id}`,
    rule,
    whyWrong,
    awaitingUserApproval: true,
    retroactiveDiff,
  };
}

export function evaluateRulesAgainstHistory(
  rules: CalibrationRule[],
  runs: ProcessRunLogEntry[],
): CalibrationProposal["retroactiveDiff"] {
  const diffs: CalibrationProposal["retroactiveDiff"] = [];
  for (const run of runs) {
    let projected: RunVerdict = run.verdict;
    for (const r of rules) {
      if (r.appliesTo !== "all" && !run.skills.includes(r.appliesTo)) continue;
      if (r.mustAvoidPattern && new RegExp(r.mustAvoidPattern, "i").test(run.outputPreview)) {
        projected = "warning";
      }
      if (r.mustIncludePattern && !new RegExp(r.mustIncludePattern, "i").test(run.outputPreview)) {
        projected = "warning";
      }
    }
    if (projected !== run.verdict) {
      diffs.push({
        runId: run.runId,
        requestSummary: run.requestSummary,
        previousVerdict: run.verdict,
        projectedVerdict: projected,
      });
    }
  }
  return diffs;
}

/**
 * Only saves a calibration rule when explicitly approved by a human actor.
 * Rejects unapproved or model-initiated writes as a Harness security violation.
 */
export function approveCalibrationRule(
  proposal: CalibrationProposal,
  actor: "user" | "model",
  userConfirmed: boolean,
): CalibrationRule {
  if (actor !== "user" || !userConfirmed) {
    throw new Error("Harness violation: Calibration rule cannot be persisted without explicit user approval.");
  }
  const approved: CalibrationRule = {
    ...proposal.rule,
    approvedByUser: true,
    approvedAt: new Date().toISOString(),
  };
  const existing = loadApprovedCalibrationRules();
  saveCalibrationRules([...existing.filter((r) => r.id !== approved.id), approved]);
  return approved;
}

/** Enforces that every stored/active calibration rule carries approvedByUser === true. */
export function assertCalibrationRulesApproved(rules: CalibrationRule[]): void {
  for (const r of rules) {
    if (!r.approvedByUser || !r.approvedAt) {
      throw new Error(`Harness violation: Unapproved calibration rule "${r.id}" attempted to take effect.`);
    }
  }
}

export function formatCalibrationPromptBlock(skillIds: string[]): string {
  const rules = loadApprovedCalibrationRules().filter(
    (r) => r.appliesTo === "all" || skillIds.includes(r.appliesTo),
  );
  if (rules.length === 0) return "";
  assertCalibrationRulesApproved(rules);
  return `CALIBRATION RULES (user-approved):\n${rules.map((r) => `- ${r.summary}`).join("\n")}`;
}

export function clearCalibrationStore(): void {
  memoryCalibrationRules = [];
  if (hasWorkingStorage()) {
    try {
      localStorage.removeItem(CALIBRATION_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
}
