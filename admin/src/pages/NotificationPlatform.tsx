import { useMemo, useRef, useState } from "react";
import { motion, AnimatePresence, type Variants } from "framer-motion";
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  Bell,
  Check,
  CheckCircle2,
  Copy,
  FlaskConical,
  Laptop,
  Mail,
  Megaphone,
  MoreVertical,
  Radio,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  X,
} from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { LoadingState } from "@/components/ui/LoadingState";
import { EmptyState } from "@/components/ui/EmptyState";
import { useAuth } from "@/lib/auth";
import { hasRole } from "@/lib/rbac";
import {
  filterNotificationDeliveries,
  notificationPlatformError,
  parseTargetIds,
  platformTestInputSchema,
  PLATFORM_NOTIFICATION_TYPES,
  useNotificationPlatformOverview,
  useSendNotificationPlatformTest,
  type PlatformTestInput,
} from "@/lib/notificationPlatform";
import toast from "react-hot-toast";

const containerVariants: Variants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.04,
      delayChildren: 0.02,
    },
  },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 8 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.24, ease: [0.16, 1, 0.3, 1] },
  },
};

const channelMeta: Record<
  string,
  { label: string; icon: typeof Bell; accent: string; bgCircle: string; badge: string; desc: string; gradient: string }
> = {
  broadcast: {
    label: "Realtime Broadcast",
    icon: Megaphone,
    accent: "text-amber-600",
    bgCircle: "bg-amber-500/10 border-amber-500/20 text-amber-600 shadow-2xs",
    badge: "bg-amber-50 text-amber-700 border-amber-200/80",
    desc: "Instant live WebSocket push to connected desktop & web clients.",
    gradient: "from-amber-500 to-orange-500",
  },
  desktop: {
    label: "Desktop OS (Tauri)",
    icon: Laptop,
    accent: "text-orange-600",
    bgCircle: "bg-orange-500/10 border-orange-500/20 text-orange-600 shadow-2xs",
    badge: "bg-orange-50 text-orange-700 border-orange-200/80",
    desc: "Native Windows & macOS system tray popups and action center feeds.",
    gradient: "from-orange-500 to-amber-600",
  },
  in_app: {
    label: "In-App Center",
    icon: Bell,
    accent: "text-emerald-600",
    bgCircle: "bg-emerald-500/10 border-emerald-500/20 text-emerald-600 shadow-2xs",
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
    desc: "Workspace bell popovers, persistent inbox feeds, and realtime toasts.",
    gradient: "from-emerald-500 to-teal-500",
  },
  push: {
    label: "Web Push (SW)",
    icon: Smartphone,
    accent: "text-purple-600",
    bgCircle: "bg-purple-500/10 border-purple-500/20 text-purple-600 shadow-2xs",
    badge: "bg-purple-50 text-purple-700 border-purple-200/80",
    desc: "Background service worker push notifications using VAPID protocol.",
    gradient: "from-purple-500 to-indigo-500",
  },
  email: {
    label: "Email Delivery",
    icon: Mail,
    accent: "text-blue-600",
    bgCircle: "bg-blue-500/10 border-blue-500/20 text-blue-600 shadow-2xs",
    badge: "bg-blue-50 text-blue-700 border-blue-200/80",
    desc: "Transactional email updates and scheduled audience digests.",
    gradient: "from-blue-500 to-sky-500",
  },
};

const metric = (value: number | null | undefined) => (value == null ? "0" : value.toLocaleString());
const formatDate = (value: string) => {
  try {
    const d = new Date(value);
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(d);
  } catch {
    return value;
  }
};

const defaults = { search: "", channel: "all", status: "all", type: "all", mode: "all", read: "all" };

