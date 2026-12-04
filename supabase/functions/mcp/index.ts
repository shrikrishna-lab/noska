// ============================================================================
// Noska MCP v6.0 — dual-era MCP 2.0 (2026-07-28 + 2025-11-25/06-18/03-26/2024-11-05)
// on @modelcontextprotocol/server@2.4.0.
//
// Every JSON-RPC request flows through, in order:
//   authenticate → SDK transport/protocol → resolve tool → POLICY → RATE LIMIT
//   → EXECUTION BUDGET → WORKSPACE GUARD → handler → VERIFY → AUDIT
//
// Policy decisions live in _shared/mcp/policy.ts — never in tools.
// Audit rows never contain secrets or full arguments.
//
// Transport: Streamable HTTP via SDK v2 `createMcpHandler` (stateless per-request
// _meta envelope + `server/discover` + `subscriptions/listen` on 2026-07-28,
// with graceful legacy support for 2025-11-25 / 2025-06-18 / 2025-03-26 / 2024-11-05).
// Supports:
//   - Authorization: Bearer nsk_… (API key) AND Bearer noska_at_… (OAuth)
//   - ?key=nsk_… one-link fallback for header-less clients — never logged
//   - Mcp-Session-Id lifecycle (initialize → POST/GET → DELETE) for legacy clients
//   - GET SSE keepalive for stateful clients, DELETE session close
//   - RFC 8414 / RFC 9728 discovery for ChatGPT + Claude connectors
// ============================================================================

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import {
  Server,
  createMcpHandler,
  ResourceNotFoundError,
  ProtocolError,
  INVALID_PARAMS,
  isLegacyRequest,
  type McpRequestContext,
  type CallToolResult,
  type ListToolsResult,
  type ListResourcesResult,
  type ListResourceTemplatesResult,
  type ReadResourceResult,
  type ListPromptsResult,
  type GetPromptResult,
  type CompleteResult,
} from "npm:@modelcontextprotocol/server@2.4.0";
import { authenticate, McpError, db as _db, type KeyRow } from "./shared.ts";
import { PlatformError } from "../_shared/core/pure.ts";
import { assertWorkspaceAccess } from "../_shared/capabilities/platform.ts";
import {
  authorizeTool, authorizeWorkspaceAction, PolicyError, PolicyErrors,
  type PolicyTool, type WorkspaceContext,
} from "../_shared/mcp/policy.ts";
import {
  SUPPORTED_PROTOCOLS, PROTOCOL_VERSION_DEFAULT,
  RATE_LIMIT_PER_MINUTE, EXECUTIONS_PER_HOUR,
  CORS_ALLOW_HEADERS, MAX_BATCH_SIZE,
  negotiateProtocol, annotationsFor, toolVisibleToKey,
  newSessionId, isSessionExpired, resolveDiscoveryBases, buildDiscoveryDocs, isBatchTooLarge,
  awaitingConfirmationPayload, awaitingConfirmationStructured,
  idempotencyRecordKey, isIdempotencyReplayable,
  buildToolResult, buildToolErrorResult,
} from "./protocol.ts";
import { TOOLS } from "./tools.ts";
import { TOOLS_V5 } from "./tools-v5.ts";
import { TOOLS_V6, RESOURCES, PROMPTS, readResource, getPrompt } from "./tools-v6.ts";
import { TOOLS_V7 } from "./tools-v7.ts";

const PROTOCOL_VERSION = PROTOCOL_VERSION_DEFAULT;
const SERVER_NAME = "noska";
const SERVER_VERSION = "6.0.0";

const SERVER_INSTRUCTIONS =
  "You are operating Noska — the user's personal knowledge workspace — through its native MCP control layer. " +
  "Discover with search/get-workspace-context, read via fetch/resources, write with create-pages/append-blocks/execute-command, " +
  "manage rich tasks, spaced repetition, databases, workspaces, templates and dashboards, " +
  "execute agents and automations server-side (run-agent/run-automation with inspect/cancel/retry), " +
  "and use noska_execute for bounded multi-step goals. Every mutation is verified against persisted state; " +
  "destructive tools require confirm:true.";

