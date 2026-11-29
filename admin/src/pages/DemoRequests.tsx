import { useState, useMemo } from "react";
import { Portal } from "@/components/ui/Portal";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { PageHeader } from "@/components/ui/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useDemoRequests, useRealtimeInvalidate, useUpdateDemoRequest, useDeleteDemoRequest } from "@/lib/queries";
import type { DemoRequest } from "@/lib/types";
import { LoadingState } from "@/components/ui/LoadingState";
import { EmptyState } from "@/components/ui/EmptyState";
import { Mail, Trash2, Loader2, Check, X, Search, MessageSquare, Clock, Eye, ExternalLink, Copy, RefreshCw } from "lucide-react";
import toast from "react-hot-toast";
import { useConfirmDialog } from "@/components/ui/ConfirmationDialog";

const STATUS_CONFIG: Record<string, { label: string; variant: "secondary" | "default" | "success" | "warning" | "destructive" | "outline"; color: string }> = {
  new: { label: "New", variant: "secondary", color: "text-blue-500" },
  contacted: { label: "Contacted", variant: "warning", color: "text-amber-500" },
  qualified: { label: "Qualified", variant: "default", color: "text-purple-500" },
  closed: { label: "Closed", variant: "success", color: "text-green-500" },
  lost: { label: "Lost", variant: "destructive", color: "text-red-500" },
};

