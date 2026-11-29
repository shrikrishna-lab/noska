import { DataTable, type Column } from "@/components/ui/DataTable";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useModelUsageAnalytics, useRealtimeInvalidate, type ModelMetricRow } from "@/lib/queries";
import { formatRelativeTime } from "@/lib/utils";
import { LoadingState } from "@/components/ui/LoadingState";
import { EmptyState } from "@/components/ui/EmptyState";
import { Cpu, DollarSign, Zap, Activity, RefreshCw } from "lucide-react";
import { BarChart, Bar, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";

const columns: Column<ModelMetricRow>[] = [
  {
    key: "model",
    label: "Model",
    sortable: true,
    render: (row) => (
      <div>
        <p className="font-medium font-mono text-xs">{row.model}</p>
        <p className="text-[11px] text-muted-foreground">{row.provider}</p>
      </div>
    ),
  },
  { key: "requests", label: "Requests", sortable: true, className: "text-right tabular-nums" },
  {
    key: "estimatedTokens",
    label: "Est. Tokens",
    sortable: true,
    className: "text-right tabular-nums",
    render: (row) => row.estimatedTokens.toLocaleString(),
  },
  {
    key: "avgLatencyMs",
    label: "Avg Latency",
    sortable: true,
    className: "text-right tabular-nums",
    render: (row) => row.avgLatencyMs > 0 ? `${row.avgLatencyMs}ms` : "—",
  },
  {
    key: "p95LatencyMs",
    label: "p95 Latency",
    sortable: true,
    className: "text-right tabular-nums",
    hideOnMobile: true,
    render: (row) => row.p95LatencyMs > 0 ? `${row.p95LatencyMs}ms` : "—",
  },
  {
    key: "costUsd",
    label: "Est. Cost",
    sortable: true,
    className: "text-right tabular-nums",
    render: (row) => <Badge variant="outline">${row.costUsd.toFixed(4)}</Badge>,
  },
  { key: "uniqueUsers", label: "Users", sortable: true, className: "text-right tabular-nums", hideOnMobile: true },
  {
    key: "lastUsedAt",
    label: "Last Used",
    sortable: true,
    hideOnMobile: true,
    render: (row) => row.lastUsedAt ? <span className="text-xs text-muted-foreground">{formatRelativeTime(row.lastUsedAt)}</span> : "—",
  },
];

export function Models() {
  const { data, isLoading, refetch, isFetching } = useModelUsageAnalytics();
  useRealtimeInvalidate(["admin", "models-analytics"], "audit_events");
  useRealtimeInvalidate(["admin", "models-analytics"], "ai_chats");

  if (isLoading) {
    return (
      <div className="p-6">
        <PageHeader title="Models" description="AI model usage, latency, and cost tracking" />
        <LoadingState count={4} />
      </div>
    );
  }

  const models = data?.models ?? [];

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">AI Models</h1>
          <p className="mt-1 text-sm text-muted-foreground">Real-time AI model usage, token volume, latency, and estimated cost</p>
        </div>
        <Button variant="outline" size="sm" className="h-9 rounded-full px-4 text-xs" onClick={() => void refetch()} disabled={isFetching}>
          <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-border/80 bg-card p-4 shadow-xs"><div className="flex items-center gap-2 text-xs text-muted-foreground"><Activity className="h-3.5 w-3.5" />Total Requests</div><p className="mt-2 text-2xl font-semibold tabular-nums">{(data?.totalRequests ?? 0).toLocaleString()}</p></div>
        <div className="rounded-2xl border border-border/80 bg-card p-4 shadow-xs"><div className="flex items-center gap-2 text-xs text-muted-foreground"><Cpu className="h-3.5 w-3.5" />Active Models</div><p className="mt-2 text-2xl font-semibold tabular-nums">{models.length}</p></div>
        <div className="rounded-2xl border border-border/80 bg-card p-4 shadow-xs"><div className="flex items-center gap-2 text-xs text-muted-foreground"><Zap className="h-3.5 w-3.5" />Avg Latency</div><p className="mt-2 text-2xl font-semibold tabular-nums">{data?.avgLatencyMs ? `${data.avgLatencyMs}ms` : "—"}</p></div>
        <div className="rounded-2xl border border-border/80 bg-card p-4 shadow-xs"><div className="flex items-center gap-2 text-xs text-muted-foreground"><DollarSign className="h-3.5 w-3.5" />Est. Total Cost</div><p className="mt-2 text-2xl font-semibold tabular-nums">${(data?.totalCostUsd ?? 0).toFixed(4)}</p><p className="text-[11px] text-muted-foreground mt-0.5 tabular-nums">{(data?.totalTokens ?? 0).toLocaleString()} est. tokens</p></div>
      </div>

      {models.length > 0 ? (
        <>
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader><CardTitle className="text-sm font-medium">Requests by Model</CardTitle></CardHeader>
              <CardContent>
                <div className="h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={models.slice(0, 8)}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                      <XAxis dataKey="model" tick={{ fontSize: 10 }} stroke="hsl(var(--muted-foreground))" />
                      <YAxis tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" allowDecimals={false} />
                      <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px" }} />
                      <Bar dataKey="requests" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle className="text-sm font-medium">Daily AI Activity (14d)</CardTitle></CardHeader>
              <CardContent>
                <div className="h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={data?.dailyTrend ?? []}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                      <XAxis dataKey="date" tick={{ fontSize: 10 }} stroke="hsl(var(--muted-foreground))" />
                      <YAxis tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" allowDecimals={false} />
                      <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px" }} />
                      <Area type="monotone" dataKey="requests" stroke="hsl(var(--primary))" fill="hsl(var(--primary) / 0.12)" strokeWidth={2} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          </div>

          <DataTable columns={columns} data={models} searchPlaceholder="Search models or providers..." />
        </>
      ) : (
        <EmptyState icon={Cpu} title="No model data yet" description="Model usage and cost metrics will appear here once AI features are used." />
      )}
    </div>
  );
}