/* Dedupe by name — LAST registry wins. (V4 registered run-agent /
 * run-automation as honest UNSUPPORTED stubs; V5 registers the real
 * server-side executors under the same names. Spreading naively would
 * shadow the real implementations with the stubs.) */
const _ALL = [...TOOLS, ...TOOLS_V5, ...TOOLS_V6, ...TOOLS_V7];
const _byName = new Map<string, (typeof _ALL)[number]>();
for (const t of _ALL) _byName.set(t.name, t);
const ALL_TOOLS = [..._byName.values()];

/* ─── Session store (per-isolate; legacy Mcp-Session-Id support) ─── */
const sessions = new Map<string, { created: number; client: string; protocol: string }>();
function pruneSessions(): void {
  const now = Date.now();
  for (const [id, s] of sessions) {
    if (isSessionExpired(s.created, now)) sessions.delete(id);
  }
  if (sessions.size > 5_000) {
    const oldest = [...sessions.entries()].sort((a, b) => a[1].created - b[1].created)[0];
    if (oldest) sessions.delete(oldest[0]);
  }
}

const svc = createClient(
  Deno.env.get("SUPABASE_URL") ?? "",
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
);

function cors(origin: string): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": origin.includes("localhost") || origin.includes("127.0.0.1") ? origin : "*",
    "Access-Control-Allow-Methods": "POST, GET, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": CORS_ALLOW_HEADERS,
    "Access-Control-Expose-Headers": "Mcp-Session-Id, MCP-Protocol-Version, Mcp-Method, Mcp-Name",
    "Content-Type": "application/json",
  };
}

interface RpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}
const rpcErr = (id: RpcRequest["id"], code: number | string, message: string, data?: unknown) =>
  ({ jsonrpc: "2.0", id, error: { code, message, ...(data ? { data } : {}) } });

/** Translate auth failures into the stable error contract (§34). */
function authCodeFromMessage(message: string): string {
  if (/revoked/i.test(message)) return "TOKEN_REVOKED";
  if (/expired/i.test(message)) return "TOKEN_EXPIRED";
  return "AUTH_REQUIRED";
}

/** Fixed-window rate limit, shared with the REST API budget. */
async function rateLimit(key: KeyRow): Promise<void> {
  const windowStart = new Date(Math.floor(Date.now() / 60000) * 60000).toISOString();
  const { data, error } = await svc.rpc("consume_api_rate_limit", {
    p_api_key_id: key.id,
    p_window_start: windowStart,
  });
  if (error) {
    console.error("[mcp] rate-limit rpc failed:", error.message);
    return; // fail open, logged
  }
  if (Number(data ?? 0) > RATE_LIMIT_PER_MINUTE) {
    const reset = Math.ceil(windowStart ? new Date(windowStart).getTime() / 1000 : 0) + 60;
    throw PolicyErrors.rateLimited(Math.max(1, reset - Math.floor(Date.now() / 1000)));
  }
}

/** Execution tools get a hard hourly budget per credential. */
async function executionBudget(key: KeyRow): Promise<void> {
  const since = new Date(Date.now() - 3_600_000).toISOString();
  const { count, error } = await svc
    .from("agent_runs")
    .select("id", { count: "exact", head: true })
    .eq("user_id", key.user_id)
    .gte("created_at", since);
  if (error) return; // fail open, logged
  if ((count ?? 0) >= EXECUTIONS_PER_HOUR) {
    throw PolicyErrors.executionBudget(EXECUTIONS_PER_HOUR);
  }
}

