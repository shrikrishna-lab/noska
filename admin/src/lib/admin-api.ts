import { supabase, SUPABASE_ENABLED, getAdminToken } from "./supabase";

class AdminApi {
  private async request<T>(service: string, action: string, payload?: Record<string, unknown>): Promise<T> {
    if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
    const token = getAdminToken();
    if (!token) throw new Error("No admin session");
    const { data, error } = await supabase.functions.invoke("admin-api", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: { service, action, payload },
    });
    if (error) {
      const ctx = (error as { context?: Response }).context;
      if (ctx && typeof ctx.json === "function") {
        const body = await ctx.json().catch(() => null) as { error?: string } | null;
        if (body?.error) throw new Error(body.error);
      }
      throw error;
    }
    return data as T;
  }

  monitor = {
    health: () => this.request<{ services: Array<{ name: string; status: string; latency: number }>; elapsed: number }>("monitor", "health"),
    overview: () => this.request<{ usersOnline: number; todayUsers: number; workspaces: number; pages: number; errors: number; storage: number; apiLatency: number }>("monitor", "overview"),
    storage: () => this.request<{
      dbSizeBytes: number;
      storageObjects: number;
      storageBytes: number;
      buckets: Array<{ name: string; objects: number; bytes: number }>;
      topTables: Array<{ table: string; bytes: number }>;
    }>("monitor", "storage"),
  };

  storage = {
    listBuckets: () =>
      this.request<{
        buckets: Array<{ id: string; name: string; public: boolean; created_at: string; objects: number; bytes: number }>;
        totalObjects: number;
        totalBytes: number;
      }>("storage", "list_buckets"),
    createBucket: (name: string, isPublic = false) =>
      this.request<{ bucket: { name: string } }>("storage", "create_bucket", { name, public: isPublic }),
    listFiles: (bucket: string, path = "", limit = 100) =>
      this.request<{
        files: Array<{ name: string; id: string; metadata?: { size?: number; mimetype?: string } | null; created_at?: string }>;
      }>("storage", "list_files", { bucket, path, limit }),
    createUploadUrl: (bucket: string, path: string) =>
      this.request<{ signedUrl: string; token: string; path: string }>("storage", "create_upload_url", { bucket, path }),
    getFileUrl: (bucket: string, path: string) =>
      this.request<{ signedUrl: string }>("storage", "get_file_url", { bucket, path }),
    deleteFile: (bucket: string, path: string) =>
      this.request<{ deleted: boolean }>("storage", "delete_file", { bucket, path }),
  };

  database = {
    overview: () =>
      this.request<{
        dbSizeBytes: number;
        topTables: Array<{ table: string; bytes: number }>;
        counts: { pages: number; trashedPages: number; workspaces: number; agentRuns: number; webhooks: number };
      }>("database", "overview"),
    listRestorable: (limit = 50) =>
      this.request<{
        trashedPages: Array<{ id: string; title: string; user_id: string; workspace_id: string; trashed: boolean; updated_at: string }>;
        auditLogs: Array<{ id: string; action: string; target_type: string; target_id: string; admin_email?: string; created_at: string; metadata?: Record<string, unknown> }>;
      }>("database", "list_restorable", { limit }),
    rollbackPage: (pageId: string) =>
      this.request<{ restored: boolean; page: { id: string; title: string } }>("database", "rollback_page", { pageId }),
    listHandlers: () =>
      this.request<{
        webhooks: Array<{ id: string; url: string; events: string[]; active: boolean; created_at: string; user_id: string }>;
        deliveries: Array<{ id: string; endpoint_id: string; event_type: string; status: string; attempts: number; last_error?: string; created_at: string }>;
      }>("database", "list_handlers"),
    toggleHandler: (id: string, active: boolean) =>
      this.request<{ updated: boolean; handler: { id: string; active: boolean } }>("database", "toggle_handler", { id, active }),
    inspectTable: (table: string, limit = 25, offset = 0) =>
      this.request<{ table: string; total: number; rows: Array<Record<string, unknown>> }>("database", "inspect_table", { table, limit, offset }),
    logs: (limit = 50) =>
      this.request<{
        auditLogs: Array<Record<string, unknown>>;
        developerLogs: Array<Record<string, unknown>>;
      }>("database", "logs", { limit }),
    backupExport: (tables: string[], limit = 1000) =>
      this.request<{
        exportedAt: string;
        tables: string[];
        totalRows: number;
        data: Record<string, Array<Record<string, unknown>>>;
      }>("database", "backup_export", { tables, limit }),
    createSnapshot: (name: string, tables: string[], limit = 500) =>
      this.request<{ snapshot: Record<string, unknown> }>("database", "create_snapshot", { name, tables, limit }),
    listSnapshots: (limit = 20) =>
      this.request<{
        snapshots: Array<{ id: string; target_id: string; created_at: string; admin_email?: string; metadata?: { name?: string; tables?: string[]; totalRows?: number; data?: Record<string, Array<Record<string, unknown>>> } }>;
        pageVersions: Array<{ id: string; page_id: string; title: string; user_id: string; created_at: string }>;
        auditLogs: Array<{ id: string; action: string; target_type: string; target_id: string; admin_email?: string; created_at: string; metadata?: Record<string, unknown> }>;
      }>("database", "list_snapshots", { limit }),
    restoreSnapshot: (table: string, rows: Array<Record<string, unknown>>, snapshotName = "manual_backup") =>
      this.request<{ restored: boolean; table: string; count: number }>("database", "restore_snapshot", { table, rows, snapshotName }),
    rollbackPageVersion: (versionId: string) =>
      this.request<{ restored: boolean; page: { id: string; title: string } }>("database", "rollback_page_version", { versionId }),
    drOverview: () =>
      this.request<Record<string, unknown>>("database", "dr_overview"),
    drPreviewRestore: (snapshotId: string) =>
      this.request<{
        snapshotId: string;
        snapshotName: string;
        snapshotCreatedAt: string;
        flaggedResurrections: Array<{ table: string; rowId: string; matchedDeletedId: string; reason: string }>;
        tableDiffs: Array<{ table: string; snapshotRows: number; liveRows: number; writesAfterSnapshot: number; blockedResurrections: number }>;
      }>("database", "dr_preview_restore", { snapshotId }),
    drRequestRestore: (payload: {
      snapshotId: string;
      targetEnv: "staging" | "production";
      resurrectionAction: "exclude" | "review_halt";
      stagingDryRunId?: string | null;
    }) =>
      this.request<{ request: Record<string, unknown> }>("database", "dr_request_restore", {
        ...payload,
        sessionToken: getAdminToken(),
      }),
    drApproveRestore: (requestId: string) =>
      this.request<{ request: Record<string, unknown> }>("database", "dr_approve_restore", {
        requestId,
        sessionToken: getAdminToken(),
      }),
    drExecuteRestore: (requestId: string, typedConfirmation: string) =>
      this.request<{
        request: Record<string, unknown>;
        restoredTables: Record<string, number>;
        resurrectionBlocked: Array<{ table: string; rowId: string; matchedDeletedId: string; reason: string }>;
      }>("database", "dr_execute_restore", {
        requestId,
        typedConfirmation,
        sessionToken: getAdminToken(),
      }),
    drRunDrill: (drillType: "manual" | "scheduled" = "manual") =>
      this.request<{ drill: Record<string, unknown> }>("database", "dr_run_drill", {
        drillType,
        sessionToken: getAdminToken(),
      }),
  };

  platform = {
    mcpOverview: () => this.request<Record<string, unknown>>("platform", "mcp_overview"),
    mcpRevokeToken: (id: string) => this.request<{ revoked: boolean; id: string }>("platform", "mcp_revoke_token", { id }),
    mcpRevokeApiKey: (id: string) => this.request<{ revoked: boolean; id: string }>("platform", "mcp_revoke_api_key", { id }),
    authSecurityOverview: () => this.request<Record<string, unknown>>("platform", "auth_security_overview"),
    oauthCreateApp: (payload: { name: string; redirect_uris: string; scopes: string }) =>
      this.request<{ app: Record<string, unknown> }>("platform", "oauth_create_app", payload),
    oauthDeleteApp: (id: string) => this.request<{ deleted: boolean }>("platform", "oauth_delete_app", { id }),
    revokeConnectedAccount: (id: string) => this.request<{ removed: boolean }>("platform", "revoke_connected_account", { id }),
    toggleKillSwitch: (scope: string, disabled: boolean, reason?: string) =>
      this.request<{ killSwitch: Record<string, unknown> }>("platform", "toggle_kill_switch", { scope, disabled, reason }),
    syncOverview: () => this.request<Record<string, unknown>>("platform", "sync_overview"),
    syncRetryMutation: (id: string) => this.request<{ mutation: Record<string, unknown> }>("platform", "sync_retry_mutation", { id }),
    devtoolsOverview: () => this.request<Record<string, unknown>>("platform", "devtools_overview"),
    devtoolsDiagnostics: () => this.request<{ checks: Array<Record<string, unknown>>; checkedAt: string }>("platform", "devtools_diagnostics"),
    devtoolsRequestTest: (payload: { path: string; method: string; headers?: Record<string, string>; body?: unknown }) =>
      this.request<{ status: number; ok: boolean; latencyMs: number; headers: Record<string, string>; body: string }>("platform", "devtools_request_test", payload),
    agentsOverview: () => this.request<Record<string, unknown>>("platform", "agents_overview"),
    agentUpdateRunStatus: (id: string, status: string) =>
      this.request<{ run: Record<string, unknown> }>("platform", "agent_update_run_status", { id, status }),
    agentToggleAutomation: (id: string, enabled: boolean) =>
      this.request<{ automation: Record<string, unknown> }>("platform", "agent_toggle_automation", { id, enabled }),
  };

  users = {
    count: () => this.request<{ total: number }>("users", "count"),
    list: (limit = 50, offset = 0) => this.request<unknown>("users", "list", { limit, offset }),
    get: (userId: string) => this.request<unknown>("users", "user", { userId }),
    sessions: (userId: string) => this.request<unknown>("users", "sessions", { userId }),
    organizations: (userId: string) => this.request<unknown>("users", "organizations", { userId }),
    ban: (userId: string, reason: string, banType: string, expiresAt?: string | null) =>
      this.request<{ success: boolean }>("users", "ban", { userId, reason, banType, expiresAt, sessionToken: getAdminToken() }),
    hardBan: (userId: string, reason: string) =>
      this.request<{ success: boolean }>("users", "hard_ban", { userId, reason, sessionToken: getAdminToken() }),
    unban: (userId: string) =>
      this.request<{ success: boolean }>("users", "unban", { userId, sessionToken: getAdminToken() }),
    delete: (userId: string) =>
      this.request<{ success: boolean }>("users", "delete", { userId, sessionToken: getAdminToken() }),
    restore: (accountId: string) =>
      this.request<{ success: boolean }>("users", "restore", { accountId, sessionToken: getAdminToken() }),
    permanentDelete: (accountId: string) =>
      this.request<{ success: boolean }>("users", "permanent_delete", { accountId, sessionToken: getAdminToken() }),
    signInToken: (userId: string, expiresInSeconds = 7 * 24 * 60 * 60) =>
      this.request<{ url: string | null; token_id: string | null; status: string | null; user_id: string; expires_in_seconds: number }>(
        "users", "sign_in_token", {
          userId,
          expiresInSeconds,
          sessionToken: getAdminToken(),
          appOrigin: import.meta.env.VITE_APP_URL ?? window.location.origin,
        }
      ),
  };

  analytics = {
    liveUsers: () => this.request<{ liveUsers: number }>("analytics", "live-users"),
    retention: (date_from = "-7d") => this.request<unknown>("analytics", "retention", { date_from }),
    sessionRecordings: (date_from = "-7d", limit = 50) => this.request<{ total: number; hasMore: boolean }>("analytics", "session-recordings", { date_from, limit }),
    featureFlags: () => this.request<Array<Record<string, unknown>>>("analytics", "feature-flags"),
  };

  errors = {
    issueCounts: () => this.request<{ total: number }>("errors", "issue-counts"),
    events: (limit = 50) => this.request<unknown>("errors", "events", { limit }),
  };

  email = {
    analytics: () => this.request<{ total: number; delivered: number; bounced: number; complaints: number }>("email", "analytics"),
  };

  deployments = {
    list: (limit = 25) => this.request<unknown>("deployments", "list", { limit }),
  };
}

export const adminApi = new AdminApi();
