import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence, type Variants } from "framer-motion";
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  CreditCard,
  Inbox,
  Info,
  Megaphone,
  Radio,
  Search,
  Send,
  Settings,
  Shield,
  Sparkles,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import { PageHeader } from "@/components/ui/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Portal } from "@/components/ui/Portal";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { LoadingState } from "@/components/ui/LoadingState";
import { EmptyState } from "@/components/ui/EmptyState";
import { useConfirmDialog } from "@/components/ui/ConfirmationDialog";
import { adminSelect } from "@/lib/queries";
import {
  useDeleteUserNotification,
  useSendUserNotification,
  useUserNotificationOverview,
} from "@/lib/userNotifications";
import { useAuth } from "@/lib/auth";
import { hasRole } from "@/lib/rbac";
import { NotificationPlatform } from "./NotificationPlatform";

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

const SEVERITY_META: Record<
  string,
  { label: string; bg: string; text: string; border: string; iconBg: string; icon: typeof Info }
> = {
  info: {
    label: "Info",
    bg: "bg-blue-50",
    text: "text-blue-700",
    border: "border-blue-200",
    iconBg: "from-blue-500 to-indigo-500",
    icon: Info,
  },
  success: {
    label: "Success",
    bg: "bg-emerald-50",
    text: "text-emerald-700",
    border: "border-emerald-200",
    iconBg: "from-emerald-500 to-teal-500",
    icon: CheckCircle2,
  },
  warning: {
    label: "Warning",
    bg: "bg-amber-50",
    text: "text-amber-700",
    border: "border-amber-200",
    iconBg: "from-amber-400 to-orange-500",
    icon: AlertTriangle,
  },
  critical: {
    label: "Critical",
    bg: "bg-rose-50",
    text: "text-rose-700",
    border: "border-rose-200",
    iconBg: "from-rose-500 to-red-600",
    icon: AlertTriangle,
  },
};

const CATEGORY_META: Record<string, { label: string; icon: typeof Megaphone }> = {
  broadcast: { label: "Broadcast", icon: Megaphone },
  system: { label: "System", icon: Settings },
  task: { label: "Task", icon: CheckCircle2 },
  mention: { label: "Mention", icon: UserRound },
  ai: { label: "AI", icon: Sparkles },
  automation: { label: "Automation", icon: Shield },
  invite: { label: "Invite", icon: CreditCard },
};

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(diffMs) || diffMs < 0) return "just now";
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

function WhiteTactileKpi({
  label,
  value,
  hint,
  icon: Icon,
  accent = "amber",
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon: typeof Bell;
  accent?: "amber" | "emerald" | "purple" | "rose";
}) {
  const accentStyles = {
    amber: "bg-amber-50 text-amber-600 border-amber-100",
    emerald: "bg-emerald-50 text-emerald-600 border-emerald-100",
    purple: "bg-purple-50 text-purple-600 border-purple-100",
    rose: "bg-rose-50 text-rose-600 border-rose-100",
  }[accent];

  return (
    <motion.div
      variants={itemVariants}
      className="group flex flex-col justify-between rounded-2xl border border-black/[0.06] bg-white p-4 shadow-[0_2px_10px_rgba(0,0,0,0.03)] transform-gpu transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_4px_16px_rgba(0,0,0,0.06)]"
    >
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-extrabold text-zinc-400 uppercase tracking-wider">{label}</span>
        <div className={`flex h-7 w-7 items-center justify-center rounded-lg border ${accentStyles}`}>
          <Icon className="h-3.5 w-3.5" />
        </div>
      </div>

      <div className="mt-2">
        <p className="text-2xl font-black tracking-tight text-zinc-900">{value}</p>
        {hint && <p className="text-[11px] text-zinc-400 font-medium truncate mt-0.5">{hint}</p>}
      </div>
    </motion.div>
  );
}

