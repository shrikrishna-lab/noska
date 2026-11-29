import { useState, useEffect, useCallback } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { RefreshCw, CheckCircle, AlertTriangle, XCircle, AlertCircle } from "lucide-react";
import { adminApi } from "@/lib/admin-api";

interface Service {
  id: string;
  name: string;
  status: "healthy" | "operational" | "degraded" | "offline" | "outage";
  latency: number;
}

function normalizeStatus(status: string): "healthy" | "degraded" | "offline" {
  const s = status.toLowerCase();
  if (s === "healthy" || s === "operational" || s === "ok") return "healthy";
  if (s === "degraded" || s === "warning") return "degraded";
  return "offline";
}

function ServiceCard({ service }: { service: Service }) {
  const norm = normalizeStatus(service.status);
  const statusIcon = {
    healthy: <CheckCircle className="h-5 w-5 text-green-500" />,
    degraded: <AlertTriangle className="h-5 w-5 text-amber-500" />,
    offline: <XCircle className="h-5 w-5 text-red-500" />,
  };

  const statusBadgeVariant: Record<"healthy" | "degraded" | "offline", "success" | "warning" | "destructive"> = {
    healthy: "success", degraded: "warning", offline: "destructive",
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between p-4 pb-2">
        <div className="flex items-center gap-2">
          {statusIcon[norm]}
          <CardTitle className="text-sm font-medium">{service.name}</CardTitle>
        </div>
        <Badge variant={statusBadgeVariant[norm]}>{service.status}</Badge>
      </CardHeader>
      <CardContent className="p-4 pt-2">
        <div className="flex justify-between text-xs text-muted-foreground">
          <span>{service.latency != null ? `Latency: ${service.latency}ms` : ""}</span>
        </div>
      </CardContent>
    </Card>
  );
}

function SkeletonCard() {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between p-4 pb-2">
        <div className="flex items-center gap-2">
          <Skeleton className="h-5 w-5 rounded-full" />
          <Skeleton className="h-4 w-32" />
        </div>
        <Skeleton className="h-5 w-16 rounded-full" />
      </CardHeader>
      <CardContent className="p-4 pt-2">
        <Skeleton className="h-3 w-24" />
      </CardContent>
    </Card>
  );
}

function deriveId(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

export function SystemHealth() {
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchHealth = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminApi.monitor.health();
      const mapped: Service[] = (data.services || []).map((s) => ({
        id: deriveId(s.name),
        name: s.name,
        status: s.status as Service["status"],
        latency: s.latency,
      }));
      setServices(mapped);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to fetch system health";
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchHealth(); }, [fetchHealth]);

  const healthyCount = services.filter((s) => normalizeStatus(s.status) === "healthy").length;
  const degradedCount = services.filter((s) => normalizeStatus(s.status) === "degraded").length;
  const offlineCount = services.filter((s) => normalizeStatus(s.status) === "offline").length;

  const healthPct = services.length > 0 ? Math.round((healthyCount / services.length) * 100) : 100;

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div className="rounded-3xl border border-border/80 bg-gradient-to-br from-emerald-50/85 via-card to-lime-50/70 dark:from-emerald-950/30 dark:via-card dark:to-lime-950/20 p-6 shadow-xs">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="text-xs font-medium text-muted-foreground">Production Status</span>
            <h1 className="mt-1 text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">SYSTEM HEALTH</h1>
            <p className="mt-1 text-sm text-muted-foreground">Monitor the live status of all production services</p>
          </div>
          <div className="flex items-center gap-3">
            <div className="rounded-2xl border border-border/70 bg-background/85 px-4 py-2 text-right">
              <p className="text-[11px] text-muted-foreground">Availability</p>
              <p className="text-xl font-semibold tabular-nums text-emerald-600">{healthPct}%</p>
            </div>
            <Button variant="outline" size="sm" className="h-9 rounded-full bg-background/90 px-4 text-xs" onClick={fetchHealth} disabled={loading}>
              <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
          </div>
        </div>

        {!loading && !error && services.length > 0 && (
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <div className="flex items-center justify-between rounded-2xl border border-border/70 bg-background/80 px-4 py-3">
              <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">Healthy</span>
              <span className="text-2xl font-semibold tabular-nums text-emerald-600">{healthyCount}</span>
            </div>
            <div className="flex items-center justify-between rounded-2xl border border-border/70 bg-background/80 px-4 py-3">
              <span className="text-xs font-medium text-amber-700 dark:text-amber-400">Degraded</span>
              <span className="text-2xl font-semibold tabular-nums text-amber-600">{degradedCount}</span>
            </div>
            <div className="flex items-center justify-between rounded-2xl border border-border/70 bg-background/80 px-4 py-3">
              <span className="text-xs font-medium text-rose-700 dark:text-rose-400">Offline</span>
              <span className="text-2xl font-semibold tabular-nums text-rose-600">{offlineCount}</span>
            </div>
          </div>
        )}
      </div>

      {loading && (
        <div className="grid gap-4 sm:grid-cols-2">
          {Array.from({ length: 8 }).map((_, i) => <SkeletonCard key={i} />)}
        </div>
      )}

      {error && (
        <Card className="border-red-200">
          <CardContent className="flex flex-col items-center justify-center gap-3 p-6">
            <AlertCircle className="h-8 w-8 text-red-500" />
            <p className="text-sm text-red-600">Failed to check system health</p>
            <p className="text-xs text-muted-foreground">{error}</p>
            <Button variant="outline" size="sm" onClick={fetchHealth}>
              <RefreshCw className="mr-1 h-3.5 w-3.5" />
              Retry
            </Button>
          </CardContent>
        </Card>
      )}

      {!loading && !error && services.length === 0 && (
        <Card>
          <CardContent className="flex flex-col items-center justify-center gap-2 p-6">
            <p className="text-sm text-muted-foreground">No services returned from health check.</p>
          </CardContent>
        </Card>
      )}

      {!loading && !error && services.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2">
          {services.map((s) => <ServiceCard key={s.id} service={s} />)}
        </div>
      )}
    </div>
  );
}
