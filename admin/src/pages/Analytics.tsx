import { useState } from "react";
import { usePlatformAnalytics, useRealtimeInvalidate } from "@/lib/queries";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/PageHeader";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  BarChart, Bar, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from "recharts";
import { LoadingState } from "@/components/ui/LoadingState";
import { EmptyState } from "@/components/ui/EmptyState";
import { Users, FileText, MessageSquare, Building2, Activity, Star, Download } from "lucide-react";

export function Analytics() {
  const [days, setDays] = useState(30);
  const { data, isLoading } = usePlatformAnalytics(days);
  useRealtimeInvalidate(["admin", "platform-analytics"], "user_profiles");
  useRealtimeInvalidate(["admin", "platform-analytics"], "audit_events");
  useRealtimeInvalidate(["admin", "platform-analytics"], "pages");

  if (isLoading || !data) {
    return (
      <div className="p-6">
        <PageHeader title="Analytics" description="Platform analytics and insights" />
        <LoadingState count={4} />
      </div>
    );
  }

  const exportCsv = () => {
    const header = "date,signups,activity,pages\n";
    const rows = data.dailySeries.map((r) => `${r.date},${r.signups},${r.activity},${r.pages}`).join("\n");
    const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `noska-analytics-${days}d.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const hasData = data.dailySeries.length > 0 || data.topActions.length > 0;

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Analytics</h1>
          <p className="mt-1 text-sm text-muted-foreground">Growth, workspace activity, content creation, and event breakdown</p>
        </div>
        <div className="flex items-center gap-2">
          <Select value={String(days)} onValueChange={(v) => setDays(Number(v))}>
            <SelectTrigger className="h-9 w-[130px] rounded-full text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="7">Last 7 days</SelectItem>
              <SelectItem value="14">Last 14 days</SelectItem>
              <SelectItem value="30">Last 30 days</SelectItem>
              <SelectItem value="90">Last 90 days</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="outline" size="sm" className="h-9 rounded-full px-4 text-xs" onClick={exportCsv}>
            <Download className="mr-1.5 h-3.5 w-3.5" />
            Export CSV
          </Button>
        </div>
      </div>

      {!hasData ? (
        <EmptyState title="No analytics data yet" description="Analytics will populate as users interact with the platform." />
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left 3 stacked KPIs */}
          <div className="space-y-4 lg:col-span-3">
            <div className="rounded-3xl border border-border/80 bg-card p-5 shadow-xs">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Users</span>
                <Users className="h-4 w-4 text-sky-500" />
              </div>
              <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums text-foreground">{data.totals.users}</p>
              <p className="mt-1 text-[11px] text-emerald-600 tabular-nums">+{data.totals.signupsInWindow} in {days}d</p>
            </div>
            <div className="rounded-3xl border border-border/80 bg-card p-5 shadow-xs">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Active Pages</span>
                <FileText className="h-4 w-4 text-emerald-500" />
              </div>
              <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums text-foreground">{data.totals.activePages}</p>
              <p className="mt-1 text-[11px] text-muted-foreground tabular-nums">{data.totals.pages} total</p>
            </div>
            <div className="rounded-3xl border border-border/80 bg-card p-5 shadow-xs">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>AI Chats &amp; Spaces</span>
                <MessageSquare className="h-4 w-4 text-rose-500" />
              </div>
              <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums text-foreground">{data.totals.aiChats}</p>
              <p className="mt-1 text-[11px] text-muted-foreground tabular-nums">{data.totals.workspaces} workspaces</p>
            </div>
          </div>

          {/* Center 5 cols: Main charts */}
          <div className="space-y-5 lg:col-span-5">
            <Card className="rounded-3xl border-border/80 shadow-xs">
              <CardHeader><CardTitle className="text-sm font-semibold">Signups &amp; Pages Created ({days}d)</CardTitle></CardHeader>
              <CardContent>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={data.dailySeries}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                      <XAxis dataKey="date" tick={{ fontSize: 10 }} stroke="hsl(var(--muted-foreground))" axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" allowDecimals={false} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "12px" }} />
                      <Legend />
                      <Area type="monotone" dataKey="signups" name="Signups" stroke="hsl(var(--primary))" fill="hsl(var(--primary) / 0.16)" strokeWidth={2} />
                      <Area type="monotone" dataKey="pages" name="Pages" stroke="#d97706" fill="rgba(217, 119, 6, 0.12)" strokeWidth={2} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            <Card className="rounded-3xl border-border/80 shadow-xs">
              <CardHeader><CardTitle className="text-sm font-semibold">Daily Activity ({days}d)</CardTitle></CardHeader>
              <CardContent>
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.dailySeries}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                      <XAxis dataKey="date" tick={{ fontSize: 10 }} stroke="hsl(var(--muted-foreground))" axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" allowDecimals={false} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "12px" }} />
                      <Bar dataKey="activity" name="Events" fill="hsl(var(--primary))" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Right 4 cols: Summary split + Top Actions + Feedback */}
          <div className="space-y-5 lg:col-span-4">
            <Card className="rounded-3xl border-border/80 shadow-xs">
              <CardContent className="p-5 flex items-center justify-between">
                <div>
                  <p className="text-xs text-muted-foreground">Events ({days}d)</p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums">{data.totals.eventsInWindow}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-muted-foreground">Avg Rating</p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums text-amber-600">{data.totals.avgRating || "—"}</p>
                </div>
              </CardContent>
            </Card>

            <Card className="rounded-3xl border-border/80 shadow-xs">
              <CardHeader><CardTitle className="text-sm font-semibold">Top Platform Actions</CardTitle></CardHeader>
              <CardContent className="space-y-2.5">
                {data.topActions.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No audit events recorded yet.</p>
                ) : (
                  data.topActions.map((item) => {
                    const max = Math.max(1, data.topActions[0].count);
                    const pct = Math.max(4, Math.round((item.count / max) * 100));
                    return (
                      <div key={item.action} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono">{item.action}</span>
                          <span className="font-semibold tabular-nums">{item.count}</span>
                        </div>
                        <div className="h-2 rounded-full bg-muted overflow-hidden">
                          <div className="h-full rounded-full bg-foreground/80" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>

            <Card className="rounded-3xl border-border/80 shadow-xs">
              <CardHeader><CardTitle className="text-sm font-semibold">Feedback by Category</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {data.feedbackByCategory.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No feedback categorized yet.</p>
                ) : (
                  data.feedbackByCategory.map((item) => (
                    <div key={item.category} className="flex items-center justify-between rounded-xl border border-border/70 px-3 py-2 text-xs">
                      <Badge variant="outline" className="capitalize">{item.category}</Badge>
                      <span className="font-semibold tabular-nums">{item.count}</span>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
