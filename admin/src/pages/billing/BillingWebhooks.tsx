// Admin → Billing → Webhooks: monitor Stripe + Razorpay events. Sanitized payloads, no secrets.
import { useMemo, useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { DataTable } from "@/components/ui/DataTable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LoadingState } from "@/components/ui/LoadingState";
import { Portal } from "@/components/ui/Portal";
import { useBillingWebhooks } from "@/lib/billing-queries";

export function BillingWebhooks() {
  const [filter, setFilter] = useState<string | undefined>(undefined);
  const [provider, setProvider] = useState<string | undefined>(undefined);
  const hooks = useBillingWebhooks(filter);
  const [selected, setSelected] = useState<string | null>(null);

  const rows = useMemo(
    () => (hooks.data ?? []).filter((h) => !provider || h.provider === provider),
    [hooks.data, provider],
  );

  if (hooks.isLoading) return <LoadingState />;
  const sel = rows.find((h) => h.id === selected);
  const sanitized = sel ? JSON.stringify(sanitize(sel.payload), null, 2).slice(0, 4000) : "";

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Webhook Monitor</h1>
          <p className="mt-1 text-sm text-muted-foreground">Stripe and Razorpay event deliveries — click any row to inspect payload</p>
        </div>
        <span className="inline-flex h-9 items-center rounded-full border border-border/80 bg-card px-4 text-xs font-medium tabular-nums text-foreground">
          {rows.length} deliveries
        </span>
      </div>

      <div className="rounded-3xl border border-border/80 bg-card p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center gap-2 border-b border-border/70 pb-4">
          {[undefined, "processed", "failed", "received", "processing"].map((s) => (
            <Button key={s ?? "all"} size="sm" variant={filter === s ? "default" : "outline"} className="h-8 rounded-full text-xs capitalize" onClick={() => setFilter(s)}>
              {s ?? "All statuses"}
            </Button>
          ))}
          <span className="mx-1 h-4 w-px bg-border" />
          {[undefined, "stripe", "razorpay"].map((p) => (
            <Button key={p ?? "all"} size="sm" variant={provider === p ? "default" : "outline"} className="h-8 rounded-full text-xs capitalize" onClick={() => setProvider(p)}>
              {p ?? "All providers"}
            </Button>
          ))}
        </div>

        <DataTable
          columns={[
            { key: "provider", label: "Provider", render: (r) => <span className="text-xs font-medium capitalize">{r.provider}</span> },
            { key: "event_type", label: "Event", render: (r) => <span className="font-mono text-xs">{r.event_type}</span> },
            {
              key: "processing_status",
              label: "Status",
              render: (r) => {
                const ok = r.processing_status === "processed";
                const bad = r.processing_status === "failed";
                return (
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    ok ? "bg-emerald-500/12 text-emerald-700" : bad ? "bg-rose-500/12 text-rose-700" : "bg-amber-500/12 text-amber-700"
                  }`}>
                    <span className={`h-1.5 w-1.5 rounded-full ${ok ? "bg-emerald-500" : bad ? "bg-rose-500" : "bg-amber-500"}`} />
                    {r.processing_status}
                  </span>
                );
              },
            },
            { key: "signature_valid", label: "Signature", render: (r) => (r.signature_valid ? "Valid" : "INVALID") },
            { key: "created_at", label: "Date & Time", sortable: true, render: (r) => <span className="text-xs tabular-nums text-muted-foreground">{new Date(r.created_at).toLocaleString("en-IN")}</span> },
            { key: "error_message", label: "Error", render: (r) => <span className="max-w-xs truncate text-xs text-muted-foreground">{r.error_message ?? "—"}</span> },
          ]}
          data={rows}
          rowKey={(r) => r.id}
          emptyMessage="No webhook events."
          onRowClick={(r) => setSelected(r.id)}
        />
      </div>
      {sel && (
        <Portal>
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setSelected(null)}>
            <div className="max-h-[80vh] w-full max-w-2xl overflow-auto rounded-2xl border bg-background p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <h2 className="font-mono text-sm font-semibold">{sel.event_type}</h2>
              <p className="text-xs text-muted-foreground">Event ID: {sel.event_id} · {new Date(sel.created_at).toLocaleString("en-IN")}</p>
              <pre className="mt-3 overflow-auto rounded-xl bg-muted p-3 font-mono text-xs">{sanitized}</pre>
              <Button className="mt-4 rounded-full" onClick={() => setSelected(null)}>Close</Button>
            </div>
          </div>
        </Portal>
      )}
    </div>
  );
}

function sanitize(payload: unknown): unknown {
  if (typeof payload !== "object" || payload === null) return payload;
  if (Array.isArray(payload)) return payload.map(sanitize);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(payload as Record<string, unknown>)) {
    if (/secret|signature|token|key|card|cvv|account/i.test(k)) { out[k] = "[redacted]"; continue; }
    out[k] = sanitize(v);
  }
  return out;
}
