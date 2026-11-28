import { createClient } from "jsr:@supabase/supabase-js";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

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
  "workspaces",
  "teams",
  "user_profiles",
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

    default:
      throw new Error(`Unknown database action: ${action}`);
  }
}
