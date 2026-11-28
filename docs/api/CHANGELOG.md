# Noska API & MCP Changelog

## `2026-11-27` (Current)

- **API Versioning**: Added `Noska-Version` header negotiation (`2026-11-27` current, `2026-08-24` deprecated with `Deprecation: true` and `Sunset` headers).
- **Optimistic Concurrency**: `PATCH /pages/:id` supports `If-Match` / `expected_version` and returns `409 conflict_error` with `current_version` and `current_state` on version mismatch.
- **New Endpoints**: Added `GET /users/me`, `POST /pages/:id/restore`, `GET /comments`, and `POST /comments`.
- **Input & Payload Hardening**: Added 500 KB max request body enforcement (`413 payload_too_large`) and strict field allowlists on page create/update.
- **Explicit Resource Grants (Migration)**: Added `integration_resource_grants`, `user_api_keys.grant_mode`, `user_api_keys.rate_limit_per_min`, `user_api_keys.rotated_from_id`, and `oauth_apps.require_pkce`.
- **OAuth Hardening**: Added Clerk RS256 JWKS verification, mandatory PKCE `S256` by default, and origin-allowlisted CORS.
- **Webhook SSRF Protection**: Outbound webhook deliveries and test pings validate HTTPS URLs against private/loopback/link-local/metadata IPv4/IPv6 ranges and disable redirects.
- **MCP Hardening**: `search` and `fetch` wrap returned user content in `<noska_untrusted_content>` tags and enforce a 64 KB output byte cap.
- **SDK (`@noska/sdk`)**: Added `noskaVersion` option, `pages.update(..., { expectedVersion })`, `pages.restore(id)`, `users.me()`, and `comments.list` / `comments.create`.

## `2026-08-24` (Deprecated — Sunset: 2027-05-27)

- Initial Noska Public API v1 and MCP Streamable HTTP release.
