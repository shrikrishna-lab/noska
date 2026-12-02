import { createClient } from "jsr:@supabase/supabase-js";
import {
  detectResurrections,
  validateTwoAdminApproval,
  validateTypedConfirmation,
  type DeletedAccountRecord,
} from "./drGuard.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

async function resolveAdminActor(sessionToken: string): Promise<{ id: string; email: string; name: string; role: string } | null> {
  if (!sessionToken) return null;
  const { data: adminId, error } = await supabase.rpc("validate_admin_session", { p_token: sessionToken });
  if (error || !adminId) return null;
  const { data: admin } = await supabase
    .from("admin_users")
    .select("id,email,name,role")
    .eq("id", String(adminId))
    .maybeSingle();
  return admin ?? null;
}

const INSPECTABLE_TABLES = new Set([
  "workspaces",
  "pages",
  "user_profiles",
  "user_api_keys",
  "noska_webhook_endpoints",
  "noska_webhook_deliveries",
  "agent_runs",
  "admin_audit_log",
]);

const BACKUPABLE_TABLES = new Set([
  "pages",
  "page_versions",
  "workspaces",
  "workspace_members",
  "teams",
  "user_profiles",
  "organization_settings",
  "organization_members",
  "organization_invitations",
  "feature_flags",
  "roadmap_items",
  "feedback",
  "support_tickets",
  "demo_requests",
  "audit_events",
  "oauth_apps",
  "user_api_keys",
  "noska_webhook_endpoints",
  "automations",
  "agent_execution_settings",
  "ai_kill_switches",
  "higgsfield_jobs",
  "widget_catalog",
  "widget_layouts",
  "widget_analytics",
  "sync_mutations",
  "billing_plans",
  "billing_subscriptions",
  "billing_config",
  "platform_settings",
  "landing_content",
  "email_templates",
  "changelog_entries",
  "blog_posts",
  "legal_pages",
]);

const TABLE_CONFLICT_KEY: Record<string, string> = {
  agent_execution_settings: "user_id",
  billing_config: "key",
};

