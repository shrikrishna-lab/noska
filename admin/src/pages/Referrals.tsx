import { useState, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Gift, Users, Trophy, Star, Zap, Plus, Pencil, Trash2, Copy, CheckCircle2,
  Award, Brain, Palette, Infinity, Paintbrush, X, Loader2, Sparkles
} from "lucide-react";
import { useConfirmDialog } from "@/components/ui/ConfirmationDialog";
import { showToast } from "@/components/ui/Toast";
import { PageHeader } from "@/components/ui/PageHeader";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { LoadingState } from "@/components/ui/LoadingState";
import { EmptyState } from "@/components/ui/EmptyState";
import { Portal } from "@/components/ui/Portal";
import { supabase, SUPABASE_ENABLED } from "@/lib/supabase";
import {
  useReferralCodes, useReferralRewards, useUserReferrals, useRealtimeInvalidate,
  useCreateReferralReward, useUpdateReferralReward, useDeleteReferralReward,
  type DbReferralReward,
} from "@/lib/queries";
import { useQueryClient } from "@tanstack/react-query";

const iconMap: Record<string, typeof Zap> = {
  Zap, Brain, Palette, Award, Star, Infinity, Paintbrush, Sparkles,
};

const rewardColors: Record<string, string> = {
  pro_days: "#7CC8FF", ai_credits: "#8B5CF6", badge: "#F59E0B",
  theme: "#E6D5B8", xp: "#10B981", early_access: "#6366F1",
  workspace_skin: "#E6D5B8", founder_badge: "#F59E0B", lifetime_beta: "#6366F1",
};

