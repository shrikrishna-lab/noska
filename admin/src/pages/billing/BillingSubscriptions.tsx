// Admin → Billing → Subscriptions & Transactions: searchable/filterable table + grant + cancel + CSV export.
import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { PageHeader } from "@/components/ui/PageHeader";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LoadingState } from "@/components/ui/LoadingState";
import {
  useBillingSubscriptions,
  useBillingPayments,
  useBillingPlans,
  useAdminCancelSubscription,
  useAdminGrantSubscription,
  downloadCSV,
  stripeDashboardUrl,
  type BillingPaymentRow,
  type BillingSubRow,
  type BillingPlanRow,
} from "@/lib/billing-queries";
import { useUsers } from "@/lib/queries";
import toast from "react-hot-toast";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Plus, X } from "lucide-react";

const STATUS_FILTERS = ["all", "paid", "failed", "refunded", "pending", "past_due", "cancelled"] as const;

export function BillingSubscriptions() {
  const subs = useBillingSubscriptions();
  const pays = useBillingPayments();
  const plans = useBillingPlans();
  const { data: users } = useUsers();
  const cancel = useAdminCancelSubscription();
  const grantSub = useAdminGrantSubscription();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<(typeof STATUS_FILTERS)[number]>("all");
  const [atPeriodEnd, setAtPeriodEnd] = useState(true);
  const [grantOpen, setGrantOpen] = useState(false);
  const [grantUser, setGrantUser] = useState("");
  const [grantPlan, setGrantPlan] = useState("");
  const [grantStatus, setGrantStatus] = useState("active");

  const planName = (id: string | null) => (plans.data ?? []).find((p) => p.id === id)?.name ?? (id ? id.slice(0, 8) : "—");

  const rows = useMemo(() => {
    const list = (pays.data ?? []).map((p) => {
      const s = (subs.data ?? []).find((x) => x.id === p.subscription_id);
      return { ...p, plan_status: s?.status ?? null, billing_cycle: s?.billing_cycle ?? null };
    });
    return list.filter((p) => {
      if (status !== "all") {
        const st = (p.status ?? "").toLowerCase();
        if (status === "paid" && !(st === "paid" || st === "captured")) return false;
        else if (status !== "paid" && st !== status && (p.plan_status ?? "") !== status) return false;
      }
      if (q) {
        const hay = `${p.user_id} ${p.provider_payment_id ?? ""} ${p.provider_order_id ?? ""} ${p.payment_method ?? ""}`.toLowerCase();
        if (!hay.includes(q.toLowerCase())) return false;
      }
      return true;
    });
  }, [pays.data, subs.data, q, status]);

  const columns: Column<BillingPaymentRow & { plan_status: string | null; billing_cycle: string | null }>[] = [
    { key: "user_id", label: "User", sortable: true, render: (r) => <span className="font-mono text-xs">{r.user_id.slice(0, 12)}…</span> },
    { key: "amount", label: "Amount", sortable: true, className: "text-right", render: (r) => `${r.currency ?? ""} ${Number(r.amount).toLocaleString("en-IN")}` },
    { key: "status", label: "Status", sortable: true, render: (r) => <Badge variant={r.status === "captured" || r.status === "paid" ? "success" : r.status === "failed" ? "destructive" : "secondary"}>{r.status}</Badge> },
    { key: "payment_method", label: "Provider", render: (r) => <span className="text-xs">{r.payment_method ?? "—"}</span>, hideOnMobile: true },
    {
      key: "provider_payment_id", label: "Payment ID", render: (r) => {
        const url = stripeDashboardUrl("payments", r.provider_payment_id);
        return url
          ? <a href={url} target="_blank" rel="noreferrer" className="font-mono text-xs text-blue-600 underline">{r.provider_payment_id}</a>
          : <span className="font-mono text-xs">{r.provider_payment_id ?? "—"}</span>;
      }, hideOnMobile: true,
    },
    { key: "provider_order_id", label: "Order ID", render: (r) => <span className="font-mono text-xs">{(r.provider_order_id ?? "").slice(0, 18) || "—"}</span>, hideOnMobile: true },
    { key: "created_at", label: "Date", sortable: true, render: (r) => new Date(r.created_at).toLocaleDateString("en-IN") },
  ];

  if (subs.isLoading || pays.isLoading) return <LoadingState />;

  const subList = subs.data ?? [];
  const payList = pays.data ?? [];
  const stageCounts = [
    { key: "all", label: "All transactions", count: payList.length, tone: "border-t-emerald-500" },
    { key: "paid", label: "Paid", count: payList.filter((p) => p.status === "paid" || p.status === "captured").length, tone: "border-t-sky-500" },
    { key: "pending", label: "Pending", count: payList.filter((p) => p.status === "pending").length, tone: "border-t-amber-500" },
    { key: "past_due", label: "Past due", count: payList.filter((p) => p.status === "past_due").length, tone: "border-t-orange-500" },
    { key: "failed", label: "Failed / Refunded", count: payList.filter((p) => p.status === "failed" || p.status === "refunded").length, tone: "border-t-rose-500" },
  ] as const;

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Subscriptions &amp; Transactions</h1>
          <p className="mt-1 text-sm text-muted-foreground">Search, filter, grant, cancel, and export every billing transaction</p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            className="h-9 rounded-full px-4 text-xs"
            onClick={() => { downloadCSV("billing-transactions.csv", rows as unknown as Array<Record<string, unknown>>); toast.success("Exported"); }}
          >
            Export CSV
          </Button>
          <Button size="sm" onClick={() => setGrantOpen(true)} className="h-9 rounded-full bg-foreground px-4 text-xs text-background hover:bg-foreground/90">
            <Plus className="mr-1.5 h-3.5 w-3.5" /> Grant Subscription
          </Button>
        </div>
      </div>

      {/* 5-stage horizontal stepper cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {stageCounts.map((st, idx) => {
          const isActive = status === st.key;
          return (
            <button
              key={st.key}
              type="button"
              onClick={() => setStatus(st.key === "failed" ? "failed" : st.key)}
              className={`rounded-2xl border border-t-4 ${st.tone} bg-card p-4 text-left shadow-xs transition-[box-shadow,border-color] hover:shadow-sm ${
                isActive ? "ring-2 ring-primary/25" : "border-border/80"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">{st.label}</span>
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-muted text-[10px] font-semibold tabular-nums text-muted-foreground">
                  {idx + 1}
                </span>
              </div>
              <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums text-foreground">{st.count}</p>
            </button>
          );
        })}
      </div>

      <div className="rounded-3xl border border-border/80 bg-card p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Input className="h-8 max-w-xs text-xs" placeholder="Search user, payment, order…" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="flex flex-wrap gap-1.5">
            {STATUS_FILTERS.map((s) => (
              <Button
                key={s}
                size="sm"
                variant={status === s ? "default" : "outline"}
                className="h-7 rounded-full text-xs capitalize"
                onClick={() => setStatus(s)}
              >
                {s.replace("_", " ")}
              </Button>
            ))}
          </div>
        </div>
        <DataTable columns={columns} data={rows} rowKey={(r) => r.id} emptyMessage="No transactions match." />
      </div>

      <div className="rounded-3xl border border-border/80 bg-card p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-foreground">Active &amp; Historical Subscriptions ({subList.length})</h2>
        </div>
        <DataTable
          columns={[
            { key: "user_id", label: "User", render: (r: BillingSubRow) => <span className="font-mono text-xs">{r.user_id.slice(0, 12)}…</span> },
            { key: "plan_id", label: "Plan", render: (r: BillingSubRow) => planName(r.plan_id) },
            { key: "status", label: "Status", render: (r: BillingSubRow) => <Badge variant={r.status === "active" ? "success" : r.status === "past_due" || r.status === "unpaid" ? "warning" : "secondary"}>{r.status}</Badge> },
            { key: "provider", label: "Provider", render: (r: BillingSubRow) => <span className="text-xs">{r.provider ?? "—"}</span>, hideOnMobile: true },
            {
              key: "provider_subscription_id", label: "Provider sub", render: (r: BillingSubRow) => {
                const url = r.provider === "stripe" ? stripeDashboardUrl("subscriptions", r.provider_subscription_id) : null;
                const short = (r.provider_subscription_id ?? "").slice(0, 16) || "—";
                return url
                  ? <a href={url} target="_blank" rel="noreferrer" className="font-mono text-xs text-blue-600 underline">{short}</a>
                  : <span className="font-mono text-xs">{short}</span>;
              }, hideOnMobile: true,
            },
            { key: "billing_cycle", label: "Cycle", render: (r: BillingSubRow) => r.billing_cycle ?? "—" },
            { key: "amount", label: "Amount", className: "text-right", render: (r: BillingSubRow) => `${r.currency ?? ""} ${Number(r.amount ?? 0).toLocaleString("en-IN")}` },
            {
              key: "trial_end", label: "Trial / flags", render: (r: BillingSubRow) => (
                <span className="text-xs">
                  {r.status === "trialing" && r.trial_end ? `trial → ${new Date(r.trial_end).toLocaleDateString("en-IN")}` : "—"}
                  {r.cancel_at_period_end ? <><br /><span className="text-amber-600">cancels {r.current_period_end ? new Date(r.current_period_end).toLocaleDateString("en-IN") : ""}</span></> : null}
                  {r.scheduled_plan_id ? <><br /><span className="text-blue-600">→ {planName(r.scheduled_plan_id)} at period end</span></> : null}
                </span>
              ), hideOnMobile: true,
            },
            { key: "current_period_end", label: "Period end", render: (r: BillingSubRow) => (r.current_period_end ? new Date(r.current_period_end).toLocaleDateString("en-IN") : "—") },
          ]}
          data={subList.slice(0, 100)}
          rowKey={(r) => r.id}
          emptyMessage="No subscriptions."
        />
        <SubscriptionActions onCancel={async (id, reason, atPeriodEnd) => {
          try { await cancel.mutateAsync({ id, at_period_end: atPeriodEnd, reason }); toast.success(atPeriodEnd ? "Subscription set to cancel at period end" : "Subscription canceled immediately"); }
          catch { toast.error("Cancel failed"); }
        }} atPeriodEnd={atPeriodEnd} setAtPeriodEnd={setAtPeriodEnd} />
      </div>

      {grantOpen && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm" onClick={() => setGrantOpen(false)}>
          <Card className="w-full max-w-md mx-4" onClick={(e) => e.stopPropagation()}>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">Grant Subscription</CardTitle>
              <Button variant="ghost" size="icon" onClick={() => setGrantOpen(false)}><X className="h-4 w-4" /></Button>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1">
                <Label>User</Label>
                <select value={grantUser} onChange={(e) => setGrantUser(e.target.value)} className="h-9 w-full rounded-md border bg-background px-2.5 text-sm">
                  <option value="">Select user…</option>
                  {(users ?? []).map((u) => (
                    <option key={u.id} value={(u as { user_id?: string }).user_id || u.id}>
                      {u.user_name || u.username || u.email || u.id} ({u.email || u.username || u.id.slice(0, 8)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label>Plan</Label>
                <select value={grantPlan} onChange={(e) => setGrantPlan(e.target.value)} className="h-9 w-full rounded-md border bg-background px-2.5 text-sm">
                  <option value="">Select plan…</option>
                  {(plans.data ?? []).map((p: BillingPlanRow) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label>Status</Label>
                <select value={grantStatus} onChange={(e) => setGrantStatus(e.target.value)} className="h-9 w-full rounded-md border bg-background px-2.5 text-sm">
                  <option value="active">Active</option>
                  <option value="trialing">Trialing</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => setGrantOpen(false)}>Cancel</Button>
                <Button
                  disabled={!grantUser || !grantPlan || grantSub.isPending}
                  onClick={async () => {
                    try {
                      await grantSub.mutateAsync({ user_id: grantUser, plan_id: grantPlan, status: grantStatus, amount: 0, currency: "usd", reason: "Admin granted subscription" });
                      toast.success("Subscription granted");
                      setGrantOpen(false);
                      setGrantUser("");
                      setGrantPlan("");
                    } catch (err) {
                      toast.error(err instanceof Error ? err.message : "Grant failed");
                    }
                  }}
                >
                  {grantSub.isPending ? "Granting..." : "Grant Subscription"}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>,
        document.body
      )}
    </div>
  );
}

function SubscriptionActions({ onCancel, atPeriodEnd, setAtPeriodEnd }: { onCancel: (id: string, reason: string, atPeriodEnd: boolean) => Promise<void>; atPeriodEnd: boolean; setAtPeriodEnd: (v: boolean) => void }) {
  const subs = useBillingSubscriptions();
  const [id, setId] = useState("");
  const [reason, setReason] = useState("");
  const subOptions = (subs.data ?? []).filter((s) => s.status !== "cancelled" && s.status !== "canceled");
  return (
    <div className="mt-4 flex max-w-2xl gap-2 flex-wrap items-end">
      <Select value={id} onValueChange={(v) => setId(v as string)}>
        <SelectTrigger className="h-9 w-[200px]">
          <SelectValue placeholder="Select subscription…" />
        </SelectTrigger>
        <SelectContent>
          {subOptions.map((s) => (
            <SelectItem key={s.id} value={s.id}>
              {s.plan_id?.slice(0, 8) ?? "plan"} · {s.status} · {s.user_id?.slice(0, 8)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Input placeholder="Reason (required)" value={reason} onChange={(e) => setReason(e.target.value)} className="flex-1" />
      <div className="flex items-center gap-2">
        <Switch checked={atPeriodEnd} onCheckedChange={setAtPeriodEnd} />
        <Label className="text-xs">Cancel at period end</Label>
      </div>
      <Button
        variant="destructive" disabled={!id || !reason}
        onClick={() => onCancel(id, reason, atPeriodEnd).then(() => { setId(""); setReason(""); })}
      >
        Cancel subscription
      </Button>
    </div>
  );
}
