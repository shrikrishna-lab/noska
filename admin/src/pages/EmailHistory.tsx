import { useMemo, useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useEmailHistory } from "@/lib/queries";
import { useRealtimeInvalidate } from "@/lib/queries";
import { LoadingState } from "@/components/ui/LoadingState";
import { History, Search, Eye, Mail, Clock, MousePointerClick, AlertTriangle } from "lucide-react";

const STATUS_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  sent: Mail,
  delivered: Mail,
  opened: Eye,
  clicked: MousePointerClick,
  bounced: AlertTriangle,
  complained: AlertTriangle,
  failed: AlertTriangle,
};

const STATUS_COLORS: Record<string, string> = {
  queued: "bg-gray-100 text-gray-600",
  sent: "bg-blue-100 text-blue-700",
  delivered: "bg-emerald-100 text-emerald-700",
  opened: "bg-indigo-100 text-indigo-700",
  clicked: "bg-purple-100 text-purple-700",
  bounced: "bg-amber-100 text-amber-700",
  complained: "bg-red-100 text-red-700",
  failed: "bg-red-100 text-red-700",
};

export function EmailHistory() {
  const { data: history, isLoading } = useEmailHistory(200);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  useRealtimeInvalidate(["admin", "email-history"], "email_history");

  const filtered = useMemo(() => {
    if (!history) return [];
    return history.filter((e) => {
      if (search && !e.recipient_email.toLowerCase().includes(search.toLowerCase()) && !(e.subject || "").toLowerCase().includes(search.toLowerCase())) return false;
      if (statusFilter !== "all" && e.status !== statusFilter) return false;
      return true;
    });
  }, [history, search, statusFilter]);

  const stats = useMemo(() => {
    if (!history) return null;
    const total = history.length;
    const delivered = history.filter((e) => e.status === "delivered" || e.status === "sent").length;
    const opened = history.filter((e) => e.status === "opened" || e.status === "clicked").length;
    const clicked = history.filter((e) => e.status === "clicked").length;
    return { total, delivered, opened, clicked };
  }, [history]);

  if (isLoading) return <LoadingState />;

  const historyTabs = [
    { key: "all", label: "All emails" },
    { key: "delivered", label: "Delivered" },
    { key: "opened", label: "Opened" },
    { key: "clicked", label: "Clicked" },
    { key: "bounced", label: "Bounced" },
    { key: "failed", label: "Failed" },
  ];

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Email History</h1>
          <p className="mt-1 text-sm text-muted-foreground">Complete delivery log of all outbound platform emails</p>
        </div>
        {stats && (
          <div className="flex flex-wrap items-center gap-2">
            {[
              { label: "Total", value: stats.total, tone: "bg-muted text-foreground" },
              { label: "Delivered", value: stats.delivered, tone: "bg-emerald-500/12 text-emerald-700" },
              { label: "Opened", value: stats.opened, tone: "bg-indigo-500/12 text-indigo-700" },
              { label: "Clicked", value: stats.clicked, tone: "bg-purple-500/12 text-purple-700" },
            ].map((s) => (
              <span key={s.label} className={`rounded-full px-3 py-1 text-xs font-medium tabular-nums ${s.tone}`}>
                {s.label}: {s.value}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Order-History style underlined tabs + search */}
      <div className="rounded-3xl border border-border/80 bg-card p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-col gap-3 border-b border-border/70 pb-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-5">
            {historyTabs.map((t) => {
              const isActive = statusFilter === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setStatusFilter(t.key)}
                  className={`relative pb-2 text-sm font-medium transition-colors ${
                    isActive ? "text-foreground" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {t.label}
                  {isActive && <span className="absolute inset-x-0 -bottom-[13px] h-0.5 rounded-full bg-rose-500" />}
                </button>
              );
            })}
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input placeholder="Search recipient or subject..." value={search} onChange={(e) => setSearch(e.target.value)} className="h-8 pl-8 text-xs" />
          </div>
        </div>

        {/* Column headers */}
        <div className="hidden md:grid md:grid-cols-12 items-center gap-3 px-4 text-xs font-medium text-muted-foreground">
          <span className="col-span-4">Recipient</span>
          <span className="col-span-3">Subject</span>
          <span className="col-span-2">Status</span>
          <span className="col-span-2">Sent</span>
          <span className="col-span-1 text-right">Track</span>
        </div>

        {filtered.length === 0 ? (
          <div className="p-12 text-center text-muted-foreground">
            <History className="mx-auto h-10 w-10 mb-3 opacity-35" />
            <p className="text-sm">No email history found</p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filtered.map((e) => {
              const Icon = STATUS_ICONS[e.status] || Mail;
              return (
                <div
                  key={e.id}
                  className="grid grid-cols-1 md:grid-cols-12 items-center gap-3 rounded-2xl border border-border/70 bg-background/70 px-4 py-3 text-sm transition-[box-shadow,transform] hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div className="md:col-span-4 flex items-center gap-2.5 min-w-0">
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-foreground">
                      {(e.recipient_email || "E").charAt(0).toUpperCase()}
                    </div>
                    <span className="truncate font-medium text-foreground">{e.recipient_email}</span>
                  </div>
                  <span className="md:col-span-3 truncate text-xs text-muted-foreground">{e.subject || "—"}</span>
                  <div className="md:col-span-2">
                    <Badge className={`text-[10px] ${STATUS_COLORS[e.status] || ""}`}>
                      <Icon className="inline h-3 w-3 mr-1" />
                      {e.status}
                    </Badge>
                  </div>
                  <span className="md:col-span-2 text-xs text-muted-foreground tabular-nums">
                    {e.sent_at ? new Date(e.sent_at).toLocaleDateString() : new Date(e.created_at).toLocaleDateString()}
                  </span>
                  <span className="md:col-span-1 text-right text-xs text-muted-foreground tabular-nums">
                    {e.clicked_at ? "Clicked" : e.opened_at ? "Opened" : "Sent"}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
