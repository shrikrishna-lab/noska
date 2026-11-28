import { createClient } from "jsr:@supabase/supabase-js";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

const PROTOCOL_VERSION_DEFAULT = "2025-06-18";
const SUPPORTED_PROTOCOLS = ["2025-06-18", "2025-03-26", "2024-11-05"];
const ALL_MCP_TOOLS: Array<Record<string, unknown>> = [
  { name: "list_workspaces", description: "List accessible workspaces in Noska" },
  { name: "list_pages", description: "List pages in a workspace" },
  { name: "get_page", description: "Read a page and its blocks by ID" },
  { name: "search_pages", description: "Search pages across the workspace" },
  { name: "create_page", description: "Create a new page with markdown/blocks" },
  { name: "update_page", description: "Update an existing page" },
  { name: "append_blocks", description: "Append blocks to an existing page" },
  { name: "run_agent", description: "Invoke a persistent Noska AI agent" },
  { name: "run_automation", description: "Trigger a workspace automation" },
  { name: "list_databases", description: "List inline databases in workspace pages" },
  { name: "query_database", description: "Query records from an inline database" },
  { name: "create_database_row", description: "Insert a row into an inline database" },
];
const RESOURCES: Array<Record<string, unknown>> = [
  { uri: "noska://workspaces", name: "Workspaces", description: "List of workspace roots" },
  { uri: "noska://pages/recent", name: "Recent Pages", description: "Recently updated workspace pages" },
];
const PROMPTS: Array<Record<string, unknown>> = [
  { name: "summarize_page", description: "Summarize a Noska page into key takeaways" },
  { name: "daily_briefing", description: "Generate a daily workspace briefing" },
];

async function safeSelect(table: string, cols = "*", limit = 50, orderCol = "created_at") {
  try {
    let q = supabase.from(table).select(cols, { count: "exact" }).limit(limit);
    if (orderCol) q = q.order(orderCol, { ascending: false });
    const res = await q;
    if (res.error) return { data: [] as Record<string, unknown>[], count: 0, error: res.error.message };
    return { data: (res.data ?? []) as Record<string, unknown>[], count: res.count ?? (res.data?.length ?? 0), error: null };
  } catch (e) {
    return { data: [] as Record<string, unknown>[], count: 0, error: e instanceof Error ? e.message : "query failed" };
  }
}

