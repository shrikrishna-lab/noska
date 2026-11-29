// Admin → Billing → Failed Payments: every failed/past-due signal in one place.
import { useMemo } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { DataTable } from "@/components/ui/DataTable";
import { Badge } from "@/components/ui/badge";
import { LoadingState } from "@/components/ui/LoadingState";
import { EmptyState } from "@/components/ui/EmptyState";
import { useBillingPayments, useBillingSubscriptions } from "@/lib/billing-queries";

export function BillingFailed() {
  const pays = useBillingPayments();
  const subs = useBillingSubscriptions();

  const rows = useMemo(() => {
    const failed = (pays.data ?? []).filter((p) => p.status === "failed");
    const pastDue = (subs.data ?? []).filter((s) => s.status === "past_due" || s.status === "unpaid");
    return {
      failed,
      pastDue: pastDue.filter((s) => !failed.some((f) => f.subscription_id === s.id)),
    };
  }, [pays.data, subs.data]);

  if (pays.isLoading || subs.isLoading) return <LoadingState />;
  if (!rows.failed.length && !rows.pastDue.length) {
    return (
      <div className="p-6 space-y-6">
        <PageHeader title="Failed Payments" description="Failed charges and past-due subscriptions." />
        <EmptyState title="All clear" description="No failed payments or past-due subscriptions." />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Failed Payments &amp; Dunning</h1>
        <p className="mt-1 text-sm text-muted-foreground">Failed charges and past-due subscriptions with grace state</p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-3xl border border-rose-200/70 bg-rose-50/70 dark:bg-rose-950/20 p-5">
          <p className="text-xs font-medium text-muted-foreground">Failed Charges</p>
          <p className="mt-2 text-3xl font-semibold tabular-nums text-rose-600">{rows.failed.length}</p>
        </div>
        <div className="rounded-3xl border border-amber-200/70 bg-amber-50/70 dark:bg-amber-950/20 p-5">
          <p className="text-xs font-medium text-muted-foreground">Past-Due Subscriptions</p>
          <p className="mt-2 text-3xl font-semibold tabular-nums text-amber-600">{rows.pastDue.length}</p>
        </div>
      </div>

      <div className="rounded-3xl border border-border/80 bg-card p-5 shadow-xs space-y-3">
        <h2 className="text-base font-semibold text-foreground">Failed Charges ({rows.failed.length})</h2>
        <DataTable
          columns={[
            { key: "user_id", label: "User", render: (r) => <span className="font-mono text-xs">{r.user_id.slice(0, 14)}…</span> },
            { key: "amount", label: "Amount", className: "text-right", render: (r) => `₹${Number(r.amount).toLocaleString("en-IN")}` },
            { key: "failure_code", label: "Code", render: (r) => <span className="font-mono text-xs">{r.failure_code ?? "—"}</span> },
            { key: "failure_message", label: "Reason", render: (r) => <span className="max-w-xs truncate text-xs">{r.failure_message ?? "—"}</span> },
            { key: "created_at", label: "Date", sortable: true, render: (r) => new Date(r.created_at).toLocaleDateString("en-IN") },
          ]}
          data={rows.failed}
          rowKey={(r) => r.id}
          emptyMessage="No failed charges."
        />
      </div>

      <div className="rounded-3xl border border-border/80 bg-card p-5 shadow-xs space-y-3">
        <h2 className="text-base font-semibold text-foreground">Past Due ({rows.pastDue.length})</h2>
        <DataTable
          columns={[
            { key: "user_id", label: "User", render: (r) => <span className="font-mono text-xs">{r.user_id.slice(0, 14)}…</span> },
            { key: "status", label: "Status", render: (r) => <Badge variant="warning">{r.status}</Badge> },
            { key: "grace_period_until", label: "Grace until", render: (r) => (r.grace_period_until ? new Date(r.grace_period_until).toLocaleDateString("en-IN") : "—") },
            { key: "current_period_end", label: "Period end", render: (r) => (r.current_period_end ? new Date(r.current_period_end).toLocaleDateString("en-IN") : "—") },
          ]}
          data={rows.pastDue}
          rowKey={(r) => r.id}
          emptyMessage="No past-due subscriptions."
        />
      </div>
    </div>
  );
}