/** Workspace tools validate the requested workspace and map risk→action. */
async function workspaceGuard(tool: (typeof ALL_TOOLS)[number], args: Record<string, unknown>): Promise<void> {
  if (tool.group !== "workspace") return;
  const wsId = typeof args.workspace_id === "string" && args.workspace_id.trim()
    ? args.workspace_id.trim()
    : null;
  if (!wsId) return; // list-style tools scope to the user
  const ws = await assertWorkspaceAccess(args.__userId as string, wsId);
  const isOwner = ws.owner_id === args.__userId;
  const { data: member } = await svc.from("workspace_members")
    .select("role").eq("workspace_id", wsId).eq("user_id", args.__userId).maybeSingle();
  const role = (isOwner ? "owner" : (member?.role as WorkspaceContext["role"]) ?? "none") as WorkspaceContext["role"];
  const action = tool.risk === "GREEN" ? "read" : "write";
  let locked = false;
  if (action !== "read") {
    const { data: isLocked } = await svc.rpc("is_workspace_locked", { p_workspace_id: wsId });
    locked = Boolean(isLocked);
  }
  authorizeWorkspaceAction({ workspaceId: wsId, role, locked }, action);
}

/** Append-only audit — metadata only, never secrets or full args. */
async function audit(entry: {
  key: KeyRow; tool: string; ok: boolean; code?: string;
  latencyMs: number; client: string; requestId: string;
}): Promise<void> {
  svc.from("developer_audit_log").insert({
    user_id: entry.key.user_id,
    action: `mcp.${entry.tool}`,
    resource: "tool",
    resource_id: entry.tool,
    surface: "mcp",
    api_key_id: entry.key.id.startsWith("oauth:") ? null : entry.key.id,
    request_id: entry.requestId,
    metadata: {
      ok: entry.ok,
      code: entry.code ?? null,
      latency_ms: entry.latencyMs,
      client: entry.client.slice(0, 60),
    },
  }).then(undefined, () => {});
}

interface RequestAuthExtra {
  key: KeyRow;
  client: string;
  requestId: string;
  httpStatus?: number;
  retryAfter?: string;
}

