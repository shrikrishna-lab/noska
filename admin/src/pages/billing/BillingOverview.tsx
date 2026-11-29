// Admin → Billing → Overview (§21): real metrics from billing data. No fabricated numbers.
import { useMemo, useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LoadingState } from "@/components/ui/LoadingState";
import { EmptyState } from "@/components/ui/EmptyState";
import { useBillingSubscriptions, useBillingPayments, useBillingWebhooks } from "@/lib/billing-queries";

type Range = "7d" | "30d" | "90d" | "12m";

const RANGES: Array<{ id: Range; label: string; days: number }> = [
  { id: "7d", label: "7 days", days: 7 },
  { id: "30d", label: "30 days", days: 30 },
  { id: "90d", label: "90 days", days: 90 },
  { id: "12m", label: "12 months", days: 365 },
];

export function BillingOverview() {
  const [range, setRange] = useState<Range>("30d");
  const subs = useBillingSubscriptions();
  const pays = useBillingPayments();
  const hooks = useBillingWebhooks("failed");

  const m = useMemo(() => {
    const days = RANGES.find((r) => r.id === range)!.days;
    const since = Date.now() - days * 86400000;
    const allSubs = subs.data ?? [];
    const allPays = pays.data ?? [];
    const inRange = <T extends { created_at: string }>(rows: T[]) => rows.filter((r) => new Date(r.created_at).getTime() >= since);
    const active = allSubs.filter((s) => s.status === "active");
    const trialing = allSubs.filter((s) => s.status === "trialing");
    const pastDue = allSubs.filter((s) => s.status === "past_due" || s.status === "unpaid");
    const cancelled = allSubs.filter((s) => s.status === "cancelled");
    const newSubs = inRange(allSubs);
    const paidPays = inRange(allPays).filter((p) => p.status === "captured" || p.status === "paid");
    const failedPays = inRange(allPays).filter((p) => p.status === "failed");
    const revenue = paidPays.reduce((a, p) => a + Number(p.amount ?? 0), 0);
    const mrr = active.reduce((a, s) => {
      const amt = Number(s.amount ?? 0);
      return a + (s.billing_cycle === "yearly" ? amt / 12 : amt);
    }, 0);
    const churnBase = active.length + cancelled.length;
    const churn = churnBase > 0 ? Math.round((cancelled.length / churnBase) * 100) : 0;
    // Provider split (Stripe vs Razorpay) — all from live rows.
    const byProvider = (rows: Array<{ payment_method?: string | null }>) => {
      const m = new Map<string, number>();
      for (const r of rows) m.set(r.payment_method ?? "unknown", (m.get(r.payment_method ?? "unknown") ?? 0) + 1);
      return [...m.entries()].map(([k, v]) => `${k}: ${v}`).join(" · ") || "—";
    };
    const revByCurrency = (rows: typeof paidPays) => {
      const m = new Map<string, number>();
      for (const r of rows) m.set(r.currency ?? "", (m.get(r.currency ?? "") ?? 0) + Number(r.amount ?? 0));
      return [...m.entries()].map(([k, v]) => `${k} ${Math.round(v).toLocaleString("en-IN")}`).join(" · ") || "—";
    };
    return { active: active.length, trialing: trialing.length, pastDue: pastDue.length, cancelled: cancelled.length, newSubs: newSubs.length, revenue, mrr, arr: mrr * 12, failed: failedPays.length, webhookFailures: (hooks.data ?? []).length, churn, providers: byProvider(paidPays), revSplit: revByCurrency(paidPays) };
  }, [subs.data, pays.data, hooks.data, range]);

  if (subs.isLoading || pays.isLoading) return <LoadingState />;
  if (!subs.data?.length && !pays.data?.length) {
    return (
      <div className="p-6 space-y-6">
        <PageHeader title="Billing Overview" description="Revenue and subscription health from live billing data." />
        <EmptyState title="No billing data yet" description="Metrics appear here once subscriptions and payments exist." />
      </div>
    );
  }

  const cards: Array<[string, string]> = [
    ["MRR", `₹${Math.round(m.mrr).toLocaleString("en-IN")}`],
    ["ARR", `₹${Math.round(m.arr).toLocaleString("en-IN")}`],
    ["Active subscribers", String(m.active)],
    ["Trial users", String(m.trialing)],
    ["Past due", String(m.pastDue)],
    ["Cancelled", String(m.cancelled)],
    ["New (range)", String(m.newSubs)],
    ["Revenue (range)", `₹${Math.round(m.revenue).toLocaleString("en-IN")}`],
    ["Revenue by currency (range)", m.revSplit],
    ["Paid by provider (range)", m.providers],
    ["Failed payments (range)", String(m.failed)],
    ["Failed webhooks", String(m.webhookFailures)],
    ["Churn", `${m.churn}%`],
  ];

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Billing Overview</h1>
          <p className="mt-1 text-sm text-muted-foreground">Revenue, recurring run rate, and subscription health from live billing data</p>
        </div>
        <div className="flex flex-wrap gap-1.5 rounded-full border border-border/80 bg-card p-1">
          {RANGES.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setRange(r.id)}
              className={`rounded-full px-3.5 py-1 text-xs font-medium transition-colors ${
                range === r.id ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {/* Top row: Portfolio-style hero + 3 pastel plan/status cards */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="rounded-3xl border border-border/80 bg-gradient-to-br from-sky-50 via-card to-indigo-50/70 p-6 shadow-xs dark:from-sky-950/35 dark:via-card dark:to-indigo-950/20 xl:col-span-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Monthly recurring revenue</span>
            <span className="rounded-full bg-background/80 px-2.5 py-0.5 text-[11px] font-medium text-foreground border border-border/60">
              {range} window
            </span>
          </div>
          <p className="mt-3 text-4xl font-semibold tracking-tight tabular-nums text-foreground">
            ₹{Math.round(m.mrr).toLocaleString("en-IN")}
          </p>
          <p className="mt-1 text-xs text-muted-foreground tabular-nums">
            ARR ₹{Math.round(m.arr).toLocaleString("en-IN")} · Revenue ({range}) ₹{Math.round(m.revenue).toLocaleString("en-IN")}
          </p>
          <div className="mt-6 grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-background/80 border border-border/60 px-3.5 py-2.5">
              <p className="text-[11px] text-muted-foreground">Churn rate</p>
              <p className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">{m.churn}%</p>
            </div>
            <div className="rounded-2xl bg-background/80 border border-border/60 px-3.5 py-2.5">
              <p className="text-[11px] text-muted-foreground">Failed webhooks</p>
              <p className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">{m.webhookFailures}</p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 xl:col-span-7">
          <div className="flex flex-col justify-between rounded-3xl bg-violet-50/85 dark:bg-violet-950/25 border border-violet-200/50 dark:border-violet-800/30 p-5">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Active subscribers</p>
              <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums text-foreground">{m.active}</p>
            </div>
            <p className="mt-6 text-xs font-medium text-emerald-700 dark:text-emerald-400 tabular-nums">+{m.newSubs} new ({range})</p>
          </div>
          <div className="flex flex-col justify-between rounded-3xl bg-emerald-50/85 dark:bg-emerald-950/25 border border-emerald-200/50 dark:border-emerald-800/30 p-5">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Trial users</p>
              <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums text-foreground">{m.trialing}</p>
            </div>
            <p className="mt-6 text-xs font-medium text-muted-foreground">Active evaluation</p>
          </div>
          <div className="flex flex-col justify-between rounded-3xl bg-amber-50/85 dark:bg-amber-950/25 border border-amber-200/50 dark:border-amber-800/30 p-5">
            <div>
              <p className="text-xs font-medium text-muted-foreground">At-risk / past due</p>
              <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums text-foreground">{m.pastDue}</p>
            </div>
            <p className="mt-6 text-xs font-medium text-rose-600 tabular-nums">{m.failed} failed payments ({range})</p>
          </div>
        </div>
      </div>

      {/* Bottom row: Detailed breakdown + Dark summary card */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="rounded-3xl border border-border/80 bg-card p-5 shadow-xs xl:col-span-8">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-foreground">Live Billing Breakdown</h2>
            <span className="text-xs text-muted-foreground">Selected range: {range}</span>
          </div>
          <div className="divide-y divide-border/70">
            {cards.map(([label, value]) => (
              <div key={label} className="flex items-center justify-between py-3 text-sm">
                <span className="text-muted-foreground">{label}</span>
                <span className="font-semibold tabular-nums text-foreground">{value}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-3xl bg-zinc-900 p-6 text-white shadow-sm xl:col-span-4">
          <div>
            <span className="inline-flex rounded-full bg-white/10 px-3 py-1 text-[11px] font-medium text-white/80">
              Revenue Pulse
            </span>
            <h3 className="mt-4 text-2xl font-semibold tracking-tight">
              {m.cancelled} cancelled, {m.active} active
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-white/70">
              Providers: {m.providers}. Currency split: {m.revSplit}.
            </p>
          </div>
          <div className="mt-6 rounded-2xl bg-white/10 p-4">
            <p className="text-[11px] text-white/65">Captured revenue ({range})</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">₹{Math.round(m.revenue).toLocaleString("en-IN")}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
