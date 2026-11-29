// Admin → Billing → Coupons (§26): builder, KPIs, edit modal, and server-side validation.
import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { PageHeader } from "@/components/ui/PageHeader";
import { DataTable } from "@/components/ui/DataTable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LoadingState } from "@/components/ui/LoadingState";
import { useBillingCoupons, useCreateCoupon, useUpdateCoupon, useDeleteCoupon, type CouponRow } from "@/lib/billing-queries";
import { Copy, Pencil, Ticket, CheckCircle2, Hash, X } from "lucide-react";
import toast from "react-hot-toast";

export function BillingCoupons() {
  const coupons = useBillingCoupons();
  const create = useCreateCoupon();
  const update = useUpdateCoupon();
  const remove = useDeleteCoupon();
  const [form, setForm] = useState({ code: "", discount_type: "percentage", discount_value: "50", duration: "once", max_redemptions: "500", valid_until: "", minimum_amount: "0" });
  const [filter, setFilter] = useState<"all" | "active" | "inactive">("all");
  const [editing, setEditing] = useState<CouponRow | null>(null);
  const [editMax, setEditMax] = useState("");
  const [editValidUntil, setEditValidUntil] = useState("");
  const [editVal, setEditVal] = useState("");

  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const stats = useMemo(() => {
    const all = coupons.data ?? [];
    return {
      total: all.length,
      active: all.filter((c) => c.is_active).length,
      redemptions: all.reduce((s, c) => s + (c.redemption_count ?? 0), 0),
    };
  }, [coupons.data]);

  const filtered = useMemo(() => {
    const all = coupons.data ?? [];
    if (filter === "active") return all.filter((c) => c.is_active);
    if (filter === "inactive") return all.filter((c) => !c.is_active);
    return all;
  }, [coupons.data, filter]);

  async function onCreate() {
    if (!form.code.trim()) { toast.error("Code required"); return; }
    try {
      await create.mutateAsync({
        code: form.code.trim().toUpperCase(),
        discount_type: form.discount_type,
        discount_value: Number(form.discount_value),
        duration: form.duration,
        max_redemptions: form.max_redemptions ? Number(form.max_redemptions) : null,
        valid_until: form.valid_until || null,
        minimum_amount: Number(form.minimum_amount || 0),
        is_active: true,
      });
      toast.success(`Coupon ${form.code.toUpperCase()} created`);
      setForm({ code: "", discount_type: "percentage", discount_value: "50", duration: "once", max_redemptions: "500", valid_until: "", minimum_amount: "0" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Create failed");
    }
  }

  async function onSaveEdit() {
    if (!editing) return;
    try {
      await update.mutateAsync({
        id: editing.id,
        patch: {
          discount_value: Number(editVal || editing.discount_value),
          max_redemptions: editMax ? Number(editMax) : null,
          valid_until: editValidUntil || null,
        },
        reason: "admin edited coupon",
      });
      toast.success(`Updated ${editing.code}`);
      setEditing(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    }
  }

  if (coupons.isLoading) return <LoadingState />;

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Promo Codes &amp; Coupons</h1>
        <p className="mt-1 text-sm text-muted-foreground">Discount codes validated server-side at checkout</p>
      </div>

      <div className="rounded-3xl border border-border/80 bg-card p-4 sm:p-5 shadow-xs">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-border/70 bg-background/60 p-4">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground"><Ticket className="h-3.5 w-3.5" />Total Codes</div>
            <p className="mt-1.5 text-2xl font-semibold tabular-nums">{stats.total}</p>
          </div>
          <div className="rounded-2xl border border-border/70 bg-background/60 p-4">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />Active</div>
            <p className="mt-1.5 text-2xl font-semibold tabular-nums text-emerald-600">{stats.active}</p>
          </div>
          <div className="rounded-2xl border border-border/70 bg-background/60 p-4">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground"><Hash className="h-3.5 w-3.5 text-sky-500" />Redemptions</div>
            <p className="mt-1.5 text-2xl font-semibold tabular-nums">{stats.redemptions}</p>
          </div>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="rounded-3xl border-border/80 shadow-xs">
          <CardHeader><CardTitle className="text-base font-semibold">New Promo Code</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1"><Label>Code</Label><Input value={form.code} onChange={(e) => set("code", e.target.value.toUpperCase())} placeholder="NOSKA50" /></div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label>Type</Label>
                <select value={form.discount_type} onChange={(e) => set("discount_type", e.target.value)} className="h-9 w-full rounded-md border bg-background px-2.5 text-sm">
                  <option value="percentage">Percentage (%)</option>
                  <option value="fixed">Fixed (₹)</option>
                </select>
              </div>
              <div className="space-y-1"><Label>Value</Label><Input type="number" value={form.discount_value} onChange={(e) => set("discount_value", e.target.value)} /></div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label>Duration</Label>
                <select value={form.duration} onChange={(e) => set("duration", e.target.value)} className="h-9 w-full rounded-md border bg-background px-2.5 text-sm">
                  <option value="once">Once</option>
                  <option value="repeating">Repeating</option>
                  <option value="forever">Forever</option>
                </select>
              </div>
              <div className="space-y-1"><Label>Max redemptions</Label><Input type="number" value={form.max_redemptions} onChange={(e) => set("max_redemptions", e.target.value)} /></div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1"><Label>Valid until</Label><Input type="date" value={form.valid_until} onChange={(e) => set("valid_until", e.target.value)} /></div>
              <div className="space-y-1"><Label>Min amount (₹)</Label><Input type="number" value={form.minimum_amount} onChange={(e) => set("minimum_amount", e.target.value)} /></div>
            </div>
            <Button className="w-full" onClick={onCreate} disabled={create.isPending}>
              {create.isPending ? "Creating..." : "Create promo code"}
            </Button>
          </CardContent>
        </Card>
        <div className="lg:col-span-2 space-y-3">
          <div className="flex items-center gap-1.5">
            {(["all", "active", "inactive"] as const).map((f) => (
              <Button key={f} size="sm" variant={filter === f ? "default" : "outline"} className="h-7 text-xs capitalize" onClick={() => setFilter(f)}>
                {f}
              </Button>
            ))}
          </div>
          <DataTable
            columns={[
              {
                key: "code",
                label: "Code",
                render: (r) => (
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono font-semibold">{r.code}</span>
                    <button
                      type="button"
                      onClick={() => { void navigator.clipboard?.writeText(r.code); toast.success(`Copied ${r.code}`); }}
                      className="text-muted-foreground hover:text-foreground"
                      title="Copy code"
                    >
                      <Copy className="h-3 w-3" />
                    </button>
                  </div>
                ),
              },
              { key: "discount_value", label: "Discount", render: (r) => (r.discount_type === "percentage" ? `${r.discount_value}%` : `₹${r.discount_value}`) },
              { key: "duration", label: "Duration", render: (r) => <span className="capitalize text-xs text-muted-foreground">{r.duration}</span> },
              { key: "redemption_count", label: "Used", render: (r) => `${r.redemption_count ?? 0}${r.max_redemptions ? ` / ${r.max_redemptions}` : ""}` },
              { key: "valid_until", label: "Expires", render: (r) => (r.valid_until ? new Date(r.valid_until).toLocaleDateString() : "Never") },
              { key: "is_active", label: "Active", render: (r) => <Badge variant={r.is_active ? "success" : "secondary"}>{r.is_active ? "yes" : "no"}</Badge> },
              {
                key: "id",
                label: "",
                render: (r) => (
                  <div className="flex items-center gap-1">
                    <Button size="icon" variant="ghost" className="h-7 w-7" title="Edit coupon" onClick={() => {
                      setEditing(r);
                      setEditVal(String(r.discount_value));
                      setEditMax(r.max_redemptions != null ? String(r.max_redemptions) : "");
                      setEditValidUntil(r.valid_until ? r.valid_until.slice(0, 10) : "");
                    }}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button size="sm" variant="outline" className="h-7 text-xs" onClick={async () => {
                      try { await update.mutateAsync({ id: r.id, patch: { is_active: !r.is_active }, reason: "admin toggle" }); toast.success("Updated"); }
                      catch { toast.error("Update failed"); }
                    }}>{r.is_active ? "Disable" : "Enable"}</Button>
                    <Button size="sm" variant="outline" className="h-7 text-xs text-destructive" onClick={async () => {
                      if (!window.confirm(`Deactivate coupon "${r.code}"?`)) return;
                      try { await remove.mutateAsync({ id: r.id, reason: "admin deactivated" }); toast.success("Coupon deactivated"); }
                      catch { toast.error("Deactivate failed"); }
                    }}>Deactivate</Button>
                  </div>
                ),
              },
            ]}
            data={filtered}
            rowKey={(r) => r.id}
            searchPlaceholder="Search promo codes..."
            emptyMessage="No promo codes yet."
          />
        </div>
      </div>

      {editing && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm" onClick={() => setEditing(null)}>
          <Card className="w-full max-w-sm mx-4" onClick={(e) => e.stopPropagation()}>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">Edit {editing.code}</CardTitle>
              <Button variant="ghost" size="icon" onClick={() => setEditing(null)}><X className="h-4 w-4" /></Button>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1"><Label>Discount Value ({editing.discount_type === "percentage" ? "%" : "₹"})</Label><Input type="number" value={editVal} onChange={(e) => setEditVal(e.target.value)} /></div>
              <div className="space-y-1"><Label>Max Redemptions</Label><Input type="number" value={editMax} onChange={(e) => setEditMax(e.target.value)} placeholder="Unlimited" /></div>
              <div className="space-y-1"><Label>Valid Until</Label><Input type="date" value={editValidUntil} onChange={(e) => setEditValidUntil(e.target.value)} /></div>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
                <Button onClick={() => void onSaveEdit()} disabled={update.isPending}>Save Changes</Button>
              </div>
            </CardContent>
          </Card>
        </div>,
        document.body
      )}
    </div>
  );
}