function buildNoskaServer(ctx: McpRequestContext): Server {
  const extra = ctx.authInfo?.extra as RequestAuthExtra | undefined;
  const KEY = extra?.key;
  const client = extra?.client ?? "unknown";
  const requestId = extra?.requestId ?? crypto.randomUUID();

  const server = new Server(
    { name: SERVER_NAME, version: SERVER_VERSION },
    {
      capabilities: {
        tools: { listChanged: false },
        resources: { subscribe: false, listChanged: false },
        prompts: { listChanged: false },
        completions: {},
      },
      instructions: SERVER_INSTRUCTIONS,
      cacheHints: {
        "tools/list": { ttlMs: 300_000, cacheScope: "private" },
        "resources/list": { ttlMs: 60_000, cacheScope: "private" },
        "resources/templates/list": { ttlMs: 300_000, cacheScope: "public" },
        "prompts/list": { ttlMs: 300_000, cacheScope: "public" },
        "server/discover": { ttlMs: 300_000, cacheScope: "public" },
      },
    },
  );

  server.setRequestHandler("tools/list", (request) => {
    if (!KEY) throw new ProtocolError(INVALID_PARAMS, "Authentication context missing");
    const cursor = typeof request.params?.cursor === "string" ? request.params.cursor : "";
    const visible = ALL_TOOLS.filter((t) => toolVisibleToKey(KEY, t));
    const PAGE = 100;
    let start = 0;
    if (cursor) {
      const n = Number.parseInt(cursor, 10);
      if (Number.isFinite(n) && n >= 0) start = n;
    }
    const slice = visible.slice(start, start + PAGE);
    const result: ListToolsResult = {
      tools: slice.map((t) => ({
        name: t.name,
        description: `[${t.risk}] [${t.scope}] ${t.description}`,
        inputSchema: t.inputSchema as ListToolsResult["tools"][number]["inputSchema"],
        annotations: annotationsFor(t.risk),
        _meta: { scope: t.scope, risk: t.risk, group: t.group },
        "x-group": t.group,
        "x-risk": t.risk,
        "x-scope": t.scope,
      })),
      ...(start + PAGE < visible.length ? { nextCursor: String(start + PAGE) } : {}),
      _meta: { total: visible.length, hidden: ALL_TOOLS.length - visible.length },
    };
    return result;
  });

  server.setRequestHandler("resources/list", () => {
    const result: ListResourcesResult & { resourceTemplates?: typeof RESOURCES } = {
      resources: [{
        uri: "noska://workspace/current",
        name: "Current workspace context",
        description: "Compact snapshot: pages, open tasks, due reviews, agents, automations.",
        mimeType: "application/json",
      }],
      resourceTemplates: RESOURCES,
    };
    return result;
  });

  server.setRequestHandler("resources/templates/list", () => {
    const result: ListResourceTemplatesResult = {
      resourceTemplates: RESOURCES as ListResourceTemplatesResult["resourceTemplates"],
    };
    return result;
  });

  server.setRequestHandler("resources/read", async (request) => {
    if (!KEY) throw new ProtocolError(INVALID_PARAMS, "Authentication context missing");
    const uri = String(request.params?.uri ?? "");
    await rateLimit(KEY);
    try {
      const contents = await readResource(uri, KEY);
      const result: ReadResourceResult = {
        contents: contents as ReadResourceResult["contents"],
      };
      return result;
    } catch (err) {
      if (err instanceof McpError && (err.status === 404 || err.code === "NOT_FOUND")) {
        throw new ResourceNotFoundError(uri, err.message);
      }
      throw err;
    }
  });

  server.setRequestHandler("prompts/list", () => {
    const result: ListPromptsResult = {
      prompts: PROMPTS as ListPromptsResult["prompts"],
    };
    return result;
  });

  server.setRequestHandler("prompts/get", async (request) => {
    if (!KEY) throw new ProtocolError(INVALID_PARAMS, "Authentication context missing");
    const name = String(request.params?.name ?? "");
    const args = (request.params?.arguments ?? {}) as Record<string, unknown>;
    await rateLimit(KEY);
    try {
      const prompt = await getPrompt(name, args, KEY);
      return prompt as GetPromptResult;
    } catch (err) {
      if (err instanceof McpError && err.status === 404) {
        throw new ProtocolError(INVALID_PARAMS, err.message);
      }
      throw err;
    }
  });

  server.setRequestHandler("completion/complete", () => {
    const result: CompleteResult = { completion: { values: [], hasMore: false } };
    return result;
  });

  server.setRequestHandler("tools/call", async (request) => {
    if (!KEY) throw new ProtocolError(INVALID_PARAMS, "Authentication context missing");
    const name = String(request.params?.name ?? "");
    const tool = ALL_TOOLS.find((t) => t.name === name);
    if (!tool) {
      throw new ProtocolError(INVALID_PARAMS, `Unknown tool "${name}"`);
    }

    const args = { ...((request.params?.arguments ?? {}) as Record<string, unknown>) };
    args.__userId = KEY.user_id;

    /* Confirmation gate for destructive (RED) capabilities (§12). */
    if (tool.risk === "RED") {
      const confirm = args.confirm === true;
      delete args.confirm;
      if (!confirm) {
        return {
          content: [{ type: "text", text: JSON.stringify(awaitingConfirmationPayload(name)) }],
          structuredContent: awaitingConfirmationStructured(name),
          isError: true,
        } satisfies CallToolResult;
      }
    }

    const t0 = Date.now();
    try {
      /* ── POLICY (single choke point) ── */
      const policyTool: PolicyTool = {
        name: tool.name, scope: tool.scope, risk: tool.risk,
        executes: tool.group === "agents" && name.startsWith("run-")
          || tool.group === "automations" && name.startsWith("run-")
          || name === "noska_execute",
      };
      authorizeTool(KEY, policyTool);

      /* ── RATE LIMIT ── */
      await rateLimit(KEY);

      /* ── EXECUTION BUDGET ── */
      if (policyTool.executes) await executionBudget(KEY);

      /* ── WORKSPACE GUARD ── */
      await workspaceGuard(tool, args);
      delete args.__userId;

      /* Idempotency replay (optional idempotency_key argument). */
      const idemKey = typeof args.idempotency_key === "string" ? args.idempotency_key.trim() : "";
      delete args.idempotency_key;

      let payload: unknown;
      if (idemKey) {
        const { data: prior } = await svc.from("api_idempotency_keys")
          .select("response_body,created_at")
          .eq("api_key_id", KEY.id)
          .eq("idempotency_key", idempotencyRecordKey(name, idemKey))
          .maybeSingle();
        if (prior?.response_body && isIdempotencyReplayable(new Date((prior as { created_at: string }).created_at).getTime(), Date.now())) {
          payload = { ...(prior.response_body as object), idempotency_replayed: true };
        }
      }

      if (payload === undefined) {
        const output = await tool.handler(args, KEY);
        payload = tool.verifyTable
          ? await attachVerification(KEY, name, args, output, tool.verifyTable)
          : output;

        if (idemKey && !KEY.id.startsWith("oauth:")) {
          await svc.from("api_idempotency_keys").upsert({
            api_key_id: KEY.id, idempotency_key: idempotencyRecordKey(name, idemKey),
            endpoint: `mcp:${name}`, response_status: 200,
            response_body: payload as never,
          }, { onConflict: "api_key_id,idempotency_key" }).then(undefined, () => {});
        }
      }

      if (!KEY.id.startsWith("oauth:")) {
        svc.from("user_api_keys").update({ last_used_at: new Date().toISOString() })
          .eq("id", KEY.id).then(undefined, () => {});
      }
      audit({ key: KEY, tool: name, ok: true, latencyMs: Date.now() - t0, client, requestId });

      return buildToolResult(payload) as unknown as CallToolResult;
    } catch (err) {
      const code = err instanceof PolicyError ? err.code
        : err instanceof McpError || err instanceof PlatformError ? err.code : "TOOL_FAILED";
      const message = err instanceof Error ? err.message : "Tool execution failed";
      audit({ key: KEY, tool: name, ok: false, code, latencyMs: Date.now() - t0, client, requestId });
      const status = err instanceof PolicyError ? err.status : err instanceof McpError || err instanceof PlatformError ? err.status : 500;
      if (extra && status < 500) {
        extra.httpStatus = status;
        if (status === 429) extra.retryAfter = "60";
      }
      return buildToolErrorResult(code, message, err instanceof PolicyError ? err.extra : {}) as unknown as CallToolResult;
    }
  });

  return server;
}

