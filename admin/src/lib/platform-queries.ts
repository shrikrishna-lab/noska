import { supabase, SUPABASE_ENABLED, getAdminToken } from "./supabase";
import { adminApi } from "./admin-api";

export const SUPABASE_URL = String(import.meta.env.VITE_SUPABASE_URL || "https://yxgtmzksnyarlivgxujf.supabase.co").replace(/\/+$/, "");
const SUPABASE_ANON_KEY = String(import.meta.env.VITE_SUPABASE_ANON_KEY || "");

export async function safeAdminSelect(table: string, limit = 50, orderCol = "created_at"): Promise<Record<string, unknown>[]> {
  if (!SUPABASE_ENABLED || !supabase) return [];
  const token = getAdminToken();
  if (!token) return [];
  try {
    const { data, error } = await supabase.rpc("admin_select", {
      p_session_token: token,
      p_table: table,
      p_select: "*",
      p_order_col: orderCol,
      p_order_dir: "desc",
      p_limit: limit,
    });
    if (error || !Array.isArray(data)) return [];
    return data as Record<string, unknown>[];
  } catch {
    return [];
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function fetchMcpOverview(): Promise<Record<string, any>> {
  try {
    return await adminApi.platform.mcpOverview();
  } catch {
    const [apiKeys, oauthApps, oauthTokens, pluginInstalls, pluginRuns, devLogs] = await Promise.all([
      safeAdminSelect("user_api_keys", 50),
      safeAdminSelect("oauth_apps", 50),
      safeAdminSelect("oauth_tokens", 50),
      safeAdminSelect("plugin_installations", 50),
      safeAdminSelect("plugin_runs", 50),
      safeAdminSelect("developer_audit_log", 50),
    ]);
    let mcpReachable = false;
    let mcpStatus = 0;
    const t0 = Date.now();
    try {
      const r = await fetch(`${SUPABASE_URL}/functions/v1/mcp/.well-known/oauth-protected-resource`);
      mcpStatus = r.status;
      mcpReachable = r.ok;
    } catch {
      mcpReachable = false;
    }
    return {
      server: {
        name: "noska",
        version: "5.1.0",
        endpoint: `${SUPABASE_URL}/functions/v1/mcp`,
        reachable: mcpReachable,
        status: mcpStatus,
        latencyMs: Date.now() - t0,
        defaultProtocol: "2025-06-18",
        supportedProtocols: ["2025-06-18", "2025-03-26", "2024-11-05"],
        rateLimitPerMinute: 120,
        executionsPerHour: 20,
        maxBatchSize: 20,
      },
      counts: {
        tools: 0,
        resources: 0,
        prompts: 0,
        apiKeys: apiKeys.length,
        oauthApps: oauthApps.length,
        activeTokens: oauthTokens.filter((t) => !t.revoked).length,
        plugins: pluginInstalls.length,
      },
      tools: [],
      resources: [],
      prompts: [],
      apiKeys,
      oauthApps,
      oauthTokens,
      pluginInstallations: pluginInstalls,
      pluginRuns,
      recentLogs: devLogs,
      executionSettings: [],
    };
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function fetchAuthSecurityOverview(): Promise<Record<string, any>> {
  try {
    return await adminApi.platform.authSecurityOverview();
  } catch {
    const [oauthApps, connectedAccounts, apiKeys, adminAccounts, securityLogs, adminLogs, killSwitches] = await Promise.all([
      safeAdminSelect("oauth_apps", 50),
      safeAdminSelect("connected_accounts", 50),
      safeAdminSelect("user_api_keys", 100),
      safeAdminSelect("admin_users", 50),
      safeAdminSelect("security_audit_log", 100),
      safeAdminSelect("admin_audit_log", 50),
      safeAdminSelect("ai_kill_switches", 30, "updated_at"),
    ]);
    return { oauthApps, connectedAccounts, apiKeys, adminAccounts, securityLogs, adminLogs, killSwitches, idempotencyKeys: [] };
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function fetchSyncOverview(): Promise<Record<string, any>> {
  try {
    return await adminApi.platform.syncOverview();
  } catch {
    const [mutations, outbox, recentPages, pairingSessions] = await Promise.all([
      safeAdminSelect("sync_mutations", 100),
      safeAdminSelect("admin_realtime_outbox", 60),
      safeAdminSelect("pages", 60, "updated_at"),
      safeAdminSelect("desktop_auth_pairs", 30),
    ]);
    const failedMutations = mutations.filter((m) => String(m.status || "").toLowerCase() === "failed" || Boolean(m.error));
    const pendingMutations = mutations.filter((m) => String(m.status || "").toLowerCase() === "pending");
    return {
      stats: {
        totalMutations: mutations.length,
        failedMutations: failedMutations.length,
        pendingMutations: pendingMutations.length,
        outboxEvents: outbox.length,
        versionedPages: recentPages.length,
        pairingSessions: pairingSessions.length,
      },
      mutations,
      failedMutations,
      outbox,
      recentPages,
      tombstones: recentPages.filter((p) => Boolean(p.deleted_at)),
      pairingSessions,
    };
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function fetchDevtoolsOverview(): Promise<Record<string, any>> {
  try {
    return await adminApi.platform.devtoolsOverview();
  } catch {
    const [webhooks, deliveries, devLogs, manifests] = await Promise.all([
      safeAdminSelect("noska_webhook_endpoints", 50),
      safeAdminSelect("noska_webhook_deliveries", 80),
      safeAdminSelect("developer_audit_log", 60),
      safeAdminSelect("plugin_manifests", 40),
    ]);
    return {
      endpoints: {
        mcp: `${SUPABASE_URL}/functions/v1/mcp`,
        apiV1: `${SUPABASE_URL}/functions/v1/api-v1`,
        adminApi: `${SUPABASE_URL}/functions/v1/admin-api`,
        webhookReceiver: `${SUPABASE_URL}/functions/v1/webhook-receiver`,
      },
      tools: [],
      resources: [],
      prompts: [],
      webhooks,
      deliveries,
      devLogs,
      manifests,
    };
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function fetchAgentsOverview(): Promise<Record<string, any>> {
  try {
    return await adminApi.platform.agentsOverview();
  } catch {
    const [automations, automationRuns, agentRuns, runEvents, memories, executionSettings, eventQueue, killSwitches] = await Promise.all([
      safeAdminSelect("automations", 50),
      safeAdminSelect("automation_runs", 60),
      safeAdminSelect("agent_runs", 80),
      safeAdminSelect("agent_run_events", 100),
      safeAdminSelect("agent_memories", 60),
      safeAdminSelect("agent_execution_settings", 30, "updated_at"),
      safeAdminSelect("agent_event_queue", 60),
      safeAdminSelect("ai_kill_switches", 20, "updated_at"),
    ]);
    return { automations, automationRuns, agentRuns, runEvents, memories, executionSettings, eventQueue, killSwitches };
  }
}

export async function runLiveRequest(path: string, method: string, headers: Record<string, string>, body?: unknown) {
  try {
    return await adminApi.platform.devtoolsRequestTest({ path, method, headers, body });
  } catch {
    const started = Date.now();
    const res = await fetch(`${SUPABASE_URL}${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(SUPABASE_ANON_KEY ? { apikey: SUPABASE_ANON_KEY } : {}),
        ...headers,
      },
      body: method === "GET" || method === "HEAD" ? undefined : (typeof body === "string" ? body : JSON.stringify(body)),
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
}
