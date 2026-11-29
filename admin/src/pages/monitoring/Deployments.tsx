import { motion } from "framer-motion";
import { Rocket, RefreshCw, GitBranch, GitCommit, Clock, RotateCcw, CheckCircle, Loader2, XCircle, HelpCircle } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { LoadingState } from "@/components/ui/LoadingState";
import { EmptyState } from "@/components/ui/EmptyState";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { IntegrationErrorNotice } from "@/components/ui/IntegrationErrorNotice";
import { useDeployments } from "@/lib/monitoring/hooks";

const STATUS_ICON: Record<string, typeof CheckCircle> = {
  ready: CheckCircle,
  building: Loader2,
  error: XCircle,
  canceled: XCircle,
  unknown: HelpCircle,
};

const STATUS_BADGE: Record<string, string> = {
  ready: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400",
  building: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400",
  error: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400",
  canceled: "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-400",
  unknown: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300",
};

export function MonitoringDeployments() {
  const { data: deployments, isLoading, isError, error, refetch, isRefetching } = useDeployments();

  if (isLoading) {
    return (
      <div className="p-6">
        <PageHeader title="Deployments" description="Track production and preview deployments" />
        <LoadingState count={5} />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="p-6">
        <PageHeader
          title="Deployments"
          description="Track production and preview deployments"
          actions={
            <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isRefetching}>
              <RefreshCw className={`mr-2 h-4 w-4 ${isRefetching ? "animate-spin" : ""}`} />
              Refresh
            </Button>
          }
        />
        <IntegrationErrorNotice
          service="Vercel"
          error={error}
          notConfiguredHint="Set VERCEL_TOKEN and VERCEL_PROJECT_ID on the monitoring-vercel edge function to view live deployments."
          onRetry={() => refetch()}
          isRetrying={isRefetching}
        />
      </div>
    );
  }

  if (!deployments || deployments.length === 0) {
    return (
      <div className="p-6">
        <PageHeader
          title="Deployments"
          description="Track production and preview deployments"
          actions={
            <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isRefetching}>
              <RefreshCw className={`mr-2 h-4 w-4 ${isRefetching ? "animate-spin" : ""}`} />
              Refresh
            </Button>
          }
        />
        <EmptyState title="No deployments" description="No deployments found." />
      </div>
    );
  }

  const latest = deployments[0];

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div className="rounded-3xl border border-border/80 bg-stone-100/75 dark:bg-stone-900/40 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">Deployments</h1>
            <p className="mt-1 text-sm text-muted-foreground">Chronological timeline of production and preview deployments</p>
          </div>
          <Button variant="outline" size="sm" className="h-9 rounded-full bg-background px-4 text-xs" onClick={() => refetch()} disabled={isRefetching}>
            <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isRefetching ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>

        {latest && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/70 bg-background/85 px-4 py-3.5">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-lime-300 text-zinc-950">
                <CheckCircle className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-semibold text-foreground">
                  Latest deployment {latest.status === "ready" ? "succeeded" : latest.status}
                </p>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {latest.branch}@{latest.commitSha} · v{latest.version} · {new Date(latest.deployedAt).toLocaleString()}
                </p>
              </div>
            </div>
            {latest.rollbackAvailable && (
              <Badge variant="secondary" className="rounded-full flex items-center gap-1">
                <RotateCcw className="h-3 w-3" /> Rollback available
              </Badge>
            )}
          </div>
        )}
      </div>

      <Card className="rounded-3xl border-border/80 shadow-xs">
        <CardHeader>
          <CardTitle className="text-base font-semibold">Deployment Timeline ({deployments.length})</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="relative pl-6 space-y-3 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-px before:bg-border">
            {deployments.map((dep) => {
              const StatusIcon = STATUS_ICON[dep.status];
              return (
                <div key={dep.id} className="relative">
                  <span
                    className={`absolute -left-[22px] top-4 h-3 w-3 rounded-full border-2 border-card ${
                      dep.status === "ready" ? "bg-lime-400" : dep.status === "building" ? "bg-sky-400" : "bg-rose-500"
                    }`}
                  />
                  <div className="flex items-center gap-4 rounded-2xl border border-border/70 bg-background/70 px-4 py-3 transition-colors hover:bg-muted/40">
                    <StatusIcon className={`h-5 w-5 shrink-0 ${dep.status === "ready" ? "text-emerald-500" : dep.status === "building" ? "animate-spin text-blue-500" : "text-red-500"}`} />
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-foreground">{dep.name}</span>
                        <code className="rounded-full bg-muted px-2 py-0.5 text-xs font-mono">{dep.commitSha || dep.version}</code>
                        <Badge className={STATUS_BADGE[dep.status]}>{dep.status}</Badge>
                      </div>
                      {dep.commitMessage && (
                        <p className="mt-1 max-w-xl truncate text-xs text-foreground/80">{dep.commitMessage}</p>
                      )}
                      <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <GitBranch className="h-3 w-3" /> {dep.branch}
                        </span>
                        {dep.author && <span>by {dep.author}</span>}
                        <span className="flex items-center gap-1 tabular-nums">
                          <Clock className="h-3 w-3" /> {new Date(dep.deployedAt).toLocaleString()}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
