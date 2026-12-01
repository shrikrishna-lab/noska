# Noska MCP Server Guide

The **Noska MCP Server** exposes Noska workspaces, pages, blocks, databases, tasks, and search over **Streamable HTTP** using the Model Context Protocol (MCP).

- **Endpoint**: `https://yxgtmzksnyarlivgxujf.supabase.co/functions/v1/mcp`
- **Transport**: Streamable HTTP (`POST`)

---

## Authentication

Connect using either:
- A scoped **Noska Integration API Key** (`Authorization: Bearer nk_...`), or
- **OAuth 2.1 with PKCE (`S256`)** via `https://yxgtmzksnyarlivgxujf.supabase.co/functions/v1/oauth`.

Query-string token passing (`?key=...`) is disabled for security; always use the `Authorization` header.

---

## Client Configuration Examples

### Claude Desktop / Cursor / Windsurf (`mcpServers`)

```json
{
  "mcpServers": {
    "noska": {
      "url": "https://yxgtmzksnyarlivgxujf.supabase.co/functions/v1/mcp",
      "headers": {
        "Authorization": "Bearer ${NOSKA_API_KEY}"
      }
    }
  }
}
```

### VS Code / Antigravity (`mcp.json`)

```json
{
  "servers": {
    "noska": {
      "type": "http",
      "url": "https://yxgtmzksnyarlivgxujf.supabase.co/functions/v1/mcp",
      "headers": {
        "Authorization": "Bearer ${env:NOSKA_API_KEY}"
      }
    }
  }
}
```

---

## Core Tool Groups

- **Pages & Search**: `search`, `fetch`, `create-pages`, `update-page`, `move-page`, `duplicate-page`, `archive-page`, `restore-page`, `list-pages`, `list-child-pages`, `get-parent-page`, `get-page-tree`
- **Databases & Rows**: `create-database`, `query-database`, `add-row`, `update-row`, `delete-row`
- **Tasks & Reviews**: `list-tasks`, `create-task`, `update-task`, `list-reviews`, `rate-review`
- **Workspaces & Templates**: `list-workspaces`, `list-templates`, `instantiate-template`
- **Widgets (MCP 2.0)**: `list-widget-catalog`, `list-custom-widgets`, `create-custom-widget`, `update-custom-widget`, `delete-custom-widget`, `get-widget-layout`, `set-widget-layout` (scopes: `widgets:read`, `widgets:write`)
- **Schedules (MCP 2.0)**: `list-schedules`, `create-schedule`, `update-schedule`, `delete-schedule` (scopes: `schedules:read`, `schedules:write`)
- **Agents (MCP 2.0)**: `list-agents`, `get-agent`, `get-agent-status`, `create-agent`, `update-agent`, `configure-agent`, `archive-agent`, `run-agent`, `list-agent-runs`, `inspect-agent-run` (scopes: `agents:read`, `agents:write`, `agents:run`)

---

## Security & Safety Guarantees

- **Least-Privilege Scopes & Read-Only Mode**: Every tool requires its corresponding scope (e.g., `pages:read`, `pages:write`, `databases:write`). Read-only keys block all mutating tools.
- **Prompt-Injection Framing**: `search` snippets and `fetch` page content are wrapped in `<noska_untrusted_content>` tags with an explicit `untrusted_content_notice`.
- **Bounded Outputs**: Tool responses are capped at **64 KB** (`MCP_MAX_OUTPUT_BYTES`) with `truncated: true` when exceeded.
- **Audit Trail**: Every MCP tool invocation is logged with user ID, key ID, tool name, and outcome.
- **No Raw SQL**: The MCP server exposes typed Noska capabilities only—never raw SQL or arbitrary code execution.
