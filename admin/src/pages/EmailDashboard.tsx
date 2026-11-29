import { useMemo } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useEmailCampaigns, useEmailHistoryStats, useEmailHistory } from "@/lib/queries";
import { useRealtimeInvalidate } from "@/lib/queries";
import { BarChart3, Send, Mail, MousePointerClick, AlertTriangle, TrendingUp, Clock, FileText } from "lucide-react";

function StatCard({ icon: Icon, label, value, sub, color }: { icon: React.ComponentType<{ className?: string }>; label: string; value: string | number; sub?: string; color: string }) {
  return (
    <Card>
      <CardContent className="p-4 flex items-center gap-3">
        <div className={`rounded-lg p-2 ${color}`}>
          <Icon className="h-5 w-5 text-white" />
        </div>
        <div>
          <p className="text-2xl font-bold">{value}</p>
          <p className="text-xs text-muted-foreground">{label}</p>
          {sub && <p className="text-[10px] text-muted-foreground">{sub}</p>}
        </div>
      </CardContent>
    </Card>
  );
}

export function EmailDashboard() {
  const { data: stats, isLoading: statsLoading } = useEmailHistoryStats();
  const { data: campaigns } = useEmailCampaigns();
  const { data: history } = useEmailHistory(100);
  useRealtimeInvalidate(["admin", "email-history-stats"], "email_history");
  useRealtimeInvalidate(["admin", "campaigns"], "email_campaigns");

  const activeCampaigns = useMemo(() =>
    campaigns?.filter((c) => c.status === "sending" || c.status === "scheduled") ?? [],
    [campaigns]
  );

  const scheduledCount = useMemo(() =>
    campaigns?.filter((c) => c.status === "scheduled").length ?? 0,
    [campaigns]
  );

  const draftTemplates = 0;

  const recentActivity = useMemo(() =>
    (history ?? []).slice(0, 10),
    [history]
  );

  const deliveryData = useMemo(() => {
    if (!history) return { labels: [], series: [] };
    const byDate: Record<string, { sent: number; delivered: number; opened: number }> = {};
    for (const e of history) {
      const d = new Date(e.created_at).toLocaleDateString();
      if (!byDate[d]) byDate[d] = { sent: 0, delivered: 0, opened: 0 };
      byDate[d].sent++;
      if (e.status === "delivered" || e.status === "sent" || e.status === "opened" || e.status === "clicked") byDate[d].delivered++;
      if (e.status === "opened" || e.status === "clicked") byDate[d].opened++;
    }
    const entries = Object.entries(byDate).slice(-14);
    return {
      labels: entries.map(([d]) => d),
      series: entries.map(([, v]) => v.sent),
    };
  }, [history]);

  if (statsLoading) {
    return (
      <div className="p-6 space-y-6">
        <PageHeader title="Email Dashboard" description="Overview of your email performance" />
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <Card key={i}><CardContent className="p-4 h-20 animate-pulse bg-muted/30" /></Card>
          ))}
        </div>
      </div>
    );
  }

  const maxVol = Math.max(...(deliveryData.series.length ? deliveryData.series : [1]), 1);

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Email Dashboard</h1>
        <p className="mt-1 text-sm text-muted-foreground">Campaigns, deliverability, and 14-day send volume</p>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Left 8 cols */}
        <div className="space-y-5 xl:col-span-8">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {[
              { title: "Active Campaigns", value: activeCampaigns.length, sub: `${scheduledCount} scheduled`, icon: Clock, tone: "bg-amber-500/12 text-amber-600" },
              { title: "Draft Templates", value: draftTemplates, sub: "Ready to edit", icon: FileText, tone: "bg-lime-500/15 text-lime-700" },
              { title: "Total Campaigns", value: campaigns?.length ?? 0, sub: "All time", icon: BarChart3, tone: "bg-indigo-500/12 text-indigo-600" },
            ].map((c) => {
              const Icon = c.icon;
              return (
                <div key={c.title} className="rounded-2xl border border-border/80 bg-card p-4 shadow-xs">
                  <div className="flex items-center gap-3">
                    <span className={`flex h-10 w-10 items-center justify-center rounded-full ${c.tone}`}>
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-foreground">{c.title}</p>
                      <p className="text-xs text-muted-foreground">{c.sub}</p>
                    </div>
                  </div>
                  <p className="mt-4 text-3xl font-semibold tracking-tight tabular-nums text-foreground">{c.value}</p>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <Card className="rounded-3xl border-border/80 shadow-xs">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm font-semibold">Email Volume</CardTitle>
                  <Badge variant="outline" className="rounded-full text-[11px] font-normal">14 days</Badge>
                </div>
              </CardHeader>
              <CardContent>
                {deliveryData.labels.length > 0 ? (
                  <div className="h-52 flex items-end gap-1.5 pt-4">
                    {deliveryData.series.map((v, i) => {
                      const h = Math.max(8, (v / maxVol) * 100);
                      const isPeak = v === maxVol && v > 0;
                      return (
                        <div key={i} className="flex-1 flex flex-col items-center gap-1.5">
                          <span className="text-[10px] tabular-nums text-muted-foreground">{v}</span>
                          <div className="flex h-32 w-full items-end justify-center">
                            <div
                              className={`w-2.5 rounded-full transition-colors ${isPeak ? "bg-lime-400" : "bg-zinc-800 dark:bg-zinc-200"}`}
                              style={{ height: `${h}%` }}
                            />
                          </div>
                          <span className="text-[9px] text-muted-foreground truncate max-w-full">
                            {deliveryData.labels[i].slice(0, 5)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="h-52 flex items-center justify-center text-muted-foreground text-sm">
                    No email data yet
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="rounded-3xl border-border/80 shadow-xs">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold">Recent Activity</CardTitle>
              </CardHeader>
              <CardContent>
                {recentActivity.length > 0 ? (
                  <div className="space-y-2">
                    {recentActivity.slice(0, 5).map((e) => (
                      <div key={e.id} className="flex items-center justify-between gap-2 rounded-xl bg-muted/45 px-3 py-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Badge variant="outline" className="text-[10px] px-1.5 capitalize shrink-0">{e.status}</Badge>
                          <span className="text-xs font-medium truncate text-foreground">{e.recipient_email || e.subject || "—"}</span>
                        </div>
                        <span className="text-[11px] text-muted-foreground shrink-0 tabular-nums">
                          {new Date(e.created_at).toLocaleDateString()}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="h-52 flex items-center justify-center text-muted-foreground text-sm">
                    No recent activity
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Right 4 cols */}
        <div className="space-y-5 xl:col-span-4">
          <div className="rounded-3xl bg-zinc-900 p-6 text-white shadow-sm">
            <span className="inline-flex rounded-full bg-white/10 px-3 py-1 text-[11px] font-medium text-white/80">
              Deliverability Pulse
            </span>
            <p className="mt-4 text-3xl font-semibold tracking-tight tabular-nums">
              {stats ? `${stats.deliveryRate}%` : "0%"}
            </p>
            <p className="mt-1 text-xs text-white/70">
              {stats?.sentToday ?? 0} emails dispatched today
            </p>
            <div className="mt-5">
              <span className="inline-flex rounded-full bg-lime-300 px-3.5 py-1.5 text-xs font-semibold text-zinc-950">
                Open rate {stats ? `${stats.openRate}%` : "0%"}
              </span>
            </div>
          </div>

          <div className="rounded-3xl border border-border/80 bg-card p-5 shadow-xs space-y-3">
            <h2 className="text-sm font-semibold text-foreground">Engagement Breakdown</h2>
            {[
              { label: "Click Rate", value: stats ? `${stats.clickRate}%` : "0%", tone: "bg-indigo-500/12 text-indigo-700" },
              { label: "Bounce Rate", value: stats ? `${stats.bounceRate}%` : "0%", tone: "bg-amber-500/12 text-amber-700" },
              { label: "Spam Rate", value: stats ? `${stats.spamRate}%` : "0%", tone: "bg-rose-500/12 text-rose-700" },
            ].map((m) => (
              <div key={m.label} className="flex items-center justify-between rounded-2xl border border-border/60 bg-background/60 px-3.5 py-2.5">
                <span className="text-xs font-medium text-foreground">{m.label}</span>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums ${m.tone}`}>{m.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