const mcpHandler = createMcpHandler(buildNoskaServer, {
  legacy: "stateless",
  onerror: (err: Error) => {
    console.error("[mcp] sdk:", err.message);
  },
});

/* ─── OAuth / MCP discovery (public — no auth) ───
 * ChatGPT + Claude connectors probe these before registering a remote
 * MCP server. Served from the same function so the server URL never
 * needs a second deployment. */
function discoveryResponse(req: Request, headers: Record<string, string>): Response | null {
  const url = new URL(req.url);
  const path = url.pathname;
  const { mcpBase, oauthBase } = resolveDiscoveryBases(req.url, Deno.env.get("MCP_PUBLIC_URL"));
  const docs = buildDiscoveryDocs(mcpBase, oauthBase);

  if (path.endsWith("/.well-known/oauth-authorization-server")) {
    return new Response(JSON.stringify(docs.authorizationServer), { headers });
  }
  if (path.endsWith("/.well-known/oauth-protected-resource")) {
    return new Response(JSON.stringify(docs.protectedResource), { headers });
  }
  if (path.endsWith("/.well-known/mcp.json") || path.endsWith("/mcp.json")) {
    return new Response(JSON.stringify({
      ...docs.manifest,
      version: SERVER_VERSION,
      toolCount: ALL_TOOLS.length,
      groups: [...new Set(ALL_TOOLS.map((t) => t.group))],
    }), { headers });
  }
  return null;
}

