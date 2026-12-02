export interface DeletedAccountRecord {
  original_id: string;
  account_type?: string | null;
  name?: string | null;
  email?: string | null;
  deleted_at?: string | null;
  restored_at?: string | null;
}

export interface ResurrectionMatch {
  table: string;
  rowId: string;
  matchedDeletedId: string;
  reason: string;
}

export interface ResurrectionDiffResult {
  flagged: ResurrectionMatch[];
  sanitizedData: Record<string, Array<Record<string, unknown>>>;
}

export interface RestoreRequestRecord {
  id: string;
  target_env: "staging" | "production";
  status: string;
  requested_by_email: string;
  approved_by_email?: string | null;
  staging_dry_run_id?: string | null;
}

const PROTECTED_NEVER_RESTORE_TABLES = new Set([
  "deleted_accounts",
  "admin_audit_log",
  "admin_sessions",
  "admin_users",
  "security_audit_log",
  "billing_audit_logs",
  "dr_restore_requests",
  "dr_drill_history",
]);

/**
 * Diffs snapshot rows against the deletion ledger (`deleted_accounts` + `admin_audit_log` delete_user_data targets).
 * Throws if deletion records cannot be read so a restore never silently resurrects deleted data.
 */
export function detectResurrections(
  snapshotData: Record<string, Array<Record<string, unknown>>>,
  deletedAccounts: DeletedAccountRecord[] | null | undefined,
  deletedAuditTargetIds: string[] | null | undefined,
): ResurrectionDiffResult {
  if (!Array.isArray(deletedAccounts) || !Array.isArray(deletedAuditTargetIds)) {
    throw new Error("Resurrection guard aborted: deletion ledger could not be loaded.");
  }

  const deletedIds = new Set<string>();
  const deletedMeta = new Map<string, string>();

  for (const rec of deletedAccounts) {
    if (rec.restored_at) continue;
    const id = String(rec.original_id ?? "").trim();
    if (!id) continue;
    deletedIds.add(id);
    deletedMeta.set(id, rec.name || rec.email || rec.account_type || "deleted account");
  }

  for (const tid of deletedAuditTargetIds) {
    const id = String(tid ?? "").trim();
    if (!id) continue;
    deletedIds.add(id);
    if (!deletedMeta.has(id)) deletedMeta.set(id, "admin_audit_log delete_user_data");
  }

  const flagged: ResurrectionMatch[] = [];
  const sanitizedData: Record<string, Array<Record<string, unknown>>> = {};

  for (const [table, rows] of Object.entries(snapshotData)) {
    if (PROTECTED_NEVER_RESTORE_TABLES.has(table)) {
      continue;
    }
    const cleanRows: Array<Record<string, unknown>> = [];
    for (const row of rows ?? []) {
      const candidateIds = [row.user_id, row.owner_id, row.id]
        .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
        .map((v) => v.trim());

      const matched = candidateIds.find((cid) => deletedIds.has(cid));
      if (matched) {
        flagged.push({
          table,
          rowId: String(row.id ?? matched),
          matchedDeletedId: matched,
          reason: `Deleted in ledger (${deletedMeta.get(matched) ?? "deleted"})`,
        });
      } else {
        cleanRows.push(row);
      }
    }
    sanitizedData[table] = cleanRows;
  }

  return { flagged, sanitizedData };
}

/**
 * Enforces two-admin approval + staging dry-run gate before any production restore.
 */
export function validateTwoAdminApproval(
  request: RestoreRequestRecord,
  executorEmail: string,
): { ok: true } | { ok: false; reason: string } {
  const reqEmail = request.requested_by_email.trim().toLowerCase();
  const appEmail = (request.approved_by_email ?? "").trim().toLowerCase();
  const execEmail = executorEmail.trim().toLowerCase();

  if (request.target_env === "production") {
    if (!request.staging_dry_run_id) {
      return { ok: false, reason: "Production restore blocked: a completed staging dry-run is required first." };
    }
    if (request.status !== "approved") {
      return { ok: false, reason: `Production restore blocked: request status is "${request.status}", expected "approved".` };
    }
    if (!appEmail) {
      return { ok: false, reason: "Production restore blocked: second-admin approval is required." };
    }
    if (appEmail === reqEmail) {
      return { ok: false, reason: "Production restore blocked: the requesting admin cannot approve their own request." };
    }
  }

  if (!execEmail) {
    return { ok: false, reason: "Executor admin identity could not be verified." };
  }

  return { ok: true };
}

export function validateTypedConfirmation(typed: string, expected: string): boolean {
  return typed.trim() === expected.trim() && expected.trim().length > 0;
}
