import { useState } from "react";
import { motion } from "framer-motion";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { LoadingState } from "@/components/ui/LoadingState";
import { EmptyState } from "@/components/ui/EmptyState";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/DataTable";
import { useSentryErrors } from "@/lib/monitoring/hooks";
import { formatNumber } from "@/lib/utils";
import type { SentryError } from "@/lib/monitoring/types";
import type { Column } from "@/components/ui/DataTable";

const LEVEL_BADGE: Record<string, string> = {
  fatal: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400",
  error: "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400",
  warning: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400",
  info: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400",
};

const STATUS_BADGE: Record<string, string> = {
  unresolved: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400",
  resolved: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400",
  ignored: "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-400",
};

export function MonitoringErrors() {
  const { data: errors, isLoading, refetch, isRefetching, isError, error } = useSentryErrors();
  const [levelFilter, setLevelFilter] = useState<string>("all");

  const filtered = levelFilter === "all" ? errors : errors?.filter((e) => e.level === levelFilter);

  if (isLoading) {
    return (
      <div className="p-6">
        <PageHeader title="Errors" description="Track and triage errors across environments" />
        <LoadingState count={8} />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="p-6">
        <PageHeader
          title="Errors"
          description="Track and triage errors across environments"
          actions={
            <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isRefetching}>
              <RefreshCw className={`mr-2 h-4 w-4 ${isRefetching ? "animate-spin" : ""}`} />
              Refresh
            </Button>
          }
        />
        <div className="rounded-xl border border-yellow-300 bg-yellow-50 p-6 text-center dark:border-yellow-700 dark:bg-yellow-900/20">
          <AlertTriangle className="mx-auto h-8 w-8 text-yellow-600" />
          <h3 className="mt-2 text-sm font-semibold">Sentry unavailable</h3>
          <p className="mx-auto mt-1 max-w-md text-xs text-muted-foreground">
            Could not load errors from Sentry ({(error instanceof Error ? error.message : "unknown error").slice(0, 160)}). Check the Sentry integration settings.
          </p>
        </div>
      </div>
    );
  }

  if (!errors || errors.length === 0) {
    return (
      <div className="p-6">
        <PageHeader
          title="Errors"
          description="Track and triage errors across environments"
          actions={
            <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isRefetching}>
              <RefreshCw className={`mr-2 h-4 w-4 ${isRefetching ? "animate-spin" : ""}`} />
              Refresh
            </Button>
          }
        />
        <EmptyState title="No errors" description="No errors found in the selected period." />
      </div>
    );
  }

  const levels = ["all", "fatal", "error", "warning", "info"] as const;
  const countsByLevel: Record<string, number> = {};
  errors.forEach((e) => { countsByLevel[e.level] = (countsByLevel[e.level] || 0) + e.count; });

  const columns: Column<SentryError>[] = [
    { key: "title", label: "Error", sortable: true },
    { key: "level", label: "Level", sortable: true, render: (row) => <Badge className={LEVEL_BADGE[row.level]}>{row.level}</Badge> },
    { key: "count", label: "Count", sortable: true },
    { key: "users", label: "Users", sortable: true },
    { key: "environment", label: "Env", sortable: true },
    { key: "lastSeen", label: "Last Seen", sortable: true, render: (row) => <span className="text-xs text-muted-foreground">{new Date(row.lastSeen).toLocaleString()}</span> },
    { key: "status", label: "Status", sortable: true, render: (row) => <Badge className={STATUS_BADGE[row.status]}>{row.status}</Badge> },
  ];

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Error Logs</h1>
          <p className="mt-1 text-sm text-muted-foreground">Track and triage application errors across environments</p>
        </div>
        <Button variant="outline" size="sm" className="h-9 rounded-full px-4 text-xs" onClick={() => refetch()} disabled={isRefetching}>
          <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isRefetching ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {levels.map((lv) => {
          const total = lv === "all" ? errors.length : errors.filter((e) => e.level === lv).length;
          const count = lv === "all" ? errors.reduce((s, e) => s + e.count, 0) : (countsByLevel[lv] || 0);
          return (
            <button
              key={lv}
              type="button"
              onClick={() => setLevelFilter(lv)}
              className={`rounded-2xl border bg-card p-4 text-left shadow-xs transition-colors hover:bg-muted/40 ${levelFilter === lv ? "ring-2 ring-primary" : "border-border/80"}`}
            >
              <p className="text-xs font-medium capitalize text-muted-foreground">{lv === "all" ? "All levels" : lv}</p>
              <p className="mt-1.5 text-2xl font-semibold tabular-nums text-foreground">{total}</p>
              <p className="text-xs text-muted-foreground tabular-nums">{formatNumber(count)} occurrences</p>
            </button>
          );
        })}
      </div>

      <div className="rounded-3xl border border-border/80 bg-card p-5 shadow-xs">
        <DataTable
          columns={columns}
          data={filtered ?? []}
          onRowClick={(row) => {
            if (row.permalink) window.open(row.permalink, "_blank");
          }}
        />
      </div>
    </div>
  );
}
