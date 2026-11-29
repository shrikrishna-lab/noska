import { motion } from "framer-motion";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { LayoutGrid, RefreshCw, Search, Sparkles } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { LoadingState } from "@/components/ui/LoadingState";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  useWidgetOverview,
  useUpdateWidget,
  type WidgetCatalogRow,
  type WidgetPerWidget7d,
} from "@/lib/widgets";
import { formatRelativeTime } from "@/lib/utils";
import toast from "react-hot-toast";

const STATUS_BADGE: Record<string, "default" | "secondary" | "success" | "warning" | "destructive"> = {
  enabled: "success",
  beta: "warning",
  disabled: "destructive",
};

const CATEGORY_PREVIEW: Record<string, { gradient: string; glyph: string }> = {
  productivity: { gradient: "from-violet-500 to-indigo-500", glyph: "✓" },
  ai: { gradient: "from-fuchsia-500 to-purple-600", glyph: "✦" },
  workspace: { gradient: "from-sky-500 to-blue-600", glyph: "▦" },
  project: { gradient: "from-emerald-500 to-teal-600", glyph: "◉" },
  notifications: { gradient: "from-amber-500 to-orange-600", glyph: "!" },
  integrations: { gradient: "from-cyan-500 to-sky-600", glyph: "⇄" },
  system: { gradient: "from-zinc-500 to-slate-600", glyph: "⚙" },
  gamified: { gradient: "from-orange-500 via-rose-500 to-violet-500", glyph: "🔥" },
};

function WidgetPreviewTile({ category }: { category: string }) {
  const meta = CATEGORY_PREVIEW[category] ?? { gradient: "from-zinc-500 to-slate-600", glyph: "▦" };
  return (
    <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-xl">
      <div className={`absolute inset-0 bg-gradient-to-br ${meta.gradient}`} />
      <motion.div
        className="absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent"
        animate={{ x: ["-120%", "140%"] }}
        transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut", repeatDelay: 1.4 }}
      />
      <div className="absolute inset-0 grid place-items-center text-base font-bold text-white drop-shadow">
        {meta.glyph}
      </div>
    </div>
  );
}

const CATEGORY_LABELS: Record<string, string> = {
  productivity: "Productivity",
  ai: "AI",
  workspace: "Workspace",
  project: "Projects",
  notifications: "Notifications",
  integrations: "Integrations",
  system: "System",
  gamified: "Gamified",
};

