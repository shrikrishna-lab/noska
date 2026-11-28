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
    <div className="p-6 space-y-6">
      <PageHeader
        title="Database Logs"
        description="Live audit trail of database mutations, rollbacks, and developer API events."
        actions={
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        }
      />

      <div className="relative max-w-md">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter database logs by action, actor, or target..."
          className="pl-9"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center justify-between text-sm">
              <span className="flex items-center gap-2"><ScrollText className="h-4 w-4" /> Admin Audit Logs</span>
              <Badge variant="outline">{auditLogs.length}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="max-h-[540px] space-y-2 overflow-y-auto">
            {isLoading && <p className="text-sm text-muted-foreground">Loading logs...</p>}
            {!isLoading && auditLogs.length === 0 && (
              <p className="text-sm text-muted-foreground">No admin audit logs match.</p>
            )}
            {auditLogs.map((row, idx) => (
              <div key={String(row.id || idx)} className="rounded-lg border p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold">{String(row.action || "event")}</span>
                  <span className="text-muted-foreground">
                    {row.created_at ? new Date(String(row.created_at)).toLocaleString() : ""}
                  </span>
                </div>
                <p className="mt-1 text-muted-foreground">
                  {String(row.target_type || "resource")}: {String(row.target_id || "—")}
                  {row.admin_email ? ` · ${String(row.admin_email)}` : ""}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center justify-between text-sm">
              <span className="flex items-center gap-2"><ScrollText className="h-4 w-4" /> Developer & Sync Audit Logs</span>
              <Badge variant="outline">{devLogs.length}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="max-h-[540px] space-y-2 overflow-y-auto">
            {isLoading && <p className="text-sm text-muted-foreground">Loading logs...</p>}
            {!isLoading && devLogs.length === 0 && (
              <p className="text-sm text-muted-foreground">No developer audit logs match.</p>
            )}
            {devLogs.map((row, idx) => (
              <div key={String(row.id || idx)} className="rounded-lg border p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold">{String(row.action || "event")}</span>
                  <span className="text-muted-foreground">
                    {row.created_at ? new Date(String(row.created_at)).toLocaleString() : ""}
                  </span>
                </div>
                <p className="mt-1 text-muted-foreground">
                  {String(row.resource_type || "resource")}: {String(row.resource_id || "—")}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
