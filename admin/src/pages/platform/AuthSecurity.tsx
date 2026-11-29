import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { RefreshCw, Shield, Key, Link2, Lock, Users, ScrollText, Gauge, Plus, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import { fetchAuthSecurityOverview } from "@/lib/platform-queries";
import { adminApi } from "@/lib/admin-api";
import { ROLE_CAPABILITIES, ROLE_LABELS, type AdminRole } from "@/lib/rbac";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";

const TABS = [
  { id: "oauth-apps", path: "/security/oauth-apps", label: "OAuth Applications", icon: Shield },
  { id: "connected-accounts", path: "/security/connected-accounts", label: "Connected Accounts", icon: Link2 },
  { id: "api-keys", path: "/security/api-keys", label: "API Keys", icon: Key },
  { id: "permissions", path: "/security/permissions", label: "Access Permissions", icon: Lock },
  { id: "roles", path: "/security/roles", label: "Roles & Policies", icon: Users },
  { id: "logs", path: "/security/logs", label: "Security Logs", icon: ScrollText },
  { id: "rate-limits", path: "/security/rate-limits", label: "Rate Limits", icon: Gauge },
] as const;

export default function AuthSecurity() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const activeTab = TABS.find((t) => pathname.endsWith(`/${t.id}`) || pathname === t.path)?.id ?? "oauth-apps";
  const [appName, setAppName] = useState("");
  const [redirectUris, setRedirectUris] = useState("https://claude.ai/api/mcp/auth_callback");
  const [scopes, setScopes] = useState("read,write");

  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["platform", "auth_security_overview"],
    queryFn: fetchAuthSecurityOverview,
  });

  const oauthApps = (data?.oauthApps ?? []) as Array<Record<string, unknown>>;
  const connected = (data?.connectedAccounts ?? []) as Array<Record<string, unknown>>;
  const apiKeys = (data?.apiKeys ?? []) as Array<Record<string, unknown>>;
  const adminAccounts = (data?.adminAccounts ?? []) as Array<Record<string, unknown>>;
  const secLogs = (data?.securityLogs ?? []) as Array<Record<string, unknown>>;
  const killSwitches = (data?.killSwitches ?? []) as Array<Record<string, unknown>>;

  const createOAuthApp = async () => {
    if (!appName.trim()) return;
    try {
      await adminApi.platform.oauthCreateApp({ name: appName.trim(), redirect_uris: redirectUris, scopes });
      toast.success("OAuth application created");
      setAppName("");
      refetch();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to create OAuth app");
    }
  };

  const deleteOAuthApp = async (id: string) => {
    try {
      await adminApi.platform.oauthDeleteApp(id);
      toast.success("OAuth application deleted");
      refetch();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to delete app");
    }
  };

  const toggleKillSwitch = async (scope: string, currentlyDisabled: boolean) => {
    try {
      await adminApi.platform.toggleKillSwitch(scope, !currentlyDisabled, !currentlyDisabled ? "Triggered from Admin Security Center" : undefined);
      toast.success(`Kill switch "${scope}" ${!currentlyDisabled ? "enabled" : "cleared"}`);
      refetch();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update kill switch");
    }
  };

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Authentication &amp; Security</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage OAuth applications, connected accounts, API keys, RBAC policies, and rate limits
          </p>
        </div>
        <Button variant="outline" size="sm" className="h-9 rounded-full px-4 text-xs" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      <div className="rounded-3xl border border-border/80 bg-card p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap gap-1.5">
          {TABS.map((t) => (
            <Button
              key={t.id}
              variant={activeTab === t.id ? "default" : "ghost"}
              size="sm"
              className="h-8 rounded-xl text-xs"
              onClick={() => navigate(t.path)}
            >
              <t.icon className="mr-1.5 h-3.5 w-3.5" />
              {t.label}
            </Button>
          ))}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-2xl border border-border/70 bg-background/60 p-4">
            <p className="text-xs text-muted-foreground">OAuth Apps</p>
            <p className="mt-1.5 text-2xl font-semibold tabular-nums text-foreground">{oauthApps.length}</p>
          </div>
          <div className="rounded-2xl border border-border/70 bg-background/60 p-4">
            <p className="text-xs text-muted-foreground">Connected Accounts</p>
            <p className="mt-1.5 text-2xl font-semibold tabular-nums text-foreground">{connected.length}</p>
          </div>
          <div className="rounded-2xl border border-border/70 bg-background/60 p-4">
            <p className="text-xs text-muted-foreground">API Keys</p>
            <p className="mt-1.5 text-2xl font-semibold tabular-nums text-foreground">{apiKeys.length}</p>
          </div>
          <div className="rounded-2xl border border-border/70 bg-background/60 p-4">
            <p className="text-xs text-muted-foreground">Security Events</p>
            <p className="mt-1.5 text-2xl font-semibold tabular-nums text-foreground">{secLogs.length}</p>
          </div>
        </div>
      </div>

      {isLoading && <p className="text-sm text-muted-foreground">Loading security records...</p>}

      {!isLoading && activeTab === "oauth-apps" && (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle className="text-sm">Register OAuth Application</CardTitle></CardHeader>
            <CardContent className="grid gap-2 sm:grid-cols-4">
              <Input value={appName} onChange={(e) => setAppName(e.target.value)} placeholder="App name (e.g. Claude Connector)" />
              <Input value={redirectUris} onChange={(e) => setRedirectUris(e.target.value)} placeholder="Redirect URIs (comma-separated)" />
              <Input value={scopes} onChange={(e) => setScopes(e.target.value)} placeholder="Scopes (read,write)" />
              <Button onClick={createOAuthApp} disabled={!appName.trim()}><Plus className="mr-1 h-4 w-4" /> Create App</Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-sm">Registered OAuth Apps ({oauthApps.length})</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {oauthApps.length === 0 && <p className="text-muted-foreground">No OAuth applications registered yet.</p>}
              {oauthApps.map((app) => (
                <div key={String(app.id)} className="flex items-center justify-between rounded-lg border p-3">
                  <div>
                    <p className="font-semibold">{String(app.name)}</p>
                    <p className="font-mono text-muted-foreground">Client ID: {String(app.client_id ?? "—")}</p>
                    <p className="text-muted-foreground">Redirect URIs: {Array.isArray(app.redirect_uris) ? app.redirect_uris.join(", ") : String(app.redirect_uris ?? "—")}</p>
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => deleteOAuthApp(String(app.id))}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {!isLoading && activeTab === "connected-accounts" && (
        <Card>
          <CardHeader><CardTitle className="text-sm">Connected External Accounts ({connected.length})</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            {connected.length === 0 && <p className="text-muted-foreground">No external accounts connected.</p>}
            {connected.map((acc) => (
              <div key={String(acc.id)} className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <p className="font-semibold capitalize">{String(acc.provider ?? "provider")} · {String(acc.account_email ?? acc.external_id ?? acc.id)}</p>
                  <p className="text-muted-foreground">User: {String(acc.user_id ?? "—")}</p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    await adminApi.platform.revokeConnectedAccount(String(acc.id));
                    toast.success("Account disconnected");
                    refetch();
                  }}
                >
                  Disconnect
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {!isLoading && activeTab === "api-keys" && (
        <Card>
          <CardHeader><CardTitle className="text-sm">Workspace & User API Keys ({apiKeys.length})</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            {apiKeys.length === 0 && <p className="text-muted-foreground">No API keys found.</p>}
            {apiKeys.map((k) => (
              <div key={String(k.id)} className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <p className="font-semibold">{String(k.name ?? "Key")} <span className="font-mono text-muted-foreground">({String(k.key_prefix ?? "nsk_")}…)</span></p>
                  <p className="text-muted-foreground">Scopes: {Array.isArray(k.scopes) ? k.scopes.join(", ") : String(k.scopes ?? "—")} · User: {String(k.user_id ?? "—")}</p>
                </div>
                {k.revoked ? (
                  <Badge variant="destructive">Revoked</Badge>
                ) : (
                  <Button
                    size="sm"
                    variant="destructive"
                    className="h-7 text-xs"
                    onClick={async () => {
                      await adminApi.platform.mcpRevokeApiKey(String(k.id));
                      toast.success("API key revoked");
                      refetch();
                    }}
                  >
                    Revoke
                  </Button>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {!isLoading && activeTab === "permissions" && (
        <Card>
          <CardHeader><CardTitle className="text-sm">RBAC Capability Matrix</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-xs">
            {(Object.keys(ROLE_CAPABILITIES) as AdminRole[]).map((role) => (
              <div key={role} className="rounded-lg border p-3">
                <p className="font-semibold">{ROLE_LABELS[role]}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {ROLE_CAPABILITIES[role].map((cap) => (
                    <Badge key={cap} variant="secondary" className="text-[10px]">{cap}</Badge>
                  ))}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {!isLoading && activeTab === "roles" && (
        <Card>
          <CardHeader><CardTitle className="text-sm">Administrator Accounts & Policies ({adminAccounts.length})</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            {adminAccounts.map((a) => (
              <div key={String(a.id)} className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <p className="font-semibold">{String(a.name ?? "Admin")} &lt;{String(a.email ?? "")}&gt;</p>
                  <p className="text-muted-foreground">Last login: {a.last_login_at ? new Date(String(a.last_login_at)).toLocaleString() : "Never"}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline">{String(a.role ?? "admin")}</Badge>
                  <Badge variant={a.active !== false ? "default" : "destructive"}>{a.active !== false ? "Active" : "Disabled"}</Badge>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {!isLoading && activeTab === "logs" && (
        <Card>
          <CardHeader><CardTitle className="text-sm">Security Audit Log ({secLogs.length})</CardTitle></CardHeader>
          <CardContent className="max-h-[520px] space-y-2 overflow-y-auto text-xs">
            {secLogs.length === 0 && <p className="text-muted-foreground">No security audit events recorded.</p>}
            {secLogs.map((l, i) => (
              <div key={String(l.id ?? i)} className="rounded-lg border p-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-semibold">{String(l.event_type ?? l.action ?? "security_event")}</span>
                  <span className="text-muted-foreground">{l.created_at ? new Date(String(l.created_at)).toLocaleString() : ""}</span>
                </div>
                <p className="mt-1 text-muted-foreground">{JSON.stringify(l.details ?? l.metadata ?? {}).slice(0, 220)}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {!isLoading && activeTab === "rate-limits" && (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle className="text-sm">Platform Kill Switches & Rate Controls</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {["global", "mcp", "ai_agents", "public_api"].map((scope) => {
                const existing = killSwitches.find((k) => String(k.scope) === scope);
                const disabled = Boolean(existing?.disabled);
                return (
                  <div key={scope} className="flex items-center justify-between rounded-lg border p-3">
                    <div>
                      <p className="font-mono font-semibold uppercase">{scope}</p>
                      <p className="text-muted-foreground">{existing?.reason ? String(existing.reason) : "Normal operation"}</p>
                    </div>
                    <Button size="sm" variant={disabled ? "destructive" : "outline"} onClick={() => toggleKillSwitch(scope, disabled)}>
                      {disabled ? "Disabled (Click to Restore)" : "Active (Emergency Disable)"}
                    </Button>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