function ComposerModal({ onClose }: { onClose: () => void }) {
  const { user } = useAuth();
  const canSend = hasRole(user, "admin");
  const send = useSendUserNotification();
  const confirm = useConfirmDialog();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [category, setCategory] = useState("broadcast");
  const [severity, setSeverity] = useState("info");
  const [broadcast, setBroadcast] = useState(true);
  const [userIdsText, setUserIdsText] = useState("");
  const [resolvedLabels, setResolvedLabels] = useState<Record<string, string>>({});
  const [isTest, setIsTest] = useState(false);
  const [lookupEmail, setLookupEmail] = useState("");
  const [lookingUp, setLookingUp] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, submitting]);

  const parsedUserIds = useMemo(
    () => [...new Set(userIdsText.split(/[\s,]+/).filter(Boolean))],
    [userIdsText],
  );

  const removeUserId = (idToRemove: string) => {
    const next = parsedUserIds.filter((id) => id !== idToRemove);
    setUserIdsText(next.join(", "));
  };

  const lookupUser = async () => {
    const query = lookupEmail.trim();
    if (!query) return;
    setLookingUp(true);
    try {
      let rows: { id: string; user_name: string | null; email: string | null }[] = [];

      if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(query)) {
        rows = await adminSelect<{ id: string; user_name: string | null; email: string | null }>(
          "user_profiles",
          "id,user_name,email",
          { eq: ["id", query], limit: 1 },
        );
      } else if (query.startsWith("user_")) {
        rows = await adminSelect<{ id: string; user_name: string | null; email: string | null }>(
          "user_profiles",
          "id,user_name,email",
          { eq: ["user_id", query], limit: 1 },
        );
      }

      if (rows.length === 0 && query.includes("@")) {
        rows = await adminSelect<{ id: string; user_name: string | null; email: string | null }>(
          "user_profiles",
          "id,user_name,email",
          { eq: ["email", query.toLowerCase()], limit: 1 },
        );
      }

      if (rows.length === 0) {
        rows = await adminSelect<{ id: string; user_name: string | null; email: string | null }>(
          "user_profiles",
          "id,user_name,email",
          { eq: ["user_name", query], limit: 1 },
        );
      }

      if (rows.length === 0 && !query.includes("@")) {
        rows = await adminSelect<{ id: string; user_name: string | null; email: string | null }>(
          "user_profiles",
          "id,user_name,email",
          { eq: ["email", query.toLowerCase()], limit: 1 },
        );
      }

      if (rows.length === 0) {
        if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(query)) {
          setUserIdsText((prev) => {
            const existing = new Set(prev.split(/[\s,]+/).filter(Boolean));
            existing.add(query);
            return [...existing].join(", ");
          });
          toast.success(`Added target UUID: ${query}`);
          setLookupEmail("");
        } else {
          toast.error(`No user found for "${query}" (checked username, email, Clerk ID & UUID)`);
        }
      } else {
        const found = rows[0];
        const label = found.user_name ? `@${found.user_name}` : found.email || found.id;
        setResolvedLabels((prev) => ({ ...prev, [found.id]: label }));
        setUserIdsText((prev) => {
          const existing = new Set(prev.split(/[\s,]+/).filter(Boolean));
          existing.add(found.id);
          return [...existing].join(", ");
        });
        toast.success(`Added ${label}`);
        setLookupEmail("");
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Lookup failed");
    }
    setLookingUp(false);
  };

  const handleSubmit = async () => {
    if (!canSend || !title.trim() || submitting || (isTest && broadcast)) return;
    if (parsedUserIds.length > 500) {
      toast.error("Target at most 500 users per send");
      return;
    }
    if (!broadcast && parsedUserIds.length === 0) {
      toast.error("Add at least one target user id or enable Broadcast");
      return;
    }
    const ok = await confirm.confirm(
      broadcast
        ? {
            title: "Broadcast to ALL active users?",
            description: `“${title}” will appear in the Notification Center of every user across Web and Desktop immediately. ${isTest ? "Marked as TEST." : ""}`,
            variant: "warning",
            confirmText: "Broadcast Now",
          }
        : {
            title: `Deliver to ${parsedUserIds.length} user${parsedUserIds.length === 1 ? "" : "s"}?`,
            description: `“${title}” will be delivered directly to their Notification Center${isTest ? " as a labelled TEST" : ""}.`,
            variant: "confirm",
            confirmText: "Send Notification",
          },
    );
    if (!ok) return;

    setSubmitting(true);
    send.mutate(
      {
        title: title.trim(),
        body: body.trim(),
        category,
        severity,
        broadcast,
        isTest,
        userIds: broadcast ? [] : parsedUserIds,
      },
      {
        onSuccess: (res) => {
          toast.success(`Dispatched to ${res.count} user${res.count === 1 ? "" : "s"}`);
          onClose();
        },
        onError: (err) => {
          toast.error(err instanceof Error ? err.message : "Failed to dispatch notification");
          setSubmitting(false);
        },
      },
    );
  };

  const sevMeta = SEVERITY_META[severity] || SEVERITY_META.info;
  const SevIcon = sevMeta.icon;
  const catMeta = CATEGORY_META[category] || CATEGORY_META.broadcast;

  return (
    <Portal>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-md animate-fade-in"
        onClick={() => !submitting && onClose()}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          transition={{ type: "spring", stiffness: 400, damping: 30 }}
          onClick={(e) => e.stopPropagation()}
          className="relative w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-3xl border border-black/[0.08] bg-white/95 backdrop-blur-2xl p-6 sm:p-7 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.18)]"
        >
          {/* Header */}
          <div className="flex items-center justify-between pb-4 border-b border-zinc-100">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-[0_6px_20px_rgba(245,158,11,0.28)]">
                <Send className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-lg font-black text-zinc-900 tracking-tight">Create In-App Notification</h3>
                <p className="text-xs text-zinc-500">Dispatch live alerts directly into user notification inboxes</p>
              </div>
            </div>
            <motion.button
              whileHover={{ scale: 1.08 }}
              whileTap={{ scale: 0.92 }}
              onClick={onClose}
              disabled={submitting}
              aria-label="Close composer"
              className="rounded-full p-2 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600 transition-colors cursor-pointer"
            >
              <X className="h-5 w-5" />
            </motion.button>
          </div>

          {/* Live Capsule Preview */}
          <div className="my-4 rounded-2xl border border-black/[0.06] bg-zinc-50/75 p-3.5 shadow-inner">
            <div className="flex items-center justify-between text-[10px] font-mono font-bold text-zinc-400 mb-2 uppercase tracking-wider">
              <span>Live Client Preview</span>
              <span className="flex items-center gap-1.5">
                <span className={`rounded-full border px-2 py-0.5 text-[9px] font-semibold ${sevMeta.bg} ${sevMeta.text} ${sevMeta.border}`}>
                  {sevMeta.label}
                </span>
                <span className="rounded-full border border-zinc-200 bg-white px-2 py-0.5 text-[9px] font-semibold text-zinc-600">
                  {catMeta.label}
                </span>
              </span>
            </div>
            <div className="flex items-start gap-3 rounded-xl bg-white p-3.5 border border-black/[0.06] shadow-sm">
              <div className={`flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br ${sevMeta.iconBg} text-white shrink-0 shadow-xs`}>
                <SevIcon className="h-4.5 w-4.5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {isTest && (
                      <span className="rounded-full bg-amber-100 px-1.5 py-0.2 text-[9px] font-bold text-amber-800 shrink-0">
                        TEST
                      </span>
                    )}
                    <p className="font-extrabold text-xs text-zinc-900 truncate">
                      {title.trim() || "Notification Title Preview"}
                    </p>
                  </div>
                  <span className="text-[10px] text-zinc-400 font-mono shrink-0">now</span>
                </div>
                <p className="text-xs text-zinc-500 mt-0.5 line-clamp-2 leading-relaxed">
                  {body.trim() || "Message body preview will render here across Desktop & Web clients."}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="composer-title" className="text-xs font-bold text-zinc-700">Notification Title</Label>
                <span className="text-[10px] font-mono text-zinc-400">{title.length}/140</span>
              </div>
              <Input
                id="composer-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Workspace Migration Complete"
                className="h-10 text-xs rounded-xl bg-white border-zinc-200/90 focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20"
                maxLength={140}
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="composer-body" className="text-xs font-bold text-zinc-700">Message Body</Label>
                <span className="text-[10px] font-mono text-zinc-400">{body.length}/500</span>
              </div>
              <Textarea
                id="composer-body"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Describe details or next actions..."
                rows={3}
                className="text-xs rounded-xl bg-white border-zinc-200/90 focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20"
                maxLength={500}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-zinc-700">Category</Label>
                <Select value={category} onValueChange={setCategory}>
                  <SelectTrigger className="h-10 text-xs rounded-xl bg-white border-zinc-200/90">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl border-zinc-200">
                    <SelectItem value="broadcast">General Broadcast</SelectItem>
                    <SelectItem value="system">System Alert</SelectItem>
                    <SelectItem value="task">Task Update</SelectItem>
                    <SelectItem value="mention">Mention</SelectItem>
                    <SelectItem value="ai">AI Activity</SelectItem>
                    <SelectItem value="automation">Automation</SelectItem>
                    <SelectItem value="invite">Invite</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-zinc-700">Severity</Label>
                <Select value={severity} onValueChange={setSeverity}>
                  <SelectTrigger className="h-10 text-xs rounded-xl bg-white border-zinc-200/90">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl border-zinc-200">
                    <SelectItem value="info">Info</SelectItem>
                    <SelectItem value="success">Success</SelectItem>
                    <SelectItem value="warning">Warning</SelectItem>
                    <SelectItem value="critical">Critical</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Broadcast Switch Card */}
            <div className="flex items-center justify-between rounded-2xl border border-black/[0.06] bg-zinc-50/70 p-4">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600">
                  {broadcast ? <Megaphone className="h-5 w-5" /> : <UserRound className="h-5 w-5" />}
                </div>
                <div>
                  <p className="text-xs font-bold text-zinc-900">Broadcast to all active users</p>
                  <p className="text-[11px] text-zinc-500">Turn off to target explicit users by username, email, or user ID.</p>
                </div>
              </div>
              <Switch checked={broadcast} onCheckedChange={setBroadcast} disabled={isTest || submitting} />
            </div>

            {!broadcast && (
              <div className="space-y-3 rounded-2xl border border-black/[0.06] bg-zinc-50/70 p-4">
                <div className="flex gap-2">
                  <Input
                    value={lookupEmail}
                    onChange={(e) => setLookupEmail(e.target.value)}
                    placeholder="Search by Username, Email, or User ID…"
                    className="h-9 text-xs rounded-lg bg-white border-zinc-200"
                    onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), void lookupUser())}
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-9 text-xs cursor-pointer"
                    onClick={() => void lookupUser()}
                    disabled={lookingUp || !lookupEmail.trim()}
                  >
                    {lookingUp ? "Searching..." : "Lookup"}
                  </Button>
                </div>

                {parsedUserIds.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {parsedUserIds.map((id) => (
                      <span
                        key={id}
                        className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-700"
                      >
                        <span className="truncate max-w-[180px]">{resolvedLabels[id] || id}</span>
                        <button
                          type="button"
                          onClick={() => removeUserId(id)}
                          aria-label={`Remove ${id}`}
                          className="text-zinc-400 hover:text-zinc-700 cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                <Textarea
                  value={userIdsText}
                  onChange={(e) => setUserIdsText(e.target.value)}
                  placeholder="Target user IDs or UUIDs (comma separated, max 500)"
                  rows={2}
                  className="text-xs font-mono rounded-lg bg-white border-zinc-200"
                />
              </div>
            )}

            {/* Test Mode Switch Card */}
            <div className="flex items-center justify-between rounded-2xl border border-amber-200/80 bg-amber-50/60 p-4">
              <div className="space-y-0.5">
                <p className="text-xs font-bold text-amber-800">Send in Test Mode</p>
                <p className="text-[11px] text-zinc-600">Labelled “[TEST]” in client apps. Requires explicit user IDs.</p>
              </div>
              <Switch
                checked={isTest}
                disabled={submitting}
                onCheckedChange={(checked) => {
                  setIsTest(checked);
                  if (checked) setBroadcast(false);
                }}
              />
            </div>

            <motion.div whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.99 }}>
              <Button
                className="w-full h-11 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-white font-extrabold rounded-xl shadow-[0_4px_16px_rgba(245,158,11,0.3)] gap-2 cursor-pointer transition-all"
                onClick={() => void handleSubmit()}
                disabled={
                  !canSend ||
                  !title.trim() ||
                  submitting ||
                  (isTest && broadcast) ||
                  (!broadcast && parsedUserIds.length === 0)
                }
              >
                <Send className="h-4 w-4" />
                {submitting
                  ? "Delivering..."
                  : isTest
                    ? "Send Test Capsule"
                    : broadcast
                      ? "Broadcast to All Users"
                      : `Deliver to ${parsedUserIds.length} User${parsedUserIds.length === 1 ? "" : "s"}`}
              </Button>
            </motion.div>
          </div>
        </motion.div>
      </div>
    </Portal>
  );
}

