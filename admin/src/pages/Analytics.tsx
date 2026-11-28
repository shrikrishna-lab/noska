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
    <div className="p-6 space-y-6">
      <PageHeader
        title="Analytics"
        description="Real-time growth, workspace activity, content creation, and event breakdown"
        actions={
          <div className="flex items-center gap-2">
            <Select value={String(days)} onValueChange={(v) => setDays(Number(v))}>
              <SelectTrigger className="w-[120px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="7">Last 7 days</SelectItem>
                <SelectItem value="14">Last 14 days</SelectItem>
                <SelectItem value="30">Last 30 days</SelectItem>
                <SelectItem value="90">Last 90 days</SelectItem>
              </SelectContent>
            </Select>
            <Button variant="outline" size="sm" onClick={exportCsv}>
              <Download className="h-3.5 w-3.5 mr-1.5" />
              Export CSV
            </Button>
          </div>
        }
      />

      <div className="grid gap-3 grid-cols-2 lg:grid-cols-6">
        <Card><CardContent className="p-4"><div className="flex items-center gap-1.5 text-xs text-muted-foreground"><Users className="h-3.5 w-3.5" />Users</div><p className="mt-1 text-2xl font-bold tabular-nums">{data.totals.users}</p><p className="text-[11px] text-muted-foreground">+{data.totals.signupsInWindow} in {days}d</p></CardContent></Card>
        <Card><CardContent className="p-4"><div className="flex items-center gap-1.5 text-xs text-muted-foreground"><FileText className="h-3.5 w-3.5" />Active Pages</div><p className="mt-1 text-2xl font-bold tabular-nums">{data.totals.activePages}</p><p className="text-[11px] text-muted-foreground">{data.totals.pages} total</p></CardContent></Card>
        <Card><CardContent className="p-4"><div className="flex items-center gap-1.5 text-xs text-muted-foreground"><MessageSquare className="h-3.5 w-3.5" />AI Chats</div><p className="mt-1 text-2xl font-bold tabular-nums">{data.totals.aiChats}</p></CardContent></Card>
        <Card><CardContent className="p-4"><div className="flex items-center gap-1.5 text-xs text-muted-foreground"><Building2 className="h-3.5 w-3.5" />Workspaces</div><p className="mt-1 text-2xl font-bold tabular-nums">{data.totals.workspaces}</p></CardContent></Card>
        <Card><CardContent className="p-4"><div className="flex items-center gap-1.5 text-xs text-muted-foreground"><Activity className="h-3.5 w-3.5" />Events ({days}d)</div><p className="mt-1 text-2xl font-bold tabular-nums">{data.totals.eventsInWindow}</p></CardContent></Card>
        <Card><CardContent className="p-4"><div className="flex items-center gap-1.5 text-xs text-muted-foreground"><Star className="h-3.5 w-3.5 text-amber-500" />Avg Rating</div><p className="mt-1 text-2xl font-bold tabular-nums">{data.totals.avgRating || "—"}</p></CardContent></Card>
      </div>

      {!hasData ? (
        <EmptyState title="No analytics data yet" description="Analytics will populate as users interact with the platform." />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle className="text-sm font-medium">Signups & Pages Created ({days}d)</CardTitle></CardHeader>
            <CardContent>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.dailySeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="date" tick={{ fontSize: 10 }} stroke="hsl(var(--muted-foreground))" />
                    <YAxis tick={{ fontSize: 12 }} stroke="hsl(var(--muted-foreground))" allowDecimals={false} />
                    <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px" }} />
                    <Legend />
                    <Area type="monotone" dataKey="signups" name="Signups" stroke="hsl(var(--primary))" fill="hsl(var(--primary) / 0.15)" strokeWidth={2} />
                    <Area type="monotone" dataKey="pages" name="Pages" stroke="#d97706" fill="rgba(217, 119, 6, 0.12)" strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-sm font-medium">Daily Activity ({days}d)</CardTitle></CardHeader>
            <CardContent>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.dailySeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="date" tick={{ fontSize: 10 }} stroke="hsl(var(--muted-foreground))" />
                    <YAxis tick={{ fontSize: 12 }} stroke="hsl(var(--muted-foreground))" allowDecimals={false} />
                    <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px" }} />
                    <Bar dataKey="activity" name="Events" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-sm font-medium">Top Platform Actions</CardTitle></CardHeader>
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

          <Card>
            <CardHeader><CardTitle className="text-sm font-medium">Feedback by Category</CardTitle></CardHeader>
            <CardContent className="space-y-2.5">
              {data.feedbackByCategory.length === 0 ? (
                <p className="text-xs text-muted-foreground">No feedback categorized yet.</p>
              ) : (
                data.feedbackByCategory.map((item) => (
                  <div key={item.category} className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs">
                    <Badge variant="outline" className="capitalize">{item.category}</Badge>
                    <span className="font-semibold tabular-nums">{item.count}</span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
