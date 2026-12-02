import { useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { RefreshCw, ArrowLeftRight, MonitorSmartphone, Radio, ListOrdered, GitMerge, HardDrive, AlertTriangle, RotateCw, ShieldAlert } from "lucide-react";
import toast from "react-hot-toast";
import { fetchSyncOverview } from "@/lib/platform-queries";
import { adminApi } from "@/lib/admin-api";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DisasterRecoveryPanel } from "./DisasterRecoveryPanel";

const TABS = [
  { id: "overview", path: "/sync/overview", label: "Sync Overview", icon: ArrowLeftRight },
  { id: "clients", path: "/sync/clients", label: "Web & Desktop Sync", icon: MonitorSmartphone },
  { id: "realtime", path: "/sync/realtime", label: "Realtime Connections", icon: Radio },
  { id: "queue", path: "/sync/queue", label: "Sync Queue", icon: ListOrdered },
  { id: "conflicts", path: "/sync/conflicts", label: "Conflict Resolution", icon: GitMerge },
  { id: "cache", path: "/sync/cache", label: "Cache Inspector", icon: HardDrive },
  { id: "failed", path: "/sync/failed", label: "Failed Sync Events", icon: AlertTriangle },
  { id: "disaster-recovery", path: "/sync/disaster-recovery", label: "Disaster Recovery", icon: ShieldAlert },
] as const;