Deno.serve(async (req: Request) => {
  const headers = cors(req.headers.get("origin") ?? "*");
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });

  /* Public discovery first (ChatGPT/Claude probe without credentials). */
  const disco = discoveryResponse(req, headers);
  if (disco) return disco;

  if (req.method === "GET") {
    const sessionId = req.headers.get("Mcp-Session-Id") ?? "";
    const accept = req.headers.get("Accept") ?? "";
    // Stateful legacy clients open a long-lived SSE stream after initialize.
    if (sessionId && sessions.has(sessionId) && accept.includes("text/event-stream")) {
      const stream = new ReadableStream({
        start(controller) {
          const enc = new TextEncoder();
          controller.enqueue(enc.encode(": noska sse open\n\n"));
          const ping = setInterval(() => {
            try { controller.enqueue(enc.encode(": ping\n\n")); } catch { /* closed */ }
          }, 25_000);
          const close = () => { clearInterval(ping); try { controller.close(); } catch { /* noop */ } };
          (req.signal as AbortSignal | undefined)?.addEventListener("abort", close);
          setTimeout(close, 50_000);
        },
      });
      return new Response(stream, {
        headers: {
          ...headers,
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          "Connection": "keep-alive",
          "Mcp-Session-Id": sessionId,
        },
      });
    }
    return new Response(JSON.stringify({
      name: SERVER_NAME, version: SERVER_VERSION, protocol: PROTOCOL_VERSION,
      protocolVersions: SUPPORTED_PROTOCOLS,
      transport: "streamable-http",
      capabilities: ALL_TOOLS.length,
      toolCount: ALL_TOOLS.length,
      groups: [...new Set(ALL_TOOLS.map((t) => t.group))],
      features: ["tools", "resources", "prompts", "completions", "subscriptions"],
      auth: ["Authorization: Bearer nsk_…", "Authorization: Bearer noska_at_… (OAuth)", "?key=nsk_… (header-less clients)"],
      discovery: ["./.well-known/oauth-authorization-server", "./.well-known/oauth-protected-resource", "./.well-known/mcp.json"],
      usage: "JSON-RPC 2.0 POSTs here · Authorization: Bearer nsk_… (or ?key=)",
    }), { headers });
  }

  if (req.method === "DELETE") {
    const sid = req.headers.get("Mcp-Session-Id") ?? "";
    if (sid) sessions.delete(sid);
    return new Response(null, { status: 204, headers });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify(rpcErr(null, -32600, "Method not allowed")), { status: 405, headers });
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return new Response(JSON.stringify(rpcErr(null, -32700, "Parse error")), { status: 400, headers });
  }

  const batch = Array.isArray(rawBody) ? rawBody as RpcRequest[] : [rawBody as RpcRequest];
  if (isBatchTooLarge(batch.length)) {
    return new Response(JSON.stringify(rpcErr(null, -32600, `Batch too large (max ${MAX_BATCH_SIZE})`)), { status: 400, headers });
  }
  // JSON-RPC notifications (no id) → 202, never authenticated.
  if (batch.length === 1 && batch[0].method?.startsWith("notifications/")) {
    return new Response(null, { status: 202, headers });
  }

  /* ── Auth: EVERY method requires a valid credential ── */
  let KEY: KeyRow;
  try {
    KEY = await authenticate(req);
  } catch (err) {
    const e = err as PlatformError;
    const code = e.code === "AUTH_REQUIRED" ? authCodeFromMessage(e.message) : e.code;
    return new Response(JSON.stringify(rpcErr((batch[0] as RpcRequest).id ?? null, code, e.message)), { status: e.status ?? 401, headers });
  }

  // Legacy session validation: unknown session ids ask the client to re-initialize
  // (404 per the Streamable HTTP spec) rather than failing opaquely.
  const reqSession = req.headers.get("Mcp-Session-Id") ?? "";
  if (reqSession && !sessions.has(reqSession) && batch.some((m) => m.method !== "initialize")) {
    return new Response(JSON.stringify(rpcErr(batch[0].id ?? null, -32001, "Session expired — re-run initialize.")), { status: 404, headers });
  }
  pruneSessions();

  const client = (req.headers.get("user-agent") ?? "unknown").split("/")[0];
  const requestId = crypto.randomUUID();
  const extra: RequestAuthExtra = { key: KEY, client, requestId };

  const legacyInit = batch.length === 1 && batch[0].method === "initialize";
  const legacyReq = await isLegacyRequest(req, { parsedBody: rawBody });

  // SDK v2 `createMcpHandler` expects `Accept` to include `application/json` (or `text/event-stream` for SSE).
  // Ensure legacy clients that omit `Accept` are still served cleanly.
  const sdkReq = req.headers.get("accept")
    ? req
    : new Request(req, {
        headers: new Headers([
          ...req.headers.entries(),
          ["accept", "application/json, text/event-stream"],
        ]),
      });

  const sdkResp = await mcpHandler.fetch(sdkReq, {
    authInfo: {
      token: "noska",
      clientId: client,
      scopes: KEY.scopes,
      extra: extra as unknown as Record<string, unknown>,
    },
    parsedBody: rawBody,
  });

  const outHeaders = new Headers(sdkResp.headers);
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === "content-type" && outHeaders.has("content-type")) continue;
    outHeaders.set(k, v);
  }
  if (extra.retryAfter) outHeaders.set("Retry-After", extra.retryAfter);

  if (legacyReq && legacyInit && sdkResp.ok && !outHeaders.has("Mcp-Session-Id")) {
    const protocol = negotiateProtocol((batch[0].params as Record<string, unknown> | undefined)?.protocolVersion);
    const sid = newSessionId();
    sessions.set(sid, { created: Date.now(), client, protocol });
    outHeaders.set("Mcp-Session-Id", sid);
  }

  return new Response(sdkResp.body, {
    status: extra.httpStatus ?? sdkResp.status,
    statusText: sdkResp.statusText,
    headers: outHeaders,
  });
});

