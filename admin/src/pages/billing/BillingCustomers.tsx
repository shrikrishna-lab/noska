// Admin → Billing → Customers & Invoices: billing profiles, GSTIN, invoice history.
// All rows are live database records; invoice links open Stripe-hosted documents.
import { useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { DataTable } from "@/components/ui/DataTable";
import { Input } from "@/components/ui/input";
import { LoadingState } from "@/components/ui/LoadingState";
import { useBillingCustomers, useBillingInvoices, stripeDashboardUrl, type BillingInvoiceRow, type BillingCustomerRow } from "@/lib/billing-queries";

export function BillingCustomers() {
  const customers = useBillingCustomers();
  const invoices = useBillingInvoices();
  const [q, setQ] = useState("");

  if (customers.isLoading) return <LoadingState />;
  const rows = (customers.data ?? []).filter((c) =>
    !q || `${c.user_id} ${c.email ?? ""} ${c.name ?? ""}`.toLowerCase().includes(q.toLowerCase()));

  const customerCount = (customers.data ?? []).length;
  const invoiceList = invoices.data ?? [];
  const totalInvoiced = invoiceList.reduce((s, inv) => s + Number(inv.total ?? 0), 0);
  const gstinCount = (customers.data ?? []).filter((c) => Boolean(c.gstin)).length;

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Customers &amp; Invoices</h1>
          <p className="mt-1 text-sm text-muted-foreground">Billing profiles, tax IDs, and issued invoice documents</p>
        </div>
        <Input className="h-9 max-w-xs rounded-full px-4 text-xs" placeholder="Search customer…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-3xl border border-border/80 bg-gradient-to-br from-stone-100 via-amber-50/50 to-card dark:from-stone-900 dark:via-card dark:to-card p-5 shadow-xs">
          <p className="text-xs font-medium text-muted-foreground">Billing Profiles</p>
          <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums text-foreground">{customerCount}</p>
        </div>
        <div className="rounded-3xl border border-border/80 bg-gradient-to-br from-sky-50 via-indigo-50/40 to-card dark:from-sky-950/30 dark:via-card dark:to-card p-5 shadow-xs">
          <p className="text-xs font-medium text-muted-foreground">Total Invoiced</p>
          <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums text-foreground">{Math.round(totalInvoiced).toLocaleString("en-IN")}</p>
        </div>
        <div className="rounded-3xl border border-border/80 bg-gradient-to-br from-emerald-50 via-teal-50/40 to-card dark:from-emerald-950/30 dark:via-card dark:to-card p-5 shadow-xs">
          <p className="text-xs font-medium text-muted-foreground">With GSTIN</p>
          <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums text-foreground">{gstinCount}</p>
        </div>
      </div>

      <div className="rounded-3xl border border-border/80 bg-card p-5 shadow-xs space-y-4">
        <h2 className="text-base font-semibold text-foreground">Customers ({rows.length})</h2>
        <DataTable
          columns={[
            { key: "user_id", label: "User", render: (r: BillingCustomerRow) => <span className="font-mono text-xs">{r.user_id.slice(0, 14)}…</span> },
            { key: "email", label: "Email", render: (r: BillingCustomerRow) => r.email ?? "—" },
            {
              key: "provider_customer_id", label: "Stripe customer", render: (r: BillingCustomerRow) => {
                const url = stripeDashboardUrl("customers", r.provider_customer_id);
                return url
                  ? <a href={url} target="_blank" rel="noreferrer" className="font-mono text-xs text-blue-600 underline">{r.provider_customer_id}</a>
                  : <span className="font-mono text-xs">{r.provider_customer_id ?? "—"}</span>;
              }, hideOnMobile: true,
            },
            { key: "billing_country", label: "Country", render: (r: BillingCustomerRow) => r.billing_country ?? "—" },
            { key: "gstin", label: "GSTIN", render: (r: BillingCustomerRow) => <span className="font-mono text-xs">{r.gstin ?? "—"}</span>, hideOnMobile: true },
            { key: "created_at", label: "Since", sortable: true, render: (r: BillingCustomerRow) => new Date(r.created_at).toLocaleDateString("en-IN") },
          ]}
          data={rows}
          rowKey={(r) => r.id}
          emptyMessage="No customers yet."
        />
      </div>

      <div className="rounded-3xl border border-border/80 bg-card p-5 shadow-xs space-y-4">
        <h2 className="text-base font-semibold text-foreground">Invoices ({invoiceList.length})</h2>
        <DataTable
          columns={[
            { key: "invoice_number", label: "Number", render: (r: BillingInvoiceRow) => <span className="font-mono">{r.invoice_number ?? "—"}</span> },
            { key: "status", label: "Status", render: (r: BillingInvoiceRow) => r.status ?? "—" },
            { key: "total", label: "Total", className: "text-right", render: (r: BillingInvoiceRow) => `${r.currency ?? ""} ${Number(r.total).toLocaleString("en-IN")}` },
            {
              key: "invoice_url", label: "Documents", render: (r: BillingInvoiceRow) => (
                <span className="space-x-2 text-xs">
                  {r.invoice_url ? <a href={r.invoice_url} target="_blank" rel="noreferrer" className="text-blue-600 underline">View</a> : <span className="text-muted-foreground">—</span>}
                  {r.pdf_url ? <a href={r.pdf_url} target="_blank" rel="noreferrer" className="text-blue-600 underline">PDF</a> : null}
                </span>
              ),
            },
            { key: "issued_at", label: "Issued", render: (r: BillingInvoiceRow) => (r.issued_at ? new Date(r.issued_at).toLocaleDateString("en-IN") : "—") },
          ]}
          data={invoiceList.slice(0, 100)}
          rowKey={(r) => r.id}
          emptyMessage="No invoices."
        />
      </div>
    </div>
  );
}