export default function SyncCenter() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const activeTab = TABS.find((t) => pathname.endsWith(`/${t.id}`) || pathname === t.path)?.id ?? "overview";

  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["platform", "sync_overview"],
    queryFn: fetchSyncOverview,
  });

  const stats = (data?.stats ?? {}) as Record<string, number>;
  const mutations = (data?.mutations ?? []) as Array<Record<string, unknown>>;
  const failed = (data?.failedMutations ?? []) as Array<Record<string, unknown>>;
  const outbox = (data?.outbox ?? []) as Array<Record<string, unknown>>;
  const recentPages = (data?.recentPages ?? []) as Array<Record<string, unknown>>;
  const tombstones = (data?.tombstones ?? []) as Array<Record<string, unknown>>;
  const pairings = (data?.pairingSessions ?? []) as Array<Record<string, unknown>>;

  const retryMutation = async (id: string) => {
    try {
      await adminApi.platform.syncRetryMutation(id);
      toast.success("Mutation re-queued for sync");
      refetch();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to retry mutation");
    }
  };

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div className="rounded-3xl border border-border/80 bg-gradient-to-br from-amber-50/80 via-card to-stone-50 dark:from-amber-950/25 dark:via-card dark:to-card p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">Synchronization</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Monitor web &amp; desktop sync, realtime outbox, mutation queue, conflict resolution, and tombstones
            </p>
          </div>
          <Button variant="outline" size="sm" className="h-9 rounded-full bg-background/90 px-4 text-xs" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {TABS.map((t) => (
            <Button
              key={t.id}
              variant={activeTab === t.id ? "default" : "outline"}
              size="sm"
              className="h-8 rounded-full text-xs"
              onClick={() => navigate(t.path)}
            >
              <t.icon className="mr-1.5 h-3.5 w-3.5" />
              {t.label}
            </Button>
          ))}
        </div>
      </div>

      {isLoading && <p className="text-sm text-muted-foreground">Loading sync telemetry...</p>}

      {!isLoading && activeTab === "overview" && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Card><CardContent className="pt-5"><p className="text-xs text-muted-foreground">Total Sync Mutations</p><p className="mt-1 text-2xl font-bold">{stats.totalMutations ?? mutations.length}</p></CardContent></Card>
          <Card><CardContent className="pt-5"><p className="text-xs text-muted-foreground">Pending Queue</p><p className="mt-1 text-2xl font-bold">{stats.pendingMutations ?? 0}</p></CardContent></Card>
          <Card><CardContent className="pt-5"><p className="text-xs text-muted-foreground">Failed Mutations</p><p className="mt-1 text-2xl font-bold text-destructive">{stats.failedMutations ?? failed.length}</p></CardContent></Card>
          <Card><CardContent className="pt-5"><p className="text-xs text-muted-foreground">Realtime Outbox Events</p><p className="mt-1 text-2xl font-bold">{stats.outboxEvents ?? outbox.length}</p></CardContent></Card>
          <Card><CardContent className="pt-5"><p className="text-xs text-muted-foreground">Versioned Pages Tracked</p><p className="mt-1 text-2xl font-bold">{stats.versionedPages ?? recentPages.length}</p></CardContent></Card>
          <Card><CardContent className="pt-5"><p className="text-xs text-muted-foreground">Desktop Pairing Sessions</p><p className="mt-1 text-2xl font-bold">{stats.pairingSessions ?? pairings.length}</p></CardContent></Card>
        </div>
      )}

      {!isLoading && activeTab === "clients" && (
        <Card>
          <CardHeader><CardTitle className="text-sm">Desktop & Web Pairing Sessions ({pairings.length})</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            {pairings.length === 0 && <p className="text-muted-foreground">No desktop pairing sessions recorded.</p>}
            {pairings.map((p, i) => (
              <div key={String(p.id ?? i)} className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <p className="font-mono font-semibold">{String(p.code ?? p.id ?? "session")}</p>
                  <p className="text-muted-foreground">User: {String(p.user_id ?? "pending")} · Created: {p.created_at ? new Date(String(p.created_at)).toLocaleString() : "—"}</p>
                </div>
                <Badge variant={p.used_at ? "default" : "outline"}>{p.used_at ? "Paired" : "Waiting"}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {!isLoading && activeTab === "realtime" && (
        <Card>
          <CardHeader><CardTitle className="text-sm">Realtime Outbox Stream ({outbox.length})</CardTitle></CardHeader>
          <CardContent className="max-h-[520px] space-y-2 overflow-y-auto text-xs">
            {outbox.length === 0 && <p className="text-muted-foreground">No realtime outbox events.</p>}
            {outbox.map((ev, i) => (
              <div key={String(ev.id ?? i)} className="rounded-lg border p-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-semibold">{String(ev.event_type ?? ev.topic ?? "realtime_event")}</span>
                  <span className="text-muted-foreground">{ev.created_at ? new Date(String(ev.created_at)).toLocaleString() : ""}</span>
                </div>
                <p className="mt-1 text-muted-foreground">{JSON.stringify(ev.payload ?? {}).slice(0, 180)}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {!isLoading && activeTab === "queue" && (
        <Card>
          <CardHeader><CardTitle className="text-sm">Sync Mutation Queue ({mutations.length})</CardTitle></CardHeader>
          <CardContent className="max-h-[520px] space-y-2 overflow-y-auto text-xs">
            {mutations.length === 0 && <p className="text-muted-foreground">Sync mutation queue is empty.</p>}
            {mutations.map((m, i) => (
              <div key={String(m.id ?? i)} className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <p className="font-mono font-semibold">{String(m.entity_type ?? "page")} · {String(m.op ?? "upsert")} ({String(m.entity_id ?? "—")})</p>
                  <p className="text-muted-foreground">Status: {String(m.status ?? "applied")} · {m.created_at ? new Date(String(m.created_at)).toLocaleString() : ""}</p>
                </div>
                <Badge variant={String(m.status) === "failed" ? "destructive" : "outline"}>{String(m.status ?? "applied")}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {!isLoading && activeTab === "conflicts" && (
        <Card>
          <CardHeader><CardTitle className="text-sm">Versioned Pages & Tombstone Conflicts ({tombstones.length})</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            {recentPages.slice(0, 25).map((p) => (
              <div key={String(p.id)} className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <p className="font-semibold">{String(p.title ?? "Untitled")}</p>
                  <p className="font-mono text-muted-foreground">v{String(p.version ?? 1)} · op: {String(p.last_op_id ?? "none")}</p>
                </div>
                <Badge variant={p.deleted_at ? "destructive" : "outline"}>{p.deleted_at ? "Tombstoned" : "In Sync"}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {!isLoading && activeTab === "cache" && (
        <Card>
          <CardHeader><CardTitle className="text-sm">Delta Sync Version Inspector ({recentPages.length})</CardTitle></CardHeader>
          <CardContent className="max-h-[520px] space-y-2 overflow-y-auto text-xs">
            {recentPages.map((p) => (
              <div key={String(p.id)} className="flex items-center justify-between rounded-lg border p-3">
                <span className="truncate font-medium">{String(p.title ?? "Untitled")}</span>
                <span className="font-mono text-muted-foreground">v{String(p.version ?? 1)} · {p.updated_at ? new Date(String(p.updated_at)).toLocaleString() : ""}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {!isLoading && activeTab === "failed" && (
        <Card>
          <CardHeader><CardTitle className="text-sm">Failed Sync Events ({failed.length})</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            {failed.length === 0 && <p className="text-muted-foreground">No failed sync events.</p>}
            {failed.map((m, i) => (
              <div key={String(m.id ?? i)} className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <p className="font-mono font-semibold text-destructive">{String(m.entity_type ?? "page")} · {String(m.error ?? "Sync error")}</p>
                  <p className="text-muted-foreground">ID: {String(m.id)}</p>
                </div>
                <Button size="sm" variant="outline" onClick={() => retryMutation(String(m.id))}>
                  <RotateCw className="mr-1 h-3 w-3" /> Retry
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {activeTab === "disaster-recovery" && <DisasterRecoveryPanel />}
    </div>
  );
}