export function DemoRequests() {
  const { data: requests, isLoading, refetch, isFetching } = useDemoRequests();
  const updateMutation = useUpdateDemoRequest();
  const deleteMutation = useDeleteDemoRequest();
  const { confirm } = useConfirmDialog();
  useRealtimeInvalidate(["admin", "demo-requests"], "demo_requests");

  const [selectedRequest, setSelectedRequest] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [detailNotes, setDetailNotes] = useState("");

  const filtered = useMemo(() => {
    if (!requests) return [];
    return requests.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        if (!r.name?.toLowerCase().includes(q) && !r.email?.toLowerCase().includes(q) && !r.company?.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [requests, searchQuery, statusFilter]);

  const detail = useMemo(() => {
    if (!selectedRequest || !requests) return null;
    return requests.find((r) => r.id === selectedRequest) ?? null;
  }, [selectedRequest, requests]);

  const handleStatusChange = async (id: string, status: string) => {
    try {
      await updateMutation.mutateAsync({ id, data: { status } });
      toast.success(`Status updated to ${status}`);
    } catch {
      toast.error("Failed to update status");
    }
  };

  const handleSaveNotes = async () => {
    if (!selectedRequest) return;
    try {
      await updateMutation.mutateAsync({ id: selectedRequest, data: { notes: detailNotes } });
      toast.success("Notes saved");
    } catch {
      toast.error("Failed to save notes");
    }
  };

  const handleDelete = async (id: string, name: string) => {
    const confirmed = await confirm({
      title: "Delete Demo Request",
      description: `Delete request from ${name}? This cannot be undone.`,
      confirmText: "Delete",
      variant: "delete",
    });
    if (!confirmed) return;
    try {
      await deleteMutation.mutateAsync(id);
      toast.success("Deleted");
      if (selectedRequest === id) setSelectedRequest(null);
    } catch {
      toast.error("Failed to delete");
    }
  };

  const columns: Column<DemoRequest>[] = [
    { key: "created_at", label: "Date", sortable: true, className: "w-[100px]", render: (row) => new Date(row.created_at).toLocaleDateString() },
    { key: "name", label: "Name", sortable: true, className: "w-[120px]" },
    { key: "email", label: "Email", sortable: true, className: "w-[220px]" },
    { key: "company", label: "Company", sortable: true, className: "w-[150px]" },
    {
      key: "employees", label: "Size", sortable: true, className: "w-[100px]",
      render: (row) => <span className="text-muted-foreground text-sm">{row.employees} emp.</span>,
    },
    {
      key: "status", label: "Status", sortable: true,
      render: (row) => {
        const cfg = STATUS_CONFIG[row.status] ?? { label: row.status, variant: "secondary" as const, color: "" };
        return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
      },
    },
    {
      key: "id", label: "", sortable: false, className: "w-[80px] text-right",
      render: (row) => (
        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
          <Button variant="ghost" size="icon" onClick={() => { setSelectedRequest(row.id); setDetailNotes(row.notes ?? ""); }}>
            <Eye className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="icon" onClick={() => handleDelete(row.id, row.name)}>
            <Trash2 className="h-4 w-4 text-destructive" />
          </Button>
        </div>
      ),
    },
  ];

  const tabCounts = useMemo(() => {
    const list = requests || [];
    return {
      all: list.length,
      new: list.filter((r) => r.status === "new").length,
      contacted: list.filter((r) => r.status === "contacted").length,
      qualified: list.filter((r) => r.status === "qualified").length,
      closed: list.filter((r) => r.status === "closed").length,
      lost: list.filter((r) => r.status === "lost").length,
    };
  }, [requests]);

  if (isLoading) return <LoadingState />;

  const demoTabs = [
    { key: "all", label: "All requests" },
    { key: "new", label: "New" },
    { key: "contacted", label: "Contacted" },
    { key: "qualified", label: "Qualified" },
    { key: "closed", label: "Closed" },
  ] as const;

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-5">
      <PageHeader
        title="Demo Requests"
        description="Manage incoming sales demo requests and enterprise inquiries"
        actions={
          <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => { void refetch(); toast.success("Refreshed"); }} disabled={isFetching}>
            <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} /> Refresh
          </Button>
        }
      />

      <div className="rounded-3xl border border-border/70 bg-muted/30 p-3 sm:p-5">
        <div className="flex flex-wrap items-end gap-1.5 px-1">
          {demoTabs.map((t) => {
            const isActive = statusFilter === t.key;
            const count = tabCounts[t.key];
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setStatusFilter(t.key)}
                className={`inline-flex items-center gap-2 rounded-t-2xl px-4 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-card text-foreground shadow-xs border border-b-0 border-border/80 relative z-10 -mb-px pb-3"
                    : "text-muted-foreground hover:bg-card/60 hover:text-foreground"
                }`}
              >
                <span className={`flex h-5 w-5 items-center justify-center rounded-full ${
                  isActive ? "bg-primary/12 text-primary" : "bg-muted text-muted-foreground"
                }`}>
                  {t.key === "closed" ? <Check className="h-3 w-3" /> : <Mail className="h-3 w-3" />}
                </span>
                <span>{t.label}</span>
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                  isActive ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                }`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="rounded-2xl rounded-tl-none border border-border/80 bg-card p-4 sm:p-6 shadow-xs">
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold tracking-tight text-foreground">
                {statusFilter === "all" ? "All demo requests" : `${STATUS_CONFIG[statusFilter]?.label ?? statusFilter} leads`}
              </h2>
              <p className="text-xs text-muted-foreground">
                Showing <span className="font-medium tabular-nums text-foreground">{filtered.length}</span> requests
              </p>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <input
                className="h-8 w-full rounded-lg border border-input bg-background pl-8 pr-3 text-xs"
                placeholder="Search by name, email, company..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>

          {filtered.length === 0 ? (
            <EmptyState icon={Mail} title="No demo requests" description="Requests from the enterprise page will appear here." />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filtered.map((row) => {
                const cfg = STATUS_CONFIG[row.status] ?? { label: row.status, variant: "secondary" as const, color: "" };
                const initials = (row.company || row.name || "D").slice(0, 2).toUpperCase();
                const isClosed = row.status === "closed";
                const createdLabel = new Date(row.created_at).toLocaleDateString("en-US", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                });
                return (
                  <div
                    key={row.id}
                    className="flex flex-col justify-between rounded-2xl border border-border/80 bg-background/60 p-4 transition-[box-shadow,border-color] hover:border-border hover:shadow-sm"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border/70 bg-muted text-xs font-semibold text-foreground">
                            {initials}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-foreground">{row.company || row.name}</p>
                            <p className="truncate text-[11px] text-muted-foreground">{row.name}</p>
                          </div>
                        </div>
                        <Badge variant={cfg.variant} className="shrink-0 text-[10px]">{cfg.label}</Badge>
                      </div>

                      <div className="mt-3.5 grid grid-cols-2 gap-2">
                        <div className="rounded-xl bg-muted/55 px-3 py-2">
                          <p className="text-[11px] text-muted-foreground">Team size</p>
                          <p className="mt-0.5 truncate text-xs font-semibold tabular-nums text-foreground">
                            {row.employees ? `${row.employees} emp.` : "Not specified"}
                          </p>
                        </div>
                        <div className="rounded-xl bg-muted/55 px-3 py-2">
                          <p className="text-[11px] text-muted-foreground">Submitted</p>
                          <p className="mt-0.5 truncate text-xs font-semibold tabular-nums text-foreground">
                            {createdLabel}
                          </p>
                        </div>
                      </div>

                      <div className="mt-3.5">
                        <p className="truncate text-xs font-medium text-foreground">{row.email}</p>
                        <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                          {row.notes?.trim() || "No internal triage notes added yet."}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="h-9 flex-1 rounded-xl text-xs font-medium"
                        onClick={() => { setSelectedRequest(row.id); setDetailNotes(row.notes ?? ""); }}
                      >
                        <Eye className="mr-1.5 h-3.5 w-3.5" /> View details
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={isClosed}
                        className="h-9 flex-1 rounded-xl bg-foreground text-xs font-medium text-background hover:bg-foreground/90 disabled:opacity-55"
                        onClick={() => { void handleStatusChange(row.id, "closed"); }}
                      >
                        <Check className="mr-1.5 h-3.5 w-3.5" /> {isClosed ? "Closed" : "Mark closed"}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-9 w-9 shrink-0 rounded-xl text-muted-foreground hover:text-destructive"
                        onClick={() => { void handleDelete(row.id, row.name); }}
                        title="Delete request"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {detail && (
        <Portal>
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={() => setSelectedRequest(null)}>
            <div className="w-full max-w-lg rounded-xl border bg-background p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-lg font-semibold">Demo Request Details</h2>
                <Button variant="ghost" size="icon" onClick={() => setSelectedRequest(null)}><X className="h-4 w-4" /></Button>
              </div>

              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Name</Label>
                    <p className="text-sm font-medium">{detail.name}</p>
                  </div>
                  <div>
                    <Label>Email</Label>
                    <p className="text-sm font-medium">{detail.email}</p>
                  </div>
                  <div>
                    <Label>Company</Label>
                    <p className="text-sm font-medium">{detail.company}</p>
                  </div>
                  <div>
                    <Label>Company Size</Label>
                    <p className="text-sm font-medium">{detail.employees} employees</p>
                  </div>
                </div>

                {detail.message && (
                  <div>
                    <Label>Message</Label>
                    <p className="text-sm text-muted-foreground mt-1 whitespace-pre-wrap">{detail.message}</p>
                  </div>
                )}

                <div>
                  <Label>Status</Label>
                  <Select
                    value={detail.status}
                    onValueChange={(v) => handleStatusChange(detail.id, v)}
                  >
                    <SelectTrigger className="mt-1">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(STATUS_CONFIG).map(([k, v]) => (
                        <SelectItem key={k} value={k}>{v.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label>Notes</Label>
                  <Textarea
                    className="mt-1 min-h-[100px]"
                    placeholder="Add internal notes..."
                    value={detailNotes || detail.notes || ""}
                    onChange={(e) => setDetailNotes(e.target.value)}
                  />
                  <Button size="sm" className="mt-2" onClick={handleSaveNotes} disabled={updateMutation.isPending}>
                    {updateMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Check className="h-4 w-4 mr-2" />}
                    Save Notes
                  </Button>
                </div>

                <div className="pt-2 text-xs text-muted-foreground">
                  Created: {new Date(detail.created_at).toLocaleString()}
                </div>

                <div className="flex items-center gap-2 pt-2">
                  <Button variant="outline" size="sm" asChild>
                    <a href={`mailto:${detail.email}`}>
                      <Mail className="h-4 w-4 mr-2" /> Send Email
                    </a>
                  </Button>
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => { setSelectedRequest(null); handleDelete(detail.id, detail.name); }}
                  >
                    <Trash2 className="h-4 w-4 mr-2" /> Delete
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </Portal>
      )}
    </div>
  );
}
