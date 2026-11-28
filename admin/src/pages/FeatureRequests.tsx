import { useState, useMemo } from "react";
import { Portal } from "@/components/ui/Portal";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { PageHeader } from "@/components/ui/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  useFeatureRequests,
  useUpdateFeatureRequest,
  useDeleteFeatureRequest,
  useRealtimeInvalidate,
} from "@/lib/queries";
import type { FeatureRequestItem } from "@/lib/types";
import { LoadingState } from "@/components/ui/LoadingState";
import { EmptyState } from "@/components/ui/EmptyState";
import { useConfirmDialog } from "@/components/ui/ConfirmationDialog";
import { Sparkles, Trash2, Eye, X, Search, RefreshCw, ThumbsUp, Save } from "lucide-react";
import toast from "react-hot-toast";

const STATUS_CONFIG: Record<string, { label: string; variant: "secondary" | "default" | "success" | "warning" | "destructive" | "outline" }> = {
  submitted: { label: "Submitted", variant: "secondary" },
  under_review: { label: "Under Review", variant: "warning" },
  planned: { label: "Planned", variant: "default" },
  in_progress: { label: "In Progress", variant: "default" },
  completed: { label: "Completed", variant: "success" },
  declined: { label: "Declined", variant: "destructive" },
};

const CATEGORY_LABELS: Record<string, string> = {
  feature: "New Feature",
  service: "Service Request",
  improvement: "Improvement",
  integration: "Integration / Connector",
  bug: "Bug / Fix",
};

