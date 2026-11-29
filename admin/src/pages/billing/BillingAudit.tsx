// Admin → Billing → Audit (§50): who changed what, when, why.
import { PageHeader } from "@/components/ui/PageHeader";
import { DataTable } from "@/components/ui/DataTable";
import { LoadingState } from "@/components/ui/LoadingState";
import { useBillingAudit } from "@/lib/billing-queries";

export function BillingAudit() {
  const audit = useBillingAudit();
  if (audit.isLoading) return <LoadingState />;
  const rows = audit.data ?? [];

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Billing Audit Logs</h1>
          <p className="mt-1 text-sm text-muted-foreground">Every admin and billing mutation: actor, target, and reason</p>
        </div>
        <span className="inline-flex h-9 items-center rounded-full border border-border/80 bg-card px-4 text-xs font-medium tabular-nums text-foreground">
          {rows.length} entries
        </span>
      </div>

      <div className="rounded-3xl border border-border/80 bg-card p-5 shadow-xs">
        <DataTable
          columns={[
            {
              key: "action",
              label: "Action",
              sortable: true,
              render: (r) => {
                const act = String(r.action || "").toLowerCase();
                const tone = act.includes("delete") || act.includes("cancel")
                  ? "bg-rose-500/10 text-rose-700"
                  : act.includes("create") || act.includes("grant")
                  ? "bg-emerald-500/10 text-emerald-700"
                  : "bg-sky-500/10 text-sky-700";
                const dot = act.includes("delete") || act.includes("cancel")
                  ? "bg-rose-500"
                  : act.includes("create") || act.includes("grant")
                  ? "bg-emerald-500"
                  : "bg-sky-500";
                return (
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium font-mono ${tone}`}>
                    <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
                    {r.action}
                  </span>
                );
              },
            },
            { key: "entity_type", label: "Entity", render: (r) => `${r.entity_type}:${r.entity_id.slice(0, 8)}…` },
            { key: "target_user_id", label: "Target user", render: (r) => <span className="font-mono text-xs">{(r.target_user_id ?? "—").slice(0, 14)}</span> },
            { key: "reason", label: "Reason", render: (r) => <span className="max-w-xs truncate text-xs">{r.reason ?? "—"}</span> },
            { key: "created_at", label: "Date & Time", sortable: true, render: (r) => <span className="text-xs tabular-nums text-muted-foreground">{new Date(r.created_at).toLocaleString("en-IN")}</span> },
          ]}
          data={rows}
          rowKey={(r) => r.id}
          emptyMessage="No audit entries yet."
        />
      </div>
    </div>
  );
}