function CopyChip({ text, label }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(text);
    setCopied(true);
    toast.success("Copied to clipboard");
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <motion.button
      type="button"
      whileHover={{ scale: 1.04 }}
      whileTap={{ scale: 0.96 }}
      onClick={handleCopy}
      title="Click to copy"
      className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 hover:bg-zinc-200/80 px-2.5 py-0.5 font-mono text-[11px] text-zinc-600 transition-colors border border-black/[0.06] cursor-pointer shadow-2xs"
    >
      <span className="truncate max-w-[130px]">{label || text}</span>
      {copied ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3 opacity-50" />}
    </motion.button>
  );
}

function TestComposer({ onClose, available }: { onClose: () => void; available: boolean }) {
  const send = useSendNotificationPlatformTest();
  const [targets, setTargets] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [type, setType] = useState<PlatformTestInput["type"]>("system");
  const [review, setReview] = useState<PlatformTestInput | null>(null);
  const [error, setError] = useState("");
  const [result, setResult] = useState<number | null>(null);
  const locked = useRef(false);
  const [attempted, setAttempted] = useState(false);
  const parsedIds = useMemo(() => parseTargetIds(targets), [targets]);
  const validation = platformTestInputSchema.safeParse({ userIds: parsedIds, title, body, type });

  const submit = async () => {
    if (!review || locked.current || !available) return;
    locked.current = true;
    setAttempted(true);
    setError("");
    try {
      const response = await send.mutateAsync(review);
      setResult(response.count);
      toast.success(`Sent test to ${response.count} recipient${response.count === 1 ? "" : "s"}`);
    } catch {
      setError("Send result could not be confirmed. Check delivery activity before creating another test.");
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !send.isPending) onClose(); }}>
      <DialogContent className="max-h-[92vh] max-w-lg overflow-y-auto border-black/[0.08] bg-white/95 backdrop-blur-2xl shadow-[0_24px_60px_-12px_rgba(0,0,0,0.18)] rounded-3xl p-6 sm:p-7">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-[0_6px_20px_rgba(245,158,11,0.3)]">
              <FlaskConical className="h-6 w-6" />
            </div>
            <div>
              <DialogTitle className="text-lg font-black text-zinc-900 tracking-tight">
                Targeted Test Dispatcher
              </DialogTitle>
              <DialogDescription className="text-xs text-zinc-500">
                Send verified telemetry payloads to test accounts with live protocol routing
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Live Apple-Style Device Notification Preview */}
        <div className="my-2 rounded-2xl border border-black/[0.06] bg-zinc-50/70 p-3.5 shadow-inner">
          <div className="flex items-center justify-between text-[10px] font-mono font-bold text-zinc-400 mb-2 uppercase tracking-wider">
            <span>Live Device Capsule Preview</span>
            <span className="flex items-center gap-1 text-amber-600">
              <Sparkles className="h-3 w-3" /> Realtime
            </span>
          </div>
          <div className="flex items-start gap-3 rounded-xl bg-white p-3.5 border border-black/[0.06] shadow-sm">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shrink-0 shadow-xs">
              <Bell className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between">
                <p className="font-extrabold text-xs text-zinc-900 truncate">
                  {title.trim() || "Notification Title Preview"}
                </p>
                <span className="text-[10px] text-zinc-400 font-mono">now</span>
              </div>
              <p className="text-xs text-zinc-500 mt-0.5 line-clamp-2 leading-relaxed">
                {body.trim() || "Message body preview will render here across Desktop & In-App clients."}
              </p>
            </div>
          </div>
        </div>

        {result !== null ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="space-y-4 py-2"
          >
            <div className="flex items-center gap-3 p-4 rounded-2xl bg-emerald-50 border border-emerald-200/80">
              <CheckCircle2 className="h-6 w-6 text-emerald-600 shrink-0" />
              <div>
                <h4 className="font-bold text-sm text-emerald-900">Test Deliveries Dispatched</h4>
                <p className="text-xs text-emerald-700 mt-0.5">
                  Successfully generated {result} test record{result === 1 ? "" : "s"} across active channels.
                </p>
              </div>
            </div>
            <div className="flex justify-end">
              <Button onClick={onClose} className="rounded-xl px-6 font-bold bg-zinc-900 hover:bg-zinc-800 text-white cursor-pointer">
                Close Dispatcher
              </Button>
            </div>
          </motion.div>
        ) : review ? (
          <motion.div
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            className="space-y-4 pt-1"
          >
            <div className="rounded-2xl border border-amber-200/80 bg-amber-50/50 p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                <Sparkles className="h-4 w-4 text-amber-600" /> Confirm Targeted Recipients
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {review.userIds.map((id) => (
                  <span key={id} className="rounded-lg bg-white px-2 py-0.5 font-mono text-[11px] text-zinc-700 border border-amber-200/60 shadow-2xs">
                    {id}
                  </span>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-zinc-500">
                <span>Card Preview</span>
                <span className="text-amber-600 font-mono">Live Stream</span>
              </div>
              <div className="relative overflow-hidden rounded-3xl border border-zinc-200/90 bg-white p-5 shadow-[0_8px_30px_rgba(0,0,0,0.06)]">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-500 to-orange-500 text-white shadow-[0_4px_12px_rgba(245,158,11,0.3)]">
                      <Bell className="h-5 w-5" />
                    </div>
                    <div>
                      <h4 className="font-extrabold text-sm text-zinc-900 tracking-tight">{review.title}</h4>
                      <p className="text-[11px] text-zinc-500 capitalize font-medium">Noska System • {review.type}</p>
                    </div>
                  </div>
                  <Badge className="bg-amber-100 text-amber-800 border-amber-200 text-[10px] font-extrabold px-2.5 py-0.5 rounded-full shadow-2xs">
                    TEST
                  </Badge>
                </div>

                {review.body && (
                  <p className="mt-3.5 text-xs text-zinc-700 leading-relaxed bg-zinc-50 rounded-2xl p-3.5 border border-zinc-100">
                    {review.body}
                  </p>
                )}

                <div className="mt-4 pt-3 border-t border-zinc-100 flex items-center justify-between text-[11px] text-zinc-500">
                  <span>Recipients: <strong className="text-zinc-900">{review.userIds.length} users</strong></span>
                  <span className="flex items-center gap-1 text-emerald-600 font-bold">
                    <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" /> Realtime Active
                  </span>
                </div>
              </div>
            </div>

            {!available && (
              <p role="alert" className="text-xs text-rose-600 bg-rose-50 p-3 rounded-2xl border border-rose-200">
                <AlertCircle className="h-4 w-4 inline mr-1" /> Platform unavailable. Refresh overview before sending.
              </p>
            )}
            {error && (
              <p role="alert" className="text-xs text-rose-600 rounded-2xl border border-rose-200 bg-rose-50 p-3">
                {error}
              </p>
            )}

            <div className="flex justify-end gap-2.5 pt-2">
              <Button variant="outline" className="rounded-xl cursor-pointer" disabled={attempted} onClick={() => setReview(null)}>
                Back to Edit
              </Button>
              <Button
                disabled={attempted || !available}
                onClick={() => void submit()}
                className="bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-white font-extrabold rounded-xl px-5 shadow-[0_4px_16px_rgba(245,158,11,0.3)] gap-2 cursor-pointer transition-all active:scale-[0.98]"
              >
                {send.isPending ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" /> Dispatching...
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" /> Confirm & Send
                  </>
                )}
              </Button>
            </div>
          </motion.div>
        ) : (
          <form
            className="space-y-4 pt-1"
            onSubmit={(event) => {
              event.preventDefault();
              if (validation.success) setReview(validation.data);
            }}
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="platform-targets" className="text-xs font-bold text-zinc-700">
                  Recipient User IDs
                </Label>
                <span className={`text-[11px] font-mono ${parsedIds.length > 10 ? "text-rose-600 font-bold" : "text-zinc-500"}`}>
                  {parsedIds.length}/10 recipients
                </span>
              </div>
              <Textarea
                id="platform-targets"
                value={targets}
                onChange={(event) => setTargets(event.target.value)}
                rows={3}
                maxLength={2200}
                placeholder="Paste user IDs (e.g. user_2t... or UUIDs), comma or newline separated"
                className="font-mono text-xs rounded-xl bg-white border-zinc-200 focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="platform-title" className="text-xs font-bold text-zinc-700">Title</Label>
              <Input
                id="platform-title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={200}
                placeholder="e.g., Workspace Collaboration Update"
                className="rounded-xl bg-white border-zinc-200 focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="platform-body" className="text-xs font-bold text-zinc-700">Body</Label>
              <Textarea
                id="platform-body"
                value={body}
                onChange={(event) => setBody(event.target.value)}
                maxLength={1000}
                rows={2}
                placeholder="Message body content..."
                className="rounded-xl bg-white border-zinc-200 focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="platform-type" className="text-xs font-bold text-zinc-700">Notification Type</Label>
              <select
                id="platform-type"
                className="h-10 w-full rounded-xl border border-zinc-200 bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400/20 focus:border-amber-400"
                value={type}
                onChange={(event) => setType(event.target.value as PlatformTestInput["type"])}
              >
                {PLATFORM_NOTIFICATION_TYPES.map((value) => (
                  <option key={value} value={value} className="capitalize">
                    {value.charAt(0).toUpperCase() + value.slice(1)}
                  </option>
                ))}
              </select>
            </div>

            <motion.div whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.99 }}>
              <Button
                type="submit"
                className="w-full mt-2 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-white font-extrabold h-11 rounded-xl shadow-[0_4px_16px_rgba(245,158,11,0.25)] cursor-pointer transition-all"
                disabled={!validation.success || !available}
              >
                Review Test Card
              </Button>
            </motion.div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function NotificationPlatform() {
  const { user } = useAuth();
  const overview = useNotificationPlatformOverview();
  const [filters, setFilters] = useState(defaults);
  const [composing, setComposing] = useState(false);
  const [activeUnderlineTab, setActiveUnderlineTab] = useState<"all" | "sent" | "delivered" | "failed" | "test">("all");
  const data = overview.data;
  const rows = useMemo(() => {
    const base = filterNotificationDeliveries(data?.recent ?? [], filters);
    if (activeUnderlineTab === "all") return base;
    if (activeUnderlineTab === "test") return base.filter((r) => r.is_test);
    return base.filter((r) => r.status === activeUnderlineTab);
  }, [data, filters, activeUnderlineTab]);
  const dailyActivity = useMemo(() => {
    const days: Array<{ key: string; label: string; count: number }> = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const label = new Intl.DateTimeFormat("en-US", { weekday: "short" }).format(d).slice(0, 2);
      days.push({ key, label, count: 0 });
    }
    for (const r of data?.recent ?? []) {
      const k = r.created_at.slice(0, 10);
      const bucket = days.find((d) => d.key === k);
      if (bucket) bucket.count += 1;
    }
    const max = Math.max(1, ...days.map((d) => d.count));
    return { days, max };
  }, [data]);
  const healthy = Boolean(data && !overview.isError);
  const sendAvailable = healthy && Boolean(data?.channels.some((channel) => channel.available));

  if (!hasRole(user, "admin")) {
    return (
      <EmptyState
        icon={ShieldCheck}
        title="Administrator access required"
        description="Platform operations require admin privileges."
      />
    );
  }

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="show"
      className="space-y-4"
    >
      {overview.isLoading ? (
        <LoadingState />
      ) : overview.isError || !data ? (
        <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
          <div className="flex items-center gap-3">
            <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
            <div>
              <h3 className="font-semibold text-zinc-900 text-xs">Telemetry bridge offline</h3>
              <p className="text-xs text-zinc-600">{notificationPlatformError(overview.error)}</p>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* ── Left 8-col: Bento Telemetry + Floating-Row Ledger ───────────── */}
          <div className="lg:col-span-8 space-y-5 min-w-0">
            {/* Top 2-card Bento: 7-Day Activity Bars + 30-Day Breakdown */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <motion.div
                variants={itemVariants}
                className="rounded-2xl border border-zinc-200/80 bg-white p-4 sm:p-5 flex flex-col justify-between"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-zinc-900">Delivery activity</h3>
                    <p className="text-xs text-zinc-500">Last 7 days from recent receipts</p>
                  </div>
                  <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium tabular-nums text-zinc-700">
                    {metric(data.kpis.deliveries)} total
                  </span>
                </div>

                <div className="mt-5 flex items-end justify-between gap-2 h-28 px-1">
                  {dailyActivity.days.map((d, idx) => {
                    const pct = d.count === 0 ? 8 : Math.max(16, Math.round((d.count / dailyActivity.max) * 100));
                    const isPeak = d.count > 0 && d.count === dailyActivity.max;
                    return (
                      <div key={d.key} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end group">
                        <span className="text-[10px] font-medium tabular-nums text-zinc-400 group-hover:text-zinc-900 transition-colors">
                          {d.count}
                        </span>
                        <div className="w-full max-w-[14px] flex-1 flex items-end">
                          <div
                            title={`${d.key}: ${d.count} deliveries`}
                            className={`w-full rounded-full transition-colors ${
                              isPeak ? "bg-lime-400" : idx === dailyActivity.days.length - 1 ? "bg-zinc-900" : "bg-zinc-200 group-hover:bg-zinc-400"
                            }`}
                            style={{ height: `${pct}%` }}
                          />
                        </div>
                        <span className="text-[11px] text-zinc-500">{d.label}</span>
                      </div>
                    );
                  })}
                </div>
              </motion.div>

              <motion.div
                variants={itemVariants}
                className="rounded-2xl border border-zinc-200/80 bg-white p-4 sm:p-5 space-y-2.5"
              >
                <div className="flex items-center justify-between pb-1">
                  <h3 className="text-sm font-semibold text-zinc-900">30-day overview</h3>
                  <span className="text-xs text-zinc-400">Live counts</span>
                </div>

                {[
                  {
                    label: "Notifications created",
                    sub: "Database records",
                    val: metric(data.kpis.notifications),
                    icon: Bell,
                    tint: "bg-amber-50 text-amber-700",
                  },
                  {
                    label: "Sent or queued",
                    sub: `${metric(data.kpis.deliveries)} receipts`,
                    val: metric(data.kpis.sent),
                    icon: Send,
                    tint: "bg-emerald-50 text-emerald-700",
                  },
                  {
                    label: "Failed or pending",
                    sub: `${metric(data.kpis.pending)} in queue`,
                    val: metric(data.kpis.failed),
                    icon: AlertCircle,
                    tint: "bg-rose-50 text-rose-700",
                  },
                  {
                    label: "Read receipts",
                    sub: data.kpis.read_rate == null ? "No rate yet" : `${data.kpis.read_rate.toFixed(1)}% confirmed`,
                    val: metric(data.kpis.read),
                    icon: Check,
                    tint: "bg-indigo-50 text-indigo-700",
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.label}
                      className="flex items-center justify-between rounded-xl bg-zinc-50/80 px-3 py-2 border border-zinc-100"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className={`flex h-7 w-7 items-center justify-center rounded-lg shrink-0 ${item.tint}`}>
                          <Icon className="h-3.5 w-3.5" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-zinc-900 truncate">{item.label}</p>
                          <p className="text-[11px] text-zinc-500 truncate">{item.sub}</p>
                        </div>
                      </div>
                      <span className="text-sm font-bold tabular-nums text-zinc-900 pl-2">{item.val}</span>
                    </div>
                  );
                })}
              </motion.div>
            </div>

            {/* Floating-Row Delivery Ledger */}
            <motion.section variants={itemVariants} className="rounded-2xl border border-zinc-200/80 bg-[#FAF9F7] p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-5 border-b border-zinc-200/80">
                  {(
                    [
                      { id: "all", label: "All deliveries" },
                      { id: "sent", label: "Sent" },
                      { id: "delivered", label: "Delivered" },
                      { id: "failed", label: "Failed" },
                      { id: "test", label: "Test" },
                    ] as const
                  ).map((t) => {
                    const active = activeUnderlineTab === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setActiveUnderlineTab(t.id)}
                        className={`pb-2.5 text-xs font-semibold border-b-2 -mb-px transition-colors cursor-pointer ${
                          active
                            ? "border-rose-500 text-zinc-900"
                            : "border-transparent text-zinc-400 hover:text-zinc-700"
                        }`}
                      >
                        {t.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative w-full sm:w-52">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-400" />
                    <Input
                      placeholder="Search title or user..."
                      value={filters.search}
                      onChange={(e) => setFilters({ ...filters, search: e.target.value })}
                      className="pl-8 h-8 text-xs rounded-lg border-zinc-200 bg-white"
                    />
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 rounded-lg bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-50 gap-1.5 text-xs font-medium cursor-pointer px-2.5 shrink-0"
                    disabled={overview.isFetching}
                    onClick={() => void overview.refetch()}
                  >
                    <RefreshCw className={`h-3 w-3 ${overview.isFetching ? "animate-spin" : ""}`} />
                  </Button>
                </div>
              </div>

              {rows.length === 0 ? (
                <div className="p-8 text-center rounded-xl border border-zinc-200/70 bg-white">
                  <Radio className="h-5 w-5 text-zinc-400 mx-auto" />
                  <h4 className="mt-2 font-semibold text-xs text-zinc-900">No matching deliveries</h4>
                  <p className="mt-0.5 text-xs text-zinc-500">Switch tabs, clear search, or dispatch a test notification.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="hidden md:grid grid-cols-12 gap-3 px-4 py-2 rounded-lg bg-white/80 border border-zinc-200/60 text-[11px] font-semibold text-zinc-500">
                    <div className="col-span-4">Notification</div>
                    <div className="col-span-2">Channel</div>
                    <div className="col-span-2">Recipient</div>
                    <div className="col-span-2">Status</div>
                    <div className="col-span-1">Time</div>
                    <div className="col-span-1 text-right">Action</div>
                  </div>

                  {rows.map((row) => {
                    const meta = channelMeta[row.channel] || channelMeta.in_app;
                    const Icon = meta.icon;
                    return (
                      <div
                        key={row.id}
                        className="relative grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-3 items-center rounded-xl bg-white px-4 py-3 border border-zinc-200/70 transition-[box-shadow,transform,border-color] duration-150 hover:shadow-[0_10px_28px_rgba(15,23,42,0.07)] hover:-translate-y-0.5 hover:border-zinc-300 hover:z-10"
                      >
                        <div className="md:col-span-4 flex items-center gap-2.5 min-w-0">
                          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-100 text-zinc-700 shrink-0">
                            <Icon className="h-3.5 w-3.5" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              {row.is_test && (
                                <span className="bg-amber-100 text-amber-800 text-[10px] font-medium px-1.5 py-0 rounded shrink-0">
                                  Test
                                </span>
                              )}
                              <p className="text-xs font-semibold text-zinc-900 truncate">{row.title}</p>
                            </div>
                            <p className="text-[11px] text-zinc-400 font-mono truncate">
                              #{row.notification_id.slice(0, 8)}
                            </p>
                          </div>
                        </div>

                        <div className="md:col-span-2 text-xs text-zinc-600 font-medium truncate">
                          {meta.label}
                        </div>

                        <div className="md:col-span-2 min-w-0">
                          <span className="font-mono text-[11px] text-zinc-600 truncate block" title={row.user_id}>
                            {row.user_id.slice(0, 12)}…
                          </span>
                        </div>

                        <div className="md:col-span-2">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium capitalize ${
                              row.status === "failed"
                                ? "bg-rose-50 text-rose-700"
                                : row.status === "delivered"
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-amber-50 text-amber-700"
                            }`}
                          >
                            {row.status}
                          </span>
                        </div>

                        <div className="md:col-span-1 text-[11px] text-zinc-500 tabular-nums whitespace-nowrap">
                          {formatDate(row.created_at)}
                        </div>

                        <div className="md:col-span-1 flex justify-end">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button
                                type="button"
                                aria-label="Row actions"
                                className="h-7 w-7 inline-flex items-center justify-center rounded-lg text-zinc-400 hover:text-zinc-800 hover:bg-zinc-100 cursor-pointer transition-colors"
                              >
                                <MoreVertical className="h-3.5 w-3.5" />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-44 rounded-xl">
                              <DropdownMenuItem
                                onClick={() => {
                                  navigator.clipboard.writeText(row.user_id);
                                  toast.success("Copied user ID");
                                }}
                              >
                                <Copy className="h-3.5 w-3.5 mr-2" /> Copy user ID
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => {
                                  navigator.clipboard.writeText(row.notification_id);
                                  toast.success("Copied notification ID");
                                }}
                              >
                                <Copy className="h-3.5 w-3.5 mr-2" /> Copy notification ID
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </motion.section>
          </div>

          {/* ── Right 4-col: Dark Dispatch Card + Channel Readiness List ────── */}
          <motion.aside variants={itemVariants} className="lg:col-span-4 space-y-4">
            <div className="rounded-2xl bg-[#181714] text-white p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-300">Noska Dispatch</span>
                <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-zinc-200">
                  Live test
                </span>
              </div>
              <div>
                <h3 className="text-base font-bold tracking-tight">Verify client delivery</h3>
                <p className="mt-1 text-xs text-zinc-400 leading-relaxed">
                  Send a labelled test notification to specific users and watch realtime receipt telemetry.
                </p>
              </div>
              <Button
                type="button"
                disabled={!sendAvailable}
                onClick={() => setComposing(true)}
                className="h-9 rounded-full bg-lime-400 hover:bg-lime-300 text-zinc-950 font-semibold text-xs px-4 gap-1.5 cursor-pointer transition-colors"
              >
                <FlaskConical className="h-3.5 w-3.5" />
                Send test dispatch
              </Button>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between px-0.5">
                <h3 className="text-sm font-semibold text-zinc-900">Channel readiness</h3>
                <span className="text-xs text-zinc-500 tabular-nums">
                  {metric(data.kpis.reminders_pending)} reminders
                </span>
              </div>

              {["broadcast", "desktop", "in_app", "push", "email"].map((name) => {
                const channel = data.channels.find((c) => c.channel === name);
                const meta = channelMeta[name] || channelMeta.in_app;
                const Icon = meta.icon;
                const isAvail = channel?.available;

                return (
                  <div
                    key={name}
                    className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200/80 bg-white p-3 transition-colors hover:border-zinc-300"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`flex h-8 w-8 items-center justify-center rounded-lg border shrink-0 ${meta.bgCircle}`}>
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-zinc-900 truncate">{meta.label}</p>
                        <p className="text-[11px] text-zinc-500 truncate" title={channel?.reason || meta.desc}>
                          {channel?.reason || meta.desc}
                        </p>
                      </div>
                    </div>

                    {isAvail ? (
                      <span className="rounded-full bg-emerald-50 text-emerald-700 px-2.5 py-0.5 text-[11px] font-medium shrink-0">
                        Active
                      </span>
                    ) : (
                      <span className="rounded-full bg-zinc-100 text-zinc-600 px-2.5 py-0.5 text-[11px] font-medium shrink-0">
                        {channel ? "Standby" : "Client"}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </motion.aside>
        </div>
      )}

      {composing && <TestComposer available={sendAvailable} onClose={() => setComposing(false)} />}
    </motion.div>
  );
}