function RewardModal({ reward, onClose }: { reward?: DbReferralReward | null; onClose: () => void }) {
  const create = useCreateReferralReward();
  const update = useUpdateReferralReward();
  const [form, setForm] = useState({
    name: reward?.name ?? "",
    description: reward?.description ?? "",
    type: reward?.type ?? "pro_days",
    value: reward?.value ?? 7,
    min_referrals: reward?.min_referrals ?? 1,
    active: reward?.active ?? true,
  });

  const handleSubmit = async () => {
    if (!form.name.trim()) return;
    try {
      if (reward) {
        await update.mutateAsync({ id: reward.id, data: form as unknown as Record<string, unknown> });
        showToast("Reward updated", "success");
      } else {
        await create.mutateAsync(form as unknown as Record<string, unknown>);
        showToast("Reward created", "success");
      }
      onClose();
    } catch {
      showToast("Failed to save reward", "error");
    }
  };

  const saving = create.isPending || update.isPending;

  return (
    <Portal>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
        <div className="w-full max-w-md rounded-2xl border bg-background p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
          <div className="mb-5 flex items-center justify-between">
            <h2 className="text-lg font-semibold">{reward ? "Edit Reward" : "Create Reward"}</h2>
            <button onClick={onClose} className="flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"><X className="h-4 w-4" /></button>
          </div>
          <div className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Name</label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. 7 Days Pro" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Description</label>
              <Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="e.g. Get 7 days of Pro" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">Type</label>
                <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className="flex h-9 w-full rounded-lg border bg-background px-3 text-sm outline-none">
                  {Object.keys(rewardColors).map((t) => <option key={t} value={t}>{t.replace("_", " ")}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">Value</label>
                <Input type="number" value={form.value} onChange={(e) => setForm({ ...form, value: Number(e.target.value) })} />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Min Referrals</label>
              <Input type="number" value={form.min_referrals} onChange={(e) => setForm({ ...form, min_referrals: Number(e.target.value) })} />
            </div>
            <div className="flex items-center gap-2">
              <Switch checked={form.active} onCheckedChange={(v) => setForm({ ...form, active: v })} />
              <span className="text-sm text-muted-foreground">Active</span>
            </div>
          </div>
          <div className="mt-6 flex gap-2">
            <Button variant="outline" onClick={onClose} className="flex-1">Cancel</Button>
            <Button onClick={handleSubmit} disabled={!form.name.trim() || saving} className="flex-1">
              {saving ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}
              {reward ? "Save Changes" : "Create Reward"}
            </Button>
          </div>
        </div>
      </div>
    </Portal>
  );
}

function RewardCard({ reward, onEdit, onDelete }: { reward: DbReferralReward; onEdit: () => void; onDelete: () => void }) {
  const color = reward.color || rewardColors[reward.type] || "#7CC8FF";
  const Icon = iconMap[reward.icon as string] || Gift;

  return (
    <motion.div layout className="group relative overflow-hidden rounded-2xl border bg-card p-5 shadow-sm transition-all hover:shadow-md">
      <div className="absolute right-3 top-3 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
        <button onClick={onEdit} className="flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"><Pencil className="h-3.5 w-3.5" /></button>
        <button onClick={onDelete} className="flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive"><Trash2 className="h-3.5 w-3.5" /></button>
      </div>
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl" style={{ background: `${color}20` }}>
        <Icon className="h-5 w-5" style={{ color }} />
      </div>
      <h3 className="text-sm font-semibold">{reward.name}</h3>
      {reward.description && <p className="mt-1 text-xs text-muted-foreground">{reward.description}</p>}
      <div className="mt-3 flex items-center gap-2">
        <Badge variant="secondary" className="text-[10px]">{reward.type.replace("_", " ")}</Badge>
        <Badge variant="outline" className="text-[10px]">{reward.min_referrals} refs</Badge>
        {!reward.active && <Badge variant="secondary" className="text-[10px] text-muted-foreground">Inactive</Badge>}
      </div>
    </motion.div>
  );
}

function KpiCard({ icon: Icon, label, value, sub, color }: { icon: typeof Zap; label: string; value: string | number; sub?: string; color?: string }) {
  return (
    <div className="rounded-2xl border bg-card p-5 shadow-sm">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl" style={{ background: `${color || "#7CC8FF"}20` }}>
          <Icon className="h-5 w-5" style={{ color: color || "#7CC8FF" }} />
        </div>
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
          <p className="text-2xl font-bold tracking-tight">{value}</p>
          {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
        </div>
      </div>
    </div>
  );
}

export function Referrals() {
  const { confirm } = useConfirmDialog();
  const qc = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [editReward, setEditReward] = useState<DbReferralReward | null>(null);
  const [tab, setTab] = useState("overview");
  const [codeQuery, setCodeQuery] = useState("");

  const { data: codes, isLoading: codesLoading } = useReferralCodes();
  const { data: rewards, isLoading: rewardsLoading } = useReferralRewards();
  const { data: userRefs, isLoading: refsLoading } = useUserReferrals();
  const deleteReward = useDeleteReferralReward();
  useRealtimeInvalidate(["admin", "referral-codes"], "referral_codes");
  useRealtimeInvalidate(["admin", "referral-rewards"], "referral_rewards");
  useRealtimeInvalidate(["admin", "user-referrals"], "user_referrals");

  const filteredCodes = useMemo(() => {
    const list = codes ?? [];
    if (!codeQuery.trim()) return list;
    const q = codeQuery.toLowerCase();
    return list.filter((c) =>
      c.code.toLowerCase().includes(q) ||
      (c.user_name ?? "").toLowerCase().includes(q) ||
      (c.email ?? "").toLowerCase().includes(q)
    );
  }, [codes, codeQuery]);

  const totalRefs = codes?.reduce((s, c) => s + c.total_referrals, 0) ?? 0;
  const activeRefs = codes?.reduce((s, c) => s + c.active_referrals, 0) ?? 0;
  const totalRewards = codes?.reduce((s, c) => s + c.rewards_earned, 0) ?? 0;
  const totalXP = codes?.reduce((s, c) => s + c.xp, 0) ?? 0;
  const totalCredits = codes?.reduce((s, c) => s + c.ai_credits, 0) ?? 0;
  const uniqueReferrers = codes?.length ?? 0;

  const handleDeleteReward = async (reward: DbReferralReward) => {
    if (!await confirm({ title: "Delete Reward", description: `Delete "${reward.name}"? This cannot be undone.`, variant: "delete", confirmText: "Delete" })) return;
    try { await deleteReward.mutateAsync(reward.id); showToast("Reward deleted", "success"); }
    catch { showToast("Failed to delete", "error"); }
  };

  const handleToggleReferralClaimed = async (refId: string, currentClaimed: boolean) => {
    if (!SUPABASE_ENABLED || !supabase) return;
    const token = localStorage.getItem("noska_admin_token") || "";
    const { error } = await supabase.rpc("admin_update", {
      p_session_token: token,
      p_table: "user_referrals",
      p_id: refId,
      p_data: { reward_claimed: !currentClaimed, status: !currentClaimed ? "active" : "joined" },
      p_min_role: "support",
    });
    if (error) {
      showToast(error.message || "Update failed", "error");
    } else {
      showToast(!currentClaimed ? "Marked reward claimed" : "Unmarked reward", "success");
      qc.invalidateQueries({ queryKey: ["admin", "user-referrals"] });
    }
  };

  const claimedCount = (userRefs ?? []).filter((r) => r.reward_claimed).length;
  const maxRefStage = Math.max(totalRefs, uniqueReferrers, 1);

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Referrals &amp; Rewards</h1>
          <p className="mt-1 text-sm text-muted-foreground">Manage the referral funnel, reward tiers, and referral codes</p>
        </div>
        <Button size="sm" className="h-9 rounded-full bg-foreground px-4 text-xs text-background hover:bg-foreground/90" onClick={() => setShowCreate(true)}>
          <Plus className="mr-1.5 h-3.5 w-3.5" /> Add Reward
        </Button>
      </div>

      <Tabs value={tab} onValueChange={setTab} className="space-y-6">
        <TabsList className="rounded-full">
          <TabsTrigger value="overview" className="rounded-full">Overview</TabsTrigger>
          <TabsTrigger value="rewards" className="rounded-full">Rewards</TabsTrigger>
          <TabsTrigger value="referrals" className="rounded-full">Referrals ({userRefs?.length ?? 0})</TabsTrigger>
          <TabsTrigger value="codes" className="rounded-full">Referral Codes ({codes?.length ?? 0})</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { label: "Referrers", value: uniqueReferrers, highlight: false },
              { label: "Total Referrals", value: totalRefs, highlight: false },
              { label: "Active Refs", value: activeRefs, highlight: false },
              { label: "Total XP", value: totalXP.toLocaleString(), highlight: false },
              { label: "AI Credits", value: totalCredits.toLocaleString(), highlight: false },
              { label: "Rewards Earned", value: totalRewards, highlight: true },
            ].map((k) => (
              <div
                key={k.label}
                className={`rounded-2xl border p-4 shadow-xs ${
                  k.highlight
                    ? "border-lime-400/70 bg-lime-300/90 text-zinc-950"
                    : "border-border/80 bg-card text-foreground"
                }`}
              >
                <p className={`text-xs ${k.highlight ? "text-zinc-800 font-medium" : "text-muted-foreground"}`}>{k.label}</p>
                <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">{k.value}</p>
              </div>
            ))}
          </div>

          <div className="rounded-3xl border border-border/80 bg-card p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-foreground">Referral Conversion Pipeline</h2>
                <p className="text-xs text-muted-foreground">Referrer invites through claimed rewards</p>
              </div>
              <Badge variant="outline" className="rounded-full text-xs tabular-nums">
                {rewards?.filter((r) => r.active).length ?? 0} active tiers
              </Badge>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { label: "Referrers", value: uniqueReferrers, pill: "bg-lime-300 text-zinc-950" },
                { label: "Total Invites", value: totalRefs, pill: "bg-muted text-foreground" },
                { label: "Active Users", value: activeRefs, pill: "bg-muted text-foreground" },
                { label: "Claimed Rewards", value: claimedCount, pill: "bg-zinc-900 text-white" },
              ].map((st, idx) => {
                const pct = Math.max(14, Math.round((st.value / maxRefStage) * 100));
                return (
                  <div key={st.label} className="rounded-2xl border border-border/70 bg-muted/25 p-3.5 flex flex-col justify-between">
                    <span className={`self-start rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${st.pill}`}>{st.label}</span>
                    <div className="my-4 h-14 flex items-end">
                      <div
                        className={`w-full rounded-xl ${idx === 3 ? "bg-lime-300" : "bg-zinc-900/12"}`}
                        style={{
                          height: `${pct}%`,
                          backgroundImage: idx < 3 ? "repeating-linear-gradient(135deg, transparent, transparent 4px, rgba(0,0,0,0.06) 4px, rgba(0,0,0,0.06) 8px)" : undefined,
                        }}
                      />
                    </div>
                    <p className="text-2xl font-semibold tracking-tight tabular-nums text-foreground">{st.value}</p>
                  </div>
                );
              })}
            </div>
          </div>

          <Card className="rounded-3xl border-border/80 shadow-xs">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base font-semibold">Active Reward Tiers</CardTitle>
              <Button size="sm" variant="outline" className="rounded-full text-xs" onClick={() => setShowCreate(true)}><Plus className="mr-1 h-3.5 w-3.5" /> Add Reward</Button>
            </CardHeader>
            <CardContent>
              {rewardsLoading ? <LoadingState count={3} /> : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {rewards?.filter(r => r.active).map((r) => (
                    <RewardCard key={r.id} reward={r} onEdit={() => setEditReward(r)} onDelete={() => handleDeleteReward(r)} />
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="rewards" className="mt-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base font-semibold">All Rewards</CardTitle>
              <Button size="sm" onClick={() => setShowCreate(true)}><Plus className="mr-1 h-4 w-4" /> Add Reward</Button>
            </CardHeader>
            <CardContent>
              {rewardsLoading ? <LoadingState count={6} /> : rewards?.length === 0 ? (
                <EmptyState title="No rewards yet" description="Create your first reward tier" />
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {rewards?.map((r) => (
                    <RewardCard key={r.id} reward={r} onEdit={() => setEditReward(r)} onDelete={() => handleDeleteReward(r)} />
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="referrals" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base font-semibold">Referral Activity</CardTitle>
            </CardHeader>
            <CardContent>
              {refsLoading ? <LoadingState count={8} /> : !userRefs || userRefs.length === 0 ? (
                <EmptyState title="No referrals yet" description="Referrals will appear here when users start inviting" />
              ) : (
                <div className="space-y-2">
                  {userRefs.map((ref) => (
                    <div key={ref.id} className="flex items-center justify-between rounded-xl border px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-muted text-xs font-medium">
                          {(ref.referred_name ?? ref.referred_id).slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <p className="text-sm font-medium">{ref.referred_name ?? "Unknown"}</p>
                          <p className="text-xs text-muted-foreground">{ref.referred_email ?? ""}</p>
                          <p className="text-xs text-muted-foreground">Referred by: {ref.referrer_name ?? "Unknown"} ({ref.referrer_email ?? ""})</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant={ref.status === "active" ? "default" : ref.status === "joined" ? "secondary" : "outline"} className="text-[10px]">{ref.status}</Badge>
                        {ref.reward_claimed && <CheckCircle2 className="h-4 w-4 text-emerald-500" />}
                        <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => void handleToggleReferralClaimed(ref.id, Boolean(ref.reward_claimed))}>
                          {ref.reward_claimed ? "Unclaim" : "Mark Claimed"}
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="codes" className="mt-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-3">
              <CardTitle className="text-base font-semibold">Referral Codes</CardTitle>
              <Input
                value={codeQuery}
                onChange={(e) => setCodeQuery(e.target.value)}
                placeholder="Search code, user, email..."
                className="max-w-xs h-8 text-xs"
              />
            </CardHeader>
            <CardContent>
              {codesLoading ? <LoadingState count={8} /> : filteredCodes.length === 0 ? (
                <EmptyState title="No codes found" description="Users will generate codes when they access the referral page" />
              ) : (
                <div className="space-y-2">
                  {filteredCodes.map((code) => (
                    <div key={code.id} className="flex items-center justify-between rounded-xl border px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="flex items-center gap-1.5 rounded-lg bg-blue-500/10 px-3 py-1 font-mono text-sm font-bold tracking-wider text-blue-500">
                          <span>{code.code}</span>
                          <button
                            type="button"
                            onClick={() => { void navigator.clipboard?.writeText(code.code); showToast(`Copied ${code.code}`, "success"); }}
                            className="hover:text-blue-400"
                            title="Copy referral code"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <div>
                          <p className="text-sm font-medium">{code.user_name ?? "Unknown"}</p>
                          <p className="text-xs text-muted-foreground">{code.email ?? ""}</p>
                          <p className="text-xs text-muted-foreground">Level {code.level} · {code.xp} XP</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 text-sm text-muted-foreground">
                        <span>{code.total_referrals} refs</span>
                        <span>{code.active_referrals} active</span>
                        <span>{code.rewards_earned} rewards</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <AnimatePresence>
        {(showCreate || editReward) && (
          <RewardModal
            reward={editReward}
            onClose={() => {
              setShowCreate(false);
              setEditReward(null);
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