function Kpi({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <p className="mt-1 text-2xl font-bold tabular-nums">{value}</p>
        {hint && <p className="mt-0.5 text-[11px] text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  );
}

function InlineWidgetControls({ row }: { row: WidgetCatalogRow }) {
  const updateWidget = useUpdateWidget(row.id);

  const handleStatusChange = async (status: string) => {
    try {
      await updateWidget.mutateAsync({ status });
      toast.success(`${row.name} set to ${status}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update widget status");
    }
  };

  const handleRolloutChange = async (rollout: string) => {
    const rollout_percent = Number(rollout);
    try {
      await updateWidget.mutateAsync({ rollout_percent });
      toast.success(`${row.name} rollout set to ${rollout_percent}%`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update rollout");
    }
  };

  return (
    <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
      <Select value={row.status} onValueChange={(v) => void handleStatusChange(v)} disabled={updateWidget.isPending}>
        <SelectTrigger className="h-7 w-[108px] text-xs">
          <Badge variant={STATUS_BADGE[row.status] ?? "default"}>{row.status}</Badge>
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="enabled">enabled</SelectItem>
          <SelectItem value="beta">beta</SelectItem>
          <SelectItem value="disabled">disabled</SelectItem>
        </SelectContent>
      </Select>
      <Select value={String(row.rollout_percent)} onValueChange={(v) => void handleRolloutChange(v)} disabled={updateWidget.isPending}>
        <SelectTrigger className="h-7 w-[78px] text-xs tabular-nums">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {[0, 10, 25, 50, 75, 100].map((pct) => (
            <SelectItem key={pct} value={String(pct)}>{pct}%</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function Widgets() {
  const navigate = useNavigate();
  const { data, isLoading, error, refetch, isFetching } = useWidgetOverview();
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [platformFilter, setPlatformFilter] = useState("all");

  const perWidget = useMemo(
    () => new Map<string, WidgetPerWidget7d>((data?.per_widget_7d ?? []).map((w: WidgetPerWidget7d) => [w.widget_id, w])),
    [data],
  );

  const filtered = useMemo(() => {
    const rows = data?.catalog ?? [];
    const q = query.trim().toLowerCase();
    return rows.filter((row: WidgetCatalogRow) => {
      if (statusFilter !== "all" && row.status !== statusFilter) return false;
      if (categoryFilter !== "all" && row.category !== categoryFilter) return false;
      if (platformFilter !== "all" && !(row.platforms ?? []).includes(platformFilter)) return false;
      if (q && !`${row.name} ${row.description ?? ""}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [data, query, statusFilter, categoryFilter, platformFilter]);

  const topWidgets = useMemo(
    () => [...(data?.per_widget_7d ?? [])].sort((a: WidgetPerWidget7d, b: WidgetPerWidget7d) => b.renders - a.renders).slice(0, 5),
    [data],
  );

  const categoryBreakdown = useMemo(() => {
    const counts = new Map<string, number>();
    for (const row of data?.catalog ?? []) {
      counts.set(row.category, (counts.get(row.category) ?? 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [data]);

  if (isLoading) return <LoadingState />;
  if (error || !data) {
    return (
      <div className="p-6 space-y-6">
        <PageHeader title="Widgets" description="Widget platform management" />
        <EmptyState
          icon={LayoutGrid}
          title="Widget platform unavailable"
          description={error instanceof Error ? error.message : "Could not load the widget catalog."}
        />
      </div>
    );
  }

  const events = data.events_7d;
  const errorRate = events.renders > 0 ? ((events.errors / events.renders) * 100).toFixed(2) : "0.00";

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Widgets</h1>
          <p className="mt-1 text-sm text-muted-foreground">Availability, inline rollout controls, health, and telemetry for Noska widgets</p>
        </div>
        <Button variant="outline" size="sm" className="h-9 rounded-full px-4 text-xs" onClick={() => void refetch()} disabled={isFetching}>
          <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Total widgets" value={data.totals.total} hint={`${data.totals.enabled} enabled · ${data.totals.beta} beta · ${data.totals.disabled} disabled`} />
        <Kpi label="Renders (7d)" value={events.renders.toLocaleString()} hint={`${events.unique_users.toLocaleString()} unique users`} />
        <Kpi label="Error rate (7d)" value={`${errorRate}%`} hint={`${events.errors.toLocaleString()} errors`} />
        <Kpi label="Avg load (7d)" value={events.avg_load_ms != null ? `${events.avg_load_ms}ms` : "—"} hint={events.p95_load_ms != null ? `p95 ${events.p95_load_ms}ms` : undefined} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <Card className="rounded-3xl border-border/80 shadow-xs">
          <CardContent className="p-0">
            <div className="flex flex-wrap items-center gap-2 border-b p-4">
              <div className="relative min-w-[180px] flex-1">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search widgets…" className="pl-8" />
              </div>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-[130px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="enabled">Enabled</SelectItem>
                  <SelectItem value="beta">Beta</SelectItem>
                  <SelectItem value="disabled">Disabled</SelectItem>
                </SelectContent>
              </Select>
              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger className="w-[150px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All categories</SelectItem>
                  {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
                    <SelectItem key={value} value={value}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={platformFilter} onValueChange={setPlatformFilter}>
                <SelectTrigger className="w-[130px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All platforms</SelectItem>
                  <SelectItem value="web">Web</SelectItem>
                  <SelectItem value="desktop">Desktop</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {filtered.length === 0 ? (
              <div className="p-8">
                <EmptyState icon={LayoutGrid} title="No widgets match" description="Adjust the search or filters." />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs text-muted-foreground">
                      <th className="px-4 py-2.5 font-medium">Widget</th>
                      <th className="px-4 py-2.5 font-medium">Category</th>
                      <th className="px-4 py-2.5 font-medium">Status & Rollout</th>
                      <th className="px-4 py-2.5 font-medium">Renders 7d</th>
                      <th className="px-4 py-2.5 font-medium">Errors 7d</th>
                      <th className="px-4 py-2.5 font-medium">Users 7d</th>
                      <th className="px-4 py-2.5 font-medium">Updated</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((row: WidgetCatalogRow) => {
                      const stats = perWidget.get(row.id);
                      return (
                        <tr
                          key={row.id}
                          onClick={() => navigate(`/widgets/${row.id}`)}
                          className="cursor-pointer border-b transition-colors last:border-0 hover:bg-muted/50"
                        >
                          <td className="px-4 py-2.5">
                            <div className="flex items-center gap-3">
                              <WidgetPreviewTile category={row.category} />
                              <div className="min-w-0">
                                <p className="font-medium">{row.name}</p>
                                <p className="max-w-[260px] truncate text-xs text-muted-foreground">{row.description}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-2.5 text-muted-foreground">{CATEGORY_LABELS[row.category] ?? row.category}</td>
                          <td className="px-4 py-2.5"><InlineWidgetControls row={row} /></td>
                          <td className="px-4 py-2.5 tabular-nums">{(stats?.renders ?? 0).toLocaleString()}</td>
                          <td className="px-4 py-2.5 tabular-nums">
                            <span className={(stats?.errors ?? 0) > 0 ? "font-medium text-destructive" : "text-muted-foreground"}>
                              {(stats?.errors ?? 0).toLocaleString()}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-muted-foreground tabular-nums">{(stats?.users ?? 0).toLocaleString()}</td>
                          <td className="px-4 py-2.5 text-xs text-muted-foreground">{formatRelativeTime(row.updated_at)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardContent className="p-4">
              <div className="mb-3 flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-muted-foreground" />
                <h3 className="text-sm font-semibold">Most used (7d)</h3>
              </div>
              {topWidgets.length === 0 ? (
                <p className="py-4 text-center text-xs text-muted-foreground">No telemetry yet — widgets report as clients render them.</p>
              ) : (
                <ol className="space-y-2">
                  {topWidgets.map((w, i) => {
                    const row = data.catalog.find((c) => c.id === w.widget_id);
                    return (
                      <li key={w.widget_id}>
                        <button
                          onClick={() => navigate(`/widgets/${w.widget_id}`)}
                          className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm transition-colors hover:bg-muted/50"
                        >
                          <span className="w-4 text-xs font-bold text-muted-foreground">{i + 1}</span>
                          <span className="min-w-0 flex-1 truncate font-medium">{row?.name ?? w.widget_id}</span>
                          <span className="text-xs text-muted-foreground tabular-nums">{w.renders.toLocaleString()}</span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <h3 className="mb-2 text-sm font-semibold">Categories</h3>
              <dl className="space-y-1.5 text-sm">
                {categoryBreakdown.map(([cat, count]) => (
                  <div key={cat} className="flex justify-between">
                    <dt className="text-muted-foreground">{CATEGORY_LABELS[cat] ?? cat}</dt>
                    <dd className="font-medium tabular-nums">{count}</dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <h3 className="mb-2 text-sm font-semibold">Platform totals</h3>
              <dl className="space-y-1.5 text-sm">
                <div className="flex justify-between"><dt className="text-muted-foreground">Interactions (7d)</dt><dd className="font-medium tabular-nums">{events.interactions.toLocaleString()}</dd></div>
                <div className="flex justify-between"><dt className="text-muted-foreground">Enabled by default</dt><dd className="font-medium tabular-nums">{data.catalog.filter((c) => c.default_enabled).length}</dd></div>
                <div className="flex justify-between"><dt className="text-muted-foreground">Partial rollouts</dt><dd className="font-medium tabular-nums">{data.catalog.filter((c) => c.status !== "disabled" && c.rollout_percent < 100).length}</dd></div>
              </dl>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
