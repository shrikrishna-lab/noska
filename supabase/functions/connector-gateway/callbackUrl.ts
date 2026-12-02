/**
 * Single source of truth + guardrail for the Connector Gateway OAuth callback URL.
 *
 * Without CONNECTOR_OAUTH_REDIRECT_BASE, derives:
 *   https://<host>/functions/v1/connector-gateway/callback  (http kept for loopback)
 *
 * Guardrail: any CONNECTOR_OAUTH_REDIRECT_BASE override must produce a path
 * ending with `/functions/v1/connector-gateway` so a bare project URL (which
 * 404s at `/connector-gateway/callback`) can never silently be sent to providers
 * or persisted into DCR registrations.
 */
export function resolveCallbackBase(reqUrl: string, overrideRaw?: string | null): string {
  const override = (overrideRaw ?? "").trim().replace(/\/+$/, "");
  if (override) {
    let parsed: URL;
    try {
      parsed = new URL(`${override}/connector-gateway`);
    } catch {
      throw new Error(
        `Invalid CONNECTOR_OAUTH_REDIRECT_BASE="${override}" — must be a valid URL ending in /functions/v1 (or unset it to use the request origin).`,
      );
    }
    const cleanPath = parsed.pathname.replace(/\/+$/, "");
    if (!cleanPath.endsWith("/functions/v1/connector-gateway")) {
      throw new Error(
        `Invalid CONNECTOR_OAUTH_REDIRECT_BASE="${override}": derived callback "${parsed.origin}${cleanPath}/callback" is not under /functions/v1/connector-gateway/callback and will 404. Remove CONNECTOR_OAUTH_REDIRECT_BASE or include /functions/v1.`,
      );
    }
    return `${parsed.origin}${cleanPath}`;
  }

  const url = new URL(reqUrl);
  const host = url.hostname.toLowerCase();
  const loopback =
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "[::1]" ||
    host.endsWith(".localhost");
  const proto = loopback ? url.protocol.replace(/:$/, "") : "https";
  return `${proto}://${url.host}/functions/v1/connector-gateway`;
}

export function resolveCallbackUri(reqUrl: string, overrideRaw?: string | null): string {
  return `${resolveCallbackBase(reqUrl, overrideRaw)}/callback`;
}
