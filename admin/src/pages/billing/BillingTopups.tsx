// Admin → Billing → AI Top-ups (§11): credit pack products + purchases. Fully configurable.
import { useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { DataTable } from "@/components/ui/DataTable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LoadingState } from "@/components/ui/LoadingState";
import { useTopupProducts, useTopupPurchases, useCreateTopupProduct, useUpdateTopupProduct, useDeleteTopupProduct } from "@/lib/billing-queries";
import toast from "react-hot-toast";

export function BillingTopups() {
  const products = useTopupProducts();
  const purchases = useTopupPurchases();
  const create = useCreateTopupProduct();
  const update = useUpdateTopupProduct();
  const remove = useDeleteTopupProduct();
  const [form, setForm] = useState({ name: "", slug: "", credits: "500", price: "99", currency: "INR", expiry_days: "30" });
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  async function onCreate() {
    if (!form.name.trim() || !form.slug.trim()) { toast.error("Name and slug required"); return; }
    try {
      await create.mutateAsync({
        name: form.name.trim(), slug: form.slug.trim().toLowerCase(),
        credits: Number(form.credits), price: Number(form.price),
        currency: form.currency.toUpperCase(), expiry_days: Number(form.expiry_days),
      });
      toast.success("Top-up product created — live on the billing page");
      setForm({ name: "", slug: "", credits: "500", price: "99", currency: "INR", expiry_days: "30" });
    } catch { toast.error("Create failed"); }
  }

  if (products.isLoading) return <LoadingState />;

  const packList = products.data ?? [];
  const purchaseList = purchases.data ?? [];

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">AI Credit Top-ups</h1>
        <p className="mt-1 text-sm text-muted-foreground">Credit packs users can purchase; prices, credits, and expiry are live-configurable</p>
      </div>

      {/* Top pack deck */}
      {packList.length > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {packList.slice(0, 4).map((pack, idx) => {
            const surface =
              idx % 3 === 0
                ? "from-stone-100 via-amber-50/50 to-card dark:from-stone-900 dark:via-card dark:to-card"
                : idx % 3 === 1
                ? "from-sky-50 via-indigo-50/40 to-card dark:from-sky-950/30 dark:via-card dark:to-card"
                : "from-emerald-50 via-teal-50/40 to-card dark:from-emerald-950/30 dark:via-card dark:to-card";
            return (
              <div key={pack.id} className={`rounded-3xl border border-border/80 bg-gradient-to-br ${surface} p-5 shadow-xs`}>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-foreground">{pack.name}</span>
                  <Badge variant={pack.is_active ? "success" : "secondary"} className="rounded-full text-[10px]">
                    {pack.is_active ? "Active" : "Inactive"}
                  </Badge>
                </div>
                <p className="mt-4 text-3xl font-semibold tracking-tight tabular-nums text-foreground">
                  {pack.currency} {pack.price}
                </p>
                <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                  {Number(pack.credits).toLocaleString("en-IN")} credits
                </p>
              </div>
            );
          })}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="rounded-3xl border-border/80 shadow-xs">
          <CardHeader><CardTitle className="text-base font-semibold">New Credit Pack</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1"><Label className="text-xs">Name</Label><Input value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="Starter Pack" /></div>
            <div className="space-y-1"><Label className="text-xs">Slug</Label><Input value={form.slug} onChange={(e) => set("slug", e.target.value)} placeholder="ai-credits-500" /></div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1"><Label className="text-xs">Credits</Label><Input type="number" value={form.credits} onChange={(e) => set("credits", e.target.value)} /></div>
              <div className="space-y-1"><Label className="text-xs">Price</Label><Input type="number" value={form.price} onChange={(e) => set("price", e.target.value)} /></div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1"><Label className="text-xs">Currency</Label><Input value={form.currency} onChange={(e) => set("currency", e.target.value)} /></div>
              <div className="space-y-1"><Label className="text-xs">Expiry (days)</Label><Input type="number" value={form.expiry_days} onChange={(e) => set("expiry_days", e.target.value)} /></div>
            </div>
            <Button onClick={onCreate} disabled={create.isPending} className="w-full rounded-full text-xs">Create pack</Button>
          </CardContent>
        </Card>

        <div className="space-y-5 lg:col-span-2">
          <div className="rounded-3xl border border-border/80 bg-card p-5 shadow-xs space-y-3">
            <h2 className="text-base font-semibold text-foreground">Configured Packs ({packList.length})</h2>
            <DataTable
              columns={[
                { key: "name", label: "Pack", render: (r) => r.name },
                { key: "credits", label: "Credits", render: (r) => Number(r.credits).toLocaleString("en-IN") },
                { key: "price", label: "Price", render: (r) => `${r.currency} ${r.price}` },
                { key: "is_active", label: "Active", render: (r) => <Badge variant={r.is_active ? "success" : "secondary"}>{r.is_active ? "yes" : "no"}</Badge> },
                { key: "id", label: "", render: (r) => (
                  <div className="flex items-center gap-1.5">
                    <Button size="sm" variant="outline" className="h-7 rounded-full text-xs" onClick={async () => {
                      try { await update.mutateAsync({ id: r.id, patch: { is_active: !r.is_active }, reason: "admin toggle" }); toast.success("Updated"); }
                      catch { toast.error("Update failed"); }
                    }}>{r.is_active ? "Disable" : "Enable"}</Button>
                    <Button size="sm" variant="outline" className="h-7 rounded-full text-xs text-destructive" onClick={async () => {
                      if (!window.confirm(`Deactivate top-up pack "${r.name}"?`)) return;
                      try { await remove.mutateAsync({ id: r.id, reason: "admin deactivated" }); toast.success("Pack deactivated"); }
                      catch { toast.error("Deactivate failed"); }
                    }}>Deactivate</Button>
                  </div>
                ) },
              ]}
              data={packList}
              rowKey={(r) => r.id}
              emptyMessage="No packs."
            />
          </div>

          <div className="rounded-3xl border border-border/80 bg-card p-5 shadow-xs space-y-3">
            <h2 className="text-base font-semibold text-foreground">Recent Purchases ({purchaseList.length})</h2>
            <DataTable
              columns={[
                { key: "user_id", label: "User", render: (r) => <span className="font-mono text-xs">{r.user_id.slice(0, 14)}…</span> },
                { key: "credits_granted", label: "Granted", render: (r) => `${r.credits_used ?? 0} / ${r.credits_granted ?? 0} used` },
                { key: "status", label: "Status", render: (r) => <Badge variant={r.status === "granted" ? "success" : "secondary"}>{r.status}</Badge> },
                { key: "expires_at", label: "Expires", render: (r) => (r.expires_at ? new Date(r.expires_at).toLocaleDateString("en-IN") : "—") },
              ]}
              data={purchaseList.slice(0, 100)}
              rowKey={(r) => r.id}
              emptyMessage="No purchases."
            />
          </div>
        </div>
      </div>
    </div>
  );
}
