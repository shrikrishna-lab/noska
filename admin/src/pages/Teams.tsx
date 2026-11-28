import { useMemo, useState } from "react";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { PageHeader } from "@/components/ui/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Portal } from "@/components/ui/Portal";
import {
  useTeams,
  useCreateTeam,
  useUpdateTeam,
  useDeleteTeam,
  useRealtimeInvalidate,
  type DbTeam,
} from "@/lib/queries";
import { formatRelativeTime } from "@/lib/utils";
import { LoadingState } from "@/components/ui/LoadingState";
import { EmptyState } from "@/components/ui/EmptyState";
import { Plus, Pencil, Trash2, Users, X, FolderKanban, UserCheck } from "lucide-react";
import toast from "react-hot-toast";

function TeamDialog({
  team,
  saving,
  onClose,
  onSave,
}: {
  team?: DbTeam | null;
  saving?: boolean;
  onClose: () => void;
  onSave: (data: { name: string; description: string | null; lead_name: string | null }) => void;
}) {
  const [name, setName] = useState(team?.name ?? "");
  const [description, setDescription] = useState(team?.description ?? "");
  const [leadName, setLeadName] = useState(team?.lead_name ?? "");

  return (
    <Portal>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm" onClick={onClose}>
        <Card className="w-full max-w-md mx-4" onClick={(e) => e.stopPropagation()}>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>{team ? "Edit Team" : "Create Team"}</CardTitle>
            <Button variant="ghost" size="icon" onClick={onClose}><X className="h-4 w-4" /></Button>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="text-sm font-medium">Team Name *</label>
              <input value={name} onChange={(e) => setName(e.target.value)} className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm" placeholder="e.g. Engineering" autoFocus />
            </div>
            <div>
              <label className="text-sm font-medium">Description</label>
              <textarea value={description} onChange={(e) => setDescription(e.target.value)} className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm" rows={2} placeholder="What does this team do?" />
            </div>
            <div>
              <label className="text-sm font-medium">Team Lead</label>
              <input value={leadName} onChange={(e) => setLeadName(e.target.value)} className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm" placeholder="Lead name" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
              <Button
                onClick={() => {
                  if (name.trim()) {
                    onSave({
                      name: name.trim(),
                      description: description.trim() || null,
                      lead_name: leadName.trim() || null,
                    });
                  }
                }}
                disabled={!name.trim() || saving}
              >
                {saving ? "Saving..." : team ? "Save Changes" : "Create Team"}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </Portal>
  );
}

