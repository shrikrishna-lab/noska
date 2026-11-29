import { useState, useMemo } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Portal } from "@/components/ui/Portal";
import {
  useNewsletterSubscribers,
  useCreateNewsletterSubscriber,
  useRealtimeInvalidate,
} from "@/lib/queries";
import { LoadingState } from "@/components/ui/LoadingState";
import { downloadCSV } from "@/lib/utils";
import { Users, Search, Download, UserPlus, Loader2, X } from "lucide-react";
import toast from "react-hot-toast";
import { cn } from "@/lib/utils";

const SOURCES = ["all", "waitlist", "signup", "manual", "import", "referral"];

const STATUSES = ["active", "unsubscribed", "bounced"] as const;

function AddSubscriberDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const create = useCreateNewsletterSubscriber();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [source, setSource] = useState("manual");
  const [status, setStatus] = useState<string>("active");

  const handleSubmit = async () => {
    if (!email.trim() || !email.includes("@")) { toast.error("Enter a valid email"); return; }
    await create.mutateAsync({ email: email.trim(), name: name.trim() || undefined, source, status });
    toast.success("Subscriber added");
    onOpenChange(false);
    setEmail(""); setName(""); setSource("manual"); setStatus("active");
  };

  return (
    <Portal>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => onOpenChange(false)}>
          <div className="w-full max-w-md rounded-xl border bg-background p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold">Add Subscriber</h2>
              <Button variant="ghost" size="icon" onClick={() => onOpenChange(false)}><X className="h-4 w-4" /></Button>
            </div>
            <div className="space-y-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">Email</label>
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="subscriber@example.com" />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Name</label>
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Optional" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">Source</label>
                  <select
                    className="flex h-9 w-full rounded-lg border border-input bg-transparent px-3 py-1 text-sm"
                    value={source}
                    onChange={(e) => setSource(e.target.value)}
                  >
                    <option value="waitlist">Waitlist</option>
                    <option value="signup">Roadmap</option>
                    <option value="manual">Manual</option>
                    <option value="import">Import</option>
                    <option value="referral">Referral</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">Status</label>
                  <select
                    className="flex h-9 w-full rounded-lg border border-input bg-transparent px-3 py-1 text-sm"
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                  >
                    {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" className="flex-1" onClick={() => onOpenChange(false)}>Cancel</Button>
                <Button className="flex-1" onClick={handleSubmit} disabled={create.isPending || !email.trim()}>
                  {create.isPending ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <UserPlus className="mr-1 h-4 w-4" />}
                  Add Subscriber
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </Portal>
  );
}

