/**
 * Shared Clerk RS256 JWT verification (via allowlisted JWKS) and Noska origin
 * allowlist helpers for Edge Functions.
 */

const DEFAULT_CLERK_ISSUERS = "https://clerk.noska.me,https://ruling-ladybird-3.clerk.accounts.dev";
const JWKS_CACHE_TTL_MS = 60 * 60_000;
const jwksCache = new Map<string, { key: CryptoKey; expires: number }>();

function getClerkIssuers(): string[] {
  const denoEnv = (globalThis as { Deno?: { env?: { get(k: string): string | undefined } } }).Deno?.env;
  const raw = denoEnv?.get("CLERK_JWT_ISSUERS") ?? DEFAULT_CLERK_ISSUERS;
  return raw.split(",").map((s) => s.trim().replace(/\/$/, "")).filter(Boolean);
}

function base64UrlToBytes(s: string): Uint8Array {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
  const pad = (4 - (b64.length % 4)) % 4;
  const bin = atob(b64 + "=".repeat(pad));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function parseJwt(token: string) {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const header = JSON.parse(new TextDecoder().decode(base64UrlToBytes(parts[0])));
    const payload = JSON.parse(new TextDecoder().decode(base64UrlToBytes(parts[1])));
    return { header, payload, parts };
  } catch {
    return null;
  }
}

async function getClerkVerificationKey(kid: string, issuer: string): Promise<{ key: CryptoKey | null; networkError: boolean }> {
  const cached = jwksCache.get(kid);
  if (cached && cached.expires > Date.now()) return { key: cached.key, networkError: false };
  const issuers = getClerkIssuers();
  if (!issuers.includes(issuer)) return { key: null, networkError: false };

  let hadNetworkError = false;
  // Fetch from the token's own allowlisted issuer (with 1 bounded retry on transient failure).
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(`${issuer}/.well-known/jwks.json`, {
        signal: AbortSignal.timeout(5_000),
      });
      if (!res.ok) {
        hadNetworkError = true;
        continue;
      }
      const { keys } = await res.json() as { keys?: Array<JsonWebKey & { kid?: string; alg?: string }> };
      const jwk = (keys ?? []).find((k) => k.kid === kid && (k.alg === "RS256" || !k.alg));
      if (!jwk) return { key: null, networkError: false };
      const key = await crypto.subtle.importKey(
        "jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"],
      );
      jwksCache.set(kid, { key, expires: Date.now() + JWKS_CACHE_TTL_MS });
      return { key, networkError: false };
    } catch {
      hadNetworkError = true;
    }
  }
  return { key: null, networkError: hadNetworkError };
}

export interface ClerkJwtResult {
  sub: string | null;
  isClerk: boolean;
  reason?: string;
  issuerHost?: string;
}

const CLOCK_SKEW_MS = 30_000;

function extractIssuerHost(iss: string): string | undefined {
  if (!iss) return undefined;
  try {
    return new URL(iss).host || undefined;
  } catch {
    return undefined;
  }
}

/**
 * Verify a Clerk RS256 JWT (signature via allowlisted JWKS, issuer, expiry).
 * Returns `{ sub, isClerk, reason, issuerHost }` so callers can distinguish
 * an expired/invalid Clerk token from a non-Clerk (e.g. GoTrue) JWT.
 */
export async function verifyClerkJwtDetailed(token: string): Promise<ClerkJwtResult> {
  const parsed = parseJwt(token);
  if (!parsed) return { sub: null, isClerk: false, reason: "malformed_jwt" };
  const { header, payload, parts } = parsed;

  const sub = String(payload.sub ?? "").trim();
  const iss = typeof payload.iss === "string" ? payload.iss.replace(/\/$/, "") : "";
  const issuerHost = extractIssuerHost(iss);
  const isClerk = Boolean(sub.startsWith("user_") || (iss && iss.includes("clerk")));
  if (!isClerk) return { sub: null, isClerk: false, reason: "not_clerk" };

  if (!sub) return { sub: null, isClerk: true, reason: "missing_sub", issuerHost };
  if (typeof payload.exp === "number" && payload.exp * 1000 + CLOCK_SKEW_MS < Date.now()) {
    return { sub: null, isClerk: true, reason: "expired", issuerHost };
  }
  if (header?.alg !== "RS256") return { sub: null, isClerk: true, reason: "unsupported_alg", issuerHost };

  const issuers = getClerkIssuers();
  if (!iss || !issuers.includes(iss)) return { sub: null, isClerk: true, reason: "issuer_not_allowlisted", issuerHost };
  if (!header?.kid) return { sub: null, isClerk: true, reason: "missing_kid", issuerHost };

  try {
    const { key, networkError } = await getClerkVerificationKey(String(header.kid), iss);
    if (!key) {
      return { sub: null, isClerk: true, reason: networkError ? "jwks_error" : "jwks_key_not_found", issuerHost };
    }
    const signature = base64UrlToBytes(parts[2]);
    const signed = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
    const valid = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5", key, signature as BufferSource, signed as BufferSource,
    );
    return valid
      ? { sub, isClerk: true, issuerHost }
      : { sub: null, isClerk: true, reason: "invalid_signature", issuerHost };
  } catch {
    return { sub: null, isClerk: true, reason: "jwks_error", issuerHost };
  }
}

/**
 * Verify a Clerk RS256 JWT (signature via allowlisted JWKS, issuer, expiry).
 * Returns the `sub` claim if valid, or `null` otherwise.
 */
export async function verifyClerkJwt(token: string): Promise<string | null> {
  const result = await verifyClerkJwtDetailed(token);
  return result.sub;
}

/**
 * Resolve an alias user id (e.g. a desktop GoTrue UUID) to its canonical
 * user id via `identity_aliases`. Falls back to `rawUserId` if no alias row
 * exists or the lookup fails.
 */
export async function resolveCanonicalUserId(
  // deno-lint-ignore no-explicit-any
  client: { from(table: string): any },
  rawUserId: string,
): Promise<string> {
  const trimmed = String(rawUserId ?? "").trim();
  if (!trimmed) return trimmed;
  try {
    const { data } = await client
      .from("identity_aliases")
      .select("canonical_user_id")
      .eq("alias_user_id", trimmed)
      .limit(1)
      .maybeSingle();
    if (data?.canonical_user_id) return String(data.canonical_user_id);
  } catch {
    // Non-fatal: fall back to rawUserId
  }
  return trimmed;
}

/**
 * Resolve an allowed CORS origin for Noska web/desktop apps.
 * Returns null if the origin is not allowlisted.
 */
export function resolveNoskaCorsOrigin(origin: string | null): string | null {
  if (!origin) return null;
  if (origin === "tauri://localhost" || origin === "https://tauri.localhost") return origin;
  try {
    const u = new URL(origin);
    if (
      u.hostname === "noska.me" ||
      u.hostname.endsWith(".noska.me") ||
      u.hostname === "localhost" ||
      u.hostname === "127.0.0.1"
    ) {
      return origin;
    }
  } catch {
    return null;
  }
  return null;
}