export function UserNotifications() {
  const { user } = useAuth();
  const canSend = hasRole(user, "admin");
  const [activeTab, setActiveTab] = useState<"operations" | "legacy">("operations");
  const [composing, setComposing] = useState(false);

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-4">
      <PageHeader
        title="User Notifications"
        description="Monitor delivery pipelines, realtime telemetry, and cross-platform notifications hub"
        actions={
          <Button
            disabled={!canSend}
            onClick={() => setComposing(true)}
            className="h-9 bg-zinc-900 hover:bg-zinc-800 text-white font-semibold rounded-lg px-4 text-xs gap-1.5 cursor-pointer transition-colors"
          >
            <Send className="h-3.5 w-3.5" /> Send Notification
          </Button>
        }
      />

      {/* Segmented Tab Bar */}
      <div className="inline-flex p-1 rounded-xl bg-zinc-100/90 border border-black/[0.06] shadow-2xs">
        <button
          type="button"
          onClick={() => setActiveTab("operations")}
          className={`relative z-10 px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer rounded-lg ${
            activeTab === "operations" ? "text-zinc-900" : "text-zinc-500 hover:text-zinc-900"
          }`}
        >
          {activeTab === "operations" && (
            <motion.div
              layoutId="activeUserTab"
              transition={{ type: "spring", stiffness: 450, damping: 32 }}
              className="absolute inset-0 rounded-lg bg-white shadow-[0_1px_4px_rgba(0,0,0,0.08)]"
            />
          )}
          <span className="relative z-20 flex items-center gap-1.5">
            <Radio className="h-3.5 w-3.5 text-amber-500" />
            Platform Operations & Telemetry
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("legacy")}
          className={`relative z-10 px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer rounded-lg ${
            activeTab === "legacy" ? "text-zinc-900" : "text-zinc-500 hover:text-zinc-900"
          }`}
        >
          {activeTab === "legacy" && (
            <motion.div
              layoutId="activeUserTab"
              transition={{ type: "spring", stiffness: 450, damping: 32 }}
              className="absolute inset-0 rounded-lg bg-white shadow-[0_1px_4px_rgba(0,0,0,0.08)]"
            />
          )}
          <span className="relative z-20 flex items-center gap-1.5">
            <Megaphone className="h-3.5 w-3.5 text-orange-500" />
            Active Sends & In-App Broadcasts
          </span>
        </button>
      </div>

      <AnimatePresence mode="wait">
        {activeTab === "operations" ? (
          <motion.div
            key="operations"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
            className="mt-2"
          >
            <NotificationPlatform />
          </motion.div>
        ) : (
          <motion.div
            key="legacy"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
            className="mt-2"
          >
            <LegacyUserNotifications onCompose={() => setComposing(true)} />
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>{composing && <ComposerModal onClose={() => setComposing(false)} />}</AnimatePresence>
    </div>
  );
}

