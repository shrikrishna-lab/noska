// Admin → Billing → Plans (§22): plan builder + feature/limit matrix. Live DB writes, no code deploys.
import { useEffect, useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { LoadingState } from "@/components/ui/LoadingState";
import { useBillingPlans, usePlanFeatures, useFeatureCatalog, useUpdatePlan, useUpsertPlanFeature } from "@/lib/billing-queries";
import { PlanBadge } from "@/components/ui/PlanBadge";
import toast from "react-hot-toast";

const LIMIT_KEYS = ["monthly_ai_credits", "daily_ai_requests", "max_workspaces", "max_pages", "max_storage_mb", "max_file_size_mb", "max_members", "max_databases", "max_widgets", "max_automations", "max_custom_agents", "max_mcp_calls"];

export function BillingPlans() {
  const plans = useBillingPlans();
  const catalog = useFeatureCatalog();
  const [selected, setSelected] = useState<string | null>(null);
  const features = usePlanFeatures(selected ?? undefined);
  const updatePlan = useUpdatePlan();
  const upsertFeature = useUpsertPlanFeature();
  const [form, setForm] = useState<Record<string, string>>({});
  const [reason, setReason] = useState("");

  const plan = plans.data?.find((p) => p.id === selected) ?? null;
  const featMap = new Map((features.data ?? []).map((f) => [f.feature_key, f]));

  useEffect(() => {
    if (plan) {
      setForm({
        name: plan.name ?? "",
        description: plan.description ?? "",
        monthly_price: String(plan.monthly_price ?? ""),
        yearly_price: String(plan.yearly_price ?? ""),
        trial_days: String(plan.trial_days ?? ""),
        grace_period_days: String(plan.grace_period_days ?? ""),
        display_order: String(plan.display_order ?? ""),
        badge: plan.badge ?? "",
        cta_text: plan.cta_text ?? "",
        provider_monthly_plan_id: plan.provider_monthly_plan_id ?? "",
        provider_yearly_plan_id: plan.provider_yearly_plan_id ?? "",
      });
    } else {
      setForm({});
    }
  }, [plan]);

  async function savePlan() {
    if (!plan) return;
    const patch: Record<string, unknown> = {};
    for (const k of ["name", "description", "monthly_price", "yearly_price", "trial_days", "grace_period_days", "display_order", "badge", "cta_text", "provider_monthly_plan_id", "provider_yearly_plan_id"]) {
      const v = form[k];
      if (k === "monthly_price" || k === "yearly_price" || k === "trial_days" || k === "grace_period_days" || k === "display_order") {
        patch[k] = v === "" ? null : Number(v);
      } else {
        patch[k] = v;
      }
    }
    if (!Object.keys(patch).length) { toast.error("No changes"); return; }
    try {
      await updatePlan.mutateAsync({ id: plan.id, patch, reason });
      toast.success("Plan updated — live for all users on next entitlement refresh");
      setForm({});
    } catch { toast.error("Update failed"); }
  }

  async function toggleFeature(key: string, enabled: boolean) {
    if (!plan) return;
    try {
      await upsertFeature.mutateAsync({ plan_id: plan.id, feature_key: key, enabled, limit_value: featMap.get(key)?.limit_value ?? null, reason });
      toast.success(`${key} ${enabled ? "enabled" : "disabled"} for ${plan.name}`);
    } catch { toast.error("Update failed"); }
  }

  async function saveLimit(key: string, raw: string) {
    if (!plan) return;
    const v = raw === "" ? null : Number(raw);
    if (v !== null && (!Number.isFinite(v) || v < 0)) { toast.error("Invalid limit"); return; }
    try {
      await upsertFeature.mutateAsync({ plan_id: plan.id, feature_key: key, enabled: true, limit_value: v, reason });
      toast.success(`${key} set to ${v}`);
    } catch { toast.error("Update failed"); }
  }

  if (plans.isLoading) return <LoadingState />;

  const boolKeys = (catalog.data ?? []).map((c) => c.feature_key);

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Subscription Plans</h1>
        <p className="mt-1 text-sm text-muted-foreground">Create and configure subscription tiers; updates apply immediately</p>
      </div>

      {/* ZIXO-style top plan card deck */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {(plans.data ?? []).map((p, idx) => {
          const isSelected = selected === p.id;
          const surface =
            idx % 3 === 0
              ? "from-stone-100 via-amber-50/60 to-card dark:from-stone-900 dark:via-card dark:to-card"
              : idx % 3 === 1
              ? "from-sky-50 via-indigo-50/50 to-card dark:from-sky-950/30 dark:via-card dark:to-card"
              : "from-emerald-50 via-teal-50/50 to-card dark:from-emerald-950/30 dark:via-card dark:to-card";
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => { setSelected(p.id); setForm({}); }}
              className={`rounded-3xl border bg-gradient-to-br ${surface} p-5 text-left shadow-xs transition-[box-shadow,border-color] hover:shadow-md ${
                isSelected ? "border-foreground ring-2 ring-foreground/15" : "border-border/80"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <PlanBadge plan={p.slug || p.name} name={p.name} size="sm" />
                <Badge variant={p.status === "active" ? "success" : "secondary"} className="rounded-full text-[10px]">
                  {p.status}
                </Badge>
              </div>
              <div className="mt-5 flex items-baseline justify-between">
                <p className="text-3xl font-semibold tracking-tight tabular-nums text-foreground">
                  ₹{p.monthly_price}<span className="text-xs font-normal text-muted-foreground">/mo</span>
                </p>
                <span className="text-xs font-medium text-muted-foreground tabular-nums">
                  ₹{p.yearly_price}/yr · {p.trial_days}d trial
                </span>
              </div>
            </button>
          );
        })}
      </div>

      <div>
        {!plan ? (
          <Card className="rounded-3xl border-border/80 shadow-xs">
            <CardContent className="p-8 text-center text-sm text-muted-foreground">
              Select a plan card above to edit pricing, feature toggles, and limits.
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-5 lg:grid-cols-3">
            <Card className="rounded-3xl border-border/80 shadow-xs lg:col-span-2">
              <CardHeader>
                <div className="flex items-center gap-2.5">
                  <PlanBadge plan={plan.slug || plan.name} name={plan.name} size="md" />
                  <CardTitle className="text-base">Settings &amp; Limits</CardTitle>
                </div>
              </CardHeader>
              <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  ["name", "Name"], ["description", "Description"], ["monthly_price", "Monthly price (₹)"],
                  ["yearly_price", "Yearly price (₹)"], ["trial_days", "Trial days"], ["grace_period_days", "Grace days"],
                  ["display_order", "Display order"], ["badge", "Badge"], ["cta_text", "CTA text"],
                  ["provider_monthly_plan_id", "Provider monthly plan ID"], ["provider_yearly_plan_id", "Provider yearly plan ID"],
                ].map(([k, label]) => (
                  <div key={k} className="space-y-1">
                    <Label className="text-xs">{label}</Label>
                    <Input value={form[k] ?? ""} placeholder={String((plan as unknown as Record<string, unknown>)[k] ?? "")} onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.value }))} />
                  </div>
                ))}
                <div className="sm:col-span-2 flex flex-wrap gap-2 pt-1">
                  <Button size="sm" variant={plan.is_public ? "default" : "outline"} className="rounded-full text-xs" onClick={() => updatePlan.mutateAsync({ id: plan.id, patch: { is_public: !plan.is_public }, reason }).then(() => toast.success("Visibility updated"))}>Public: {plan.is_public ? "yes" : "no"}</Button>
                  <Button size="sm" variant={plan.is_highlighted ? "default" : "outline"} className="rounded-full text-xs" onClick={() => updatePlan.mutateAsync({ id: plan.id, patch: { is_highlighted: !plan.is_highlighted }, reason }).then(() => toast.success("Highlight updated"))}>Highlighted: {plan.is_highlighted ? "yes" : "no"}</Button>
                  <Button size="sm" variant="outline" className="rounded-full text-xs" onClick={() => updatePlan.mutateAsync({ id: plan.id, patch: { status: plan.status === "active" ? "archived" : "active" }, reason }).then(() => toast.success("Status updated"))}>
                    {plan.status === "active" ? "Archive" : "Activate"}
                  </Button>
                </div>
                <div className="sm:col-span-2 space-y-1">
                  <Label className="text-xs">Reason (audit log)</Label>
                  <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why is this changing?" />
                </div>
                <div className="sm:col-span-2">
                  <Button onClick={savePlan} disabled={updatePlan.isPending} className="rounded-full px-5 text-xs">Save plan</Button>
                </div>
              </CardContent>
            </Card>

            <div className="space-y-5">
              <Card className="rounded-3xl border-border/80 shadow-xs">
                <CardHeader><CardTitle className="text-sm font-semibold">Features</CardTitle></CardHeader>
                <CardContent className="space-y-2">
                  {boolKeys.map((k) => {
                    const on = featMap.get(k)?.enabled ?? false;
                    return (
                      <div key={k} className="flex items-center justify-between text-xs">
                        <span className="font-mono truncate pr-2">{k}</span>
                        <Button size="sm" variant={on ? "default" : "outline"} className="h-7 rounded-full px-3 text-[11px]" onClick={() => toggleFeature(k, !on)}>{on ? "On" : "Off"}</Button>
                      </div>
                    );
                  })}
                </CardContent>
              </Card>

              <Card className="rounded-3xl border-border/80 shadow-xs">
                <CardHeader><CardTitle className="text-sm font-semibold">Limits</CardTitle></CardHeader>
                <CardContent className="space-y-2">
                  {LIMIT_KEYS.map((k) => (
                    <LimitRow key={k} k={k} value={featMap.get(k)?.limit_value} onSave={(v) => saveLimit(k, v)} />
                  ))}
                </CardContent>
              </Card>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function LimitRow({ k, value, onSave }: { k: string; value?: number | null; onSave: (v: string) => void }) {
  const [v, setV] = useState<string>(value !== null && value !== undefined ? String(value) : "");
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="flex-1 font-mono">{k}</span>
      <Input className="w-32" value={v} onChange={(e) => setV(e.target.value)} placeholder={value === null || value === undefined ? "unset" : String(value)} />
      <Button size="sm" variant="outline" onClick={() => onSave(v)}>Save</Button>
    </div>
  );
}
