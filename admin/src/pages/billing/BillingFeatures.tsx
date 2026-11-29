// Admin → Billing → Features (§28): central feature registry. No code deploy needed
// to change availability — assign features to plans from Plans & Features.
import { useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { DataTable } from "@/components/ui/DataTable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LoadingState } from "@/components/ui/LoadingState";
import { useFeatureCatalog, useCreateFeature, useUpdateFeature, useDeleteFeature } from "@/lib/billing-queries";
import toast from "react-hot-toast";

export function BillingFeatures() {
  const catalog = useFeatureCatalog();
  const create = useCreateFeature();
  const update = useUpdateFeature();
  const remove = useDeleteFeature();
  const [form, setForm] = useState({ feature_key: "", display_name: "", description: "", category: "general" });
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  async function onCreate() {
    if (!form.feature_key.trim() || !form.display_name.trim()) { toast.error("Key and name required"); return; }
    try {
      await create.mutateAsync({ ...form, feature_key: form.feature_key.trim().toLowerCase().replace(/\s+/g, "_") });
      toast.success("Feature registered — assign it to plans from Plans & Features");
      setForm({ feature_key: "", display_name: "", description: "", category: "general" });
    } catch { toast.error("Create failed"); }
  }

  if (catalog.isLoading) return <LoadingState />;

  const featureList = catalog.data ?? [];
  const betaCount = featureList.filter((f) => f.is_beta).length;
  const deprecatedCount = featureList.filter((f) => f.is_deprecated).length;

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Feature Catalog</h1>
        <p className="mt-1 text-sm text-muted-foreground">Central entitlement registry — rename, recategorize, or mark beta/deprecated</p>
      </div>

      <div className="rounded-3xl border border-border/80 bg-card p-4 sm:p-5 shadow-xs">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-border/70 bg-background/60 p-4">
            <p className="text-xs text-muted-foreground">Total Features</p>
            <p className="mt-1.5 text-2xl font-semibold tabular-nums">{featureList.length}</p>
          </div>
          <div className="rounded-2xl border border-border/70 bg-background/60 p-4">
            <p className="text-xs text-muted-foreground">Stable</p>
            <p className="mt-1.5 text-2xl font-semibold tabular-nums text-emerald-600">{featureList.length - betaCount - deprecatedCount}</p>
          </div>
          <div className="rounded-2xl border border-border/70 bg-background/60 p-4">
            <p className="text-xs text-muted-foreground">Beta</p>
            <p className="mt-1.5 text-2xl font-semibold tabular-nums text-amber-600">{betaCount}</p>
          </div>
          <div className="rounded-2xl border border-border/70 bg-background/60 p-4">
            <p className="text-xs text-muted-foreground">Deprecated</p>
            <p className="mt-1.5 text-2xl font-semibold tabular-nums text-rose-600">{deprecatedCount}</p>
          </div>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="rounded-3xl border-border/80 shadow-xs">
          <CardHeader><CardTitle className="text-base font-semibold">New Feature</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1"><Label className="text-xs">Key</Label><Input value={form.feature_key} onChange={(e) => set("feature_key", e.target.value)} placeholder="smart_links" /></div>
            <div className="space-y-1"><Label className="text-xs">Display name</Label><Input value={form.display_name} onChange={(e) => set("display_name", e.target.value)} placeholder="Smart Links" /></div>
            <div className="space-y-1"><Label className="text-xs">Description</Label><Input value={form.description} onChange={(e) => set("description", e.target.value)} /></div>
            <div className="space-y-1"><Label className="text-xs">Category</Label><Input value={form.category} onChange={(e) => set("category", e.target.value)} placeholder="ai" /></div>
            <Button onClick={onCreate} disabled={create.isPending} className="w-full rounded-full text-xs">Register Feature</Button>
          </CardContent>
        </Card>
        <div className="rounded-3xl border border-border/80 bg-card p-5 shadow-xs lg:col-span-2">
          <DataTable
            columns={[
              { key: "feature_key", label: "Key", render: (r) => <span className="font-mono">{r.feature_key}</span> },
              { key: "display_name", label: "Name", render: (r) => r.display_name },
              { key: "category", label: "Category", render: (r) => <Badge variant="secondary">{r.category ?? "general"}</Badge> },
              { key: "is_beta", label: "Beta", render: (r) => (
                <Button size="sm" variant={r.is_beta ? "default" : "outline"} onClick={async () => {
                  try { await update.mutateAsync({ id: r.id, patch: { is_beta: !r.is_beta }, reason: "admin toggle" }); toast.success("Updated"); }
                  catch { toast.error("Update failed"); }
                }}>{r.is_beta ? "beta" : "stable"}</Button>
              ) },
              { key: "is_deprecated", label: "Deprecated", render: (r) => (
                <Button size="sm" variant={r.is_deprecated ? "destructive" : "outline"} onClick={async () => {
                  try { await update.mutateAsync({ id: r.id, patch: { is_deprecated: !r.is_deprecated }, reason: "admin toggle" }); toast.success("Updated"); }
                  catch { toast.error("Update failed"); }
                }}>{r.is_deprecated ? "yes" : "no"}</Button>
              ) },
              { key: "id", label: "", render: (r) => (
                <Button size="sm" variant="outline" className="text-destructive" onClick={async () => {
                  if (!window.confirm(`Deprecate feature "${r.feature_key}"?`)) return;
                  try { await remove.mutateAsync({ id: r.id, reason: "admin deprecated" }); toast.success("Feature deprecated"); }
                  catch { toast.error("Deprecate failed"); }
                }}>Deprecate</Button>
              ) },
            ]}
            data={catalog.data ?? []}
            rowKey={(r) => r.id}
            emptyMessage="No features."
          />
        </div>
      </div>
    </div>
  );
}
