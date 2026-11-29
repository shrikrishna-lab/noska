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

  const activeItem = selected ?? filtered[0] ?? null;
  const stages = [
    { key: "new", label: "New" },
    { key: "reviewing", label: "Reviewing" },
    { key: "planned", label: "Planned" },
    { key: "shipped", label: "Shipped" },
  ];
  const activeStageIdx = activeItem ? Math.max(0, stages.findIndex((s) => s.key === activeItem.status)) : 0;

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Feedback</h1>
          <p className="mt-1 text-sm text-muted-foreground">Live user feedback, ratings, triage status, and archive</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="h-8 w-[145px] rounded-full text-xs"><SelectValue placeholder="Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              {STATUS_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger className="h-8 w-[145px] rounded-full text-xs"><SelectValue placeholder="Category" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All categories</SelectItem>
              {categories.map((c) => (
                <SelectItem key={c} value={c} className="capitalize">{c}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Total Feedback", value: stats.total, icon: MessageSquare, tone: "text-foreground" },
          { label: "Avg Rating", value: `${stats.avgRating} / 5`, icon: Star, tone: "text-amber-500" },
          { label: "Needs Review", value: stats.needsReview, icon: Clock, tone: "text-indigo-500" },
          { label: "Planned / Shipped", value: stats.shippedOrPlanned, icon: CheckCircle2, tone: "text-emerald-500" },
        ].map((k) => {
          const Icon = k.icon;
          return (
            <div key={k.label} className="rounded-2xl border border-border/80 bg-card p-4 shadow-xs">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Icon className={`h-3.5 w-3.5 ${k.tone}`} />
                <span>{k.label}</span>
              </div>
              <p className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-foreground">{k.value}</p>
            </div>
          );
        })}
      </div>

      {filtered.length > 0 ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left 4 cols: Sales-Hub style queue list */}
          <div className="rounded-3xl border border-border/80 bg-card p-4 shadow-xs lg:col-span-4 space-y-2.5 max-h-[560px] overflow-y-auto">
            <div className="flex items-center justify-between px-1 pb-1">
              <h2 className="text-sm font-semibold text-foreground">Feedback Queue</h2>
              <span className="text-xs text-muted-foreground tabular-nums">{filtered.length} items</span>
            </div>
            {filtered.map((item) => {
              const isSelected = activeItem?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelected(item)}
                  className={`w-full rounded-2xl border p-3 text-left transition-colors ${
                    isSelected
                      ? "border-lime-400/70 bg-lime-100/70 dark:bg-lime-950/30"
                      : "border-border/60 bg-background/60 hover:bg-muted/50"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-foreground">{item.user_name || "Anonymous"}</p>
                      <p className="truncate text-xs text-muted-foreground">{item.message}</p>
                    </div>
                    <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${
                      isSelected ? "bg-zinc-900 text-white" : "bg-muted text-foreground"
                    }`}>
                      {item.rating}★
                    </span>
                  </div>
                  <div className="mt-2 flex items-center gap-2 text-[11px] text-muted-foreground">
                    <Badge variant="outline" className="text-[10px] capitalize">{item.category}</Badge>
                    <span>{formatRelativeTime(item.created_at)}</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right 8 cols: Active inspector */}
          {activeItem && (
            <div className="rounded-3xl border border-border/80 bg-card shadow-xs overflow-hidden lg:col-span-8">
              <div className="bg-gradient-to-r from-lime-100/75 via-amber-50/50 to-card dark:from-lime-950/30 dark:via-card dark:to-card p-5 border-b border-border/70">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-lg font-semibold text-foreground">{activeItem.user_name || "Workspace User"}</h2>
                      <Badge variant="secondary" className="text-[10px] capitalize">{activeItem.category}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">{activeItem.email || "No email"} · {formatRelativeTime(activeItem.created_at)}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Select value={activeItem.status} onValueChange={(val) => void handleStatusChange(activeItem.id, val)}>
                      <SelectTrigger className="h-8 w-[150px] rounded-full bg-background text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {STATUS_OPTIONS.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button variant="outline" size="sm" className="h-8 rounded-full text-xs text-destructive" onClick={() => void handleDelete(activeItem)}>
                      <Trash2 className="mr-1 h-3.5 w-3.5" /> Delete
                    </Button>
                  </div>
                </div>

                {/* Stepped stage pipeline */}
                <div className="mt-4 grid grid-cols-4 gap-2">
                  {stages.map((st, idx) => {
                    const reached = idx <= activeStageIdx;
                    return (
                      <button
                        key={st.key}
                        type="button"
                        onClick={() => void handleStatusChange(activeItem.id, st.key)}
                        className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                          reached
                            ? "bg-teal-600 text-white"
                            : "bg-background/80 text-muted-foreground border border-border/60 hover:text-foreground"
                        }`}
                      >
                        {st.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 p-5 md:grid-cols-3">
                <div className="md:col-span-2 rounded-2xl border border-border/70 bg-background/60 p-4 space-y-3">
                  <p className="text-xs font-semibold text-muted-foreground">Submitted Feedback</p>
                  <p className="text-sm leading-relaxed text-foreground">{activeItem.message}</p>
                </div>

                <div className="rounded-2xl border border-border/70 bg-background/60 p-4 flex flex-col justify-between">
                  <p className="text-xs font-semibold text-muted-foreground">Rating Score</p>
                  <div className="my-4 text-center">
                    <p className="text-4xl font-semibold tracking-tight tabular-nums text-foreground">{activeItem.rating}/5</p>
                    <div className="mt-2 flex items-center justify-center gap-1">
                      {Array.from({ length: 5 }, (_, i) => (
                        <Star key={i} className={cn("h-4 w-4", i < activeItem.rating ? "fill-amber-400 text-amber-400" : "text-muted-foreground/25")} />
                      ))}
                    </div>
                  </div>
                  <p className="text-[11px] text-center text-muted-foreground">
                    Status: <span className="font-medium capitalize text-foreground">{activeItem.status}</span>
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <EmptyState
          icon={Sparkles}
          title="No matching feedback"
          description={feedback && feedback.length > 0 ? "Try clearing your status or category filters." : "User feedback will appear here once collected."}
        />
      )}

      {filtered.length > 0 && (
        <div className="rounded-3xl border border-border/80 bg-card p-4 sm:p-5 shadow-xs">
          <h3 className="mb-3 text-sm font-semibold text-foreground">All Feedback Entries</h3>
          <DataTable columns={columns} data={filtered} searchPlaceholder="Search feedback..." />
        </div>
      )}
    </div>
  );
}
