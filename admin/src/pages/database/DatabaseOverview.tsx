import { useQuery } from "@tanstack/react-query";
import { PageHeader } from "@/components/ui/PageHeader";
import { LoadingState } from "@/components/ui/LoadingState";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { adminApi } from "@/lib/admin-api";
import { adminSelect } from "@/lib/queries";
import { supabase, getAdminToken, SUPABASE_ENABLED } from "@/lib/supabase";
import { Database, RefreshCw, HardDrive, Layers, FileText, Building2 } from "lucide-react";

function formatBytes(bytes?: number): string {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let i = 0;
  let size = bytes;
  while (size >= 1024 && i < units.length - 1) { size /= 1024; i++; }
  return `${size.toFixed(i > 0 ? 1 : 0)} ${units[i]}`;
}

export function DatabaseOverview() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["admin", "database", "overview"],
    queryFn: async () => {
      if (!SUPABASE_ENABLED) return null;
      try {
        return await adminApi.database.overview();
      } catch {
        const token = getAdminToken();
        const [mon, pagesCnt, workspacesCnt, trashedRows, auditCnt] = await Promise.all([
          adminApi.monitor.storage().catch(() => ({ dbSizeBytes: 0, topTables: [] })),
          supabase && token ? supabase.rpc("admin_count", { p_session_token: token, p_table: "pages" }).then((r) => r.data ?? 0, () => 0) : Promise.resolve(0),
          supabase && token ? supabase.rpc("admin_count", { p_session_token: token, p_table: "workspaces" }).then((r) => r.data ?? 0, () => 0) : Promise.resolve(0),
          adminSelect("pages", "id", { eq: ["trashed", true], limit: 200 }).catch(() => []),
          supabase && token ? supabase.rpc("admin_count", { p_session_token: token, p_table: "audit_events" }).then((r) => r.data ?? 0, () => 0) : Promise.resolve(0),
        ]);
        return {
          dbSizeBytes: Number(mon.dbSizeBytes ?? 0),
          topTables: mon.topTables ?? [],
          counts: {
            pages: Number(pagesCnt ?? 0),
            trashedPages: trashedRows.length,
            workspaces: Number(workspacesCnt ?? 0),
            agentRuns: Number(auditCnt ?? 0),
            webhooks: 0,
          },
        };
      }
    },
  });

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div className="rounded-3xl border border-border/80 bg-gradient-to-br from-emerald-50/85 via-card to-lime-50/70 dark:from-emerald-950/30 dark:via-card dark:to-lime-950/20 p-6 shadow-xs flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="text-xs font-medium text-muted-foreground">PostgreSQL Telemetry</span>
          <h1 className="mt-1 text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">DATABASE OVERVIEW</h1>
          <p className="mt-1 text-sm text-muted-foreground">Live database size, table distribution, and core entity counts</p>
        </div>
        <Button variant="outline" size="sm" className="h-9 rounded-full bg-background/90 px-4 text-xs" onClick={() => refetch()}>
          <RefreshCw className="mr-1.5 h-3.5 w-3.5" />Refresh
        </Button>
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-2.5 text-sm text-destructive">
          {error instanceof Error ? error.message : "Failed to load database overview"}
        </div>
      )}

      {isLoading ? (
        <LoadingState count={4} />
      ) : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="pb-2 flex flex-row items-center justify-between">
                <CardTitle className="text-sm font-medium">Database Size</CardTitle>
                <Database className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent><p className="text-2xl font-bold">{formatBytes(data?.dbSizeBytes)}</p></CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2 flex flex-row items-center justify-between">
                <CardTitle className="text-sm font-medium">Pages (Trashed)</CardTitle>
                <FileText className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold">
                  {data?.counts.pages ?? 0}{" "}
                  <span className="text-sm font-normal text-muted-foreground">({data?.counts.trashedPages ?? 0} trashed)</span>
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2 flex flex-row items-center justify-between">
                <CardTitle className="text-sm font-medium">Workspaces</CardTitle>
                <Building2 className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent><p className="text-2xl font-bold">{data?.counts.workspaces ?? 0}</p></CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2 flex flex-row items-center justify-between">
                <CardTitle className="text-sm font-medium">Agent Runs & Webhooks</CardTitle>
                <Layers className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold">
                  {data?.counts.agentRuns ?? 0}{" "}
                  <span className="text-sm font-normal text-muted-foreground">/ {data?.counts.webhooks ?? 0} hooks</span>
                </p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <HardDrive className="h-4 w-4 text-muted-foreground" />
                Top Tables by Storage Size
              </CardTitle>
            </CardHeader>
            <CardContent>
              {data?.topTables && data.topTables.length > 0 ? (
                <div className="space-y-2">
                  {data.topTables.map((t) => (
                    <div key={t.table} className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm">
                      <span className="font-mono">{t.table}</span>
                      <span className="text-muted-foreground font-medium">{formatBytes(t.bytes)}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No table size metrics returned.</p>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
