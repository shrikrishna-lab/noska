import { motion } from "framer-motion";
import { Shield, Users, Building2, FileText, Bot, AlertTriangle, Mail, Eye, HardDrive, Database, Radio, Globe, Activity, ExternalLink } from "lucide-react";
import { KpiCard } from "@/components/ui/KpiCard";
import { PageHeader } from "@/components/ui/PageHeader";
import { LoadingState } from "@/components/ui/LoadingState";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { BrandIcon } from "@/components/ui/BrandIcon";
import { IntegrationErrorNotice } from "@/components/ui/IntegrationErrorNotice";
import { useOverviewMetrics } from "@/lib/monitoring/hooks";
import { formatNumber } from "@/lib/utils";

const container = { hidden: { opacity: 0 }, show: { opacity: 1, transition: { staggerChildren: 0.04 } } };
const itemAnim = { hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } };

const STATUS_COLOR: Record<string, string> = {
  healthy: "bg-green-500",
  degraded: "bg-yellow-500",
  critical: "bg-red-500",
  operational: "bg-green-500",
  outage: "bg-red-500",
  unknown: "bg-gray-400",
  connected: "bg-green-500",
  disconnected: "bg-red-500",
  error: "bg-red-500",
};

const STATUS_TEXT: Record<string, string> = {
  healthy: "Healthy",
  degraded: "Degraded",
  critical: "Critical",
  operational: "Operational",
  outage: "Outage",
  unknown: "Unknown",
  connected: "Connected",
  disconnected: "Disconnected",
  error: "Error",
};

