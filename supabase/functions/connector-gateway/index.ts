// ============================================================================
// Noska Connector Gateway (extensibility platform, phase 1)
//
// Noska as MCP CLIENT to external services (Gmail, Google Calendar, ...).
// Business logic lives in _shared/connectors/gateway.ts — this file is a
// thin action router, same shape as the oauth function:
//
//   GET    /                     (public)  → metadata
//   GET    /connectors           (JWT)     → sanitized catalog
//   GET    /connections          (JWT)     → your connections (no tokens)
//   POST   /connect              (JWT)     → {connector, redirect_uri?} → authorize_url
//   GET    /callback             (public)  → OAuth redirect target; identity
//                                          comes from the encrypted state
//   DELETE /connections/:id      (JWT)     → revoke (invalidates tokens)
//   GET    /tools                (JWT)     → merged tools across connections
//   GET    /resources            (JWT)     → MCP resources/list across connections
//   POST   /tools/call           (JWT)     → {connector, tool, arguments}
//
// Deploy: supabase functions deploy connector-gateway --no-verify-jwt
// ==========================================================================

declare const Deno: {
  env: { get(key: string): string | undefined };
  serve(handler: (req: Request) => Promise<Response> | Response): void;
};

import { db as dbClient, SITE } from "../_shared/core/runtime.ts";
import { verifyClerkJwtDetailed, resolveCanonicalUserId, resolveNoskaCorsOrigin } from "../_shared/core/clerk_jwt.ts";
import { errors, PlatformError } from "../_shared/core/pure.ts";
import { resolveCallbackBase } from "./callbackUrl.ts";
import {
  listAvailableTools, listConnectors, listConnections, listConnectionResources,
  callTool, startConnect, handleCallback, revokeConnection,
  connectWithToken, testConnection, resolveConnector, connectorSlugFromState, appOriginFromState,
  resolveExternalResource,
} from "../_shared/connectors/gateway.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info, baggage, traceparent, sentry-trace, *",
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}

function fail(err: unknown): Response {
  if (err instanceof PlatformError) {
    return json({ error: err.code.toLowerCase(), message: err.message, ...err.extra }, err.status);
  }
  console.error("[connector-gateway] unhandled:", err);
  return json({ error: "internal_error", message: "Unexpected server error" }, 500);
}

async function requireUserJwt(req: Request): Promise<string> {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer /, "").trim();
  if (!token) throw errors.authRequired("Missing Authorization bearer token.");

  // Web sessions are Clerk JWTs (template "supabase") whose sub is a raw
  // Clerk id — GoTrue's auth.getUser() rejects non-UUID subjects outright
  // ("sub claim must be a UUID"), so Clerk tokens are verified locally
  // against the Clerk JWKS instead and never fall through to GoTrue.
  const clerk = await verifyClerkJwtDetailed(token);
  if (clerk.sub) return clerk.sub;
  if (clerk.isClerk) {
    console.warn(`[connector-gateway] Clerk JWT rejected: ${clerk.reason ?? "unknown"}`);
    if (clerk.reason === "expired") {
      throw errors.authRequired("Session expired — please refresh or sign in again.");
    }
    throw errors.authRequired(
      "The connection service could not verify your login (signing in again will not resolve this). Please retry later or contact support.",
      {
        reason: clerk.reason ?? "unknown",
        issuer_host: clerk.issuerHost ?? null,
      },
    );
  }

  const { data, error } = await dbClient().auth.getUser(token);
  if (error || !data?.user?.id) {
    // Surface the underlying GoTrue reason — it makes session problems
    // diagnosable from the settings UI (contains no secrets).
    console.error("[connector-gateway] auth.getUser failed:", error?.message);
    throw errors.authRequired(`Invalid or expired session${error?.message ? ` — ${error.message}` : ""}.`);
  }
  return await resolveCanonicalUserId(dbClient(), data.user.id);
}

/** Where providers must send users back after consent. Override with
 * CONNECTOR_OAUTH_REDIRECT_BASE for custom domains / preview URLs.
 *
 * NOTE: Supabase terminates TLS at the edge, so inside the runtime
 * req.url is often plain http even though the public URL is https. We
 * must still send providers the public https address — Google compares
 * redirect_uri exactly and http-vs-https alone is a
 * redirect_uri_mismatch (seen live 2026-09-23). https is forced for every
 * non-loopback host (Google only permits http on localhost anyway);
 * loopback keeps its real scheme for local `supabase start` dev. */
