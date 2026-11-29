import { useState, useMemo } from "react";
import { createPortal } from "react-dom";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { PageHeader } from "@/components/ui/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  useWorkspaces,
  useCreateWorkspace,
  useUpdateWorkspace,
  useDeleteWorkspace,
  useRestoreWorkspace,
  usePages,
  useUsers,
  useRealtimeInvalidate,
} from "@/lib/queries";
import { formatRelativeTime } from "@/lib/utils";
import { LoadingState } from "@/components/ui/LoadingState";
import { EmptyState } from "@/components/ui/EmptyState";
import { Plus, Pencil, Trash2, RotateCcw, Building2, X, FileText, Archive } from "lucide-react";
import type { DbWorkspace } from "@/lib/queries";

const COLOR_SWATCHES: Record<string, string> = {
  dark: "#18181b",
  indigo: "#4f46e5",
  emerald: "#059669",
  amber: "#d97706",
  rose: "#e11d48",
  violet: "#7c3aed",
  cyan: "#0891b2",
  ocean: "#0284c7",
};

function WorkspaceDialog({
  workspace,
  onClose,
  onSave,
  saving,
}: {
  workspace?: DbWorkspace | null;
  onClose: () => void;
  onSave: (data: { name: string; owner_id: string | null; color: string | null }) => Promise<void>;
  saving?: boolean;
}) {
  const [name, setName] = useState(workspace?.name ?? "");
  const [ownerId, setOwnerId] = useState(workspace?.owner_id ?? "");
  const [color, setColor] = useState(workspace?.color ?? "dark");

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm" onClick={onClose}>
      <Card className="w-full max-w-md mx-4" onClick={(e) => e.stopPropagation()}>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>{workspace ? "Edit Workspace" : "Create Workspace"}</CardTitle>
          <Button variant="ghost" size="icon" onClick={onClose}><X className="h-4 w-4" /></Button>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <label className="text-sm font-medium">Workspace Name *</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm"
              placeholder="e.g. My Workspace"
            />
          </div>
          <div>
            <label className="text-sm font-medium">Owner ID</label>
            <input
              value={ownerId}
              onChange={(e) => setOwnerId(e.target.value)}
              className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm font-mono"
              placeholder="Clerk user ID (user_...)"
            />
          </div>
          <div>
            <label className="text-sm font-medium">Accent Color</label>
            <select
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm"
            >
              <option value="dark">Midnight</option>
              <option value="indigo">Indigo</option>
              <option value="emerald">Emerald</option>
              <option value="amber">Amber</option>
              <option value="rose">Rose</option>
              <option value="violet">Violet</option>
              <option value="cyan">Cyan</option>
              <option value="ocean">Ocean</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={onClose}>Cancel</Button>
            <Button
              onClick={() => {
                if (name.trim()) {
                  void onSave({
                    name: name.trim(),
                    owner_id: ownerId.trim() || null,
                    color: color || null,
                  });
                }
              }}
              disabled={!name.trim() || saving}
            >
              {saving ? "Saving..." : workspace ? "Save Changes" : "Create Workspace"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export function Workspaces() {
  const { data: workspaces, isLoading } = useWorkspaces();
  const { data: pages } = usePages();
  const { data: users } = useUsers();
  const createWorkspace = useCreateWorkspace();
  const updateWorkspace = useUpdateWorkspace();
  const deleteWorkspace = useDeleteWorkspace();
  const restoreWorkspace = useRestoreWorkspace();
  useRealtimeInvalidate(["admin", "workspaces"], "workspaces");

  const [editWs, setEditWs] = useState<DbWorkspace | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<DbWorkspace | null>(null);
  const [showDeleted, setShowDeleted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const userById = useMemo(() => {
    const map = new Map<string, { name?: string | null; username?: string | null; email?: string | null }>();
    for (const u of users ?? []) {
      if (u.id) map.set(u.id, { name: u.user_name, username: u.username, email: u.email });
    }
    return map;
  }, [users]);

  const stats = useMemo(() => {
    const all = workspaces ?? [];
    const active = all.filter((w) => !w.deleted_at);
    const deleted = all.filter((w) => Boolean(w.deleted_at));
    const activePages = (pages ?? []).filter((p) => !p.trashed).length;
    return { total: all.length, active: active.length, deleted: deleted.length, activePages };
  }, [workspaces, pages]);

  const visibleWorkspaces = useMemo(() => {
    const list = workspaces ?? [];
    return showDeleted ? list.filter((w) => Boolean(w.deleted_at)) : list.filter((w) => !w.deleted_at);
  }, [workspaces, showDeleted]);

  const handleSave = async (data: { name: string; owner_id: string | null; color: string | null }) => {
    setErrorMsg(null);
    try {
      if (editWs) {
        await updateWorkspace.mutateAsync({ id: editWs.id, data });
      } else {
        await createWorkspace.mutateAsync(data);
      }
      setEditWs(null);
      setShowCreate(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save workspace.");
    }
  };

  const handleDelete = async (id: string) => {
    setErrorMsg(null);
    try {
      await deleteWorkspace.mutateAsync(id);
      setDeleteConfirm(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to delete workspace.");
    }
  };

  const handleRestore = async (id: string) => {
    setErrorMsg(null);
    try {
      await restoreWorkspace.mutateAsync(id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to restore workspace.");
    }
  };

  const getPageCount = (wsId: string) =>
    pages?.filter((p) => !p.trashed && p.workspace_id === wsId).length ?? 0;

  const columns: Column<DbWorkspace>[] = [
    {
      key: "name",
      label: "Workspace",
      sortable: true,
      render: (row) => (
        <div className="flex items-center gap-2">
          <div
            className="h-8 w-8 rounded-lg flex items-center justify-center text-white text-xs font-bold shrink-0"
            style={{ backgroundColor: (row.color && COLOR_SWATCHES[row.color]) || "#059669" }}
          >
            {row.name?.charAt(0)?.toUpperCase() || "W"}
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <p className="font-medium">{row.name}</p>
              {row.deleted_at && <Badge variant="destructive">Deleted</Badge>}
            </div>
            <p className="text-xs text-muted-foreground font-mono">{row.id.slice(0, 12)}...</p>
          </div>
        </div>
      ),
    },
    {
      key: "owner_id",
      label: "Owner",
      sortable: true,
      render: (row) => {
        if (!row.owner_id) return <span className="text-muted-foreground">—</span>;
        const owner = userById.get(row.owner_id);
        const label = owner?.username ? `@${owner.username}` : owner?.name || owner?.email;
        return (
          <div>
            {label && <p className="text-xs font-medium">{label}</p>}
            <span className="text-[11px] font-mono text-muted-foreground">{row.owner_id.slice(0, 18)}...</span>
          </div>
        );
      },
    },
    {
      key: "id",
      label: "Pages",
      sortable: true,
      className: "text-right",
      render: (row) => <Badge variant="secondary">{getPageCount(row.id)}</Badge>,
    },
    {
      key: "created_at",
      label: "Created",
      sortable: true,
      render: (row) =>
        row.created_at ? <span className="text-muted-foreground">{formatRelativeTime(row.created_at)}</span> : "—",
      hideOnMobile: true,
    },
    {
      key: "id",
      label: "Actions",
      className: "w-[120px]",
      render: (row) => (
        <div className="flex items-center gap-1">
          {row.deleted_at ? (
            <Button variant="ghost" size="icon" className="h-7 w-7" title="Restore workspace" onClick={() => void handleRestore(row.id)}>
              <RotateCcw className="h-3.5 w-3.5" />
            </Button>
          ) : (
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setEditWs(row)}>
              <Pencil className="h-3.5 w-3.5" />
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-destructive hover:text-destructive"
            onClick={() => setDeleteConfirm(row)}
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
        <PageHeader title="Workspaces" description="Manage all workspaces" />
        <LoadingState count={4} />
      </div>
    );
  }

  const activePct = stats.total > 0 ? Math.round((stats.active / stats.total) * 100) : 100;

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Workspaces</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {visibleWorkspaces.length} {showDeleted ? "deleted" : "active"} workspaces on the platform
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant={showDeleted ? "default" : "outline"} size="sm" className="h-9 rounded-full px-4 text-xs" onClick={() => setShowDeleted((s) => !s)}>
            {showDeleted ? "Show Active" : "Show Deleted"}
          </Button>
          <Button size="sm" className="h-9 rounded-full bg-foreground px-4 text-xs text-background hover:bg-foreground/90" onClick={() => setShowCreate(true)}>
            <Plus className="mr-1.5 h-3.5 w-3.5" />
            Create Workspace
          </Button>
        </div>
      </div>

      {/* PeopleFlow-style 12-col workspace overview */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left 3 stacked KPIs */}
        <div className="space-y-4 lg:col-span-4">
          <div className="rounded-3xl border border-border/80 bg-card p-5 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Total Workspaces</p>
              <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums text-foreground">{stats.total}</p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-sky-500/12 text-sky-600">
              <Building2 className="h-5 w-5" />
            </span>
          </div>
          <div className="rounded-3xl border border-border/80 bg-card p-5 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Active Workspaces</p>
              <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums text-foreground">{stats.active}</p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-500/12 text-emerald-600">
              <Building2 className="h-5 w-5" />
            </span>
          </div>
          <div className="rounded-3xl border border-border/80 bg-card p-5 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Active Pages</p>
              <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums text-foreground">{stats.activePages}</p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-rose-500/12 text-rose-600">
              <FileText className="h-5 w-5" />
            </span>
          </div>
        </div>

        {/* Right 8 cols: Split health bar + Recent workspaces feed */}
        <div className="space-y-5 lg:col-span-8">
          <div className="rounded-3xl border border-border/80 bg-card p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-foreground">Workspace Health</h2>
                <p className="text-xs text-muted-foreground">Active vs soft-deleted workspace split</p>
              </div>
              <span className="text-2xl font-semibold tabular-nums text-foreground">{activePct}%</span>
            </div>
            <div className="grid grid-cols-3 gap-3 text-xs">
              <div>
                <p className="text-muted-foreground">Active</p>
                <p className="font-semibold tabular-nums text-foreground">{stats.active} spaces</p>
                <div className="mt-1.5 h-3 rounded-lg bg-emerald-400/75" />
              </div>
              <div>
                <p className="text-muted-foreground">Soft-Deleted</p>
                <p className="font-semibold tabular-nums text-foreground">{stats.deleted} spaces</p>
                <div className="mt-1.5 h-3 rounded-lg bg-rose-300/80" />
              </div>
              <div>
                <p className="text-muted-foreground">Avg Pages</p>
                <p className="font-semibold tabular-nums text-foreground">
                  {stats.active > 0 ? Math.round(stats.activePages / stats.active) : 0} / space
                </p>
                <div className="mt-1.5 h-3 rounded-lg bg-sky-300/80" />
              </div>
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-2.5 text-xs text-destructive">
              {errorMsg}
            </div>
          )}

          <div className="rounded-3xl border border-border/80 bg-card p-5 shadow-xs">
            {visibleWorkspaces.length > 0 ? (
              <DataTable columns={columns} data={visibleWorkspaces} searchPlaceholder="Search workspaces..." />
            ) : (
              <EmptyState
                title={showDeleted ? "No deleted workspaces" : "No workspaces"}
                description={showDeleted ? "Soft-deleted workspaces appear here." : "Create your first workspace to get started."}
                icon={Building2}
              />
            )}
          </div>
        </div>
      </div>

      {(showCreate || editWs) && createPortal(
        <WorkspaceDialog
          workspace={editWs}
          onClose={() => {
            setEditWs(null);
            setShowCreate(false);
          }}
          onSave={handleSave}
          saving={createWorkspace.isPending || updateWorkspace.isPending}
        />,
        document.body
      )}

      {deleteConfirm && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm" onClick={() => setDeleteConfirm(null)}>
          <Card className="w-full max-w-sm mx-4" onClick={(e) => e.stopPropagation()}>
            <CardHeader><CardTitle>Delete Workspace</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Permanently delete <strong>{deleteConfirm.name}</strong>? This action cannot be undone.
              </p>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setDeleteConfirm(null)}>Cancel</Button>
                <Button variant="destructive" onClick={() => void handleDelete(deleteConfirm.id)}>Delete</Button>
              </div>
            </CardContent>
          </Card>
        </div>,
        document.body
      )}
    </div>
  );
}
