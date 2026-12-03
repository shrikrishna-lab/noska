import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { RefreshCw, Terminal, Wrench, BookOpen, Send, Webhook, Activity, Play } from "lucide-react";
import toast from "react-hot-toast";
import { fetchDevtoolsOverview, publicApiUrl, publicMcpUrl, runLiveRequest, SUPABASE_URL } from "@/lib/platform-queries";
import { adminApi } from "@/lib/admin-api";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const TABS = [
  { id: "mcp-playground", path: "/devtools/mcp-playground", label: "MCP Playground", icon: Terminal },
  { id: "tool-explorer", path: "/devtools/tool-explorer", label: "Tool Explorer", icon: Wrench },
  { id: "api-docs", path: "/devtools/api-docs", label: "API Documentation", icon: BookOpen },
  { id: "request-tester", path: "/devtools/request-tester", label: "Request Tester", icon: Send },
  { id: "webhooks", path: "/devtools/webhooks", label: "Webhook Inspector", icon: Webhook },
  { id: "diagnostics", path: "/devtools/diagnostics", label: "Connection Diagnostics", icon: Activity },
] as const;

export default function DeveloperTools() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const activeTab = TABS.find((t) => pathname.endsWith(`/${t.id}`) || pathname === t.path)?.id ?? "mcp-playground";

  const [mcpMethod, setMcpMethod] = useState("initialize");
  const [mcpApiKey, setMcpApiKey] = useState("");
  const [mcpParams, setMcpParams] = useState('{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"noska-admin","version":"1.0"}}');
  const [mcpOutput, setMcpOutput] = useState("");
  const [mcpRunning, setMcpRunning] = useState(false);

  const [reqMethod, setReqMethod] = useState("GET");
  const [reqPath, setReqPath] = useState("/functions/v1/mcp/.well-known/oauth-protected-resource");
  const [reqBody, setReqBody] = useState("");
  const [reqRes, setReqRes] = useState<{ status: number; latencyMs: number; body: string } | null>(null);
  const [reqRunning, setReqRunning] = useState(false);

  const [toolSearch, setToolSearch] = useState("");
  const [diagResults, setDiagResults] = useState<Array<Record<string, unknown>> | null>(null);
  const [diagRunning, setDiagRunning] = useState(false);

  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["platform", "devtools_overview"],
    queryFn: fetchDevtoolsOverview,
  });

  const tools = (data?.tools ?? []) as Array<Record<string, unknown>>;
  const webhooks = (data?.webhooks ?? []) as Array<Record<string, unknown>>;
  const deliveries = (data?.deliveries ?? []) as Array<Record<string, unknown>>;
  const endpoints = (data?.endpoints ?? {}) as Record<string, string>;

  const runMcpCall = async () => {
    setMcpRunning(true);
    try {
      let parsedParams = {};
      if (mcpParams.trim()) parsedParams = JSON.parse(mcpParams);
      const headers: Record<string, string> = {};
      if (mcpApiKey.trim()) headers.Authorization = `Bearer ${mcpApiKey.trim()}`;
      const res = await runLiveRequest("/functions/v1/mcp", "POST", headers, {
        jsonrpc: "2.0",
        id: Date.now(),
        method: mcpMethod,
        params: parsedParams,
      });
      setMcpOutput(`HTTP ${res.status} (${res.latencyMs}ms)\n\n${res.body}`);
    } catch (e) {
      setMcpOutput(e instanceof Error ? e.message : "Failed to run MCP call");
    } finally {
      setMcpRunning(false);
    }
  };

  const runHttpTest = async () => {
    setReqRunning(true);
    try {
      const res = await runLiveRequest(reqPath, reqMethod, {}, reqBody.trim() || undefined);
      setReqRes({ status: res.status, latencyMs: res.latencyMs, body: res.body });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Request failed");
    } finally {
      setReqRunning(false);
    }
  };

  const runDiagnostics = async () => {
    setDiagRunning(true);
    const isLocal = SUPABASE_URL.includes("127.0.0.1") || SUPABASE_URL.includes("localhost");
    const edgeTargets = isLocal
      ? []
      : [
          { name: "MCP Discovery (Public Edge)", url: "https://mcp.noska.me/.well-known/oauth-protected-resource" },
          { name: "Public API v1 (Public Edge)", url: "https://api.noska.me/health" },
        ];
    const edgePromise = Promise.all(
      edgeTargets.map(async (t) => {
        const t0 = performance.now();
        try {
          const resp = await fetch(t.url, { method: "GET" });
          return {
            name: t.name,
            url: t.url,
            status: resp.status,
            ok: resp.status >= 200 && resp.status < 400,
            latencyMs: Math.round(performance.now() - t0),
          };
        } catch {
          return { name: t.name, url: t.url, status: 0, ok: false, latencyMs: Math.round(performance.now() - t0) };
        }
      })
    );

    try {
      const [res, edgeChecks] = await Promise.all([
        adminApi.platform.devtoolsDiagnostics(),
        edgePromise,
      ]);
      setDiagResults([...edgeChecks, ...res.checks]);
    } catch {
      const targets = [
        { name: "MCP Discovery (Upstream Supabase)", path: "/functions/v1/mcp/.well-known/oauth-protected-resource" },
        { name: "Public API v1 (Upstream Supabase)", path: "/functions/v1/api-v1" },
      ];
      const upstreamPromise = Promise.all(
        targets.map(async (t) => {
          const probedUrl = `${SUPABASE_URL}${t.path}`;
          try {
            const r = await runLiveRequest(t.path, "GET", {});
            return {
              name: t.name,
              url: probedUrl,
              status: r.status,
              ok: r.status >= 200 && r.status < 400,
              latencyMs: r.latencyMs,
            };
          } catch {
            return { name: t.name, url: probedUrl, status: 0, ok: false, latencyMs: 0 };
          }
        })
      );
      const [edgeChecks, upstreamChecks] = await Promise.all([edgePromise, upstreamPromise]);
      setDiagResults([...edgeChecks, ...upstreamChecks]);
    } finally {
      setDiagRunning(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div className="rounded-3xl border border-border/80 bg-gradient-to-br from-amber-50/80 via-card to-stone-50 dark:from-amber-950/25 dark:via-card dark:to-card p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">Developer Tools</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Live MCP Playground, Tool Explorer, API Docs, Request Tester, Webhook Inspector, and Connection Diagnostics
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

      {activeTab === "mcp-playground" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle className="text-sm">JSON-RPC Request</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="grid gap-2 sm:grid-cols-2">
                <Select value={mcpMethod} onValueChange={setMcpMethod}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="initialize">initialize</SelectItem>
                    <SelectItem value="tools/list">tools/list</SelectItem>
                    <SelectItem value="tools/call">tools/call</SelectItem>
                    <SelectItem value="resources/list">resources/list</SelectItem>
                    <SelectItem value="prompts/list">prompts/list</SelectItem>
                    <SelectItem value="ping">ping</SelectItem>
                  </SelectContent>
                </Select>
                <Input value={mcpApiKey} onChange={(e) => setMcpApiKey(e.target.value)} placeholder="Bearer token (nsk_... or noska_at_...)" />
              </div>
              <Textarea rows={7} value={mcpParams} onChange={(e) => setMcpParams(e.target.value)} className="font-mono text-xs" />
              <Button onClick={runMcpCall} disabled={mcpRunning}>
                <Play className="mr-1.5 h-3.5 w-3.5" /> {mcpRunning ? "Executing..." : "Send MCP Request"}
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-sm">Live Response</CardTitle></CardHeader>
            <CardContent>
              <pre className="max-h-[340px] overflow-auto rounded-lg border bg-muted/40 p-3 font-mono text-xs whitespace-pre-wrap">
                {mcpOutput || "Run an MCP JSON-RPC request to inspect the live response."}
              </pre>
            </CardContent>
          </Card>
        </div>
      )}

      {activeTab === "tool-explorer" && (
        <div className="space-y-3">
          <Input value={toolSearch} onChange={(e) => setToolSearch(e.target.value)} placeholder="Filter tools by name or description..." className="max-w-sm" />
          {isLoading && <p className="text-sm text-muted-foreground">Loading tool schemas...</p>}
          <div className="grid gap-3 md:grid-cols-2">
            {tools.filter((t) => !toolSearch.trim() || JSON.stringify(t).toLowerCase().includes(toolSearch.toLowerCase())).map((t) => (
              <Card key={String(t.name)}>
                <CardContent className="pt-4 text-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold">{String(t.name)}</span>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-6 text-[10px]"
                      onClick={() => {
                        setMcpMethod("tools/call");
                        setMcpParams(JSON.stringify({ name: t.name, arguments: {} }, null, 2));
                        navigate("/devtools/mcp-playground");
                      }}
                    >
                      Try in Playground
                    </Button>
                  </div>
                  <p className="text-muted-foreground">{String(t.description ?? "")}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      {activeTab === "api-docs" && (
        <Card>
          <CardHeader><CardTitle className="text-sm">Platform Edge Endpoints & Auth</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-xs">
            {[
              { name: "MCP Streamable HTTP", url: publicMcpUrl(endpoints.mcp || SUPABASE_URL), auth: "Bearer nsk_... or Bearer noska_at_..." },
              { name: "Public REST API v1", url: publicApiUrl(endpoints.apiV1 || SUPABASE_URL), auth: "Bearer nsk_..." },
              { name: "Admin Control Plane API", url: endpoints.adminApi || `${SUPABASE_URL}/functions/v1/admin-api`, auth: "Admin session JWT" },
              { name: "Webhook Receiver", url: endpoints.webhookReceiver || `${SUPABASE_URL}/functions/v1/webhook-receiver`, auth: "HMAC signature" },
            ].map((ep) => (
              <div key={ep.name} className="rounded-lg border p-3">
                <p className="font-semibold">{ep.name}</p>
                <p className="mt-1 font-mono text-muted-foreground">{ep.url}</p>
                <p className="mt-1 text-muted-foreground">Auth: {ep.auth}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {activeTab === "request-tester" && (
        <Card>
          <CardHeader><CardTitle className="text-sm">Live Edge Function Request Tester</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="flex gap-2">
              <Select value={reqMethod} onValueChange={setReqMethod}>
                <SelectTrigger className="w-[110px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="GET">GET</SelectItem>
                  <SelectItem value="POST">POST</SelectItem>
                </SelectContent>
              </Select>
              <Input value={reqPath} onChange={(e) => setReqPath(e.target.value)} className="flex-1 font-mono" />
              <Button onClick={runHttpTest} disabled={reqRunning}>{reqRunning ? "Sending..." : "Send"}</Button>
            </div>
            {reqMethod === "POST" && (
              <Textarea rows={4} value={reqBody} onChange={(e) => setReqBody(e.target.value)} placeholder='{"jsonrpc":"2.0","id":1,"method":"ping"}' className="font-mono text-xs" />
            )}
            {reqRes && (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <Badge variant={reqRes.status < 400 ? "default" : "destructive"}>HTTP {reqRes.status}</Badge>
                  <span className="font-mono text-muted-foreground">{reqRes.latencyMs} ms</span>
                </div>
                <pre className="max-h-72 overflow-auto rounded-lg border bg-muted/40 p-3 font-mono text-xs whitespace-pre-wrap">{reqRes.body}</pre>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {activeTab === "webhooks" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle className="text-sm">Webhook Endpoints ({webhooks.length})</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {webhooks.length === 0 && <p className="text-muted-foreground">No webhook endpoints registered.</p>}
              {webhooks.map((w) => (
                <div key={String(w.id)} className="rounded-lg border p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold truncate">{String(w.url)}</span>
                    <Badge variant={w.active ? "default" : "secondary"}>{w.active ? "Active" : "Paused"}</Badge>
                  </div>
                  <p className="mt-1 text-muted-foreground">Events: {Array.isArray(w.events) ? w.events.join(", ") : String(w.events ?? "all")}</p>
                </div>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-sm">Recent Deliveries ({deliveries.length})</CardTitle></CardHeader>
            <CardContent className="max-h-[420px] space-y-2 overflow-y-auto text-xs">
              {deliveries.length === 0 && <p className="text-muted-foreground">No webhook deliveries yet.</p>}
              {deliveries.map((d) => (
                <div key={String(d.id)} className="rounded-lg border p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold">{String(d.event_type ?? "event")}</span>
                    <Badge variant={String(d.status) === "delivered" ? "default" : "destructive"}>{String(d.status ?? "unknown")}</Badge>
                  </div>
                  {Boolean(d.last_error) && <p className="mt-1 text-destructive">{String(d.last_error)}</p>}
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {activeTab === "diagnostics" && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-sm">Live Connection Diagnostics</CardTitle>
            <Button size="sm" onClick={runDiagnostics} disabled={diagRunning}>
              {diagRunning ? "Probing..." : "Run Diagnostics"}
            </Button>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {!diagResults && <p className="text-muted-foreground">Click "Run Diagnostics" to probe Postgres, MCP Server, Public API, and Admin API.</p>}
            {diagResults?.map((c) => (
              <div key={String(c.name)} className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <p className="font-semibold">{String(c.name)}</p>
                  <p className="font-mono text-muted-foreground">{String(c.url ?? "")}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-muted-foreground">{String(c.latencyMs ?? 0)} ms</span>
                  <Badge variant={c.ok ? "default" : "destructive"}>HTTP {String(c.status ?? 0)}</Badge>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
