# Noska Public API (`v1`) & TypeScript SDK

Noska provides a versioned REST API and official TypeScript SDK (`@noska/sdk`) for automating workspaces, pages, blocks, databases, tasks, comments, search, and signed webhooks.

- **Base URL**: `https://api.noska.me` (legacy Supabase fallback: `https://yxgtmzksnyarlivgxujf.supabase.co/functions/v1/api-v1`)
- **OpenAPI 3.1 Spec**: [`openapi-v1.yaml`](./openapi-v1.yaml)
- **Current API Version**: `2026-11-27`

---

## Authentication

All endpoints (except `GET /` metadata) require an `Authorization: Bearer <token>` header using either:

1. **Workspace Integration API Key** (`nk_...`), created in **Workspace → API Console**.
   - Scoped to least-privilege capabilities (`pages:read`, `pages:write`, `databases:read`, `databases:write`, `tasks:read`, `tasks:write`, `search:read`, `workspaces:read`, `webhooks:write`, etc.).
   - Keys can be restricted to explicitly shared pages/databases via `grant_mode = 'explicit'` (`integration_resource_grants`).
   - Keys are stored as SHA-256 hashes only, support rotation, instant revocation, optional expiry, and per-key rate limits.
2. **OAuth 2.1 + PKCE (`S256`) Access Token** (`noska_at_...`) via `/functions/v1/oauth`.
   - Third-party apps must use `code_challenge_method=S256` and exact redirect URI matching.

Never expose API keys, OAuth client secrets, or Supabase `service_role` keys in browser code or public repositories.

---

## Versioning & Deprecation

Send the `Noska-Version` header on requests:

```http
Noska-Version: 2026-11-27
```

- Supported versions: `2026-11-27` (current) and `2026-08-24` (deprecated).
- Requests using `2026-08-24` receive `Deprecation: true` and `Sunset` response headers.
- Unknown versions return `400 invalid_version`.

---

## Concurrency, Idempotency & Limits

- **Optimistic Concurrency (`If-Match`)**: Pass `If-Match: "<version>"` (or `expected_version` in the JSON body) on `PATCH /pages/:id`. If another web, desktop, or MCP client modified the page, Noska returns `409 conflict_error` with `current_version` and `current_state`.
- **Idempotency (`Idempotency-Key`)**: Send `Idempotency-Key: <uuid>` on `POST` requests to safely retry without duplicating writes (24-hour replay window, `Idempotency-Replayed: true`).
- **Payload Limit**: Request bodies are capped at **500 KB** (`413 payload_too_large`).
- **Field Allowlists**: Unknown properties on `POST /pages` or `PATCH /pages/:id` are rejected with `400 invalid_request`.
- **Rate Limits**: Responses include `X-RateLimit-Limit`, `X-RateLimit-Remaining`, and `X-RateLimit-Reset`. Exceeding the limit returns `429 rate_limited` with `Retry-After`.

---

## Error Envelope

All errors return a consistent JSON structure:

```json
{
  "error": {
    "code": "conflict_error",
    "message": "Page version conflict. Fetch the latest page and retry.",
    "current_version": 5
  }
}
```

---

## TypeScript SDK (`@noska/sdk`) Quickstart

```ts
import { Noska, NoskaError } from "@noska/sdk";

const noska = new Noska({
  apiKey: process.env.NOSKA_API_KEY!,
  baseUrl: "https://api.noska.me",
  noskaVersion: "2026-11-27",
});

// Verify token identity & scopes
const { data: me } = await noska.users.me();

// Create a page idempotently
const { data: page } = await noska.pages.create(
  { title: "Q4 Architecture", markdown: "# Overview\n- [ ] Finalize API" },
  "create-q4-arch-1",
);

// Version-safe update (sends If-Match)
try {
  await noska.pages.update(
    String(page.id),
    { title: "Q4 Architecture (Approved)" },
    { expectedVersion: 1 },
  );
} catch (err) {
  if (err instanceof NoskaError && err.code === "conflict_error") {
    console.error("Concurrent edit detected:", err.extra);
  }
}

// Soft-delete & restore
await noska.pages.trash(String(page.id));
await noska.pages.restore(String(page.id));

// Comments
await noska.comments.create({
  page_id: String(page.id),
  body: "Ready for review.",
});
const { data: comments } = await noska.comments.list(String(page.id));
```

---

## Webhooks

Webhook endpoints registered via `POST /webhooks` must use `https://` and pass SSRF validation (private, loopback, link-local, metadata IPs, and HTTP redirects are blocked).

Every delivery is signed with HMAC-SHA256 over `${X-Noska-Timestamp}.${rawBody}` in `X-Noska-Signature: sha256=<hex>`.
