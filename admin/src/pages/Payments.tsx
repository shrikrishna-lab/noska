import { useState } from "react";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { PageHeader } from "@/components/ui/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { usePayments, useRealtimeInvalidate } from "@/lib/queries";
import { formatRelativeTime, formatCurrency } from "@/lib/utils";
import { LoadingState } from "@/components/ui/LoadingState";
import { EmptyState } from "@/components/ui/EmptyState";
import { DollarSign, TrendingUp, AlertCircle, Download } from "lucide-react";
import { downloadCSV } from "@/lib/utils";
import type { DbPayment } from "@/lib/queries";

const statusColors: Record<string, "success" | "warning" | "destructive" | "secondary"> = {
  succeeded: "success", refunded: "warning", failed: "destructive", pending: "secondary",
};

export function Payments() {
  const { data: payments, isLoading } = usePayments();
  useRealtimeInvalidate(["admin", "payments"], "payments");

  const totalRevenue = payments?.filter((p) => p.status === "succeeded").reduce((sum, p) => sum + (p.amount ?? 0), 0) ?? 0;
  const totalRefunded = payments?.filter((p) => p.status === "refunded").reduce((sum, p) => sum + (p.amount ?? 0), 0) ?? 0;
  const failedCount = payments?.filter((p) => p.status === "failed").length ?? 0;
  const successRate = payments && payments.length > 0
    ? ((payments.filter((p) => p.status === "succeeded").length / payments.length) * 100).toFixed(1)
    : "0.0";

  const columns: Column<DbPayment>[] = [
    {
      key: "customer_name", label: "Customer", sortable: true,
      render: (row) => (
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 rounded-full bg-gradient-to-br from-green-500 to-emerald-500 flex items-center justify-center text-white text-xs font-bold shrink-0">
            {row.customer_name?.charAt(0)?.toUpperCase() || "?"}
          </div>
          <span className="font-medium">{row.customer_name}</span>
        </div>
      ),
    },
    {
      key: "amount", label: "Amount", sortable: true, className: "text-right",
      render: (row) => <span className="font-medium font-mono">{formatCurrency(row.amount ?? 0)}</span>,
    },
    {
      key: "status", label: "Status", sortable: true,
      render: (row) => <Badge variant={statusColors[row.status] ?? "secondary"}>{row.status}</Badge>,
    },
    { key: "method", label: "Method", sortable: true, render: (row) => row.method || "—", hideOnMobile: true },
    { key: "paid_at", label: "Date", sortable: true, render: (row) => row.paid_at ? <span className="text-muted-foreground">{formatRelativeTime(row.paid_at)}</span> : "—", hideOnMobile: true },
    {
      key: "id", label: "Actions", className: "w-[80px]",
      render: (row) => (
        <div className="flex items-center gap-1">
          {row.status === "succeeded" && (
            <Button variant="ghost" size="sm" className="text-xs h-7 text-amber-600 hover:text-amber-700">Refund</Button>
          )}
        </div>
      ),
    },
  ];

  if (isLoading) return <div className="p-6"><PageHeader title="Payments" description="View all payment transactions" /><LoadingState count={4} /></div>;

  const succeededCount = payments?.filter((p) => p.status === "succeeded").length ?? 0;

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Payments</h1>
          <p className="mt-1 text-sm text-muted-foreground">View and export all payment transactions</p>
        </div>
        {payments && payments.length > 0 && (
          <Button
            variant="outline"
            size="sm"
            className="h-9 rounded-full bg-foreground px-4 text-xs font-medium text-background hover:bg-foreground/90 hover:text-background"
            onClick={() => downloadCSV("payments.csv", payments as any)}
          >
            <Download className="mr-1.5 h-3.5 w-3.5" /> Export CSV
          </Button>
        )}
      </div>

      {/* Portfolio-style top strip */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="rounded-3xl border border-border/80 bg-gradient-to-br from-sky-50 via-card to-emerald-50/70 p-6 shadow-xs dark:from-sky-950/35 dark:via-card dark:to-emerald-950/20 xl:col-span-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Gross collected revenue</span>
            <span className="rounded-full bg-background/80 px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-foreground border border-border/60">
              {payments?.length ?? 0} transactions
            </span>
          </div>
          <p className="mt-3 text-4xl font-semibold tracking-tight tabular-nums text-foreground">
            {formatCurrency(totalRevenue)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground tabular-nums">
            Success rate {successRate}% across {succeededCount} captured payments
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 xl:col-span-7">
          <div className="flex flex-col justify-between rounded-3xl bg-violet-50/85 dark:bg-violet-950/25 border border-violet-200/50 dark:border-violet-800/30 p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-muted-foreground">Succeeded</p>
              <DollarSign className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-4 text-3xl font-semibold tracking-tight tabular-nums text-foreground">{succeededCount}</p>
            <p className="mt-2 text-xs text-emerald-700 dark:text-emerald-400">Settled charges</p>
          </div>
          <div className="flex flex-col justify-between rounded-3xl bg-emerald-50/85 dark:bg-emerald-950/25 border border-emerald-200/50 dark:border-emerald-800/30 p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-muted-foreground">Refunded</p>
              <TrendingUp className="h-4 w-4 text-amber-600" />
            </div>
            <p className="mt-4 text-3xl font-semibold tracking-tight tabular-nums text-foreground">{formatCurrency(totalRefunded)}</p>
            <p className="mt-2 text-xs text-muted-foreground">Returned to customers</p>
          </div>
          <div className="flex flex-col justify-between rounded-3xl bg-amber-50/85 dark:bg-amber-950/25 border border-amber-200/50 dark:border-amber-800/30 p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-muted-foreground">Failed</p>
              <AlertCircle className="h-4 w-4 text-rose-600" />
            </div>
            <p className="mt-4 text-3xl font-semibold tracking-tight tabular-nums text-foreground">{failedCount}</p>
            <p className="mt-2 text-xs text-rose-600">Declined or errored</p>
          </div>
        </div>
      </div>

      <div className="rounded-3xl border border-border/80 bg-card p-4 sm:p-5 shadow-xs">
        {payments && payments.length > 0 ? (
          <DataTable columns={columns} data={payments} searchPlaceholder="Search payments..." />
        ) : (
          <EmptyState title="No payments" description="Payment transactions will appear here once customers start paying." icon={DollarSign} />
        )}
      </div>
    </div>
  );
}