export function FeatureRequests() {
  const { data: requests, isLoading, refetch, isFetching } = useFeatureRequests();
  const updateMutation = useUpdateFeatureRequest();
  const deleteMutation = useDeleteFeatureRequest();
  const { confirm } = useConfirmDialog();
  useRealtimeInvalidate(["admin", "feature-requests"], "feature_requests");

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [adminNotes, setAdminNotes] = useState("");

  const filtered = useMemo(() => {
    if (!requests) return [];
    const q = searchQuery.trim().toLowerCase();
    return requests.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (categoryFilter !== "all" && r.category !== categoryFilter) return false;
      if (q) {
        const hay = `${r.title} ${r.description} ${r.user_name ?? ""} ${r.user_email ?? ""} ${r.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [requests, searchQuery, statusFilter, categoryFilter]);

  const detail = useMemo(() => {
    if (!selectedId || !requests) return null;
    return requests.find((r) => r.id === selectedId) ?? null;
  }, [selectedId, requests]);

  const handleStatusChange = async (id: string, status: string) => {
    try {
      await updateMutation.mutateAsync({ id, data: { status } });
      toast.success(`Updated status to ${STATUS_CONFIG[status]?.label ?? status}`);
    } catch {
      toast.error("Failed to update status");
    }
  };

  const handleSaveNotes = async () => {
    if (!selectedId) return;
    try {
      await updateMutation.mutateAsync({ id: selectedId, data: { admin_notes: adminNotes } });
      toast.success("Admin notes saved");
    } catch {
      toast.error("Failed to save notes");
    }
  };

  const handleDelete = async (id: string, title: string) => {
    const ok = await confirm({
      title: "Delete Feature Request",
      description: `Delete "${title}"? This cannot be undone.`,
      confirmText: "Delete",
      variant: "delete",
    });
    if (!ok) return;
    try {
      await deleteMutation.mutateAsync(id);
      toast.success("Request deleted");
      if (selectedId === id) setSelectedId(null);
    } catch {
      toast.error("Failed to delete request");
    }
  };

  const columns: Column<FeatureRequestItem>[] = [
    {
      key: "created_at",
      label: "Date",
      sortable: true,
      render: (row) => <span className="text-xs text-muted-foreground">{new Date(row.created_at).toLocaleDateString()}</span>,
    },
    {
      key: "title",
      label: "Request",
      sortable: true,
      render: (row) => (
        <div className="max-w-xs">
          <p className="font-medium truncate">{row.title}</p>
          <p className="text-xs text-muted-foreground truncate">{row.description}</p>
        </div>
      ),
    },
    {
      key: "category",
      label: "Type",
      sortable: true,
      render: (row) => <Badge variant="outline" className="text-xs">{CATEGORY_LABELS[row.category] ?? row.category}</Badge>,
    },
    {
      key: "user_email",
      label: "Requested By",
      sortable: true,
      render: (row) => (
        <div>
          <p className="text-sm">{row.user_name || "Workspace User"}</p>
          <p className="text-xs text-muted-foreground">{row.user_email || row.user_id || "—"}</p>
        </div>
      ),
    },
    {
      key: "upvotes",
      label: "Votes",
      sortable: true,
      render: (row) => (
        <span className="inline-flex items-center gap-1 text-xs font-semibold">
          <ThumbsUp className="h-3 w-3 text-muted-foreground" />
          {row.upvotes ?? 1}
        </span>
      ),
    },
    {
      key: "status",
      label: "Status",
      sortable: true,
      render: (row) => {
        const cfg = STATUS_CONFIG[row.status] ?? { label: row.status, variant: "secondary" as const };
        return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
      },
    },
    {
      key: "id",
      label: "",
      sortable: false,
      render: (row) => (
        <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <Button variant="ghost" size="icon" onClick={() => { setSelectedId(row.id); setAdminNotes(row.admin_notes ?? ""); }}>
            <Eye className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="icon" onClick={() => handleDelete(row.id, row.title)}>
            <Trash2 className="h-4 w-4 text-destructive" />
          </Button>
        </div>
      ),
    },
  ];

  if (isLoading) return <LoadingState count={5} />;

  return (
    <div className="p-6 space-y-6">
      <PageHeader
        title="Feature & Service Requests"
        description={`${requests?.length ?? 0} incoming user feature, service, and improvement requests`}
        actions={
          <Button variant="outline" size="sm" onClick={() => { void refetch(); toast.success("Refreshed"); }} disabled={isFetching}>
            <RefreshCw className={`h-4 w-4 mr-2 ${isFetching ? "animate-spin" : ""}`} /> Refresh
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-48 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <input
            className="w-full rounded-md border border-input bg-background pl-9 pr-3 py-2 text-sm"
            placeholder="Search by title, description, user..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        <Select value={categoryFilter} onValueChange={setCategoryFilter}>
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder="All types" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All types</SelectItem>
            {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
              <SelectItem key={k} value={k}>{label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-[160px]">
            <SelectValue placeholder="All statuses" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {Object.entries(STATUS_CONFIG).map(([k, v]) => (
              <SelectItem key={k} value={k}>{v.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title="No feature or service requests yet"
          description="Requests submitted from the workspace Request Feature page will appear here."
        />
      ) : (
        <DataTable columns={columns} data={filtered} />
      )}

      {detail && (
        <Portal>
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setSelectedId(null)}>
            <div className="w-full max-w-lg rounded-xl border bg-background p-6 shadow-2xl space-y-4" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold">{detail.title}</h2>
                  <p className="text-xs text-muted-foreground">
                    {CATEGORY_LABELS[detail.category] ?? detail.category} · Priority: {detail.priority} · {detail.upvotes} votes
                  </p>
                </div>
                <Button variant="ghost" size="icon" onClick={() => setSelectedId(null)}>
                  <X className="h-4 w-4" />
                </Button>
              </div>

              <div className="rounded-lg bg-muted/60 p-3 text-sm whitespace-pre-wrap">
                {detail.description}
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <Label>Requested By</Label>
                  <p className="mt-0.5 font-medium">{detail.user_name || "Workspace User"}</p>
                  <p className="text-muted-foreground">{detail.user_email || detail.user_id || "—"}</p>
                </div>
                <div>
                  <Label>Status</Label>
                  <div className="mt-1">
                    <Select value={detail.status} onValueChange={(v) => handleStatusChange(detail.id, v)}>
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {Object.entries(STATUS_CONFIG).map(([k, v]) => (
                          <SelectItem key={k} value={k}>{v.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Admin Notes</Label>
                <Textarea
                  value={adminNotes}
                  onChange={(e) => setAdminNotes(e.target.value)}
                  placeholder="Internal notes or response for this request..."
                  rows={3}
                />
                <div className="flex justify-end gap-2 pt-2">
                  <Button variant="destructive" size="sm" onClick={() => handleDelete(detail.id, detail.title)}>
                    <Trash2 className="h-3.5 w-3.5 mr-1.5" /> Delete
                  </Button>
                  <Button size="sm" onClick={handleSaveNotes}>
                    <Save className="h-3.5 w-3.5 mr-1.5" /> Save Notes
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
