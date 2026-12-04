// ============================================================================
// Noska Platform V5 — OAuth endpoint (authorization-code flow)
//
//   POST /authorize  (user JWT)  → consent approved → one-time code + redirect
//   POST /token      (public)    → code+PKCE/secret → access & refresh tokens
//   POST /refresh    (public)    → rotate tokens
//   POST /revoke     (user JWT)  → kill all tokens for one of your apps
//   GET  /           (public)    → metadata
//
// Business logic lives in _shared/capabilities/platform.ts (oauth section).
// Deploy: supabase functions deploy oauth --no-verify-jwt
// ============================================================================

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { errors, PlatformError, sha256Hex } from "../_shared/core/pure.ts";
import { db as dbClient } from "../_shared/core/runtime.ts";
import { verifyClerkJwtDetailed, resolveNoskaCorsOrigin, resolveCanonicalUserId } from "../_shared/core/clerk_jwt.ts";
import { oauth as oauthCap } from "../_shared/capabilities/platform.ts";

function corsHeaders(req: Request): Record<string, string> {
  const allowed = resolveNoskaCorsOrigin(req.headers.get("Origin"));
  const headers: Record<string, string> = {
    "Access-Control-Allow-Headers": "authorization, content-type",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Vary": "Origin",
  };
  if (allowed) headers["Access-Control-Allow-Origin"] = allowed;
  return headers;
}

function json(body: unknown, status = 200, req?: Request): Response {
  const cors = req ? corsHeaders(req) : {};
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

function fail(err: unknown, req?: Request): Response {
  if (err instanceof PlatformError) return json({ error: err.code.toLowerCase(), message: err.message }, err.status, req);
  console.error("[oauth] unhandled:", err);
  return json({ error: "internal_error", message: "Unexpected server error" }, 500, req);
}

async function requireUserJwt(req: Request): Promise<string> {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer /, "").trim();
  if (!token) throw errors.authRequired("Missing Authorization bearer token.");
  const clerk = await verifyClerkJwtDetailed(token);
  if (clerk.sub) return clerk.sub;
  if (clerk.isClerk) {
    console.warn(`[oauth] Clerk JWT rejected: ${clerk.reason ?? "unknown"}`);
    throw errors.authRequired(
      clerk.reason === "expired"
        ? "Session expired — please refresh or sign in again."
        : "Invalid Clerk session — please sign in again.",
    );
  }
  const { data, error } = await dbClient().auth.getUser(token);
  if (error || !data?.user?.id) throw errors.authRequired("Invalid or expired session.");
  return await resolveCanonicalUserId(dbClient(), data.user.id);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(req) });
  if (req.method !== "POST" && req.method !== "GET") return json({ error: "method_not_allowed" }, 405, req);

  const url = new URL(req.url);
  const action = url.pathname.replace(/\/oauth\/?/, "").replace(/^\//, "") || "";

  try {
    /* Metadata (public). */
    if (action === "" && req.method === "GET") {
      return json({
        name: "Noska OAuth",
        flows: ["authorization_code", "refresh_token"],
        pkce: "S256 required by default",
        endpoints: { authorize: "/oauth/authorize", token: "/oauth/token", refresh: "/oauth/refresh", revoke: "/oauth/revoke" },
      }, 200, req);
    }

    const body = req.method === "POST"
      ? await req.json().catch(() => ({})) as Record<string, unknown>
      : Object.fromEntries(url.searchParams.entries());

    /* Step 1 — consent approved by the logged-in user (JWT required). */
    if (action === "authorize") {
      const userId = await requireUserJwt(req);
      const clientId = String(body.client_id ?? "");
      const { data: app } = await dbClient().from("oauth_apps").select("id,status,redirect_uris,scopes,require_pkce").eq("client_id", clientId).maybeSingle();
      if (!app) return json({ error: "invalid_client", message: "Unknown client_id." }, 401, req);

      const scopes = Array.isArray(body.scopes)
        ? body.scopes.map(String)
        : typeof body.scope === "string" ? body.scope.split(/[\s+]/).filter(Boolean) : [];
      if (!scopes.length) return json({ error: "invalid_scope", message: "At least one scope is required." }, 400, req);

      const codeChallenge = body.code_challenge ? String(body.code_challenge) : undefined;
      const codeChallengeMethod = body.code_challenge_method ? String(body.code_challenge_method) : undefined;
      if ((app as { require_pkce?: boolean }).require_pkce !== false) {
        if (!codeChallenge || codeChallengeMethod !== "S256") {
          return json({
            error: "invalid_request",
            message: "PKCE with code_challenge_method=S256 is required for this OAuth application.",
          }, 400, req);
        }
      }

      const state = typeof body.state === "string" ? body.state : "";
      const result = await oauthCap.buildAuthorization(
        app as Record<string, unknown>,
        userId,
        String(body.redirect_uri ?? ""),
        scopes,
        codeChallenge,
        codeChallengeMethod,
      );
      const redirect = new URL(String(body.redirect_uri));
      redirect.searchParams.set("code", result.code);
      if (state) redirect.searchParams.set("state", state);
      return json({ redirect_to: redirect.toString(), expires_in: result.expires_in });
    }

    /* Step 2 — code exchange (public; secret or PKCE required). */
    if (action === "token") {
      const grantType = String(body.grant_type ?? "authorization_code");
      if (grantType !== "authorization_code") {
        return json({ error: "unsupported_grant_type", message: "Use /oauth/refresh for refresh_token grants." }, 400);
      }
      const tokens = await oauthCap.exchangeCode({
        clientId: String(body.client_id ?? ""),
        code: String(body.code ?? ""),
        redirectUri: String(body.redirect_uri ?? ""),
        clientSecret: body.client_secret ? String(body.client_secret) : undefined,
        codeVerifier: body.code_verifier ? String(body.code_verifier) : undefined,
      });
      return json(tokens);
    }

    if (action === "refresh") {
      const tokens = await oauthCap.refresh(String(body.refresh_token ?? ""));
      return json(tokens);
    }

    /* Revocation — requires either the user session or the app credentials. */
    if (action === "revoke") {
      let userId: string | null = null;
      try { userId = await requireUserJwt(req); } catch { /* fall through to app-credential revocation */ }
      if (userId) {
        const clientId = String(body.client_id ?? "");
        const { data: app } = await dbClient().from("oauth_apps").select("id").eq("client_id", clientId).eq("user_id", userId).maybeSingle();
        if (!app) return json({ error: "not_found", message: "App not found among your OAuth apps." }, 404);
        return json(await oauthCap.revokeTokens(userId, String((app as Record<string, unknown>).id)));
      }
      // Token-holder self-revocation: presenting a valid bearer kills it.
      const bearer = (req.headers.get("Authorization") ?? "").replace(/^Bearer /, "").trim();
      if (!bearer.startsWith("noska_at_")) return json({ error: "unauthorized", message: "Provide a session or token." }, 401);
      const hash = await sha256Hex(bearer);
      const { data: tok } = await dbClient().from("oauth_tokens")
        .select("id,app_id,user_id").eq("access_token_hash", hash).maybeSingle();
      if (tok) {
        await dbClient().from("oauth_tokens").update({ revoked_at: new Date().toISOString() })
          .eq("id", (tok as Record<string, unknown>).id as string);
        return json({ revoked: true });
      }
      return json({ error: "unauthorized", message: "Token not recognized." }, 401);
    }

    return json({ error: "not_found", message: `Unknown action "${action}"` }, 404);
  } catch (err) {
    return fail(err);
  }
});