/* Post-mutation verification: re-read the row(s) and confirm persistence. */
async function attachVerification(
  key: { user_id: string },
  _toolName: string,
  args: Record<string, unknown>,
  output: unknown,
  vt: { table: string; ownerCol: "user_id" | "owner_id" },
): Promise<unknown> {
  const out = (output ?? {}) as Record<string, unknown>;
  const candidates: string[] = [];
  const pushId = (v: unknown) => {
    if (typeof v !== "string") return;
    const m = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.exec(v)?.[0]?.toLowerCase();
    if (m) candidates.push(m);
  };
  pushId(args.page_id_or_url ?? args.id_or_url ?? args.agent_id ?? args.automation_id);
  const created = (out as { created?: unknown }).created;
  if (Array.isArray(created)) {
    for (const c of created.slice(0, 10)) pushId((c as Record<string, unknown>)?.id);
  }
  for (const k of ["page_id", "id", "workspace_id"] as const) pushId((out as Record<string, unknown>)[k]);
  const ws = (out as { workspace?: { id?: unknown } }).workspace;
  if (ws) pushId(ws.id);

  if (!candidates.length) return output;
  const id = candidates[0];
  const { data } = await _db.from(vt.table).select("id").eq(vt.ownerCol, key.user_id).eq("id", id).maybeSingle();
  return { ...(out as object), verified: Boolean(data), verified_count: data ? candidates.length : 0 };
}
