import { describe, it, expect, vi, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";

const mockListTools = vi.fn();
const mockCallTool = vi.fn();
const mockConnectManual = vi.fn();
const mockDisconnect = vi.fn();
const mockListConnections = vi.fn();
const mockListConnectors = vi.fn();

vi.mock("../lib/connectorGateway", () => ({
  connectorGateway: {
    listTools: (...args: any[]) => mockListTools(...args),
    callTool: (...args: any[]) => mockCallTool(...args),
    connectManual: (...args: any[]) => mockConnectManual(...args),
    disconnect: (...args: any[]) => mockDisconnect(...args),
    listConnections: (...args: any[]) => mockListConnections(...args),
    listConnectors: (...args: any[]) => mockListConnectors(...args),
  },
}));

import {
  refreshIntegrationTools,
  getIntegrationToolDefinitions,
  executeIntegrationTool,
  canonicalToolName,
} from "../ai/integrationTools";
import { ecosystemManager } from "../lib/connections/ecosystemManager";

describe("Multiple Custom MCP Connectors", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    if (typeof localStorage !== "undefined") {
      localStorage.clear();
    }
    mockListConnectors.mockResolvedValue([
      {
        id: "conn-cat-custom",
        slug: "custom-mcp",
        name: "Custom MCP Server",
        description: "Custom",
        publisher: "Noska",
        icon_url: null,
        default_scopes: [],
        auth_modes: ["token"],
        call_rate_limit: 60,
      },
    ]);
  });

  it("migration scopes uq_user_connections_active by server_url_override and adds icon_url", () => {
    const sql = fs.readFileSync(
      path.resolve("supabase/migrations/20261204000000_multiple_custom_mcp.sql"),
      "utf8",
    );
    expect(sql).toContain("drop index if exists public.uq_user_connections_active;");
    expect(sql).toContain("on public.user_connections (user_id, connector_id, coalesce(server_url_override, ''))");
    expect(sql).toContain("where status <> 'revoked'");
    expect(sql).toContain("add column if not exists icon_url text");
  });

  it("gateway validates https SVG icon_url and scopes revoke + tool routing by connection_id", () => {
    const gw = fs.readFileSync(
      path.resolve("supabase/functions/_shared/connectors/gateway.ts"),
      "utf8",
    );
    expect(gw).toContain("function sanitizeCustomIconUrl");
    expect(gw).toContain('parsed.protocol !== "https:"');
    expect(gw).toContain('!parsed.pathname.toLowerCase().endsWith(".svg")');
    expect(gw).toContain('revokeQ.eq("server_url_override", extras.serverUrlOverride)');
    expect(gw).toContain('tool.connector_slug === "custom-mcp" ? `${tool.connection_id}:${name}` : name');
    expect(gw).toContain('if (connectionId) {\r\n    connQ = connQ.eq("id", connectionId);');
  });

  it("keeps single custom-mcp tool names unprefixed for backward compatibility", async () => {
    mockListTools.mockResolvedValue({
      tools: [
        {
          name: "search",
          description: "Search notes",
          connector_id: "c1",
          connector_slug: "custom-mcp",
          connector_name: "Custom MCP Server",
          connection_id: "conn-1",
          connection_label: "Notes",
        },
      ],
      unavailable: [],
    });

    await refreshIntegrationTools(true);
    const defs = getIntegrationToolDefinitions();
    expect(defs.map((d) => d.name)).toContain("custom_mcp__search");
    expect(canonicalToolName("custom-mcp", "search")).toBe("custom_mcp__search");
  });

  it("namespaces same-named tools when two custom-mcp servers are connected and routes callTool by connection_id", async () => {
    mockListTools.mockResolvedValue({
      tools: [
        {
          name: "search",
          description: "Search Server A",
          connector_id: "c1",
          connector_slug: "custom-mcp",
          connector_name: "Custom MCP Server",
          connection_id: "conn-a",
          connection_label: "Wispr",
        },
        {
          name: "search",
          description: "Search Server B",
          connector_id: "c1",
          connector_slug: "custom-mcp",
          connector_name: "Custom MCP Server",
          connection_id: "conn-b",
          connection_label: "Internal",
        },
      ],
      unavailable: [],
    });
    mockCallTool.mockResolvedValue({
      tool: "search",
      connector: "custom-mcp",
      result: { content: [{ type: "text", text: "from-b" }] },
      duration_ms: 12,
    });

    await refreshIntegrationTools(true);
    const defs = getIntegrationToolDefinitions();
    const names = defs.map((d) => d.name);
    expect(names).toContain("custom_mcp_wispr__search");
    expect(names).toContain("custom_mcp_internal__search");

    const out = await executeIntegrationTool("custom_mcp_internal__search", { q: "test" });
    expect(out).toBe("from-b");
    expect(mockCallTool).toHaveBeenCalledWith("custom-mcp", "search", { q: "test" }, "conn-b");
  });

  it("connects two custom-mcp server URLs, disconnects one independently, and replaces same-URL reconnects", async () => {
    mockConnectManual
      .mockResolvedValueOnce({
        connection: {
          id: "conn-a",
          connector_id: "cat-1",
          status: "connected",
          auth_mode: "token",
          server_url_override: "https://mcp-a.example.com/mcp",
          icon_url: "https://cdn.example.com/a.svg",
          label: "Server A",
          external_account_label: "",
          granted_scopes: [],
          token_hint: "1234",
          connected_at: "2026-12-04T00:00:00Z",
          last_used_at: null,
          revoked_at: null,
          connectors: { slug: "custom-mcp", name: "Custom MCP Server", icon_url: null },
        },
        tool_count: 2,
      })
      .mockResolvedValueOnce({
        connection: {
          id: "conn-b",
          connector_id: "cat-1",
          status: "connected",
          auth_mode: "token",
          server_url_override: "https://mcp-b.example.com/mcp",
          icon_url: null,
          label: "Server B",
          external_account_label: "",
          granted_scopes: [],
          token_hint: "5678",
          connected_at: "2026-12-04T00:01:00Z",
          last_used_at: null,
          revoked_at: null,
          connectors: { slug: "custom-mcp", name: "Custom MCP Server", icon_url: null },
        },
        tool_count: 3,
      })
      .mockResolvedValueOnce({
        connection: {
          id: "conn-b-v2",
          connector_id: "cat-1",
          status: "connected",
          auth_mode: "token",
          server_url_override: "https://mcp-b.example.com/mcp",
          icon_url: null,
          label: "Server B",
          external_account_label: "",
          granted_scopes: [],
          token_hint: "9999",
          connected_at: "2026-12-04T00:02:00Z",
          last_used_at: null,
          revoked_at: null,
          connectors: { slug: "custom-mcp", name: "Custom MCP Server", icon_url: null },
        },
        tool_count: 3,
      });
    mockDisconnect.mockResolvedValue(undefined);

    await ecosystemManager.connectEcosystem("custom-mcp", "token", {
      token: "tok-a",
      serverUrl: "https://mcp-a.example.com/mcp",
      label: "Server A",
      iconUrl: "https://cdn.example.com/a.svg",
    });
    await ecosystemManager.connectEcosystem("custom-mcp", "token", {
      token: "tok-b",
      serverUrl: "https://mcp-b.example.com/mcp",
      label: "Server B",
    });

    let conns = ecosystemManager.getConnectionsForProvider("custom-mcp");
    expect(conns).toHaveLength(2);
    expect(conns.map((c) => c.id)).toEqual(["conn-a", "conn-b"]);
    expect(conns[0].iconUrl).toBe("https://cdn.example.com/a.svg");

    // Reconnect same URL for Server B -> replaces conn-b with conn-b-v2 (no duplicate)
    await ecosystemManager.connectEcosystem("custom-mcp", "token", {
      token: "tok-b2",
      serverUrl: "https://mcp-b.example.com/mcp",
      label: "Server B",
    });
    conns = ecosystemManager.getConnectionsForProvider("custom-mcp");
    expect(conns).toHaveLength(2);
    expect(conns.map((c) => c.id)).toEqual(["conn-a", "conn-b-v2"]);

    // Disconnect Server A -> Server B stays connected
    await ecosystemManager.disconnectConnection("conn-a");
    expect(mockDisconnect).toHaveBeenCalledWith("conn-a");
    conns = ecosystemManager.getConnectionsForProvider("custom-mcp");
    expect(conns).toHaveLength(1);
    expect(conns[0].id).toBe("conn-b-v2");
  });
});