function LegacyUserNotifications({ onCompose }: { onCompose: () => void }) {
  const { user } = useAuth();
  const canSend = hasRole(user, "admin");
  const { data, isLoading, error } = useUserNotificationOverview();
  const deleteNotification = useDeleteUserNotification();
  const confirm = useConfirmDialog();
  const [search, setSearch] = useState("");
  const [scopeFilter, setScopeFilter] = useState<"all" | "broadcast" | "targeted" | "test">("all");

  const recent = useMemo(() => data?.recent ?? [], [data]);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return recent.filter((row) => {
      if (scopeFilter === "broadcast" && !row.broadcast) return false;
      if (scopeFilter === "targeted" && row.broadcast) return false;
      if (scopeFilter === "test" && !row.is_test) return false;
      if (!q) return true;
      return (
        row.title.toLowerCase().includes(q) ||
        row.body.toLowerCase().includes(q) ||
        row.target_label.toLowerCase().includes(q) ||
        row.category.toLowerCase().includes(q)
      );
    });
  }, [recent, search, scopeFilter]);

  const handleDelete = async (id: string, title: string) => {
    if (!canSend) return;
    const ok = await confirm.confirm({
      title: "Delete notification?",
      description: `“${title}” will be removed from all users' Notification Centers immediately.`,
      variant: "delete",
      confirmText: "Delete",
    });
    if (!ok) return;
    deleteNotification.mutate(id, {
      onSuccess: () => toast.success("Notification removed"),
      onError: (e) => toast.error(e instanceof Error ? e.message : "Delete failed"),
    });
  };

  if (isLoading) return <LoadingState />;
  if (error || !data) {
    return (
      <div className="space-y-4">
        <EmptyState
          title="Notification service unavailable"
          description={error instanceof Error ? error.message : "Could not load overview."}
        />
      </div>
    );
  }

  const kpis = data.kpis;

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="show"
      className="space-y-4"
    >
      {/* Unified 4-Stat Strip */}
      <motion.div
        variants={itemVariants}
        className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-zinc-100 rounded-xl border border-zinc-200/80 bg-white"
      >
        <div className="p-4">
          <span className="text-xs font-medium text-zinc-500">Sent (30d)</span>
          <p className="mt-1.5 text-2xl font-bold tracking-tight tabular-nums text-zinc-900">{kpis.sent_30d}</p>
          <p className="text-xs text-zinc-400 mt-0.5">{kpis.recipients_30d.toLocaleString()} recipient deliveries</p>
        </div>
        <div className="p-4">
          <span className="text-xs font-medium text-zinc-500">Read rate (30d)</span>
          <p className="mt-1.5 text-2xl font-bold tracking-tight tabular-nums text-emerald-700">
            {kpis.read_rate_30d != null ? `${kpis.read_rate_30d}%` : "—"}
          </p>
          <p className="text-xs text-zinc-400 mt-0.5">Confirmed read receipts</p>
        </div>
        <div className="p-4">
          <span className="text-xs font-medium text-zinc-500">Broadcasts (30d)</span>
          <p className="mt-1.5 text-2xl font-bold tracking-tight tabular-nums text-zinc-900">{kpis.broadcasts_30d}</p>
          <p className="text-xs text-zinc-400 mt-0.5">All-users active sends</p>
        </div>
        <div className="p-4">
          <span className="text-xs font-medium text-zinc-500">Test runs (30d)</span>
          <p className="mt-1.5 text-2xl font-bold tracking-tight tabular-nums text-zinc-900">{kpis.tests_30d}</p>
          <p className="text-xs text-zinc-400 mt-0.5">Targeted test sends</p>
        </div>
      </motion.div>

      {/* Sent Notifications Ledger (flat, table-first, no card-in-card) */}
      <motion.section variants={itemVariants} className="space-y-3 pt-1">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-zinc-900">Recent sent notifications</h3>
            <p className="text-xs text-zinc-500">
              {filtered.length} of {recent.length} notifications
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:w-52">
              <Search className="h-3.5 w-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search title, body, target…"
                className="h-8 pl-8 text-xs rounded-lg bg-zinc-50/70 border-zinc-200/80"
              />
            </div>

            <div className="inline-flex rounded-lg bg-zinc-100/90 p-0.5 border border-black/[0.05]">
              {(["all", "broadcast", "targeted", "test"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setScopeFilter(tab)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold capitalize transition-colors cursor-pointer ${
                    scopeFilter === tab
                      ? "bg-white text-zinc-900 shadow-2xs"
                      : "text-zinc-500 hover:text-zinc-900"
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="p-8 text-center rounded-xl border border-zinc-200/80 bg-white">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-100 text-zinc-400">
              <Inbox className="h-5 w-5" />
            </div>
            <h4 className="mt-2.5 font-semibold text-xs text-zinc-900">
              {recent.length === 0 ? "No notifications sent yet" : "No matching notifications"}
            </h4>
            <p className="mt-0.5 text-xs text-zinc-500">
              {recent.length === 0
                ? "Click 'Send Notification' above to publish your first in-app alert."
                : "Try clearing the search query or switching the filter."}
            </p>
            {recent.length === 0 && canSend && (
              <Button
                variant="outline"
                size="sm"
                onClick={onCompose}
                className="mt-3 h-8 text-xs rounded-lg cursor-pointer"
              >
                <Send className="h-3 w-3 mr-1.5" /> Send first notification
              </Button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-zinc-200/80 bg-white">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50/70 text-zinc-600 font-medium">
                  <th className="px-3.5 py-2.5">Notification</th>
                  <th className="px-3 py-2.5">Category</th>
                  <th className="px-3 py-2.5">Severity</th>
                  <th className="px-3 py-2.5">Target</th>
                  <th className="px-3 py-2.5">Reads</th>
                  <th className="px-3 py-2.5">Sent</th>
                  <th className="px-3 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {filtered.map((row) => {
                  const sev = SEVERITY_META[row.severity] || SEVERITY_META.info;
                  const cat = CATEGORY_META[row.category] || { label: row.category || "General", icon: Bell };
                  const CatIcon = cat.icon;

                  return (
                    <tr key={row.id} className="hover:bg-zinc-50/70 transition-colors">
                      <td className="px-3.5 py-2.5 max-w-[280px]">
                        <div className="flex items-center gap-1.5">
                          {row.is_test && (
                            <span className="bg-amber-100 text-amber-800 border border-amber-200 text-[10px] font-medium px-1.5 py-0 rounded">
                              Test
                            </span>
                          )}
                          <span className="font-semibold text-zinc-900 truncate" title={row.title}>
                            {row.title}
                          </span>
                        </div>
                        {row.body && (
                          <p className="text-xs text-zinc-500 truncate mt-0.5" title={row.body}>
                            {row.body}
                          </p>
                        )}
                      </td>

                      <td className="px-3 py-2.5 text-zinc-700 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5">
                          <CatIcon className="h-3.5 w-3.5 text-zinc-500" />
                          <span>{cat.label}</span>
                        </span>
                      </td>

                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${sev.bg} ${sev.text} ${sev.border}`}
                        >
                          {sev.label}
                        </span>
                      </td>

                      <td className="px-3 py-2.5 text-zinc-600 whitespace-nowrap">
                        {row.broadcast ? (
                          <span className="font-medium text-zinc-900">All users</span>
                        ) : (
                          <span className="font-mono text-[11px]">{row.target_label}</span>
                        )}
                      </td>

                      <td className="px-3 py-2.5 tabular-nums font-medium text-emerald-700 whitespace-nowrap">
                        {row.read_count.toLocaleString()}
                      </td>

                      <td className="px-3 py-2.5 text-zinc-500 tabular-nums whitespace-nowrap" title={row.created_by_email || undefined}>
                        {formatRelativeTime(row.created_at)}
                      </td>

                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 rounded-lg hover:bg-rose-50 text-zinc-400 hover:text-rose-600 cursor-pointer"
                          title="Delete notification"
                          disabled={!canSend || deleteNotification.isPending}
                          onClick={() => void handleDelete(row.id, row.title)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </motion.section>
    </motion.div>
  );
}
