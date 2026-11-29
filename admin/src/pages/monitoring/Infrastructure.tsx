import { motion } from "framer-motion";
import { Server, RefreshCw, Activity, AlertTriangle, Clock, ExternalLink, Radio, HardDrive } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { LoadingState } from "@/components/ui/LoadingState";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { BrandIcon } from "@/components/ui/BrandIcon";
import { useServiceStatuses } from "@/lib/monitoring/hooks";

const STATUS_COLOR: Record<string, string> = {
  operational: "bg-green-500",
  degraded: "bg-yellow-500",
  outage: "bg-red-500",
  unknown: "bg-gray-400",
};

const STATUS_TEXT: Record<string, string> = {
  operational: "Operational",
  degraded: "Degraded",
  outage: "Outage",
  unknown: "Unknown",
};

export function MonitoringInfrastructure() {
  const { data: services, isLoading, refetch, isRefetching } = useServiceStatuses();

  if (isLoading) {
    return (
      <div className="p-6">
        <PageHeader title="Infrastructure" description="Service health, latency, and uptime monitoring" />
        <LoadingState count={6} />
      </div>
    );
  }

  if (!services) return null;

  const operationalCount = services.filter((s) => s.status === "operational").length;
  const degradedCount = services.filter((s) => s.status === "degraded").length;
  const avgHealth = services.length > 0 ? Math.round(services.reduce((a, s) => a + (s.health ?? 0), 0) / services.length) : 100;
  const measured = services.filter((s) => s.latency > 0);
  const avgLatency = measured.length > 0 ? Math.round(measured.reduce((a, s) => a + s.latency, 0) / measured.length) : 0;

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      {/* Eco-System style sage telemetry hero */}
      <div className="rounded-3xl border border-border/80 bg-gradient-to-br from-emerald-50/85 via-card to-lime-50/70 dark:from-emerald-950/30 dark:via-card dark:to-lime-950/20 p-6 shadow-xs">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <span className="text-xs font-medium text-muted-foreground">Infrastructure Telemetry</span>
            <h1 className="mt-1 text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
              INTELLIGENT PLATFORM HEALTH
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Live service health, API latency, and uptime monitoring across core providers
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-2xl border border-border/70 bg-background/85 px-4 py-2.5">
              <p className="text-[11px] text-muted-foreground">Avg Latency</p>
              <p className="text-xl font-semibold tabular-nums text-foreground">{avgLatency > 0 ? `${avgLatency}ms` : "—"}</p>
            </div>
            <div className="rounded-2xl border border-border/70 bg-background/85 px-4 py-2.5">
              <p className="text-[11px] text-muted-foreground">System Health</p>
              <p className="text-xl font-semibold tabular-nums text-emerald-600">{avgHealth}%</p>
            </div>
            <Button variant="outline" size="sm" className="h-10 rounded-full bg-background/90 px-4 text-xs" onClick={() => refetch()} disabled={isRefetching}>
              <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isRefetching ? "animate-spin" : ""}`} />
              Refresh
            </Button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="flex items-center justify-between rounded-2xl border border-border/70 bg-background/80 px-4 py-3">
            <span className="text-xs font-medium text-muted-foreground">Operational</span>
            <span className="text-lg font-semibold tabular-nums text-emerald-600">{operationalCount} / {services.length}</span>
          </div>
          <div className="flex items-center justify-between rounded-2xl border border-border/70 bg-background/80 px-4 py-3">
            <span className="text-xs font-medium text-muted-foreground">Degraded</span>
            <span className="text-lg font-semibold tabular-nums text-amber-600">{degradedCount}</span>
          </div>
          <div className="flex items-center justify-between rounded-2xl border border-border/70 bg-background/80 px-4 py-3">
            <span className="text-xs font-medium text-muted-foreground">Monitored Endpoints</span>
            <span className="text-lg font-semibold tabular-nums text-foreground">{services.length}</span>
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        {services.map((svc, i) => (
          <motion.div
            key={svc.name}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.04 }}
          >
            <Card className="rounded-2xl border-border/80 shadow-xs">
              <CardHeader className="flex-row items-center justify-between pb-2">
                <div className="flex items-center gap-3">
                  <div className="relative flex h-9 w-9 items-center justify-center rounded-xl border bg-muted/30">
                    {["Clerk", "Supabase", "Resend", "Sentry", "PostHog", "Vercel"].includes(svc.name) ? (
                      <BrandIcon name={svc.name} className="h-5 w-5" />
                    ) : svc.name === "Realtime" ? (
                      <Radio className="h-5 w-5 text-muted-foreground" />
                    ) : (
                      <HardDrive className="h-5 w-5 text-muted-foreground" />
                    )}
                    <span className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-background ${STATUS_COLOR[svc.status]}`} />
                  </div>
                  <CardTitle className="text-sm font-semibold">{svc.name}</CardTitle>
                </div>
                <Badge variant={svc.status === "operational" || svc.status === "unknown" ? "secondary" : "destructive"} className="rounded-full text-[10px]">
                  {STATUS_TEXT[svc.status]}
                </Badge>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid grid-cols-2 gap-2.5 text-sm">
                  <div className="rounded-xl bg-muted/45 px-3 py-2">
                    <p className="text-[11px] text-muted-foreground">Latency</p>
                    <p className="text-sm font-semibold tabular-nums">{svc.latency > 0 ? `${svc.latency}ms` : "—"}</p>
                  </div>
                  <div className="rounded-xl bg-muted/45 px-3 py-2">
                    <p className="text-[11px] text-muted-foreground">Health</p>
                    <p className="text-sm font-semibold tabular-nums">{svc.status === "unknown" ? "—" : `${svc.health}%`}</p>
                  </div>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className={`h-full rounded-full ${svc.status === "operational" ? "bg-lime-500" : svc.status === "degraded" ? "bg-amber-500" : "bg-rose-500"}`}
                    style={{ width: `${svc.status === "unknown" ? 50 : svc.health}%` }}
                  />
                </div>
                {svc.version && (
                  <p className="text-xs text-muted-foreground">Version: {svc.version}</p>
                )}
                {svc.lastIncident && (
                  <div className="flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400">
                    <AlertTriangle className="h-3 w-3" />
                    Last incident: {svc.lastIncident}
                  </div>
                )}
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </div>

      <Card className="rounded-3xl border-border/80 shadow-xs">
        <CardHeader>
          <CardTitle className="text-sm font-semibold">External Status Pages</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2.5">
            {[
              { label: "Vercel Status", href: "https://www.vercel-status.com" },
              { label: "Supabase Status", href: "https://status.supabase.com" },
              { label: "Clerk Status", href: "https://www.clerkstatus.com" },
              { label: "Resend Status", href: "https://resend.com/status" },
            ].map((link) => (
              <a key={link.label} href={link.href} target="_blank" rel="noopener noreferrer">
                <Button variant="outline" size="sm" className="h-8 rounded-full text-xs">
                  {link.label} <ExternalLink className="ml-1.5 h-3 w-3" />
                </Button>
              </a>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
