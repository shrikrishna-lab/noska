import { useMemo } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useUserLifecycle, useWaitlist, useRealtimeInvalidate } from "@/lib/queries";
import { LoadingState } from "@/components/ui/LoadingState";
import {
  Users, CheckCircle2, XCircle, Mail, ClipboardList,
  FileText, Activity, RefreshCcw, UserX, TrendingUp, MousePointerClick,
} from "lucide-react";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";

function StatCard({ icon: Icon, label, value, sub }: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string | number;
  sub?: string;
}) {
  return (
    <Card>
      <CardContent className="p-4 flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-muted border text-foreground">
          <Icon className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <p className="text-2xl font-bold leading-none tabular-nums">{value}</p>
          <p className="text-xs text-muted-foreground mt-1 truncate">{label}</p>
          {sub && <p className="text-[11px] text-muted-foreground/80 truncate">{sub}</p>}
        </div>
      </CardContent>
    </Card>
  );
}

export default function UserFunnel() {
  const { data: stats, isLoading } = useUserLifecycle();
  const { data: waitlist } = useWaitlist();
  useRealtimeInvalidate(["admin", "user-lifecycle"], "audit_events");
  useRealtimeInvalidate(["admin", "user-lifecycle"], "user_profiles");
  useRealtimeInvalidate(["admin", "user-lifecycle"], "pages");
  useRealtimeInvalidate(["admin", "user-lifecycle"], "waitlist_entries");

  const funnel = useMemo(() => {
    if (!stats) return [];
    return [
      { key: "waitlist", label: "Waitlist Signups", value: stats.totalWaitlist, icon: MousePointerClick },
      { key: "approved", label: "Approved Access", value: stats.approved, icon: CheckCircle2 },
      { key: "accounts", label: "Created Account", value: stats.accounts, icon: Users },
      { key: "onboarded", label: "Completed Onboarding", value: stats.onboardingComplete, icon: ClipboardList },
      { key: "firstpage", label: "Created First Page", value: stats.firstPageUsers, icon: FileText },
    ];
  }, [stats]);

  const dailyTrend = useMemo(() => {
    const now = new Date();
    const byDay = new Map<string, number>();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      byDay.set(d.toISOString().slice(0, 10), 0);
    }
    for (const w of waitlist ?? []) {
      if (!w.joined_at) continue;
      const day = w.joined_at.slice(0, 10);
      if (byDay.has(day)) byDay.set(day, (byDay.get(day) ?? 0) + 1);
    }
    return Array.from(byDay.entries()).map(([day, signups]) => ({ date: day.slice(5), signups }));
  }, [waitlist]);

  if (isLoading) {
    return (
      <div className="p-6">
        <PageHeader title="User Funnel" description="User lifecycle and retention analytics" />
        <LoadingState count={6} />
      </div>
    );
  }

  const maxFunnel = Math.max(1, ...funnel.map((f) => f.value));
  const overallConversion = stats && stats.totalWaitlist > 0
    ? Math.round((stats.firstPageUsers / stats.totalWaitlist) * 100)
    : 0;

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">User Funnel</h1>
          <p className="mt-1 text-sm text-muted-foreground">Live user progression from waitlist signup to workspace creation and retention</p>
        </div>
        <Badge variant="outline" className="h-8 rounded-full px-3.5 text-xs font-medium tabular-nums">
          End-to-End Conversion: {overallConversion}%
        </Badge>
      </div>

      {/* Compact Pipeline KPIs */}
      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        <StatCard icon={Users} label="Total Waitlist" value={stats?.totalWaitlist ?? 0} sub="All signups" />
        <StatCard
          icon={CheckCircle2}
          label="Approved"
          value={stats?.approved ?? 0}
          sub={`${stats && stats.totalWaitlist > 0 ? Math.round((stats.approved / stats.totalWaitlist) * 100) : 0}% approval rate`}
        />
        <StatCard
          icon={XCircle}
          label="Rejected"
          value={stats?.rejected ?? 0}
          sub={`${stats && stats.totalWaitlist > 0 ? Math.round((stats.rejected / stats.totalWaitlist) * 100) : 0}% of waitlist`}
        />
        <StatCard icon={Mail} label="Invited" value={stats?.invited ?? 0} sub={`${stats?.accepted ?? 0} accepted`} />
      </div>

      {/* Stepped Pipeline Funnel Card */}
      <Card className="rounded-3xl border-border/80 shadow-xs">
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <div>
            <CardTitle className="text-base font-semibold">Lifecycle Conversion Funnel</CardTitle>
            <p className="text-xs text-muted-foreground">Stage-by-stage volume and conversion rate</p>
          </div>
          <span className="rounded-full bg-muted px-3 py-1 text-xs font-medium tabular-nums text-foreground">
            {funnel.length} stages
          </span>
        </CardHeader>
        <CardContent className="space-y-4">
          {funnel.map((step, i) => {
            const width = Math.max(6, (step.value / maxFunnel) * 100);
            const prevVal = i > 0 ? Math.max(1, funnel[i - 1].value) : Math.max(1, step.value);
            const stepConv = i === 0 ? 100 : Math.min(100, Math.round((step.value / prevVal) * 100));
            const dropOff = i === 0 ? 0 : Math.max(0, 100 - stepConv);

            return (
              <div key={step.key} className="space-y-1.5">
                <div className="flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-muted text-xs font-semibold tabular-nums text-foreground">
                      {i + 1}
                    </span>
                    <step.icon className="h-4 w-4 text-muted-foreground" />
                    <span className="font-medium text-foreground">{step.label}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    {i > 0 && (
                      <span className="rounded-full bg-muted px-2.5 py-0.5 text-[11px] text-muted-foreground tabular-nums">
                        {stepConv}% conv · {dropOff}% drop
                      </span>
                    )}
                    <span className="text-base font-semibold tabular-nums text-foreground">{step.value.toLocaleString()}</span>
                  </div>
                </div>
                <div className="h-3 rounded-full bg-muted/60 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-zinc-900 dark:bg-zinc-100 transition-[width] duration-300"
                    style={{ width: `${width}%`, opacity: Math.max(0.38, 1 - i * 0.14) }}
                  />
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Retention + 14-day Trend */}
      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        <StatCard icon={Activity} label="Active Today (DAU)" value={stats?.dau ?? 0} sub="Active in last 24h" />
        <StatCard icon={TrendingUp} label="Active (7 days)" value={stats?.active7d ?? 0} sub={`${stats?.active30d ?? 0} active in 30d`} />
        <StatCard icon={RefreshCcw} label="Returning (30d)" value={stats?.returning30d ?? 0} sub="Active on 2+ days" />
        <StatCard icon={UserX} label="Churned / Dormant" value={stats?.notReturning ?? 0} sub="Inactive 30+ days" />
      </div>

      <Card className="rounded-3xl border-border/80 shadow-xs">
        <CardHeader><CardTitle className="text-sm font-semibold">Waitlist Signups (Last 14 Days)</CardTitle></CardHeader>
        <CardContent>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailyTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} stroke="hsl(var(--muted-foreground))" axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" allowDecimals={false} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "12px" }} />
                <Area type="monotone" dataKey="signups" stroke="hsl(var(--primary))" fill="hsl(var(--primary) / 0.14)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
