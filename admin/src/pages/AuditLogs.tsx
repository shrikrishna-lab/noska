import { DataTable, type Column } from "@/components/ui/DataTable";
import { PageHeader } from "@/components/ui/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAuditEvents, useAuditCount, useRealtimeInvalidate } from "@/lib/queries";
import { formatRelativeTime, downloadCSV } from "@/lib/utils";
import { LoadingState } from "@/components/ui/LoadingState";
import { EmptyState } from "@/components/ui/EmptyState";
import type { AuditEventRow } from "@/lib/queries";
import { Download } from "lucide-react";

const columns: Column<AuditEventRow>[] = [
  { key: "user_name", label: "User", sortable: true, render: (row) => <span className="font-medium">{row.user_name}</span> },
  { key: "action", label: "Action", sortable: true, render: (row) => <Badge variant="outline">{row.action}</Badge> },
  { key: "detail", label: "Detail", sortable: true, className: "max-w-xs truncate hidden md:table-cell", render: (row) => row.detail || <span className="text-muted-foreground">—</span> },
  { key: "created_at", label: "Time", sortable: true, render: (row) => <span className="text-muted-foreground">{formatRelativeTime(row.created_at!)}</span> },
];

export function AuditLogs() {
  const { data: events, isLoading } = useAuditEvents(100);
  const { data: total } = useAuditCount();
  useRealtimeInvalidate(["admin", "audit-logs"], "audit_logs");

  if (isLoading) return <div className="p-6"><PageHeader title="Audit Logs" description="Track all administrative actions" /><LoadingState count={8} /></div>;

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Audit Logs</h1>
          <p className="mt-1 text-sm text-muted-foreground tabular-nums">{total ?? 0} total recorded administrative and platform events</p>
        </div>
        {events && events.length > 0 && (
          <Button
            variant="outline"
            size="sm"
            className="h-9 rounded-full bg-foreground px-4 text-xs font-medium text-background hover:bg-foreground/90 hover:text-background"
            onClick={() => downloadCSV("audit-logs.csv", events as any)}
          >
            <Download className="mr-1.5 h-3.5 w-3.5" /> Export CSV
          </Button>
        )}
      </div>

      <div className="rounded-3xl border border-border/80 bg-card p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-border/70 pb-3">
          <span className="relative pb-2 text-sm font-medium text-foreground">
            All Events
            <span className="absolute inset-x-0 -bottom-[13px] h-0.5 rounded-full bg-rose-500" />
          </span>
          <span className="text-xs text-muted-foreground tabular-nums">Latest {events?.length ?? 0} entries</span>
        </div>

        {events && events.length > 0 ? (
          <DataTable columns={columns} data={events} searchPlaceholder="Search logs..." pageSize={20} />
        ) : (
          <EmptyState title="No audit events" description="Audit events will appear here as users interact with the platform." />
        )}
      </div>
    </div>
  );
}
