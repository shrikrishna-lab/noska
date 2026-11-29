import { useState, useEffect } from "react";
import { onPerfUpdate, getSnapshot } from "@/lib/perf/perfInsights";
import type { PerfSnapshot } from "@/lib/perf/perfInsights";
import { KpiCard } from "@/components/ui/KpiCard";
import { PageHeader } from "@/components/ui/PageHeader";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";

const VITAL_COLORS: Record<string, string> = {
  good: "text-green-600", "needs-improvement": "text-amber-600", poor: "text-red-600",
};

export default function PerfDashboard() {
  const [snap, setSnap] = useState<PerfSnapshot>(getSnapshot);

  useEffect(() => onPerfUpdate(setSnap), []);

  const avgRender = snap.renders.length > 0
    ? snap.renders.reduce((s, r) => s + r.actualDuration, 0) / snap.renders.length
    : 0;

  const totalRpcMs = snap.rpcs.reduce((s, r) => s + r.totalMs, 0);

  const memoryMb = snap.jsHeapUsed > 0 ? (snap.jsHeapUsed / 1048576).toFixed(0) : "—";

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div className="rounded-3xl border border-border/80 bg-gradient-to-br from-emerald-50/85 via-card to-lime-50/70 dark:from-emerald-950/30 dark:via-card dark:to-lime-950/20 p-6 shadow-xs space-y-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="text-xs font-medium text-muted-foreground">Client Runtime Telemetry</span>
            <h1 className="mt-1 text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">PERFORMANCE INSIGHTS</h1>
            <p className="mt-1 text-sm text-muted-foreground">Real-time Web Vitals, React renders, RPC latency, and memory heap</p>
          </div>
          <div className="flex items-center gap-3">
            <div className="rounded-2xl border border-border/70 bg-background/85 px-4 py-2">
              <p className="text-[11px] text-muted-foreground">Frame Rate</p>
              <p className="text-xl font-semibold tabular-nums text-emerald-600">{snap.fps} FPS</p>
            </div>
            <div className="rounded-2xl border border-border/70 bg-background/85 px-4 py-2">
              <p className="text-[11px] text-muted-foreground">JS Heap</p>
              <p className="text-xl font-semibold tabular-nums text-foreground">{memoryMb} MB</p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <KpiCard title="Avg Render" value={`${avgRender.toFixed(1)}ms`} />
          <KpiCard title="Longest Task" value={`${snap.longestTask.toFixed(0)}ms`} />
          <KpiCard title="Total Blocking" value={`${snap.totalBlockingTime.toFixed(0)}ms`} />
          <KpiCard title="Slow Renders" value={snap.renders.length} />
          <KpiCard title="Slow RPCs" value={snap.rpcs.length} />
          <KpiCard
            title="Total RPC Time"
            value={totalRpcMs >= 1000 ? `${(totalRpcMs / 1000).toFixed(1)}s` : `${totalRpcMs.toFixed(0)}ms`}
          />
        </div>
      </div>

      {snap.webVitals.length > 0 && (
        <div className="rounded-xl border bg-card p-4">
          <h3 className="text-sm font-semibold mb-3">Web Vitals</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {snap.webVitals.map((v) => (
              <div key={v.name} className="rounded-lg border bg-muted/30 p-3">
                <div className="text-xs text-muted-foreground mb-1">{v.name}</div>
                <div className={`text-lg font-bold font-mono ${VITAL_COLORS[v.rating]}`}>
                  {v.name === "CLS" ? v.value.toFixed(3) : `${v.value.toFixed(0)}${v.name === "LCP" || v.name === "FID" || v.name === "TBT" ? "ms" : ""}`}
                </div>
                <div className={`text-[10px] mt-0.5 font-medium ${VITAL_COLORS[v.rating]}`}>{v.rating}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border bg-card p-4">
          <h3 className="text-sm font-semibold mb-3">Most Expensive Renders</h3>
          {snap.componentRanking.length === 0 ? (
            <p className="text-sm text-muted-foreground">No slow renders yet. Interact with the app to collect data.</p>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center gap-4 text-xs text-muted-foreground font-medium pb-1 border-b">
                <span className="flex-1">Component</span>
                <span className="w-16 text-right">Total</span>
                <span className="w-16 text-right">Avg</span>
                <span className="w-12 text-right">Count</span>
              </div>
              {snap.componentRanking.slice(0, 10).map((c) => (
                <div key={c.id} className="flex items-center gap-4 text-sm">
                  <span className="flex-1 truncate">{c.id}</span>
                  <span className="w-16 text-right font-mono text-xs">{c.totalMs.toFixed(0)}ms</span>
                  <span className="w-16 text-right font-mono text-xs text-muted-foreground">{c.avgMs.toFixed(1)}ms</span>
                  <span className="w-12 text-right font-mono text-xs text-muted-foreground">{c.count}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border bg-card p-4">
          <h3 className="text-sm font-semibold mb-3">Slowest RPCs</h3>
          {snap.rpcs.length === 0 ? (
            <p className="text-sm text-muted-foreground">No RPCs tracked yet.</p>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={snap.rpcs.slice(0, 10).map((r) => ({ name: r.method.split("_").pop() || r.method, ms: Math.round(r.maxMs) }))}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
                >
                  <XAxis type="number" tickFormatter={(v) => `${v}ms`} tick={{ fontSize: 10 }} />
                  <YAxis type="category" dataKey="name" width={148} tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(value) => [`${value} ms`, "Max duration"]} />
                  <Bar dataKey="ms" fill="hsl(var(--primary))" radius={[0, 6, 6, 0]} maxBarSize={20} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      <div className="rounded-xl border bg-card p-4">
        <h3 className="text-sm font-semibold mb-3">Recent Slow Renders (last 60s)</h3>
        {snap.renders.length === 0 ? (
          <p className="text-sm text-muted-foreground">None.</p>
        ) : (
          <div className="space-y-1">
            {snap.renders.slice(0, 20).map((r, i) => (
              <div key={i} className="flex items-center gap-4 text-xs font-mono">
                <span className="w-16">{r.phase === "mount" ? "MOUNT" : "UPDATE"}</span>
                <span className="w-16 text-right">{r.actualDuration.toFixed(0)}ms</span>
                <span className="flex-1 truncate">{r.id}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