export function Teams() {
  const { data: teams, isLoading } = useTeams();
  const createTeam = useCreateTeam();
  const updateTeam = useUpdateTeam();
  const deleteTeam = useDeleteTeam();
  useRealtimeInvalidate(["admin", "teams"], "teams");

  const [editTeam, setEditTeam] = useState<DbTeam | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<DbTeam | null>(null);

  const stats = useMemo(() => {
    const rows = teams ?? [];
    return {
      total: rows.length,
      members: rows.reduce((s, t) => s + (t.member_count ?? 0), 0),
      workspaces: rows.reduce((s, t) => s + (t.workspace_count ?? 0), 0),
      withLead: rows.filter((t) => Boolean(t.lead_name?.trim())).length,
    };
  }, [teams]);

  const handleSave = async (data: { name: string; description: string | null; lead_name: string | null }) => {
    try {
      if (editTeam) {
        await updateTeam.mutateAsync({ id: editTeam.id, data });
        toast.success(`Updated "${data.name}"`);
      } else {
        await createTeam.mutateAsync(data);
        toast.success(`Created team "${data.name}"`);
      }
      setEditTeam(null);
      setShowCreate(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save team");
    }
  };

  const handleDelete = async (team: DbTeam) => {
    try {
      await deleteTeam.mutateAsync(team.id);
      toast.success(`Deleted "${team.name}"`);
      setDeleteConfirm(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete team");
    }
  };

  const columns: Column<DbTeam>[] = [
    {
      key: "name",
      label: "Team",
      sortable: true,
      render: (row) => (
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-muted border flex items-center justify-center text-foreground text-xs font-semibold shrink-0">
            {row.name?.charAt(0)?.toUpperCase()}
          </div>
          <div>
            <p className="font-medium">{row.name}</p>
            {row.description && <p className="text-xs text-muted-foreground truncate max-w-[240px]">{row.description}</p>}
          </div>
        </div>
      ),
    },
    { key: "lead_name", label: "Lead", sortable: true, render: (row) => row.lead_name || <span className="text-muted-foreground">—</span> },
    { key: "member_count", label: "Members", sortable: true, className: "text-right", render: (row) => <Badge variant="secondary">{row.member_count ?? 0}</Badge> },
    { key: "workspace_count", label: "Workspaces", sortable: true, className: "text-right", hideOnMobile: true, render: (row) => <span className="text-muted-foreground">{row.workspace_count ?? 0}</span> },
    { key: "created_at", label: "Created", sortable: true, render: (row) => row.created_at ? <span className="text-xs text-muted-foreground">{formatRelativeTime(row.created_at)}</span> : "—", hideOnMobile: true },
    {
      key: "id",
      label: "Actions",
      className: "w-[100px]",
      render: (row) => (
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setEditTeam(row)}><Pencil className="h-3.5 w-3.5" /></Button>
          <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive" onClick={() => setDeleteConfirm(row)}><Trash2 className="h-3.5 w-3.5" /></Button>
        </div>
      ),
    },
  ];

  if (isLoading) {
    return (
      <div className="p-6">
        <PageHeader title="Teams" description="Manage teams across workspaces" />
        <LoadingState count={4} />
      </div>
    );
  }

  return (
    <div className="p-6 space-y-5">
      <PageHeader
        title="Teams"
        description="Create, edit, and manage real teams across workspaces"
        actions={
          <Button onClick={() => setShowCreate(true)}>
            <Plus className="h-4 w-4 mr-1.5" />Create Team
          </Button>
        }
      />

      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <Card><CardContent className="p-4"><div className="flex items-center gap-2 text-xs text-muted-foreground"><Users className="h-3.5 w-3.5" />Total Teams</div><p className="mt-1 text-2xl font-bold tabular-nums">{stats.total}</p></CardContent></Card>
        <Card><CardContent className="p-4"><div className="flex items-center gap-2 text-xs text-muted-foreground"><UserCheck className="h-3.5 w-3.5" />Total Members</div><p className="mt-1 text-2xl font-bold tabular-nums">{stats.members}</p></CardContent></Card>
        <Card><CardContent className="p-4"><div className="flex items-center gap-2 text-xs text-muted-foreground"><FolderKanban className="h-3.5 w-3.5" />Workspaces</div><p className="mt-1 text-2xl font-bold tabular-nums">{stats.workspaces}</p></CardContent></Card>
        <Card><CardContent className="p-4"><div className="flex items-center gap-2 text-xs text-muted-foreground"><Users className="h-3.5 w-3.5" />Teams with Lead</div><p className="mt-1 text-2xl font-bold tabular-nums">{stats.withLead}</p></CardContent></Card>
      </div>

      {teams && teams.length > 0 ? (
        <DataTable columns={columns} data={teams} searchPlaceholder="Search teams..." />
      ) : (
        <EmptyState title="No teams yet" description="Create your first team to get started." icon={Users} />
      )}

      {(showCreate || editTeam) && (
        <TeamDialog
          team={editTeam}
          saving={createTeam.isPending || updateTeam.isPending}
          onClose={() => { setEditTeam(null); setShowCreate(false); }}
          onSave={handleSave}
        />
      )}

      {deleteConfirm && (
        <Portal>
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm" onClick={() => setDeleteConfirm(null)}>
            <Card className="w-full max-w-sm mx-4" onClick={(e) => e.stopPropagation()}>
              <CardHeader><CardTitle>Delete Team</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <p className="text-sm text-muted-foreground">Are you sure you want to delete <strong>{deleteConfirm.name}</strong>? This action cannot be undone.</p>
                <div className="flex justify-end gap-2">
                  <Button variant="outline" onClick={() => setDeleteConfirm(null)}>Cancel</Button>
                  <Button variant="destructive" onClick={() => void handleDelete(deleteConfirm)} disabled={deleteTeam.isPending}>
                    {deleteTeam.isPending ? "Deleting..." : "Delete"}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </Portal>
      )}
    </div>
  );
}
