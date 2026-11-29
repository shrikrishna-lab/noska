// Admin → Billing → Usage & AI Credits (§34): per user / workspace / feature / period.
import { useMemo, useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { DataTable } from "@/components/ui/DataTable";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LoadingState } from "@/components/ui/LoadingState";
import { useUsageRecords, downloadCSV } from "@/lib/billing-queries";
import toast from "react-hot-toast";

export function BillingUsage() {
  const usage = useUsageRecords();
  const [q, setQ] = useState("");
  const [feature, setFeature] = useState("all");

  const features = useMemo(() => ["all", ...Array.from(new Set((usage.data ?? []).map((u) => u.feature_key)))], [usage.data]);
  const totals = useMemo(() => {
    const m = new Map<string, number>();
    for (const u of usage.data ?? []) m.set(u.feature_key, (m.get(u.feature_key) ?? 0) + Number(u.usage_value ?? 0));
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [usage.data]);

  const rows = (usage.data ?? []).filter((u) => {
    if (feature !== "all" && u.feature_key !== feature) return false;
    if (q && !`${u.user_id} ${u.feature_key} ${u.workspace_id ?? ""}`.toLowerCase().includes(q.toLowerCase())) return false;
    return true;
  });

  if (usage.isLoading) return <LoadingState />;

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Usage &amp; AI Credits</h1>
          <p className="mt-1 text-sm text-muted-foreground">Metered consumption by user, workspace, feature, and billing period</p>
        </div>
        <Button
          size="sm"
          className="h-9 rounded-full bg-foreground px-4 text-xs text-background hover:bg-foreground/90"
          onClick={() => { downloadCSV("usage.csv", rows as unknown as Array<Record<string, unknown>>); toast.success("Exported"); }}
        >
          Export CSV
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {totals.slice(0, 8).map(([k, v], idx) => {
          const surface =
            idx % 4 === 0
              ? "from-stone-100 via-amber-50/50 to-card dark:from-stone-900 dark:via-card dark:to-card"
              : idx % 4 === 1
              ? "from-sky-50 via-indigo-50/40 to-card dark:from-sky-950/30 dark:via-card dark:to-card"
              : idx % 4 === 2
              ? "from-emerald-50 via-teal-50/40 to-card dark:from-emerald-950/30 dark:via-card dark:to-card"
              : "from-rose-50 via-orange-50/40 to-card dark:from-rose-950/30 dark:via-card dark:to-card";
          return (
            <div key={k} className={`rounded-2xl border border-border/80 bg-gradient-to-br ${surface} p-4 shadow-xs`}>
              <p className="font-mono text-xs text-muted-foreground truncate">{k}</p>
              <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums text-foreground">
                {Math.round(v).toLocaleString("en-IN")}
              </p>
            </div>
          );
        })}
      </div>

      <div className="rounded-3xl border border-border/80 bg-card p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Input className="h-8 max-w-xs text-xs" placeholder="Search user / workspace…" value={q} onChange={(e) => setQ(e.target.value)} />
          {features.map((f) => (
            <Button key={f} size="sm" variant={feature === f ? "default" : "outline"} className="h-7 rounded-full text-xs" onClick={() => setFeature(f)}>
              {f}
            </Button>
          ))}
        </div>
        <DataTable
          columns={[
            { key: "user_id", label: "User", render: (r) => <span className="font-mono text-xs">{r.user_id.slice(0, 14)}…</span> },
            { key: "feature_key", label: "Feature", render: (r) => <span className="font-mono">{r.feature_key}</span> },
            { key: "usage_value", label: "Used", sortable: true, className: "text-right", render: (r) => Number(r.usage_value).toLocaleString("en-IN") },
            { key: "period_start", label: "Period", render: (r) => `${new Date(r.period_start).toLocaleDateString("en-IN")} → ${new Date(r.period_end).toLocaleDateString("en-IN")}`, hideOnMobile: true },
          ]}
          data={rows.slice(0, 200)}
          rowKey={(r) => r.id}
          emptyMessage="No usage records."
        />
      </div>
    </div>
  );
}
