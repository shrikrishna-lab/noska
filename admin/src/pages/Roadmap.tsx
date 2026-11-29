import { useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useRoadmap, useRoadmapVoteCounts, useCreateRoadmapItem, useUpdateRoadmapItem, useDeleteRoadmapItem, useRealtimeInvalidate } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { LoadingState } from "@/components/ui/LoadingState";
import { EmptyState } from "@/components/ui/EmptyState";
import { Plus, Pencil, Trash2, LayoutGrid, X, ThumbsUp } from "lucide-react";
import type { RoadmapItem } from "@/lib/types";

const statusColors: Record<string, "secondary" | "warning" | "default" | "success"> = {
  backlog: "secondary", in_progress: "warning", review: "default", shipped: "success",
};
const priorityColors: Record<string, "secondary" | "default" | "warning" | "destructive"> = {
  low: "secondary", medium: "default", high: "warning", critical: "destructive",
};

function RoadmapDialog({ item, onClose, onSave }: { item?: RoadmapItem | null; onClose: () => void; onSave: (data: Record<string, unknown>) => void }) {
  const [title, setTitle] = useState(item?.title ?? "");
  const [description, setDescription] = useState(item?.description ?? "");
  const [status, setStatus] = useState<string>(item?.status ?? "backlog");
  const [priority, setPriority] = useState<string>(item?.priority ?? "medium");
  const [owner, setOwner] = useState(item?.owner ?? "");
  const [eta, setEta] = useState(item?.eta ?? "");
  const [progress, setProgress] = useState(item?.progress ?? 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm" onClick={onClose}>
      <Card className="w-full max-w-lg mx-4 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>{item ? "Edit Roadmap Item" : "Add Roadmap Item"}</CardTitle>
          <Button variant="ghost" size="icon" onClick={onClose}><X className="h-4 w-4" /></Button>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <label className="text-sm font-medium">Title *</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm" placeholder="Feature name" />
          </div>
          <div>
            <label className="text-sm font-medium">Description</label>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm" rows={3} placeholder="What is this feature?" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-medium">Status</label>
              <select value={status} onChange={(e) => setStatus(e.target.value)} className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm">
                <option value="backlog">Backlog</option>
                <option value="in_progress">In Progress</option>
                <option value="review">Review</option>
                <option value="shipped">Shipped</option>
              </select>
            </div>
            <div>
              <label className="text-sm font-medium">Priority</label>
              <select value={priority} onChange={(e) => setPriority(e.target.value)} className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm">
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-medium">Owner</label>
              <input value={owner} onChange={(e) => setOwner(e.target.value)} className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm" placeholder="Team or person" />
            </div>
            <div>
              <label className="text-sm font-medium">ETA</label>
              <input value={eta} onChange={(e) => setEta(e.target.value)} className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm" placeholder="e.g. Q3 2026" />
            </div>
          </div>
          <div>
            <label className="text-sm font-medium">Progress ({progress}%)</label>
            <input type="range" min={0} max={100} value={progress} onChange={(e) => setProgress(Number(e.target.value))} className="mt-1 w-full" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={onClose}>Cancel</Button>
            <Button onClick={() => { if (title.trim()) onSave({ title: title.trim(), description: description.trim() || null, status, priority, owner: owner.trim() || null, eta: eta.trim() || null, progress }); }} disabled={!title.trim()}>
              {item ? "Save Changes" : "Add Item"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export function Roadmap() {
  const { data: items, isLoading } = useRoadmap();
  const { data: voteCounts } = useRoadmapVoteCounts();
  const createItem = useCreateRoadmapItem();
  const updateItem = useUpdateRoadmapItem();
  const deleteItem = useDeleteRoadmapItem();
  useRealtimeInvalidate(["admin", "roadmap"], "roadmap_items");

  const [editItem, setEditItem] = useState<RoadmapItem | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<RoadmapItem | null>(null);

  const handleSave = async (data: Record<string, unknown>) => {
    if (editItem) {
      await updateItem.mutateAsync({ id: editItem.id, ...data });
    } else {
      await createItem.mutateAsync(data);
    }
    setEditItem(null);
    setShowCreate(false);
  };

  const handleDelete = async (id: string) => {
    await deleteItem.mutateAsync(id);
    setDeleteConfirm(null);
  };

  if (isLoading) return <div className="p-6"><PageHeader title="Roadmap" description="Product roadmap" /><LoadingState count={5} /></div>;

  const list = items ?? [];
  const totalCount = list.length;
  const shippedCount = list.filter((i: RoadmapItem) => i.status === "shipped").length;
  const inProgressCount = list.filter((i: RoadmapItem) => i.status === "in_progress" || i.status === "review").length;
  const backlogCount = list.filter((i: RoadmapItem) => i.status === "backlog").length;
  const avgProgress = totalCount > 0 ? Math.round(list.reduce((s: number, i: RoadmapItem) => s + (i.progress ?? 0), 0) / totalCount) : 0;

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Product Roadmap</h1>
          <p className="mt-1 text-sm text-muted-foreground">Initiative tracking, milestone completion, and user votes</p>
        </div>
        <Button onClick={() => setShowCreate(true)} className="h-9 rounded-full bg-foreground px-4 text-xs font-medium text-background hover:bg-foreground/90">
          <Plus className="mr-1.5 h-3.5 w-3.5" /> Add Item
        </Button>
      </div>

      {/* Task-overview style 4 barcode-tick KPI cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          { label: "Total Initiatives", value: totalCount, ratio: 1, color: "bg-indigo-500" },
          { label: "In Progress", value: inProgressCount, ratio: totalCount > 0 ? inProgressCount / totalCount : 0, color: "bg-amber-500" },
          { label: "Shipped", value: shippedCount, ratio: totalCount > 0 ? shippedCount / totalCount : 0, color: "bg-emerald-500" },
          { label: "Avg Completion", value: `${avgProgress}%`, ratio: avgProgress / 100, color: "bg-sky-500" },
        ].map((k) => {
          const filledTicks = Math.max(1, Math.round(k.ratio * 14));
          return (
            <div key={k.label} className="rounded-2xl border border-border/80 bg-card p-4 shadow-xs">
              <p className="text-xs font-medium text-muted-foreground">{k.label}</p>
              <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums text-foreground">{k.value}</p>
              <div className="mt-3 flex items-center gap-1" aria-hidden="true">
                {Array.from({ length: 14 }).map((_, idx) => (
                  <span
                    key={idx}
                    className={`h-3 flex-1 rounded-full ${idx < filledTicks ? k.color : "bg-muted"}`}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Left 8 cols: Roadmap Timeline / Items */}
        <div className="space-y-3 xl:col-span-8">
          <div className="rounded-3xl border border-border/80 bg-card p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-foreground">Roadmap Timeline</h2>
                <p className="text-xs text-muted-foreground">{backlogCount} backlog · {inProgressCount} active · {shippedCount} shipped</p>
              </div>
            </div>

            {list.length > 0 ? (
              <div className="space-y-3">
                {list.map((item: RoadmapItem) => (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-border/70 bg-background/60 p-4 transition-[box-shadow,border-color] hover:border-border hover:shadow-xs"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold text-foreground">{item.title}</span>
                          <Badge variant={statusColors[item.status] ?? "secondary"} className="text-[10px] capitalize">
                            {item.status.replace("_", " ")}
                          </Badge>
                          <Badge variant={priorityColors[item.priority] ?? "default"} className="text-[10px] capitalize">
                            {item.priority}
                          </Badge>
                          {(voteCounts?.[item.id] ?? 0) > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium tabular-nums text-foreground">
                              <ThumbsUp className="h-3 w-3" /> {voteCounts?.[item.id]}
                            </span>
                          )}
                        </div>
                        {item.description && <p className="mt-1.5 text-xs text-muted-foreground">{item.description}</p>}
                        <div className="mt-3 flex items-center gap-4 text-xs text-muted-foreground flex-wrap">
                          {item.owner && <span>Owner: <strong className="font-medium text-foreground">{item.owner}</strong></span>}
                          {item.eta && <span>ETA: <strong className="font-medium text-foreground tabular-nums">{item.eta}</strong></span>}
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-2 shrink-0">
                        <span className="text-sm font-semibold tabular-nums text-foreground">{item.progress}%</span>
                        <Progress value={item.progress} className={cn("h-2 w-24", item.progress === 100 && "bg-success/20 [&>div]:bg-success")} />
                        <div className="flex items-center gap-1">
                          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setEditItem(item)}><Pencil className="h-3.5 w-3.5" /></Button>
                          <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive" onClick={() => setDeleteConfirm(item)}><Trash2 className="h-3.5 w-3.5" /></Button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState title="No roadmap items" description="Add your first roadmap item to get started." icon={LayoutGrid} />
            )}
          </div>
        </div>

        {/* Right 4 cols: Distribution & Top Voted */}
        <div className="space-y-5 xl:col-span-4">
          <div className="rounded-3xl border border-border/80 bg-card p-5 shadow-xs space-y-4">
            <h2 className="text-base font-semibold text-foreground">Status Breakdown</h2>
            {[
              { label: "Shipped", count: shippedCount, color: "bg-emerald-500" },
              { label: "In Progress & Review", count: inProgressCount, color: "bg-amber-500" },
              { label: "Backlog", count: backlogCount, color: "bg-indigo-500" },
            ].map((s) => {
              const pct = totalCount > 0 ? Math.round((s.count / totalCount) * 100) : 0;
              return (
                <div key={s.label} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-foreground">{s.label}</span>
                    <span className="tabular-nums text-muted-foreground">{s.count} ({pct}%)</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                    <div className={`h-full rounded-full ${s.color}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="rounded-3xl border border-border/80 bg-card p-5 shadow-xs space-y-3">
            <h2 className="text-base font-semibold text-foreground">Top Community Votes</h2>
            {list.length > 0 ? (
              <div className="space-y-2.5">
                {[...list]
                  .sort((a, b) => (voteCounts?.[b.id] ?? 0) - (voteCounts?.[a.id] ?? 0))
                  .slice(0, 4)
                  .map((item) => (
                    <div key={item.id} className="flex items-center justify-between gap-2 rounded-xl bg-muted/45 px-3 py-2.5">
                      <span className="truncate text-xs font-medium text-foreground">{item.title}</span>
                      <span className="shrink-0 rounded-full bg-background px-2 py-0.5 text-[11px] font-semibold tabular-nums text-foreground">
                        {voteCounts?.[item.id] ?? 0} votes
                      </span>
                    </div>
                  ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">No votes recorded yet.</p>
            )}
          </div>
        </div>
      </div>

      {(showCreate || editItem) && <RoadmapDialog item={editItem} onClose={() => { setEditItem(null); setShowCreate(false); }} onSave={handleSave} />}

      {deleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm" onClick={() => setDeleteConfirm(null)}>
          <Card className="w-full max-w-sm mx-4" onClick={(e) => e.stopPropagation()}>
            <CardHeader><CardTitle>Delete Roadmap Item</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-muted-foreground">Delete <strong>{deleteConfirm.title}</strong>?</p>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setDeleteConfirm(null)}>Cancel</Button>
                <Button variant="destructive" onClick={() => handleDelete(deleteConfirm.id)} disabled={deleteItem.isPending}>
                  {deleteItem.isPending ? "Deleting..." : "Delete"}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
