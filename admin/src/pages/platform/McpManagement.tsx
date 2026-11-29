import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { RefreshCw, Server, Key, ShieldAlert, Wrench, BookOpen, GitBranch, Plug, Activity, Users } from "lucide-react";
import toast from "react-hot-toast";
import { fetchMcpOverview } from "@/lib/platform-queries";
import { adminApi } from "@/lib/admin-api";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";

const TABS = [
  { id: "overview", path: "/mcp/overview", label: "MCP Overview", icon: Server },
  { id: "usage", path: "/mcp/usage", label: "User Usage & Activity", icon: Users },
  { id: "config", path: "/mcp/config", label: "Server Configuration", icon: Activity },
  { id: "clients", path: "/mcp/clients", label: "Connected Clients", icon: Plug },
  { id: "sessions", path: "/mcp/sessions", label: "Active Sessions", icon: Key },
  { id: "tools", path: "/mcp/tools", label: "Tool Registry", icon: Wrench },
  { id: "resources", path: "/mcp/resources", label: "Resources & Prompts", icon: BookOpen },
  { id: "protocols", path: "/mcp/protocols", label: "Protocol Versions", icon: GitBranch },
] as const;

export default function McpManagement() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const activeTab = TABS.find((t) => pathname.endsWith(`/${t.id}`) || pathname === t.path)?.id ?? "overview";
  const [search, setSearch] = useState("");

  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["platform", "mcp_overview"],
    queryFn: fetchMcpOverview,
  });

  const server = (data?.server ?? {}) as Record<string, unknown>;
  const counts = (data?.counts ?? {}) as Record<string, number>;
  const tools = (data?.tools ?? []) as Array<Record<string, unknown>>;
  const resources = (data?.resources ?? []) as Array<Record<string, unknown>>;
  const prompts = (data?.prompts ?? []) as Array<Record<string, unknown>>;
  const apiKeys = (data?.apiKeys ?? []) as Array<Record<string, unknown>>;
  const oauthApps = (data?.oauthApps ?? []) as Array<Record<string, unknown>>;
  const oauthTokens = (data?.oauthTokens ?? []) as Array<Record<string, unknown>>;
  const plugins = (data?.pluginInstallations ?? []) as Array<Record<string, unknown>>;
  const recentLogs = (data?.recentLogs ?? []) as Array<Record<string, unknown>>;
  const usersById = (data?.usersById ?? {}) as Record<string, { user_id: string; user_name?: string; email?: string }>;
  const userUsage = (data?.userUsage ?? []) as Array<{
    userId: string;
    userName: string;
    email: string;
    clients: Array<{
      type: "oauth" | "api_key";
      name: string;
      clientIdOrPrefix: string;
      surface: string;
      scopes: string[];
      readOnly: boolean;
      grantMode: string;
      rateLimit: number | null;
      allowedTools: string[];
      lastUsedAt: string | null;
      active: boolean;
      redirectUris: string[];
    }>;
    totalRequests: number;
    mcpRequests: number;
    apiRequests: number;
    lastRequestAt: string | null;
    recentActions: string[];
  }>;
  const q = search.trim().toLowerCase();

  const revokeToken = async (id: string) => {
    try {
      await adminApi.platform.mcpRevokeToken(id);
      toast.success("MCP OAuth token revoked");
      refetch();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to revoke token");
    }
  };

  const revokeKey = async (id: string) => {
    try {
      await adminApi.platform.mcpRevokeApiKey(id);
      toast.success("API key revoked");
      refetch();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to revoke key");
    }
  };

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div className="rounded-3xl border border-border/80 bg-gradient-to-br from-amber-50/80 via-card to-stone-50 dark:from-amber-950/25 dark:via-card dark:to-card p-6 shadow-xs space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">MCP Management</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Manage Noska MCP v5.1 server, connected clients, OAuth/API sessions, tools, and resources
            </p>
          </div>
          <Button variant="outline" size="sm" className="h-9 rounded-full bg-background/90 px-4 text-xs" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {TABS.map((t) => (
            <Button
              key={t.id}
              variant={activeTab === t.id ? "default" : "outline"}
              size="sm"
              className="h-8 rounded-full text-xs"
              onClick={() => navigate(t.path)}
            >
              <t.icon className="mr-1.5 h-3.5 w-3.5" />
              {t.label}
            </Button>
          ))}
        </div>
      </div>

      {isLoading && <p className="text-sm text-muted-foreground">Loading live MCP telemetry...</p>}

      {!isLoading && activeTab === "overview" && (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-3xl bg-zinc-900 p-5 text-white shadow-sm">
              <p className="text-xs text-white/70">MCP Server Status</p>
              <div className="mt-2 flex items-center gap-2.5">
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${server.reachable ? "bg-amber-300 text-zinc-950" : "bg-rose-500 text-white"}`}>
                  {server.reachable ? "Online" : "Offline"}
                </span>
                <span className="font-mono text-xs text-white/75 tabular-nums">{String(server.latencyMs ?? 0)} ms</span>
              </div>
            </div>
            <div className="rounded-3xl border border-border/80 bg-card p-5 shadow-xs">
              <p className="text-xs text-muted-foreground">Registered Tools</p>
              <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums text-foreground">{counts.tools ?? tools.length}</p>
            </div>
            <div className="rounded-3xl border border-border/80 bg-card p-5 shadow-xs">
              <p className="text-xs text-muted-foreground">Active OAuth Tokens</p>
              <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums text-foreground">{counts.activeTokens ?? 0}</p>
            </div>
            <div className="rounded-3xl border border-border/80 bg-card p-5 shadow-xs">
              <p className="text-xs text-muted-foreground">MCP API Keys</p>
              <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums text-foreground">{counts.apiKeys ?? apiKeys.length}</p>
            </div>
          </div>

          <Card className="rounded-3xl border-border/80 shadow-xs">
            <CardHeader><CardTitle className="text-base font-semibold">Live Endpoint &amp; Runtime Summary</CardTitle></CardHeader>
            <CardContent className="grid gap-3 text-xs sm:grid-cols-2">
              <div className="rounded-2xl bg-muted/45 px-4 py-3"><span className="text-muted-foreground">Endpoint:</span> <code className="font-mono text-foreground">{String(server.endpoint ?? "—")}</code></div>
              <div className="rounded-2xl bg-muted/45 px-4 py-3"><span className="text-muted-foreground">Server Version:</span> <span className="font-mono text-foreground">{String(server.name ?? "noska")} v{String(server.version ?? "5.1.0")}</span></div>
              <div className="rounded-2xl bg-muted/45 px-4 py-3"><span className="text-muted-foreground">Default Protocol:</span> <Badge variant="outline" className="ml-1">{String(server.defaultProtocol ?? "2025-06-18")}</Badge></div>
              <div className="rounded-2xl bg-muted/45 px-4 py-3"><span className="text-muted-foreground">Plugin Installations:</span> <span className="font-semibold tabular-nums text-foreground">{counts.plugins ?? plugins.length}</span></div>
            </CardContent>
          </Card>
        </div>
      )}

      {!isLoading && activeTab === "usage" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by user, email, client (e.g. ChatGPT), tool, or surface..."
              className="max-w-md"
            />
            <div className="flex gap-2 text-xs text-muted-foreground">
              <Badge variant="outline">{userUsage.length} Connected Users</Badge>
              <Badge variant="outline">{recentLogs.length} Recent Requests</Badge>
            </div>
          </div>

          <div className="space-y-3">
            {userUsage
              .filter((u) => !q || JSON.stringify(u).toLowerCase().includes(q))
              .map((u) => (
                <Card key={u.userId}>
                  <CardHeader className="pb-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <CardTitle className="text-sm">{u.userName}</CardTitle>
                        <p className="text-xs text-muted-foreground">
                          {u.email || u.userId} · <span className="font-mono">{u.userId}</span>
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <Badge variant="default">{u.totalRequests} requests</Badge>
                        <Badge variant="outline">MCP: {u.mcpRequests}</Badge>
                        <Badge variant="outline">API v1: {u.apiRequests}</Badge>
                        <span className="text-muted-foreground">
                          Last active: {u.lastRequestAt ? new Date(u.lastRequestAt).toLocaleString() : "No requests yet"}
                        </span>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3 text-xs">
                    <div className="grid gap-2 md:grid-cols-2">
                      {u.clients.map((c, idx) => (
                        <div key={`${c.clientIdOrPrefix}-${idx}`} className="rounded-lg border p-3 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold">{c.name}</span>
                            <div className="flex items-center gap-1.5">
                              <Badge variant="secondary">{c.type === "oauth" ? "OAuth Client" : "API Key"}</Badge>
                              <Badge variant={c.active ? "default" : "destructive"}>{c.active ? "Active" : "Revoked/Expired"}</Badge>
                            </div>
                          </div>
                          <p className="text-muted-foreground">
                            Surface: <span className="font-mono">{c.surface}</span> · ID: <span className="font-mono">{c.clientIdOrPrefix || "—"}</span>
                          </p>
                          <p className="text-muted-foreground">
                            Capabilities: {c.scopes.length ? c.scopes.join(", ") : "default"} · {c.readOnly ? "Read-only" : "Read/Write"} · Grant: {c.grantMode}
                            {c.rateLimit ? ` · ${c.rateLimit} req/min` : ""}
                          </p>
                          {c.allowedTools.length > 0 && (
                            <p className="text-muted-foreground">Allowed Tools: {c.allowedTools.join(", ")}</p>
                          )}
                          {c.redirectUris.length > 0 && (
                            <p className="text-muted-foreground truncate">Redirect URIs: {c.redirectUris.join(", ")}</p>
                          )}
                          <p className="text-muted-foreground">
                            Last used: {c.lastUsedAt ? new Date(c.lastUsedAt).toLocaleString() : "Never"}
                          </p>
                        </div>
                      ))}
                    </div>

                    {u.recentActions.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-muted-foreground">Recent Actions:</span>
                        {u.recentActions.map((act) => (
                          <Badge key={act} variant="outline" className="font-mono">{act}</Badge>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            {userUsage.length === 0 && (
              <Card>
                <CardContent className="py-8 text-center text-sm text-muted-foreground">
                  No user MCP or API usage recorded yet.
                </CardContent>
              </Card>
            )}
          </div>

          <Card>
            <CardHeader><CardTitle className="text-sm">Live MCP & API Request Log ({recentLogs.length})</CardTitle></CardHeader>
            <CardContent className="space-y-2 max-h-[420px] overflow-y-auto text-xs">
              {recentLogs
                .filter((l) => !q || JSON.stringify(l).toLowerCase().includes(q))
                .map((log) => {
                  const uid = String(log.user_id ?? "");
                  const prof = usersById[uid];
                  return (
                    <div key={String(log.id)} className="rounded-lg border p-2.5 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <Badge variant="secondary">{String(log.surface ?? "api")}</Badge>
                          <Badge variant="outline" className="font-mono">{String(log.action ?? "request")}</Badge>
                          <span className="font-medium">{prof?.user_name || prof?.email || uid || "system"}</span>
                        </div>
                        <span className="text-muted-foreground">
                          {log.created_at ? new Date(String(log.created_at)).toLocaleString() : "—"}
                        </span>
                      </div>
                      <p className="text-muted-foreground font-mono truncate">
                        resource: {String(log.resource ?? "—")} {log.resource_id ? `(${String(log.resource_id)})` : ""} · req: {String(log.request_id ?? "—")}
                      </p>
                    </div>
                  );
                })}
              {recentLogs.length === 0 && <p className="text-muted-foreground text-center py-4">No requests logged yet.</p>}
            </CardContent>
          </Card>
        </div>
      )}

      {!isLoading && activeTab === "config" && (
        <Card>
          <CardHeader><CardTitle className="text-sm">Server Configuration (MCP v5.1)</CardTitle></CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 text-xs">
            <div className="rounded-lg border p-3">
              <p className="text-muted-foreground">Rate Limit / Minute</p>
              <p className="mt-1 text-xl font-bold">{String(server.rateLimitPerMinute ?? 120)} req/min</p>
            </div>
            <div className="rounded-lg border p-3">
              <p className="text-muted-foreground">Execution Budget</p>
              <p className="mt-1 text-xl font-bold">{String(server.executionsPerHour ?? 20)} runs/hr</p>
            </div>
            <div className="rounded-lg border p-3">
              <p className="text-muted-foreground">Max JSON-RPC Batch Size</p>
              <p className="mt-1 text-xl font-bold">{String(server.maxBatchSize ?? 20)} calls</p>
            </div>
            <div className="rounded-lg border p-3 sm:col-span-2 lg:col-span-3">
              <p className="text-muted-foreground">Streamable HTTP Endpoint</p>
              <p className="mt-1 font-mono">{String(server.endpoint ?? "")}</p>
            </div>
          </CardContent>
        </Card>
      )}

      {!isLoading && activeTab === "clients" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle className="text-sm">OAuth MCP Clients ({oauthApps.length})</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {oauthApps.length === 0 && <p className="text-muted-foreground">No OAuth applications registered.</p>}
              {oauthApps.map((app) => (
                <div key={String(app.id)} className="rounded-lg border p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{String(app.name ?? "Unnamed App")}</span>
                    <Badge variant="outline">{String(app.client_id ?? "").slice(0, 18)}</Badge>
                  </div>
                  <p className="mt-1 text-muted-foreground">Scopes: {Array.isArray(app.scopes) ? app.scopes.join(", ") : String(app.scopes ?? "—")}</p>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-sm">API Key Clients ({apiKeys.length})</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {apiKeys.length === 0 && <p className="text-muted-foreground">No API keys created.</p>}
              {apiKeys.map((k) => (
                <div key={String(k.id)} className="flex items-center justify-between rounded-lg border p-3">
                  <div>
                    <p className="font-semibold">
                      {String(k.name ?? "API Key")}{" "}
                      <span className="font-mono text-muted-foreground">({String(k.prefix ?? "nsk_")}…)</span>
                    </p>
                    <p className="text-muted-foreground">
                      User: {usersById[String(k.user_id ?? "")]?.email || usersById[String(k.user_id ?? "")]?.user_name || String(k.user_id ?? "—")} · Last used:{" "}
                      {k.last_used_at ? new Date(String(k.last_used_at)).toLocaleString() : "Never"}
                    </p>
                  </div>
                  {k.revoked_at ? (
                    <Badge variant="destructive">Revoked</Badge>
                  ) : (
                    <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => revokeKey(String(k.id))}>Revoke</Button>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {!isLoading && activeTab === "sessions" && (
        <Card>
          <CardHeader><CardTitle className="text-sm">Active OAuth Sessions & Tokens ({oauthTokens.length})</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            {oauthTokens.length === 0 && <p className="text-muted-foreground">No active OAuth tokens found.</p>}
            {oauthTokens.map((tok) => (
              <div key={String(tok.id)} className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <p className="font-mono font-semibold">
                    {usersById[String(tok.user_id ?? "")]?.email || String(tok.user_id ?? "").slice(0, 14)} · Token {String(tok.id).slice(0, 12)}…
                  </p>
                  <p className="text-muted-foreground">
                    Client: {String(tok.client_id ?? tok.app_id ?? "—")} · Scopes: {Array.isArray(tok.scopes) ? tok.scopes.join(", ") : String(tok.scopes ?? "—")} · Expires:{" "}
                    {tok.expires_at ? new Date(String(tok.expires_at)).toLocaleString() : "—"}
                  </p>
                </div>
                {tok.revoked_at ? (
                  <Badge variant="destructive">Revoked</Badge>
                ) : (
                  <Button size="sm" variant="destructive" className="h-7 text-xs" onClick={() => revokeToken(String(tok.id))}>
                    <ShieldAlert className="mr-1 h-3 w-3" /> Revoke
                  </Button>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {!isLoading && activeTab === "tools" && (
        <div className="space-y-3">
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search MCP tools..." className="max-w-sm" />
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {tools.filter((t) => !q || String(t.name).toLowerCase().includes(q) || String(t.description).toLowerCase().includes(q)).map((t) => (
              <Card key={String(t.name)}>
                <CardContent className="pt-4 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold">{String(t.name)}</span>
                    <Badge variant="outline">MCP Tool</Badge>
                  </div>
                  <p className="mt-1.5 text-muted-foreground line-clamp-3">{String(t.description ?? "")}</p>
                </CardContent>
              </Card>
            ))}
            {tools.length === 0 && <p className="text-sm text-muted-foreground">Deploy updated admin-api to inspect full server-side tool schemas.</p>}
          </div>
        </div>
      )}

      {!isLoading && activeTab === "resources" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle className="text-sm">MCP Resources ({resources.length})</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {resources.length === 0 && <p className="text-muted-foreground">No MCP resources exposed.</p>}
              {resources.map((r, i) => (
                <div key={String(r.uri ?? i)} className="rounded-lg border p-3">
                  <p className="font-mono font-semibold">{String(r.uri ?? r.name ?? "resource")}</p>
                  <p className="mt-1 text-muted-foreground">{String(r.description ?? "")}</p>
                </div>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-sm">MCP Prompts ({prompts.length})</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {prompts.length === 0 && <p className="text-muted-foreground">No MCP prompts exposed.</p>}
              {prompts.map((p, i) => (
                <div key={String(p.name ?? i)} className="rounded-lg border p-3">
                  <p className="font-mono font-semibold">{String(p.name ?? "prompt")}</p>
                  <p className="mt-1 text-muted-foreground">{String(p.description ?? "")}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {!isLoading && activeTab === "protocols" && (
        <Card>
          <CardHeader><CardTitle className="text-sm">Supported MCP Protocol Versions</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            {((server.supportedProtocols as string[]) ?? ["2025-06-18", "2025-03-26", "2024-11-05"]).map((v) => (
              <div key={v} className="flex items-center justify-between rounded-lg border p-3">
                <span className="font-mono font-semibold">{v}</span>
                <Badge variant={v === server.defaultProtocol ? "default" : "outline"}>
                  {v === server.defaultProtocol ? "Default (Streamable HTTP)" : "Supported Fallback"}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