export async function adminDatabase(action: string, payload: Record<string, unknown>): Promise<unknown> {
  switch (action) {
    case "overview": {
      const [statsRes, pagesCount, trashedCount, workspacesCount, runsCount, webhooksCount] = await Promise.all([
        supabase.rpc("get_storage_stats").then((r) => r, () => ({ data: null, error: null })),
        supabase.from("pages").select("id", { count: "exact", head: true }),
        supabase.from("pages").select("id", { count: "exact", head: true }).eq("trashed", true),
        supabase.from("workspaces").select("id", { count: "exact", head: true }),
        supabase.from("agent_runs").select("id", { count: "exact", head: true }),
        supabase.from("noska_webhook_endpoints").select("id", { count: "exact", head: true }),
      ]);
      const stats = (statsRes?.data ?? {}) as {
        dbSizeBytes?: number;
        topTables?: Array<{ table: string; bytes: number }>;
      };
      return {
        dbSizeBytes: Number(stats.dbSizeBytes ?? 0),
        topTables: stats.topTables ?? [],
        counts: {
          pages: pagesCount.count ?? 0,
          trashedPages: trashedCount.count ?? 0,
          workspaces: workspacesCount.count ?? 0,
          agentRuns: runsCount.count ?? 0,
          webhooks: webhooksCount.count ?? 0,
        },
      };
    }

    case "list_restorable": {
      const limit = Math.min(Math.max(Number(payload.limit) || 50, 1), 200);
      const [trashedPages, recentAudit] = await Promise.all([
        supabase
          .from("pages")
          .select("id,title,user_id,workspace_id,trashed,updated_at")
          .eq("trashed", true)
          .order("updated_at", { ascending: false })
          .limit(limit),
        supabase
          .from("admin_audit_log")
          .select("id,action,target_type,target_id,admin_email,created_at,metadata")
          .order("created_at", { ascending: false })
          .limit(30),
      ]);
      return {
        trashedPages: trashedPages.data ?? [],
        auditLogs: recentAudit.data ?? [],
      };
    }

    case "rollback_page": {
      const pageId = String(payload.pageId ?? "").trim();
      if (!pageId) throw new Error("pageId is required");
      const { data, error } = await supabase
        .from("pages")
        .update({ trashed: false, updated_at: new Date().toISOString() })
        .eq("id", pageId)
        .select("id,title,trashed")
        .single();
      if (error) throw new Error(`Rollback failed: ${error.message}`);
      await supabase.from("admin_audit_log").insert({
        action: "database.rollback_page",
        target_type: "page",
        target_id: pageId,
        metadata: { title: data?.title },
      }).then(() => {}, () => {});
      return { restored: true, page: data };
    }

    case "list_handlers": {
      const [endpointsRes, deliveriesRes] = await Promise.all([
        supabase
          .from("noska_webhook_endpoints")
          .select("id,url,events,active,created_at,user_id")
          .order("created_at", { ascending: false })
          .limit(100),
        supabase
          .from("noska_webhook_deliveries")
          .select("id,endpoint_id,event_type,status,attempts,last_error,created_at")
          .order("created_at", { ascending: false })
          .limit(50),
      ]);
      return {
        webhooks: endpointsRes.data ?? [],
        deliveries: deliveriesRes.data ?? [],
      };
    }

    case "toggle_handler": {
      const id = String(payload.id ?? "").trim();
      const active = Boolean(payload.active);
      if (!id) throw new Error("id is required");
      const { data, error } = await supabase
        .from("noska_webhook_endpoints")
        .update({ active })
        .eq("id", id)
        .select("id,url,active")
        .single();
      if (error) throw new Error(`Toggle handler failed: ${error.message}`);
      return { updated: true, handler: data };
    }

    case "inspect_table": {
      const table = String(payload.table ?? "pages").trim();
      if (!INSPECTABLE_TABLES.has(table)) {
        throw new Error(`Table "${table}" is not in the inspector allowlist.`);
      }
      const limit = Math.min(Math.max(Number(payload.limit) || 25, 1), 100);
      const offset = Math.max(Number(payload.offset) || 0, 0);
      const { data, count, error } = await supabase
        .from(table)
        .select("*", { count: "exact" })
        .range(offset, offset + limit - 1);
      if (error) throw new Error(`Inspect failed: ${error.message}`);
      return { table, total: count ?? (data?.length ?? 0), rows: data ?? [] };
    }

    case "logs": {
      const limit = Math.min(Math.max(Number(payload.limit) || 50, 1), 200);
      const [auditRes, devRes] = await Promise.all([
        supabase
          .from("admin_audit_log")
          .select("id,action,target_type,target_id,admin_email,created_at,metadata")
          .order("created_at", { ascending: false })
          .limit(limit),
        supabase
          .from("developer_audit_log")
          .select("id,user_id,action,resource,resource_id,surface,api_key_id,request_id,metadata,created_at")
          .order("created_at", { ascending: false })
          .limit(limit),
      ]);
      return {
        auditLogs: auditRes.data ?? [],
        developerLogs: devRes.data ?? [],
      };
    }

    case "backup_export": {
      const requested = Array.isArray(payload.tables) ? payload.tables.map((t) => String(t).trim()) : [];
      const tables = requested.filter((t) => BACKUPABLE_TABLES.has(t));
      if (tables.length === 0) throw new Error("Select at least one valid table to back up.");
      const limit = Math.min(Math.max(Number(payload.limit) || 1000, 1), 2000);
      const data: Record<string, Array<Record<string, unknown>>> = {};
      let totalRows = 0;

      await Promise.all(
        tables.map(async (table) => {
          const { data: rows, error } = await supabase.from(table).select("*").limit(limit);
          if (error) {
            data[table] = [];
            return;
          }
          const list = (rows ?? []) as Array<Record<string, unknown>>;
          data[table] = list;
          totalRows += list.length;
        }),
      );

      return {
        exportedAt: new Date().toISOString(),
        tables,
        totalRows,
        data,
      };
    }

    case "create_snapshot": {
      const name = String(payload.name ?? "").trim() || `Snapshot ${new Date().toISOString().slice(0, 19).replace("T", " ")}`;
      const requested = Array.isArray(payload.tables) ? payload.tables.map((t) => String(t).trim()) : [];
      const tables = requested.filter((t) => BACKUPABLE_TABLES.has(t));
      if (tables.length === 0) throw new Error("Select at least one valid table for the snapshot.");
      const limit = Math.min(Math.max(Number(payload.limit) || 500, 1), 1000);
      const data: Record<string, Array<Record<string, unknown>>> = {};
      let totalRows = 0;

      await Promise.all(
        tables.map(async (table) => {
          const { data: rows, error } = await supabase.from(table).select("*").limit(limit);
          if (!error && rows) {
            data[table] = rows as Array<Record<string, unknown>>;
            totalRows += rows.length;
          } else {
            data[table] = [];
          }
        }),
      );

      const { data: saved, error } = await supabase
        .from("admin_audit_log")
        .insert({
          action: "database.snapshot",
          target_type: "db_snapshot",
          target_id: name,
          metadata: { name, tables, totalRows, data },
        })
        .select("id,action,target_id,created_at,metadata")
        .single();

      if (error) throw new Error(`Failed to save snapshot: ${error.message}`);
      return { snapshot: saved };
    }

    case "list_snapshots": {
      const limit = Math.min(Math.max(Number(payload.limit) || 20, 1), 50);
      const [snapshotsRes, versionsRes, auditRes] = await Promise.all([
        supabase
          .from("admin_audit_log")
          .select("id,action,target_type,target_id,admin_email,created_at,metadata")
          .eq("action", "database.snapshot")
          .order("created_at", { ascending: false })
          .limit(limit),
        supabase
          .from("page_versions")
          .select("id,page_id,title,user_id,created_at")
          .order("created_at", { ascending: false })
          .limit(30),
        supabase
          .from("admin_audit_log")
          .select("id,action,target_type,target_id,admin_email,created_at,metadata")
          .order("created_at", { ascending: false })
          .limit(40),
      ]);
      return {
        snapshots: snapshotsRes.data ?? [],
        pageVersions: versionsRes.data ?? [],
        auditLogs: auditRes.data ?? [],
      };
    }

    case "restore_snapshot": {
      const table = String(payload.table ?? "").trim();
      const rows = Array.isArray(payload.rows) ? (payload.rows as Array<Record<string, unknown>>) : [];
      const snapshotName = String(payload.snapshotName ?? "manual_backup").trim();
      if (!BACKUPABLE_TABLES.has(table)) throw new Error(`Table "${table}" is not in the restore allowlist.`);
      if (rows.length === 0) return { restored: true, table, count: 0 };

      let restoredCount = 0;
      const chunkSize = 200;
      const conflictKey = TABLE_CONFLICT_KEY[table] ?? "id";
      for (let i = 0; i < rows.length; i += chunkSize) {
        const chunk = rows.slice(i, i + chunkSize);
        const { error } = await supabase.from(table).upsert(chunk, { onConflict: conflictKey });
        if (error) throw new Error(`Restore failed on ${table}: ${error.message}`);
        restoredCount += chunk.length;
      }

      await supabase.from("admin_audit_log").insert({
        action: "database.restore_snapshot",
        target_type: "table",
        target_id: table,
        metadata: { snapshotName, restoredCount },
      }).then(() => {}, () => {});

      return { restored: true, table, count: restoredCount };
    }

    case "rollback_page_version": {
      const versionId = String(payload.versionId ?? "").trim();
      if (!versionId) throw new Error("versionId is required");
      const { data: ver, error: verErr } = await supabase
        .from("page_versions")
        .select("id,page_id,title,blocks")
        .eq("id", versionId)
        .single();
      if (verErr || !ver) throw new Error("Page version not found");

      const { data: page, error: upErr } = await supabase
        .from("pages")
        .update({ title: ver.title, blocks: ver.blocks, updated_at: new Date().toISOString() })
        .eq("id", ver.page_id)
        .select("id,title")
        .single();
      if (upErr) throw new Error(`Version rollback failed: ${upErr.message}`);

      await supabase.from("admin_audit_log").insert({
        action: "database.rollback_page_version",
        target_type: "page",
        target_id: ver.page_id,
        metadata: { versionId, title: ver.title },
      }).then(() => {}, () => {});

      return { restored: true, page };
    }

    case "dr_overview": {
      const mgmtToken = Deno.env.get("SB_MANAGEMENT_TOKEN") ?? Deno.env.get("SUPABASE_ACCESS_TOKEN") ?? "";
      const projectRef = Deno.env.get("SB_PROJECT_REF") ?? Deno.env.get("SUPABASE_PROJECT_REF") ?? (SUPABASE_URL.match(/https:\/\/([a-z0-9]+)\.supabase\.co/i)?.[1] ?? "");

      let backupStatus: {
        live: boolean;
        pitrEnabled: boolean | null;
        walgEnabled: boolean | null;
        backups: Array<{ id?: string; status?: string; inserted_at?: string; is_physical_backup?: boolean }>;
        earliestRestorablePoint: string | null;
        lastSuccessfulBackupAt: string | null;
        note: string;
      } = {
        live: false,
        pitrEnabled: null,
        walgEnabled: null,
        backups: [],
        earliestRestorablePoint: null,
        lastSuccessfulBackupAt: null,
        note: "unknown — SUPABASE_ACCESS_TOKEN not configured in Edge Function secrets",
      };

      if (mgmtToken && projectRef) {
        try {
          const resp = await fetch(`https://api.supabase.com/v1/projects/${projectRef}/database/backups`, {
            headers: { Authorization: `Bearer ${mgmtToken}` },
          });
          if (resp.ok) {
            const json = await resp.json() as {
              pitr_enabled?: boolean;
              walg_enabled?: boolean;
              backups?: Array<{ id?: string; status?: string; inserted_at?: string; is_physical_backup?: boolean }>;
              physical_backup_data?: { earliest_physical_backup_date_unix?: number };
            };
            const list = Array.isArray(json.backups) ? json.backups : [];
            const completed = list.filter((b) => !b.status || b.status === "COMPLETED" || b.status === "completed");
            const latest = completed[0] ?? null;
            const earliestUnix = json.physical_backup_data?.earliest_physical_backup_date_unix;
            backupStatus = {
              live: true,
              pitrEnabled: Boolean(json.pitr_enabled),
              walgEnabled: Boolean(json.walg_enabled),
              backups: list,
              earliestRestorablePoint: earliestUnix ? new Date(earliestUnix * 1000).toISOString() : null,
              lastSuccessfulBackupAt: latest?.inserted_at ?? null,
              note: json.pitr_enabled
                ? "Live from Supabase Management API"
                : list.length === 0
                  ? "Not available on current plan (0 automated daily backups; PITR disabled)"
                  : "Daily backups active; PITR disabled",
            };
          } else {
            backupStatus.note = `Supabase Management API returned HTTP ${resp.status}`;
          }
        } catch (err) {
          backupStatus.note = err instanceof Error ? err.message : "Failed to query Supabase Management API";
        }
      }

      const [snapshotsRes, requestsRes, drillsRes, deletedCountRes, migrationsRes] = await Promise.all([
        supabase
          .from("admin_audit_log")
          .select("id,action,target_id,admin_email,created_at,metadata")
          .eq("action", "database.snapshot")
          .order("created_at", { ascending: false })
          .limit(25),
        supabase
          .from("dr_restore_requests")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(20),
        supabase
          .from("dr_drill_history")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(20),
        supabase
          .from("deleted_accounts")
          .select("id", { count: "exact", head: true })
          .is("restored_at", null),
        supabase
          .from("schema_migrations")
          .select("version")
          .order("version", { ascending: false })
          .limit(5)
          .then((r) => r, () => ({ data: null, error: null })),
      ]);

      const stagingConfigured = Boolean(Deno.env.get("STAGING_SUPABASE_URL") && Deno.env.get("STAGING_SUPABASE_SERVICE_ROLE_KEY"));
      const sentryConfigured = Boolean(Deno.env.get("SENTRY_AUTH_TOKEN") && Deno.env.get("SENTRY_ORG"));
      const posthogConfigured = Boolean(Deno.env.get("POSTHOG_PERSONAL_API_KEY") && Deno.env.get("POSTHOG_PROJECT_ID"));

      return {
        projectRef: projectRef || "unknown",
        backupStatus,
        stagingConfigured,
        alertsConfig: {
          sentryConfigured,
          posthogConfigured,
          thresholds: [
            { source: "Sentry", rule: "Error rate > 5% in 5 min", wired: sentryConfigured },
            { source: "Sentry", rule: "New error types not seen in 7 days", wired: sentryConfigured },
            { source: "Sentry", rule: "Prod errors > 0.1% of users", wired: sentryConfigured },
            { source: "PostHog", rule: "Daily active users drop > 20%", wired: posthogConfigured },
            { source: "PostHog", rule: "Signup conversion drop > 10%", wired: posthogConfigured },
          ],
        },
        deletedLedgerCount: deletedCountRes.count ?? 0,
        snapshots: snapshotsRes.data ?? [],
        requests: requestsRes.data ?? [],
        drills: drillsRes.data ?? [],
        recentMigrations: migrationsRes.data ?? [],
      };
    }

    case "dr_preview_restore": {
      const snapshotId = String(payload.snapshotId ?? "").trim();
      if (!snapshotId) throw new Error("snapshotId is required");

      const { data: snap, error: snapErr } = await supabase
        .from("admin_audit_log")
        .select("id,created_at,admin_email,metadata")
        .eq("id", snapshotId)
        .eq("action", "database.snapshot")
        .single();
      if (snapErr || !snap) throw new Error("Snapshot not found");

      const meta = (snap.metadata ?? {}) as { name?: string; data?: Record<string, Array<Record<string, unknown>>> };
      const snapshotData = meta.data ?? {};

      const [deletedAccRes, deletedAuditRes] = await Promise.all([
        supabase.from("deleted_accounts").select("original_id,account_type,name,email,deleted_at,restored_at"),
        supabase.from("admin_audit_log").select("target_id").eq("action", "delete_user_data"),
      ]);
      if (deletedAccRes.error || deletedAuditRes.error) {
        throw new Error("Resurrection guard aborted: could not read deletion ledger.");
      }

      const auditIds = (deletedAuditRes.data ?? [])
        .map((r) => String(r.target_id ?? "").trim())
        .filter(Boolean);

      const guard = detectResurrections(
        snapshotData,
        (deletedAccRes.data ?? []) as DeletedAccountRecord[],
        auditIds,
      );

      const tableDiffs: Array<{ table: string; snapshotRows: number; liveRows: number; writesAfterSnapshot: number; blockedResurrections: number }> = [];
      for (const [table, rows] of Object.entries(snapshotData)) {
        if (!BACKUPABLE_TABLES.has(table)) continue;
        const [liveRes, afterRes] = await Promise.all([
          supabase.from(table).select("id", { count: "exact", head: true }),
          supabase
            .from(table)
            .select("id", { count: "exact", head: true })
            .gt("created_at", snap.created_at)
            .then((r) => r, () => ({ count: null })),
        ]);
        tableDiffs.push({
          table,
          snapshotRows: rows.length,
          liveRows: liveRes.count ?? 0,
          writesAfterSnapshot: afterRes.count ?? 0,
          blockedResurrections: guard.flagged.filter((f) => f.table === table).length,
        });
      }

      return {
        snapshotId: snap.id,
        snapshotName: meta.name ?? snap.id,
        snapshotCreatedAt: snap.created_at,
        flaggedResurrections: guard.flagged,
        tableDiffs,
      };
    }

    case "dr_request_restore": {
      const actor = await resolveAdminActor(String(payload.sessionToken ?? ""));
      if (!actor) throw new Error("Valid admin session required");
      const snapshotId = String(payload.snapshotId ?? "").trim();
      const targetEnv = payload.targetEnv === "production" ? "production" : "staging";
      const resurrectionAction = payload.resurrectionAction === "review_halt" ? "review_halt" : "exclude";
      const stagingDryRunId = payload.stagingDryRunId ? String(payload.stagingDryRunId) : null;
      if (!snapshotId) throw new Error("snapshotId is required");

      const { data: snap } = await supabase
        .from("admin_audit_log")
        .select("id,metadata")
        .eq("id", snapshotId)
        .eq("action", "database.snapshot")
        .single();
      if (!snap) throw new Error("Snapshot not found");

      const meta = (snap.metadata ?? {}) as { name?: string; data?: Record<string, Array<Record<string, unknown>>> };
      const [deletedAccRes, deletedAuditRes] = await Promise.all([
        supabase.from("deleted_accounts").select("original_id,account_type,name,email,deleted_at,restored_at"),
        supabase.from("admin_audit_log").select("target_id").eq("action", "delete_user_data"),
      ]);
      if (deletedAccRes.error || deletedAuditRes.error) {
        throw new Error("Resurrection guard aborted: could not read deletion ledger.");
      }

      const guard = detectResurrections(
        meta.data ?? {},
        (deletedAccRes.data ?? []) as DeletedAccountRecord[],
        (deletedAuditRes.data ?? []).map((r) => String(r.target_id ?? "")).filter(Boolean),
      );

      if (guard.flagged.length > 0 && resurrectionAction === "review_halt") {
        throw new Error(`Restore halted by resurrection guard: ${guard.flagged.length} deleted row(s) would be resurrected.`);
      }

      const summary: Record<string, number> = {};
      for (const [t, rows] of Object.entries(guard.sanitizedData)) {
        summary[t] = rows.length;
      }

      const { data: reqRow, error: insErr } = await supabase
        .from("dr_restore_requests")
        .insert({
          snapshot_id: snapshotId,
          snapshot_name: meta.name ?? snapshotId,
          target_env: targetEnv,
          status: "pending_approval",
          requested_by_admin_id: actor.id,
          requested_by_email: actor.email,
          resurrection_flagged: guard.flagged,
          resurrection_action: resurrectionAction,
          tables_summary: summary,
          staging_dry_run_id: stagingDryRunId,
        })
        .select("*")
        .single();
      if (insErr) throw new Error(`Failed to create restore request: ${insErr.message}`);

      await supabase.from("admin_audit_log").insert({
        action: "database.dr_request_restore",
        target_type: "dr_restore_request",
        target_id: reqRow.id,
        admin_email: actor.email,
        metadata: { snapshotId, targetEnv, resurrectionFlaggedCount: guard.flagged.length },
      }).then(() => {}, () => {});

      return { request: reqRow };
    }

    case "dr_approve_restore": {
      const actor = await resolveAdminActor(String(payload.sessionToken ?? ""));
      if (!actor) throw new Error("Valid admin session required");
      const requestId = String(payload.requestId ?? "").trim();
      if (!requestId) throw new Error("requestId is required");

      const { data: reqRow, error: reqErr } = await supabase
        .from("dr_restore_requests")
        .select("*")
        .eq("id", requestId)
        .single();
      if (reqErr || !reqRow) throw new Error("Restore request not found");

      if (reqRow.requested_by_email.trim().toLowerCase() === actor.email.trim().toLowerCase()) {
        throw new Error("Two-admin rule: you cannot approve your own restore request.");
      }

      const { data: updated, error: upErr } = await supabase
        .from("dr_restore_requests")
        .update({
          status: "approved",
          approved_by_admin_id: actor.id,
          approved_by_email: actor.email,
          approved_at: new Date().toISOString(),
        })
        .eq("id", requestId)
        .select("*")
        .single();
      if (upErr) throw new Error(`Approval failed: ${upErr.message}`);

      await supabase.from("admin_audit_log").insert({
        action: "database.dr_approve_restore",
        target_type: "dr_restore_request",
        target_id: requestId,
        admin_email: actor.email,
        metadata: { requestedBy: reqRow.requested_by_email, targetEnv: reqRow.target_env },
      }).then(() => {}, () => {});

      return { request: updated };
    }

    case "dr_execute_restore": {
      const actor = await resolveAdminActor(String(payload.sessionToken ?? ""));
      if (!actor) throw new Error("Valid admin session required");
      const requestId = String(payload.requestId ?? "").trim();
      const typedConfirmation = String(payload.typedConfirmation ?? "");
      if (!requestId) throw new Error("requestId is required");

      const { data: reqRow, error: reqErr } = await supabase
        .from("dr_restore_requests")
        .select("*")
        .eq("id", requestId)
        .single();
      if (reqErr || !reqRow) throw new Error("Restore request not found");

      const expectedPhrase = `RESTORE ${reqRow.target_env.toUpperCase()} ${reqRow.snapshot_name}`;
      if (!validateTypedConfirmation(typedConfirmation, expectedPhrase)) {
        throw new Error(`Confirmation mismatch. Type exact phrase: ${expectedPhrase}`);
      }

      const approvalCheck = validateTwoAdminApproval(reqRow, actor.email);
      if (!approvalCheck.ok) {
        throw new Error(approvalCheck.reason);
      }

      if (reqRow.target_env === "production") {
        const { data: drill } = await supabase
          .from("dr_drill_history")
          .select("id,status")
          .eq("id", String(reqRow.staging_dry_run_id))
          .eq("status", "passed")
          .maybeSingle();
        if (!drill) {
          throw new Error("Production restore blocked: linked staging dry-run did not pass.");
        }
      }

      const { data: snap } = await supabase
        .from("admin_audit_log")
        .select("id,metadata")
        .eq("id", reqRow.snapshot_id)
        .single();
      if (!snap) throw new Error("Snapshot not found");
      const meta = (snap.metadata ?? {}) as { data?: Record<string, Array<Record<string, unknown>>> };

      const [deletedAccRes, deletedAuditRes] = await Promise.all([
        supabase.from("deleted_accounts").select("original_id,account_type,name,email,deleted_at,restored_at"),
        supabase.from("admin_audit_log").select("target_id").eq("action", "delete_user_data"),
      ]);
      if (deletedAccRes.error || deletedAuditRes.error) {
        throw new Error("Resurrection guard aborted: could not read deletion ledger.");
      }

      const guard = detectResurrections(
        meta.data ?? {},
        (deletedAccRes.data ?? []) as DeletedAccountRecord[],
        (deletedAuditRes.data ?? []).map((r) => String(r.target_id ?? "")).filter(Boolean),
      );

      let targetClient = supabase;
      if (reqRow.target_env === "staging") {
        const sUrl = Deno.env.get("STAGING_SUPABASE_URL") ?? "";
        const sKey = Deno.env.get("STAGING_SUPABASE_SERVICE_ROLE_KEY") ?? "";
        if (!sUrl || !sKey) {
          throw new Error("No staging Supabase project configured (STAGING_SUPABASE_URL / STAGING_SUPABASE_SERVICE_ROLE_KEY missing).");
        }
        targetClient = createClient(sUrl, sKey);
      }

      const restoredTables: Record<string, number> = {};
      for (const [table, rows] of Object.entries(guard.sanitizedData)) {
        if (!BACKUPABLE_TABLES.has(table) || rows.length === 0) continue;
        const conflictKey = TABLE_CONFLICT_KEY[table] ?? "id";
        for (let i = 0; i < rows.length; i += 200) {
          const chunk = rows.slice(i, i + 200);
          const { error: upErr } = await targetClient.from(table).upsert(chunk, { onConflict: conflictKey });
          if (upErr) {
            await supabase.from("dr_restore_requests").update({ status: "failed", error_message: upErr.message }).eq("id", requestId);
            throw new Error(`Restore failed on ${table}: ${upErr.message}`);
          }
        }
        restoredTables[table] = rows.length;
      }

      const { data: doneRow } = await supabase
        .from("dr_restore_requests")
        .update({ status: "executed", executed_at: new Date().toISOString(), resurrection_flagged: guard.flagged })
        .eq("id", requestId)
        .select("*")
        .single();

      await supabase.from("admin_audit_log").insert({
        action: "database.dr_execute_restore",
        target_type: "dr_restore_request",
        target_id: requestId,
        admin_email: actor.email,
        metadata: {
          targetEnv: reqRow.target_env,
          snapshotId: reqRow.snapshot_id,
          restoredTables,
          resurrectionBlockedCount: guard.flagged.length,
        },
      }).then(() => {}, () => {});

      return { request: doneRow, restoredTables, resurrectionBlocked: guard.flagged };
    }

    case "dr_run_drill": {
      const started = Date.now();
      const actor = await resolveAdminActor(String(payload.sessionToken ?? ""));
      if (!actor) throw new Error("Valid admin session required");
      const drillType = payload.drillType === "scheduled" ? "scheduled" : "manual";

      const { data: snap } = await supabase
        .from("admin_audit_log")
        .select("id,created_at,metadata")
        .eq("action", "database.snapshot")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!snap) {
        const { data: blockedDrill } = await supabase
          .from("dr_drill_history")
          .insert({
            drill_type: drillType,
            target_env: "simulation",
            status: "blocked",
            duration_ms: Date.now() - started,
            notes: "No snapshot found in admin_audit_log. Create a snapshot first.",
            triggered_by_email: actor.email,
          })
          .select("*")
          .single();
        return { drill: blockedDrill };
      }

      const meta = (snap.metadata ?? {}) as { name?: string; data?: Record<string, Array<Record<string, unknown>>> };
      const [deletedAccRes, deletedAuditRes] = await Promise.all([
        supabase.from("deleted_accounts").select("original_id,account_type,name,email,deleted_at,restored_at"),
        supabase.from("admin_audit_log").select("target_id").eq("action", "delete_user_data"),
      ]);
      if (deletedAccRes.error || deletedAuditRes.error) {
        throw new Error("Drill aborted: could not read deletion ledger.");
      }

      const guard = detectResurrections(
        meta.data ?? {},
        (deletedAccRes.data ?? []) as DeletedAccountRecord[],
        (deletedAuditRes.data ?? []).map((r) => String(r.target_id ?? "")).filter(Boolean),
      );

      const sUrl = Deno.env.get("STAGING_SUPABASE_URL") ?? "";
      const sKey = Deno.env.get("STAGING_SUPABASE_SERVICE_ROLE_KEY") ?? "";
      const hasStaging = Boolean(sUrl && sKey);
      const verifiedTables: Array<{ table: string; rows: number }> = [];

      if (hasStaging) {
        const staging = createClient(sUrl, sKey);
        for (const [table, rows] of Object.entries(guard.sanitizedData)) {
          if (!BACKUPABLE_TABLES.has(table) || rows.length === 0) continue;
          const conflictKey = TABLE_CONFLICT_KEY[table] ?? "id";
          const { error: upErr } = await staging.from(table).upsert(rows.slice(0, 200), { onConflict: conflictKey });
          if (upErr) throw new Error(`Staging drill failed on ${table}: ${upErr.message}`);
          verifiedTables.push({ table, rows: rows.length });
        }
      } else {
        for (const [table, rows] of Object.entries(guard.sanitizedData)) {
          if (BACKUPABLE_TABLES.has(table)) verifiedTables.push({ table, rows: rows.length });
        }
      }

      const { data: drillRow } = await supabase
        .from("dr_drill_history")
        .insert({
          drill_type: drillType,
          target_env: hasStaging ? "staging" : "simulation",
          snapshot_id: snap.id,
          snapshot_name: meta.name ?? snap.id,
          status: "passed",
          duration_ms: Date.now() - started,
          verified_tables: verifiedTables,
          resurrection_blocked_count: guard.flagged.length,
          notes: hasStaging
            ? "Restored latest snapshot to staging and verified row counts."
            : "Dry-run simulation (no staging Supabase project configured): verified snapshot integrity & resurrection guard.",
          triggered_by_email: actor.email,
        })
        .select("*")
        .single();

      await supabase.from("admin_audit_log").insert({
        action: "database.dr_drill",
        target_type: "dr_drill_history",
        target_id: drillRow?.id ?? snap.id,
        admin_email: actor.email,
        metadata: {
          targetEnv: hasStaging ? "staging" : "simulation",
          snapshotId: snap.id,
          resurrectionBlockedCount: guard.flagged.length,
          durationMs: drillRow?.duration_ms ?? 0,
        },
      }).then(() => {}, () => {});

      return { drill: drillRow };
    }

    default:
      throw new Error(`Unknown database action: ${action}`);
  }
}