export async function adminPlatform(action: string, payload: Record<string, unknown>): Promise<unknown> {
  switch (action) {
    // ═══════════════════════════════════════════════════════════════════════
    // 2. MCP MANAGEMENT
    // ═══════════════════════════════════════════════════════════════════════
    case "mcp_overview": {
      const [keysRes, oauthAppsRes, oauthTokensRes, pluginInstallsRes, pluginRunsRes, devLogsRes, execSettingsRes] = await Promise.all([
        safeSelect("user_api_keys", "id,user_id,name,prefix,scopes,allowed_tools,read_only,grant_mode,rate_limit_per_min,last_used_at,revoked_at,expires_at,created_at,default_workspace_id", 100),
        safeSelect("oauth_apps", "id,user_id,name,client_id,redirect_uris,scopes,homepage_url,status,created_at,revoked_at", 100),
        safeSelect("oauth_tokens", "id,app_id,client_id,user_id,workspace_id,scopes,last_used_at,expires_at,revoked_at,created_at", 100),
        safeSelect("plugin_installations", "id,plugin_id,workspace_id,enabled,config,created_at", 50),
        safeSelect("plugin_runs", "id,plugin_id,status,duration_ms,created_at", 50),
        safeSelect("developer_audit_log", "id,user_id,action,resource,resource_id,surface,api_key_id,request_id,metadata,created_at", 200),
        safeSelect("agent_execution_settings", "*", 10, "updated_at"),
      ]);

      const userIds = Array.from(new Set([
        ...keysRes.data.map((k) => String(k.user_id ?? "")),
        ...oauthAppsRes.data.map((a) => String(a.user_id ?? "")),
        ...oauthTokensRes.data.map((t) => String(t.user_id ?? "")),
        ...devLogsRes.data.map((l) => String(l.user_id ?? "")),
      ].filter(Boolean)));

      const usersById: Record<string, { user_id: string; user_name?: string; email?: string }> = {};
      if (userIds.length > 0) {
        const { data: profiles } = await supabase
          .from("user_profiles")
          .select("user_id,user_name,email")
          .in("user_id", userIds.slice(0, 200));
        for (const p of (profiles ?? []) as Array<{ user_id: string; user_name?: string; email?: string }>) {
          usersById[p.user_id] = p;
        }
      }

      const appsById = new Map<string, Record<string, unknown>>();
      for (const app of oauthAppsRes.data) {
        if (app.id) appsById.set(String(app.id), app);
        if (app.client_id) appsById.set(String(app.client_id), app);
      }

      const usageMap = new Map<string, {
        userId: string;
        userName: string;
        email: string;
        clients: Array<{ type: "oauth" | "api_key"; name: string; clientIdOrPrefix: string; surface: string; scopes: string[]; readOnly: boolean; grantMode: string; rateLimit: number | null; allowedTools: string[]; lastUsedAt: string | null; active: boolean; redirectUris: string[] }>;
        totalRequests: number;
        mcpRequests: number;
        apiRequests: number;
        lastRequestAt: string | null;
        recentActions: string[];
      }>();

      const ensureUser = (uid: string) => {
        if (!usageMap.has(uid)) {
          const prof = usersById[uid];
          usageMap.set(uid, {
            userId: uid,
            userName: prof?.user_name || uid,
            email: prof?.email || "",
            clients: [],
            totalRequests: 0,
            mcpRequests: 0,
            apiRequests: 0,
            lastRequestAt: null,
            recentActions: [],
          });
        }
        return usageMap.get(uid)!;
      };

      for (const tok of oauthTokensRes.data) {
        const uid = String(tok.user_id ?? "");
        if (!uid) continue;
        const entry = ensureUser(uid);
        const app = appsById.get(String(tok.app_id ?? "")) ?? appsById.get(String(tok.client_id ?? ""));
        const redirectUris = Array.isArray(app?.redirect_uris) ? app.redirect_uris.map(String) : [];
        const appName = String(app?.name ?? tok.client_id ?? "OAuth Client");
        entry.clients.push({
          type: "oauth",
          name: appName,
          clientIdOrPrefix: String(tok.client_id ?? app?.client_id ?? ""),
          surface: "mcp / oauth",
          scopes: Array.isArray(tok.scopes) ? tok.scopes.map(String) : [],
          readOnly: false,
          grantMode: "oauth",
          rateLimit: null,
          allowedTools: [],
          lastUsedAt: tok.last_used_at ? String(tok.last_used_at) : null,
          active: !tok.revoked_at && (!tok.expires_at || new Date(String(tok.expires_at)).getTime() > Date.now()),
          redirectUris,
        });
      }

      for (const key of keysRes.data) {
        const uid = String(key.user_id ?? "");
        if (!uid) continue;
        const entry = ensureUser(uid);
        entry.clients.push({
          type: "api_key",
          name: String(key.name ?? "API Key"),
          clientIdOrPrefix: `${String(key.prefix ?? "nsk_")}…`,
          surface: "api-v1 / mcp",
          scopes: Array.isArray(key.scopes) ? key.scopes.map(String) : [],
          readOnly: Boolean(key.read_only),
          grantMode: String(key.grant_mode ?? "explicit"),
          rateLimit: typeof key.rate_limit_per_min === "number" ? key.rate_limit_per_min : null,
          allowedTools: Array.isArray(key.allowed_tools) ? key.allowed_tools.map(String) : [],
          lastUsedAt: key.last_used_at ? String(key.last_used_at) : null,
          active: !key.revoked_at && (!key.expires_at || new Date(String(key.expires_at)).getTime() > Date.now()),
          redirectUris: [],
        });
      }

      for (const log of devLogsRes.data) {
        const uid = String(log.user_id ?? "");
        if (!uid) continue;
        const entry = ensureUser(uid);
        entry.totalRequests += 1;
        const surf = String(log.surface ?? "").toLowerCase();
        if (surf.includes("mcp")) entry.mcpRequests += 1;
        else entry.apiRequests += 1;
        const ts = log.created_at ? String(log.created_at) : null;
        if (ts && (!entry.lastRequestAt || ts > entry.lastRequestAt)) entry.lastRequestAt = ts;
        const act = String(log.action ?? "");
        if (act && !entry.recentActions.includes(act) && entry.recentActions.length < 8) {
          entry.recentActions.push(act);
        }
      }

      // Live ping to MCP Edge Function
      const mcpStart = Date.now();
      let mcpReachable = false;
      let mcpStatus = 0;
      try {
        const ping = await fetch(`${SUPABASE_URL}/functions/v1/mcp/.well-known/oauth-protected-resource`);
        mcpStatus = ping.status;
        mcpReachable = ping.ok;
      } catch {
        mcpReachable = false;
      }
      const mcpLatencyMs = Date.now() - mcpStart;

      return {
        server: {
          name: "noska",
          version: "5.1.0",
          endpoint: `${SUPABASE_URL}/functions/v1/mcp`,
          reachable: mcpReachable,
          status: mcpStatus,
          latencyMs: mcpLatencyMs,
          defaultProtocol: PROTOCOL_VERSION_DEFAULT,
          supportedProtocols: SUPPORTED_PROTOCOLS,
          rateLimitPerMinute: 120,
          executionsPerHour: 20,
          maxBatchSize: 20,
        },
        counts: {
          tools: ALL_MCP_TOOLS.length,
          resources: RESOURCES.length,
          prompts: PROMPTS.length,
          apiKeys: keysRes.count,
          oauthApps: oauthAppsRes.count,
          activeTokens: oauthTokensRes.data.filter((t) => !t.revoked_at).length,
          plugins: pluginInstallsRes.count,
          activeUsers: usageMap.size,
          totalRequests: devLogsRes.data.length,
        },
        tools: ALL_MCP_TOOLS.map((t) => ({
          name: t.name,
          description: t.description,
          inputSchema: t.inputSchema ?? null,
        })),
        resources: RESOURCES,
        prompts: PROMPTS,
        apiKeys: keysRes.data,
        oauthApps: oauthAppsRes.data,
        oauthTokens: oauthTokensRes.data,
        pluginInstallations: pluginInstallsRes.data,
        pluginRuns: pluginRunsRes.data,
        recentLogs: devLogsRes.data,
        usersById,
        userUsage: Array.from(usageMap.values()).sort((a, b) => b.totalRequests - a.totalRequests),
        executionSettings: execSettingsRes.data,
      };
    }

    case "mcp_revoke_token": {
      const tokenId = String(payload.id ?? "").trim();
      if (!tokenId) throw new Error("Token id is required");
      const { error } = await supabase.from("oauth_tokens").update({ revoked_at: new Date().toISOString() }).eq("id", tokenId);
      if (error) throw new Error(error.message);
      return { revoked: true, id: tokenId };
    }

    case "mcp_revoke_api_key": {
      const keyId = String(payload.id ?? "").trim();
      if (!keyId) throw new Error("API key id is required");
      const { error } = await supabase.from("user_api_keys").update({ revoked_at: new Date().toISOString() }).eq("id", keyId);
      if (error) throw new Error(error.message);
      return { revoked: true, id: keyId };
    }

    // ═══════════════════════════════════════════════════════════════════════
    // 3. AUTHENTICATION & SECURITY
    // ═══════════════════════════════════════════════════════════════════════
    case "auth_security_overview": {
      const [oauthAppsRes, connectedRes, apiKeysRes, adminAccRes, secLogsRes, adminLogsRes, killSwitchRes, idempRes] = await Promise.all([
        safeSelect("oauth_apps", "*", 50),
        safeSelect("connected_accounts", "*", 50),
        safeSelect("user_api_keys", "id,user_id,name,prefix,scopes,revoked_at,last_used_at,created_at", 100),
        safeSelect("admin_users", "id,email,name,role,created_at,last_login", 50),
        safeSelect("security_audit_log", "*", 100),
        safeSelect("admin_audit_log", "*", 50),
        safeSelect("ai_kill_switches", "*", 30, "updated_at"),
        safeSelect("idempotency_keys", "key,status,created_at", 50),
      ]);

      return {
        oauthApps: oauthAppsRes.data,
        connectedAccounts: connectedRes.data,
        apiKeys: apiKeysRes.data,
        adminAccounts: adminAccRes.data,
        securityLogs: secLogsRes.data,
        adminLogs: adminLogsRes.data,
        killSwitches: killSwitchRes.data,
        idempotencyKeys: idempRes.data,
      };
    }

    case "oauth_create_app": {
      const name = String(payload.name ?? "").trim();
      if (!name) throw new Error("App name is required");
      const redirectUris = Array.isArray(payload.redirect_uris)
        ? payload.redirect_uris
        : String(payload.redirect_uris ?? "").split(",").map((s) => s.trim()).filter(Boolean);
      const scopes = Array.isArray(payload.scopes)
        ? payload.scopes
        : String(payload.scopes ?? "read,write").split(",").map((s) => s.trim()).filter(Boolean);
      const clientId = `noska_app_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
      const { data, error } = await supabase
        .from("oauth_apps")
        .insert({ name, client_id: clientId, redirect_uris: redirectUris, scopes })
        .select("*")
        .single();
      if (error) throw new Error(error.message);
      return { app: data };
    }

    case "oauth_delete_app": {
      const id = String(payload.id ?? "").trim();
      if (!id) throw new Error("App id is required");
      const { error } = await supabase.from("oauth_apps").delete().eq("id", id);
      if (error) throw new Error(error.message);
      return { deleted: true, id };
    }

    case "revoke_connected_account": {
      const id = String(payload.id ?? "").trim();
      if (!id) throw new Error("Connected account id is required");
      const { error } = await supabase.from("connected_accounts").delete().eq("id", id);
      if (error) throw new Error(error.message);
      return { removed: true, id };
    }

    case "toggle_kill_switch": {
      const scope = String(payload.scope ?? "global").trim();
      const disabled = Boolean(payload.disabled);
      const reason = String(payload.reason ?? "").trim() || null;
      const { data, error } = await supabase
        .from("ai_kill_switches")
        .upsert({ scope, disabled, reason, updated_at: new Date().toISOString() }, { onConflict: "scope" })
        .select("*")
        .single();
      if (error) throw new Error(error.message);
      return { killSwitch: data };
    }

    // ═══════════════════════════════════════════════════════════════════════
    // 5. SYNCHRONIZATION
    // ═══════════════════════════════════════════════════════════════════════
    case "sync_overview": {
      const [mutationsRes, outboxRes, pagesRes, trashedRes, pairingRes] = await Promise.all([
        safeSelect("sync_mutations", "*", 100),
        safeSelect("admin_realtime_outbox", "*", 60),
        safeSelect("pages", "id,title,version,last_op_id,updated_at,trashed,workspace_id,user_id", 60, "updated_at"),
        safeSelect("pages", "id,title,deleted_at,updated_at,workspace_id", 40, "updated_at"),
        safeSelect("desktop_auth_pairs", "*", 30),
      ]);

      const mutations = mutationsRes.data;
      const failedMutations = mutations.filter((m) => String(m.status || "").toLowerCase() === "failed" || Boolean(m.error));
      const pendingMutations = mutations.filter((m) => String(m.status || "").toLowerCase() === "pending");

      return {
        stats: {
          totalMutations: mutationsRes.count,
          failedMutations: failedMutations.length,
          pendingMutations: pendingMutations.length,
          outboxEvents: outboxRes.count,
          versionedPages: pagesRes.count,
          pairingSessions: pairingRes.count,
        },
        mutations,
        failedMutations,
        outbox: outboxRes.data,
        recentPages: pagesRes.data,
        tombstones: trashedRes.data.filter((p) => Boolean(p.deleted_at)),
        pairingSessions: pairingRes.data,
      };
    }

    case "sync_retry_mutation": {
      const id = String(payload.id ?? "").trim();
      if (!id) throw new Error("Mutation id is required");
      const { data, error } = await supabase
        .from("sync_mutations")
        .update({ status: "pending", error: null })
        .eq("id", id)
        .select("*")
        .single();
      if (error) throw new Error(error.message);
      return { mutation: data };
    }

    // ═══════════════════════════════════════════════════════════════════════
    // 6. DEVELOPER TOOLS
    // ═══════════════════════════════════════════════════════════════════════
    case "devtools_overview": {
      const [webhooksRes, deliveriesRes, devLogsRes, manifestsRes] = await Promise.all([
        safeSelect("noska_webhook_endpoints", "*", 50),
        safeSelect("noska_webhook_deliveries", "*", 80),
        safeSelect("developer_audit_log", "*", 60),
        safeSelect("plugin_manifests", "*", 40),
      ]);

      return {
        endpoints: {
          mcp: `${SUPABASE_URL}/functions/v1/mcp`,
          apiV1: `${SUPABASE_URL}/functions/v1/api-v1`,
          adminApi: `${SUPABASE_URL}/functions/v1/admin-api`,
          webhookReceiver: `${SUPABASE_URL}/functions/v1/webhook-receiver`,
        },
        tools: ALL_MCP_TOOLS.map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema ?? null })),
        resources: RESOURCES,
        prompts: PROMPTS,
        webhooks: webhooksRes.data,
        deliveries: deliveriesRes.data,
        devLogs: devLogsRes.data,
        manifests: manifestsRes.data,
      };
    }

    case "devtools_diagnostics": {
      const targets = [
        { name: "Supabase Postgres", url: `${SUPABASE_URL}/rest/v1/workspaces?select=id&limit=1`, headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` } },
        { name: "MCP Server (v5.1)", url: `${SUPABASE_URL}/functions/v1/mcp/.well-known/oauth-protected-resource`, headers: {} },
        { name: "Public API v1", url: `${SUPABASE_URL}/functions/v1/api-v1`, headers: {} },
        { name: "Admin API", url: `${SUPABASE_URL}/functions/v1/admin-api`, headers: {} },
      ];
      const results = await Promise.all(
        targets.map(async (t) => {
          const started = Date.now();
          try {
            const res = await fetch(t.url, { method: "GET", headers: t.headers as Record<string, string> });
            return { name: t.name, url: t.url, status: res.status, ok: res.status < 500, latencyMs: Date.now() - started };
          } catch (err) {
            return { name: t.name, url: t.url, status: 0, ok: false, latencyMs: Date.now() - started, error: err instanceof Error ? err.message : "Unreachable" };
          }
        })
      );
      return { checks: results, checkedAt: new Date().toISOString() };
    }

    case "devtools_request_test": {
      const path = String(payload.path ?? "/functions/v1/mcp/.well-known/oauth-protected-resource").trim();
      const method = String(payload.method ?? "GET").toUpperCase();
      const headers = (payload.headers && typeof payload.headers === "object" ? payload.headers : {}) as Record<string, string>;
      const bodyStr = payload.body ? (typeof payload.body === "string" ? payload.body : JSON.stringify(payload.body)) : undefined;
      if (!path.startsWith("/")) throw new Error("Path must start with /");
      const started = Date.now();
      const res = await fetch(`${SUPABASE_URL}${path}`, {
        method,
        headers: { "Content-Type": "application/json", ...headers },
        body: method === "GET" || method === "HEAD" ? undefined : bodyStr,
      });
      const text = await res.text();
      return {
        status: res.status,
        ok: res.ok,
        latencyMs: Date.now() - started,
        headers: Object.fromEntries(res.headers.entries()),
        body: text.slice(0, 12000),
      };
    }

    // ═══════════════════════════════════════════════════════════════════════
    // 8. AGENT MANAGEMENT
    // ═══════════════════════════════════════════════════════════════════════
    case "agents_overview": {
      const [automationsRes, autoRunsRes, agentRunsRes, runEventsRes, memoriesRes, settingsRes, queueRes, killRes] = await Promise.all([
        safeSelect("automations", "*", 50),
        safeSelect("automation_runs", "*", 60),
        safeSelect("agent_runs", "*", 80),
        safeSelect("agent_run_events", "*", 100),
        safeSelect("agent_memories", "*", 60),
        safeSelect("agent_execution_settings", "*", 30, "updated_at"),
        safeSelect("agent_event_queue", "*", 60),
        safeSelect("ai_kill_switches", "*", 20, "updated_at"),
      ]);

      return {
        automations: automationsRes.data,
        automationRuns: autoRunsRes.data,
        agentRuns: agentRunsRes.data,
        runEvents: runEventsRes.data,
        memories: memoriesRes.data,
        executionSettings: settingsRes.data,
        eventQueue: queueRes.data,
        killSwitches: killRes.data,
      };
    }

    case "agent_update_run_status": {
      const id = String(payload.id ?? "").trim();
      const status = String(payload.status ?? "").trim();
      if (!id || !status) throw new Error("id and status are required");
      const { data, error } = await supabase
        .from("agent_runs")
        .update({ status, finished_at: status === "completed" || status === "cancelled" || status === "failed" ? new Date().toISOString() : null })
        .eq("id", id)
        .select("*")
        .single();
      if (error) throw new Error(error.message);
      return { run: data };
    }

    case "agent_toggle_automation": {
      const id = String(payload.id ?? "").trim();
      const enabled = Boolean(payload.enabled);
      if (!id) throw new Error("Automation id is required");
      const { data, error } = await supabase
        .from("automations")
        .update({ enabled, updated_at: new Date().toISOString() })
        .eq("id", id)
        .select("*")
        .single();
      if (error) throw new Error(error.message);
      return { automation: data };
    }

    default:
      throw new Error(`Unknown platform action: ${action}`);
  }
}