export function MonitoringOverview() {
  const { data: metrics, isLoading, refetch, isRefetching } = useOverviewMetrics();

  if (isLoading) {
    return (
      <div className="p-6">
        <PageHeader title="Overview" description="Operations center — system health and key metrics" />
        <LoadingState count={12} />
      </div>
    );
  }

  if (!metrics) return null;

  const kpis = [
    { title: "Users Online", value: formatNumber(metrics.usersOnline), icon: Users },
    { title: "Today's Users", value: formatNumber(metrics.todayUsers), icon: Users },
    { title: "Workspaces", value: formatNumber(metrics.workspaces), icon: Building2 },
    { title: "Pages", value: formatNumber(metrics.pages), icon: FileText },
    { title: "AI Requests", value: formatNumber(metrics.aiRequests), icon: Bot },
    { title: "Errors Today", value: formatNumber(metrics.errorsToday), icon: AlertTriangle },
    { title: "Emails Delivered", value: formatNumber(metrics.emailsDelivered), icon: Mail },
    { title: "Pageviews (24h)", value: formatNumber(metrics.pageviews24h), icon: Eye },
    { title: "Storage Used", value: metrics.storageUsed, icon: HardDrive },
  ];

  const BRANDS = new Set(["Supabase", "Clerk", "Resend", "Sentry", "PostHog"]);
  const services: Array<{ label: string; status: string; icon: typeof Activity }> = [
    { label: "Supabase", status: metrics.supabaseStatus, icon: Database },
    { label: "Clerk", status: metrics.clerkStatus, icon: Shield },
    { label: "Resend", status: metrics.resendStatus, icon: Mail },
    { label: "Sentry", status: metrics.sentryStatus, icon: AlertTriangle },
    { label: "PostHog", status: metrics.posthogStatus, icon: Activity },
    { label: "Realtime", status: metrics.realtimeStatus, icon: Radio },
    { label: "Database", status: metrics.databaseStatus, icon: Database },
    { label: "System", status: metrics.systemStatus, icon: Globe },
  ];

  const healthyServices = services.filter((s) => s.status === "healthy" || s.status === "operational" || s.status === "connected").length;
  const totalErrors = metrics.errorsCritical + metrics.errorsHigh + metrics.errorsMedium + metrics.errorsLow;

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">Operations Center</h1>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-card px-2.5 py-0.5 text-xs font-medium text-foreground">
              <span className={`h-2 w-2 rounded-full ${STATUS_COLOR[metrics.systemStatus]}`} />
              {STATUS_TEXT[metrics.systemStatus]}
            </span>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            v{metrics.currentVersion} ({metrics.environment}) — auto-refreshing every 30s
          </p>
        </div>
        <Button variant="outline" size="sm" className="h-9 rounded-full px-4 text-xs" onClick={() => refetch()} disabled={isRefetching}>
          <Activity className={`mr-1.5 h-3.5 w-3.5 ${isRefetching ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      {metrics.posthogError && (
        <IntegrationErrorNotice
          service="PostHog"
          error={new Error(metrics.posthogError)}
          notConfiguredHint="Set POSTHOG_PERSONAL_TOKEN (with the query:read scope) and POSTHOG_PROJECT_ID on the monitoring-posthog edge function."
          onRetry={() => refetch()}
          isRetrying={isRefetching}
        />
      )}

      {/* 4 Barcode-tick top KPI cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          { label: "Users Online", value: formatNumber(metrics.usersOnline), ticks: 11, color: "bg-indigo-500" },
          { label: "AI Requests", value: formatNumber(metrics.aiRequests), ticks: 9, color: "bg-sky-500" },
          { label: "Healthy Services", value: `${healthyServices}/${services.length}`, ticks: Math.round((healthyServices / services.length) * 14), color: "bg-emerald-500" },
          { label: "Errors Today", value: formatNumber(metrics.errorsToday), ticks: totalErrors > 0 ? Math.min(14, Math.max(2, totalErrors)) : 1, color: totalErrors > 0 ? "bg-rose-500" : "bg-emerald-500" },
        ].map((k) => (
          <div key={k.label} className="rounded-2xl border border-border/80 bg-card p-4 shadow-xs">
            <p className="text-xs font-medium text-muted-foreground">{k.label}</p>
            <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums text-foreground">{k.value}</p>
            <div className="mt-3 flex items-center gap-1" aria-hidden="true">
              {Array.from({ length: 14 }).map((_, idx) => (
                <span key={idx} className={`h-3 flex-1 rounded-full ${idx < k.ticks ? k.color : "bg-muted"}`} />
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Left 8 cols */}
        <div className="space-y-5 xl:col-span-8">
          <Card className="rounded-3xl border-border/80 shadow-xs">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base font-semibold">Platform Throughput</CardTitle>
                <Badge variant="outline" className="rounded-full text-[11px] font-normal">Live telemetry</Badge>
              </div>
            </CardHeader>
            <CardContent>
              <motion.div variants={container} initial="hidden" animate="show" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {kpis.map((kpi) => (
                  <motion.div key={kpi.title} variants={itemAnim}>
                    <KpiCard {...kpi} />
                  </motion.div>
                ))}
              </motion.div>
            </CardContent>
          </Card>

          <Card className="rounded-3xl border-border/80 shadow-xs">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold">Active Errors by Severity</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { label: "Critical", value: metrics.errorsCritical, color: "text-red-500" },
                  { label: "High", value: metrics.errorsHigh, color: "text-orange-500" },
                  { label: "Medium", value: metrics.errorsMedium, color: "text-yellow-500" },
                  { label: "Low", value: metrics.errorsLow, color: "text-blue-500" },
                ].map((err) => (
                  <div key={err.label} className="rounded-2xl border border-border/70 bg-muted/35 p-3.5 text-center">
                    <p className={`text-2xl font-semibold tabular-nums ${err.color}`}>{err.value}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{err.label}</p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right 4 cols */}
        <div className="space-y-5 xl:col-span-4">
          <Card className="rounded-3xl border-border/80 shadow-xs">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold">External Services</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {services.map((svc) => (
                <div key={svc.label} className="flex items-center gap-3 rounded-2xl border border-border/60 bg-background/60 px-3.5 py-2.5">
                  {BRANDS.has(svc.label) ? (
                    <BrandIcon name={svc.label} className="h-4 w-4 shrink-0" />
                  ) : (
                    <svc.icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                  )}
                  <span className="flex-1 text-xs font-medium text-foreground">{svc.label}</span>
                  <div className="flex items-center gap-1.5">
                    <span className={`h-2 w-2 rounded-full ${STATUS_COLOR[svc.status]}`} />
                    <span className="text-[11px] text-muted-foreground">{STATUS_TEXT[svc.status]}</span>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="rounded-3xl border-border/80 shadow-xs">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold">Quick Actions</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-2">
                {[
                  { label: "Sentry", href: "https://sentry.io" },
                  { label: "PostHog", href: "https://app.posthog.com" },
                  { label: "Vercel", href: "https://vercel.com" },
                  { label: "Clerk", href: "https://dashboard.clerk.com" },
                  { label: "Supabase", href: "https://supabase.com/dashboard" },
                  { label: "Resend", href: "https://resend.com" },
                ].map((action) => (
                  <a key={action.label} href={action.href} target="_blank" rel="noopener noreferrer">
                    <Button variant="outline" size="sm" className="h-8 rounded-full text-xs">
                      {action.label}
                      <ExternalLink className="ml-1.5 h-3 w-3" />
                    </Button>
                  </a>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