function callbackBase(req: Request): string {
  return resolveCallbackBase(req.url, Deno.env.get("CONNECTOR_OAUTH_REDIRECT_BASE"));
}

function resolveReturnOrigin(candidate?: string | null): string | undefined {
  if (!candidate) return undefined;
  const allowed = resolveNoskaCorsOrigin(candidate);
  if (!allowed) return undefined;
  // External OAuth browser tabs cannot redirect back into tauri:// or tauri.localhost;
  // let desktop/non-http origins fall back to the web dashboard (SITE).
  if (!/^https?:\/\//i.test(allowed) || /^https?:\/\/tauri\.localhost$/i.test(allowed)) {
    return undefined;
  }
  return allowed.replace(/\/$/, "");
}

function resolveRequestAppOrigin(req: Request): string | undefined {
  const origin = req.headers.get("origin");
  if (origin) return resolveReturnOrigin(origin);
  const referer = req.headers.get("referer");
  if (referer) {
    try {
      return resolveReturnOrigin(new URL(referer).origin);
    } catch {
      return undefined;
    }
  }
  return undefined;
}

function appRedirect(status: "connected" | "error", connectorSlug: string, message?: string, appOrigin?: string): Response {
  // Back to the authenticated app (IntegrationsSettings reads the
  // connector/status/message query params once and cleans the URL).
  const baseOrigin = resolveReturnOrigin(appOrigin) ?? SITE;
  const url = new URL(`${baseOrigin}/dashboard`);
  url.searchParams.set("connector", connectorSlug);
  url.searchParams.set("status", status);
  if (message) url.searchParams.set("message", message);
  return new Response(null, { status: 302, headers: { Location: url.toString() } });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  const url = new URL(req.url);
  const action = url.pathname.replace(/\/connector-gateway\/?/, "").replace(/^\//, "");

  try {
    /* Metadata (public). */
    if (action === "" && req.method === "GET") {
      return json({
        name: "Noska Connector Gateway",
        protocol: "MCP client (JSON-RPC 2.0 over Streamable HTTP)",
        endpoints: {
          connectors: "/connector-gateway/connectors",
          connections: "/connector-gateway/connections",
          connect: "/connector-gateway/connect",
          "connect/manual": "/connector-gateway/connect/manual",
          callback: "/connector-gateway/callback",
          "connections/test": "/connector-gateway/connections/test",
          tools: "/connector-gateway/tools",
          resources: "/connector-gateway/resources",
          call: "/connector-gateway/tools/call",
        },
      });
    }

    /* ── Authenticated surface (Clerk session via Supabase third-party auth) ── */

    if (action === "connectors" && req.method === "GET") {
      await requireUserJwt(req);
      return json(await listConnectors());
    }

    if (action === "connections" && req.method === "GET") {
      const userId = await requireUserJwt(req);
      return json(await listConnections(userId));
    }

    if (action === "connect" && req.method === "POST") {
      const userId = await requireUserJwt(req);
      const body = await req.json().catch(() => ({})) as Record<string, unknown>;
      const connectorRef = String(body.connector ?? body.connector_id ?? body.slug ?? "");
      if (!connectorRef) throw errors.validation("connector (id or slug) is required.");
      const connector = await resolveConnector(connectorRef);
      const redirectUri = typeof body.redirect_uri === "string" && body.redirect_uri
        ? body.redirect_uri
        : `${callbackBase(req)}/callback`;
      const parsedRedirect = new URL(redirectUri);
      console.info(`[connector-gateway] /connect slug=${connector.slug} redirect=${parsedRedirect.host}${parsedRedirect.pathname}`);
      return json(await startConnect(userId, connector, redirectUri, resolveRequestAppOrigin(req)));
    }

    if (action === "connect/manual" && req.method === "POST") {
      const userId = await requireUserJwt(req);
      const body = await req.json().catch(() => ({})) as Record<string, unknown>;
      const connectorRef = String(body.connector ?? body.connector_id ?? body.slug ?? "custom-mcp");
      const token = String(body.token ?? body.api_key ?? "");
      const serverUrl = typeof body.server_url === "string" ? body.server_url : undefined;
      // A token is optional when connecting an explicit (open) MCP server URL.
      if (!token && !serverUrl?.trim()) throw errors.validation("token (or server_url for open MCP servers) is required.");
      const connector = await resolveConnector(connectorRef);
      return json(await connectWithToken(userId, connector, {
        token,
        label: typeof body.label === "string" ? body.label : undefined,
        serverUrl,
        iconUrl: typeof body.icon_url === "string" ? body.icon_url : undefined,
      }));
    }

    if (action === "connections/test" && req.method === "POST") {
      const userId = await requireUserJwt(req);
      const body = await req.json().catch(() => ({})) as Record<string, unknown>;
      const connectionId = String(body.connection_id ?? body.id ?? "");
      if (!connectionId) throw errors.validation("connection_id is required.");
      return json(await testConnection(userId, connectionId));
    }

    if (action.startsWith("connections/") && req.method === "DELETE") {
      const userId = await requireUserJwt(req);
      return json(await revokeConnection(userId, action.slice("connections/".length)));
    }

    if (action === "tools" && req.method === "GET") {
      const userId = await requireUserJwt(req);
      const connectorId = url.searchParams.get("connector_id") ?? url.searchParams.get("connector") ?? undefined;
      const force = url.searchParams.get("force") === "true" || url.searchParams.get("refresh") === "true";
      return json(await listAvailableTools(userId, { connectorId, force }));
    }

    /* MCP resources/list across live connections (60s cache). Servers
     * without the resources primitive contribute an empty list. */
    if (action === "resources" && req.method === "GET") {
      const userId = await requireUserJwt(req);
      const connectorId = url.searchParams.get("connector_id") ?? url.searchParams.get("connector") ?? undefined;
      const force = url.searchParams.get("force") === "true" || url.searchParams.get("refresh") === "true";
      return json(await listConnectionResources(userId, { connectorId, force }));
    }

    if (action === "tools/call" && req.method === "POST") {
      const userId = await requireUserJwt(req);
      const body = await req.json().catch(() => ({})) as Record<string, unknown>;
      const connectorRef = String(body.connector ?? body.connector_id ?? body.slug ?? "");
      const tool = String(body.tool ?? body.tool_name ?? "");
      if (!connectorRef) throw errors.validation("connector (id or slug) is required.");
      if (!tool) throw errors.validation("tool is required.");
      const args = (body.arguments ?? body.args ?? {}) as Record<string, unknown>;
      const connectionId = typeof body.connection_id === "string" && body.connection_id.trim()
        ? body.connection_id.trim()
        : undefined;
      return json(await callTool(userId, connectorRef, tool, args, connectionId));
    }

    if ((action === "resolve-url" || action === "resources/resolve-url") && req.method === "POST") {
      let userId: string | null = null;
      try {
        userId = await requireUserJwt(req);
      } catch {
        // Optional auth: unauthenticated calls can still resolve public resources
      }
      const body = await req.json().catch(() => ({})) as Record<string, unknown>;
      const targetUrl = String(body.url ?? "");
      if (!targetUrl) throw errors.validation("url is required.");
      const preferredAccountId = typeof body.account_id === "string" ? body.account_id : undefined;
      return json(await resolveExternalResource(userId, targetUrl, preferredAccountId));
    }

    /* ── Public OAuth callback: the encrypted state IS the identity ── */

    if (action === "callback" && req.method === "GET") {
      const state = url.searchParams.get("state") ?? undefined;
      const providerError = url.searchParams.get("error");
      if (providerError) {
        console.warn("[connector-gateway] provider returned error:", providerError);
        return appRedirect(
          "error",
          await connectorSlugFromState(state),
          url.searchParams.get("error_description") ?? providerError,
          state ? await appOriginFromState(state) : undefined,
        );
      }
      try {
        const { connector, appOrigin } = await handleCallback({
          code: url.searchParams.get("code") ?? undefined,
          state,
        });
        return appRedirect("connected", String(connector.slug), undefined, appOrigin);
      } catch (err) {
        console.error("[connector-gateway] callback failed:", err);
        return appRedirect(
          "error",
          await connectorSlugFromState(state),
          err instanceof Error ? err.message : "Connect failed.",
          state ? await appOriginFromState(state) : undefined,
        );
      }
    }

    return json({ error: "not_found", message: `Unknown action "${action}"` }, 404);
  } catch (err) {
    return fail(err);
  }
});
