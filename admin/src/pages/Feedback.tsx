import { useMemo, useState } from "react";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { PageHeader } from "@/components/ui/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  useFeedback,
  useUpdateFeedbackStatus,
  useDeleteFeedback,
  useRealtimeInvalidate,
} from "@/lib/queries";
import { formatRelativeTime, cn } from "@/lib/utils";
import { LoadingState } from "@/components/ui/LoadingState";
import { EmptyState } from "@/components/ui/EmptyState";
import { useConfirmDialog } from "@/components/ui/ConfirmationDialog";
import { Portal } from "@/components/ui/Portal";
import type { FeedbackItem } from "@/lib/types";
import { Star, MessageSquare, Trash2, CheckCircle2, Clock, Sparkles, X } from "lucide-react";
import toast from "react-hot-toast";

const statusColors: Record<string, "secondary" | "warning" | "default" | "success" | "destructive"> = {
  new: "secondary",
  in_review: "warning",
  planned: "default",
  shipped: "success",
  archived: "destructive",
};

const STATUS_OPTIONS = [
  { value: "new", label: "New" },
  { value: "in_review", label: "In Review" },
  { value: "planned", label: "Planned" },
  { value: "shipped", label: "Shipped" },
  { value: "archived", label: "Archived" },
];

export function Feedback() {
  const { confirm } = useConfirmDialog();
  const { data: feedback, isLoading } = useFeedback();
  const updateStatus = useUpdateFeedbackStatus();
  const deleteFeedback = useDeleteFeedback();
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [selected, setSelected] = useState<FeedbackItem | null>(null);
  useRealtimeInvalidate(["admin", "feedback"], "feedback");

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const item of feedback ?? []) {
      if (item.category) set.add(item.category);
    }
    return Array.from(set).sort();
  }, [feedback]);

  const filtered = useMemo(() => {
    return (feedback ?? []).filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (categoryFilter !== "all" && item.category !== categoryFilter) return false;
      return true;
    });
  }, [feedback, statusFilter, categoryFilter]);

  const stats = useMemo(() => {
    const rows = feedback ?? [];
    const total = rows.length;
    const avgRating = total > 0
      ? (rows.reduce((s, r) => s + Number(r.rating || 0), 0) / total).toFixed(1)
      : "0.0";
    const needsReview = rows.filter((r) => r.status === "new" || r.status === "in_review").length;
    const shippedOrPlanned = rows.filter((r) => r.status === "planned" || r.status === "shipped").length;
    return { total, avgRating, needsReview, shippedOrPlanned };
  }, [feedback]);

  const handleStatusChange = async (id: string, status: string) => {
    try {
      await updateStatus.mutateAsync({ id, status });
      if (selected?.id === id) {
        setSelected((prev) => (prev ? { ...prev, status: status as FeedbackItem["status"] } : null));
      }
      toast.success(`Marked as ${status.replace("_", " ")}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update status");
    }
  };

  const handleDelete = async (row: FeedbackItem) => {
    const ok = await confirm({
      title: "Delete Feedback",
      description: `Move feedback from "${row.user_name}" to Admin Trash?`,
      variant: "delete",
      confirmText: "Delete",
    });
    if (!ok) return;
    try {
      await deleteFeedback.mutateAsync(row.id);
      if (selected?.id === row.id) setSelected(null);
      toast.success("Feedback moved to trash");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete feedback");
    }
  };

  const columns: Column<FeedbackItem>[] = [
    {
      key: "user_name",
      label: "User",
      sortable: true,
      render: (row) => (
        <div>
          <p className="font-medium">{row.user_name}</p>
          <p className="text-xs text-muted-foreground">{row.email}</p>
        </div>
      ),
    },
    {
      key: "rating",
      label: "Rating",
      sortable: true,
      render: (row) => (
        <div className="flex items-center gap-0.5">
          {Array.from({ length: 5 }, (_, i) => (
            <Star
              key={i}
              className={cn(
                "h-3.5 w-3.5",
                i < row.rating ? "fill-amber-400 text-amber-400" : "text-muted-foreground/25",
              )}
            />
          ))}
        </div>
      ),
    },
    {
      key: "category",
      label: "Category",
      sortable: true,
      render: (row) => <Badge variant="outline" className="capitalize">{row.category}</Badge>,
    },
    {
      key: "message",
      label: "Message",
      sortable: true,
      className: "max-w-xs",
      render: (row) => (
        <button
          type="button"
          onClick={() => setSelected(row)}
          className="line-clamp-2 text-left text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
        >
          {row.message}
        </button>
      ),
    },
    {
      key: "status",
      label: "Status",
      sortable: true,
      render: (row) => (
        <Select value={row.status} onValueChange={(val) => void handleStatusChange(row.id, val)}>
          <SelectTrigger className="h-7 w-[124px] text-xs">
            <Badge variant={statusColors[row.status] ?? "secondary"} className="capitalize">
              {row.status.replace("_", " ")}
            </Badge>
          </SelectTrigger>
          <SelectContent>
            {STATUS_OPTIONS.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      ),
    },
    {
      key: "created_at",
      label: "Date",
      sortable: true,
      render: (row) => <span className="text-xs text-muted-foreground">{formatRelativeTime(row.created_at)}</span>,
      hideOnMobile: true,
    },
    {
      key: "actions",
      label: "",
      className: "text-right",
      render: (row) => (
        <div className="flex justify-end gap-1">
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setSelected(row)} title="View details">
            <MessageSquare className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-destructive hover:text-destructive"
            onClick={() => void handleDelete(row)}
            title="Delete feedback"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      ),
    },
  ];

  if (isLoading) {
    return (
      <div className="p-6">
        <PageHeader title="Feedback" description="User feedback and ratings" />
        <LoadingState count={5} />
      </div>
    );
  }

  return (
    <div className="p-6 space-y-5">
      <PageHeader title="Feedback" description="Live user feedback, ratings, triage status, and archive" />

      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <Card><CardContent className="p-4"><div className="flex items-center gap-2 text-muted-foreground text-xs"><MessageSquare className="h-3.5 w-3.5" />Total Feedback</div><p className="mt-1 text-2xl font-bold tabular-nums">{stats.total}</p></CardContent></Card>
        <Card><CardContent className="p-4"><div className="flex items-center gap-2 text-muted-foreground text-xs"><Star className="h-3.5 w-3.5 text-amber-500" />Avg Rating</div><p className="mt-1 text-2xl font-bold tabular-nums">{stats.avgRating} / 5</p></CardContent></Card>
        <Card><CardContent className="p-4"><div className="flex items-center gap-2 text-muted-foreground text-xs"><Clock className="h-3.5 w-3.5" />Needs Review</div><p className="mt-1 text-2xl font-bold tabular-nums">{stats.needsReview}</p></CardContent></Card>
        <Card><CardContent className="p-4"><div className="flex items-center gap-2 text-muted-foreground text-xs"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />Planned / Shipped</div><p className="mt-1 text-2xl font-bold tabular-nums">{stats.shippedOrPlanned}</p></CardContent></Card>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-[150px]"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {STATUS_OPTIONS.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={categoryFilter} onValueChange={setCategoryFilter}>
          <SelectTrigger className="w-[150px]"><SelectValue placeholder="Category" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            {categories.map((c) => (
              <SelectItem key={c} value={c} className="capitalize">{c}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {filtered.length > 0 ? (
        <DataTable columns={columns} data={filtered} searchPlaceholder="Search feedback..." />
      ) : (
        <EmptyState
          icon={Sparkles}
          title="No matching feedback"
          description={feedback && feedback.length > 0 ? "Try clearing your status or category filters." : "User feedback will appear here once collected."}
        />
      )}

      {selected && (
        <Portal>
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" onClick={() => setSelected(null)}>
            <div className="w-full max-w-lg rounded-2xl border bg-background p-6 shadow-2xl space-y-4" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold">{selected.user_name}</h3>
                  <p className="text-xs text-muted-foreground">{selected.email} · {formatRelativeTime(selected.created_at)}</p>
                </div>
                <Button variant="ghost" size="icon" onClick={() => setSelected(null)}><X className="h-4 w-4" /></Button>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="capitalize">{selected.category}</Badge>
                <div className="flex items-center gap-0.5">
                  {Array.from({ length: 5 }, (_, i) => (
                    <Star key={i} className={cn("h-3.5 w-3.5", i < selected.rating ? "fill-amber-400 text-amber-400" : "text-muted-foreground/25")} />
                  ))}
                </div>
              </div>
              <div className="rounded-xl border bg-muted/30 p-4 text-sm leading-relaxed">
                {selected.message}
              </div>
              <div className="flex items-center justify-between pt-2">
                <Select value={selected.status} onValueChange={(val) => void handleStatusChange(selected.id, val)}>
                  <SelectTrigger className="w-[160px]"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {STATUS_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button variant="destructive" size="sm" onClick={() => void handleDelete(selected)}>
                  <Trash2 className="h-3.5 w-3.5 mr-1.5" /> Delete
                </Button>
              </div>
            </div>
          </div>
        </Portal>
      )}
    </div>
  );
}
