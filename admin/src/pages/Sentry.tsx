import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/PageHeader";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useSentryErrors } from "@/lib/monitoring/hooks";
import { LoadingState } from "@/components/ui/LoadingState";
import { EmptyState } from "@/components/ui/EmptyState";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { formatNumber } from "@/lib/utils";
import type { SentryError } from "@/lib/monitoring/types";

const LEVEL_BADGE: Record<string, string> = {
  fatal: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400",
  error: "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400",
  warning: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400",
  info: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400",
};

const columns: Column<SentryError>[] = [
  { key: "title", label: "Error", sortable: true },
  { key: "level", label: "Level", sortable: true, render: (row) => <Badge className={LEVEL_BADGE[row.level]}>{row.level}</Badge> },
  { key: "count", label: "Events", sortable: true },
  { key: "users", label: "Users", sortable: true },
  { key: "release", label: "Release", sortable: true, className: "hidden md:table-cell" },
  { key: "lastSeen", label: "Last Seen", sortable: true, render: (row) => <span className="text-xs text-muted-foreground">{new Date(row.lastSeen).toLocaleString()}</span> },
];

export function Sentry() {
  const { data: issues, isLoading, isError, error, refetch, isRefetching } = useSentryErrors();

  if (isLoading) return <div className="p-6"><PageHeader title="Error Monitoring" description="Application error tracking" /><LoadingState count={4} /></div>;

  if (isError) {
    const notConfigured = error instanceof Error && error.message === "SERVICE_NOT_CONFIGURED";
    return (
      <div className="p-6">
        <PageHeader
          title="Error Monitoring"
          description="Application error tracking"
          actions={
            <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isRefetching}>
              <RefreshCw className={`mr-2 h-4 w-4 ${isRefetching ? "animate-spin" : ""}`} />
              Refresh
            </Button>
          }
        />
        <div className="rounded-xl border border-yellow-300 bg-yellow-50 p-6 text-center dark:border-yellow-700 dark:bg-yellow-900/20">
          <AlertTriangle className="mx-auto h-8 w-8 text-yellow-600" />
          <h3 className="mt-2 text-sm font-semibold">{notConfigured ? "Sentry is not configured" : "Sentry unavailable"}</h3>
          <p className="mx-auto mt-1 max-w-md text-xs text-muted-foreground">
            {notConfigured
              ? "Set SENTRY_AUTH_TOKEN, SENTRY_ORG and SENTRY_PROJECT on the monitoring-sentry edge function to see real error data here."
              : `Could not load errors from Sentry (${(error instanceof Error ? error.message : "unknown error").slice(0, 160)}).`}
          </p>
        </div>
      </div>
    );
  }

  // All figures below come straight from Sentry issues in the last 24h.
  const totalEvents = (issues ?? []).reduce((s, i) => s + i.count, 0);
  const unresolved = (issues ?? []).filter((i) => i.status === "unresolved").length;
  const fatalCount = (issues ?? []).filter((i) => i.level === "fatal" || i.level === "error").reduce((s, i) => s + i.count, 0);
  const topIssues = [...(issues ?? [])].sort((a, b) => b.count - a.count).slice(0, 5);

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Error Monitoring</h1>
          <p className="mt-1 text-sm text-muted-foreground">Track and investigate Sentry application errors</p>
        </div>
        <Button variant="outline" size="sm" className="h-9 rounded-full px-4 text-xs" onClick={() => refetch()} disabled={isRefetching}>
          <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isRefetching ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        <div className="rounded-2xl border border-border/80 bg-card p-4 shadow-xs">
          <p className="text-xs font-medium text-muted-foreground">Open Issues</p>
          <p className="mt-2 text-2xl font-semibold tabular-nums">{issues?.length ?? 0}</p>
        </div>
        <div className="rounded-2xl border border-border/80 bg-card p-4 shadow-xs">
          <p className="text-xs font-medium text-muted-foreground">Events (24h)</p>
          <p className="mt-2 text-2xl font-semibold tabular-nums">{formatNumber(totalEvents)}</p>
        </div>
        <div className="rounded-2xl border border-border/80 bg-card p-4 shadow-xs">
          <p className="text-xs font-medium text-muted-foreground">Unresolved</p>
          <p className="mt-2 text-2xl font-semibold tabular-nums">{unresolved}</p>
        </div>
        <div className="rounded-2xl border border-border/80 bg-card p-4 shadow-xs">
          <p className="text-xs font-medium text-muted-foreground">Error + Fatal Events</p>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-rose-600">{formatNumber(fatalCount)}</p>
        </div>
      </div>

      {topIssues.length > 0 && (
        <Card className="mb-6">
          <CardHeader><CardTitle className="text-sm font-medium">Top Error Types</CardTitle></CardHeader>
          <CardContent>
            <div className="space-y-2">
              {topIssues.map((issue) => (
                <div key={issue.id} className="flex items-center justify-between rounded-lg border p-3">
                  <span className="min-w-0 truncate text-sm">{issue.title}</span>
                  <span className="ml-3 shrink-0 text-sm font-medium">{formatNumber(issue.count)} events</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {issues && issues.length > 0 ? (
        <Card>
          <CardHeader><CardTitle className="text-sm font-medium">Issues (last 24h)</CardTitle></CardHeader>
          <CardContent>
            <DataTable
              columns={columns}
              data={issues}
              onRowClick={(row) => {
                if (row.permalink) window.open(row.permalink, "_blank");
              }}
            />
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="py-12 text-center">
            <AlertTriangle className="h-8 w-8 mx-auto mb-3 text-emerald-500 opacity-50" />
            <p className="text-sm font-medium text-emerald-600">No errors recorded</p>
            <p className="text-xs text-muted-foreground mt-1">Sentry reported no issues in the last 24 hours.</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