export function Subscribers() {
  const { data: subscribers, isLoading } = useNewsletterSubscribers();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [sourceFilter, setSourceFilter] = useState<string>("all");
  const [showAdd, setShowAdd] = useState(false);
  useRealtimeInvalidate(["admin", "newsletter-subscribers"], "newsletter_subscribers");

  const filtered = useMemo(() => {
    if (!subscribers) return [];
    return subscribers.filter((s) => {
      if (search && !s.email.toLowerCase().includes(search.toLowerCase()) && !(s.name || "").toLowerCase().includes(search.toLowerCase())) return false;
      if (statusFilter !== "all" && s.status !== statusFilter) return false;
      if (sourceFilter !== "all" && s.source !== sourceFilter) return false;
      return true;
    });
  }, [subscribers, search, statusFilter, sourceFilter]);

  const stats = useMemo(() => {
    if (!subscribers) return { total: 0, active: 0, unsubscribed: 0, bounced: 0 };
    return {
      total: subscribers.length,
      active: subscribers.filter((s) => s.status === "active").length,
      unsubscribed: subscribers.filter((s) => s.status === "unsubscribed").length,
      bounced: subscribers.filter((s) => s.status === "bounced").length,
    };
  }, [subscribers]);

  const handleExport = () => {
    if (filtered.length === 0) { toast.error("No subscribers to export"); return; }
    downloadCSV("subscribers.csv", filtered.map((s) => ({
      email: s.email, name: s.name || "", status: s.status, source: s.source === "signup" ? "Roadmap" : s.source,
      subscribed_at: s.subscribed_at,
    })));
    toast.success("CSV exported");
  };

  if (isLoading) return <LoadingState />;

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Subscribers</h1>
          <p className="mt-1 text-sm text-muted-foreground">{stats.active} active subscribers across platform channels</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" className="h-9 rounded-full px-4 text-xs" onClick={handleExport}>
            <Download className="mr-1.5 h-3.5 w-3.5" /> Export
          </Button>
          <Button size="sm" className="h-9 rounded-full bg-foreground px-4 text-xs text-background hover:bg-foreground/90" onClick={() => setShowAdd(true)}>
            <UserPlus className="mr-1.5 h-3.5 w-3.5" /> Add Subscriber
          </Button>
        </div>
      </div>

      {/* Team-Members style 4 bordered KPI cards */}
      <div className="rounded-3xl border border-border/80 bg-card p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {SOURCES.map((src) => (
            <button
              key={src}
              type="button"
              onClick={() => setSourceFilter(src)}
              className={cn(
                "rounded-xl px-3 py-1.5 text-xs font-medium transition-colors capitalize",
                sourceFilter === src ? "bg-muted text-foreground font-semibold" : "text-muted-foreground hover:text-foreground"
              )}
            >
              {src === "signup" ? "Roadmap" : src === "all" ? "All Sources" : src}
            </button>
          ))}
        </div>

        <div className="grid gap-3 grid-cols-2 md:grid-cols-4">
          {[
            { label: "Total Subscribers", value: stats.total, tone: "text-foreground" },
            { label: "Active Now", value: stats.active, tone: "text-emerald-600" },
            { label: "Unsubscribed", value: stats.unsubscribed, tone: "text-amber-600" },
            { label: "Bounced", value: stats.bounced, tone: "text-rose-600" },
          ].map((k) => (
            <div key={k.label} className="rounded-2xl border border-border/70 bg-background/60 p-4">
              <p className="text-xs font-medium text-muted-foreground">{k.label}</p>
              <p className={`mt-2 text-2xl font-semibold tracking-tight tabular-nums ${k.tone}`}>{k.value}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-3xl border border-border/80 bg-card p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-52 max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input placeholder="Search by email or name..." value={search} onChange={(e) => setSearch(e.target.value)} className="h-8 pl-8 text-xs" />
          </div>
          <select
            className="flex h-8 w-36 rounded-lg border border-input bg-background px-3 py-1 text-xs"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="unsubscribed">Unsubscribed</option>
            <option value="bounced">Bounced</option>
          </select>
        </div>

        {filtered.length === 0 ? (
          <div className="p-12 text-center text-muted-foreground">
            <Users className="mx-auto h-10 w-10 mb-3 opacity-30" />
            <p className="text-sm">No subscribers found</p>
          </div>
        ) : (
          <div className="divide-y divide-border/70">
            <div className="grid grid-cols-12 items-center gap-3 px-3 py-2 text-xs font-medium text-muted-foreground">
              <span className="col-span-4">Email</span>
              <span className="col-span-3">Name</span>
              <span className="col-span-2">Status</span>
              <span className="col-span-1">Source</span>
              <span className="col-span-2 text-right">Subscribed</span>
            </div>
            {filtered.map((s) => {
              const isAct = s.status === "active";
              return (
                <div key={s.id} className="grid grid-cols-12 items-center gap-3 px-3 py-2.5 text-sm hover:bg-muted/30">
                  <span className="col-span-4 truncate font-medium">{s.email}</span>
                  <span className="col-span-3 truncate text-xs text-muted-foreground">{s.name || "—"}</span>
                  <span className="col-span-2">
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium capitalize ${isAct ? "bg-sky-500/12 text-sky-700" : "bg-amber-500/12 text-amber-700"
                      }`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${isAct ? "bg-sky-500" : "bg-amber-500"}`} />
                      {s.status}
                    </span>
                  </span>
                  <span className="col-span-1 text-xs text-muted-foreground capitalize truncate">{s.source === "signup" ? "Roadmap" : s.source}</span>
                  <span className="col-span-2 text-right text-xs tabular-nums text-muted-foreground">{new Date(s.subscribed_at).toLocaleDateString()}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <AddSubscriberDialog open={showAdd} onOpenChange={setShowAdd} />
    </div>
  );
}