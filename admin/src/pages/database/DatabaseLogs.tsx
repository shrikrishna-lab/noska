import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { RefreshCw, ScrollText, Search } from "lucide-react";
import { adminApi } from "@/lib/admin-api";
import { safeAdminSelect } from "@/lib/platform-queries";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

export default function DatabaseLogs() {
  const [search, setSearch] = useState("");
  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["database", "logs"],
    queryFn: async () => {
      try {
        return await adminApi.database.logs(100);
      } catch {
        const [auditLogs, developerLogs] = await Promise.all([
          safeAdminSelect("admin_audit_log", 100),
          safeAdminSelect("developer_audit_log", 100),
        ]);
        return { auditLogs, developerLogs };
      }
    },
  });

  const q = search.trim().toLowerCase();
  const auditLogs = (data?.auditLogs ?? []).filter((r) => !q || JSON.stringify(r).toLowerCase().includes(q));
  const devLogs = (data?.developerLogs ?? []).filter((r) => !q || JSON.stringify(r).toLowerCase().includes(q));

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div className="rounded-3xl border border-border/80 bg-stone-100/75 dark:bg-stone-900/40 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">Database Logs</h1>
            <p className="mt-1 text-sm text-muted-foreground">Chronological audit trail of database mutations, rollbacks, and developer API events</p>
          </div>
          <Button variant="outline" size="sm" className="h-9 rounded-full bg-background px-4 text-xs" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
        <div className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter database logs by action, actor, or target..."
            className="h-9 rounded-full bg-background pl-9 text-xs"
          />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="rounded-3xl border-border/80 shadow-xs">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center justify-between text-sm font-semibold">
              <span className="flex items-center gap-2"><ScrollText className="h-4 w-4" /> Admin Audit Timeline</span>
              <Badge variant="outline" className="rounded-full tabular-nums">{auditLogs.length}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="max-h-[540px] overflow-y-auto">
            {isLoading && <p className="text-sm text-muted-foreground">Loading logs...</p>}
            {!isLoading && auditLogs.length === 0 && (
              <p className="text-sm text-muted-foreground">No admin audit logs match.</p>
            )}
            <div className="relative pl-5 space-y-2.5 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-px before:bg-border">
              {auditLogs.map((row, idx) => (
                <div key={String(row.id || idx)} className="relative rounded-2xl border border-border/70 bg-background/70 p-3 text-xs">
                  <span className="absolute -left-[17px] top-3.5 h-2.5 w-2.5 rounded-full bg-lime-400 border-2 border-card" />
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-foreground">{String(row.action || "event")}</span>
                    <span className="text-muted-foreground tabular-nums">
                      {row.created_at ? new Date(String(row.created_at)).toLocaleString() : ""}
                    </span>
                  </div>
                  <p className="mt-1 text-muted-foreground">
                    {String(row.target_type || "resource")}: {String(row.target_id || "—")}
                    {row.admin_email ? ` · ${String(row.admin_email)}` : ""}
                  </p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-border/80 shadow-xs">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center justify-between text-sm font-semibold">
              <span className="flex items-center gap-2"><ScrollText className="h-4 w-4" /> Developer &amp; Sync Timeline</span>
              <Badge variant="outline" className="rounded-full tabular-nums">{devLogs.length}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="max-h-[540px] overflow-y-auto">
            {isLoading && <p className="text-sm text-muted-foreground">Loading logs...</p>}
            {!isLoading && devLogs.length === 0 && (
              <p className="text-sm text-muted-foreground">No developer audit logs match.</p>
            )}
            <div className="relative pl-5 space-y-2.5 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-px before:bg-border">
              {devLogs.map((row, idx) => (
                <div key={String(row.id || idx)} className="relative rounded-2xl border border-border/70 bg-background/70 p-3 text-xs">
                  <span className="absolute -left-[17px] top-3.5 h-2.5 w-2.5 rounded-full bg-indigo-400 border-2 border-card" />
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-foreground">{String(row.action || "event")}</span>
                    <span className="text-muted-foreground tabular-nums">
                      {row.created_at ? new Date(String(row.created_at)).toLocaleString() : ""}
                    </span>
                  </div>
                  <p className="mt-1 text-muted-foreground">
                    {String(row.resource_type || "resource")}: {String(row.resource_id || "—")}
                  </p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
