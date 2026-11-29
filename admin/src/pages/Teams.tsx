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
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Teams</h1>
          <p className="mt-1 text-sm text-muted-foreground">Overview of teams, leads, and workspace allocation</p>
        </div>
        <Button onClick={() => setShowCreate(true)} className="h-9 rounded-full bg-foreground px-4 text-xs font-medium text-background hover:bg-foreground/90">
          <Plus className="mr-1.5 h-3.5 w-3.5" /> Create Team
        </Button>
      </div>

      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Total Teams", value: stats.total, sub: "Active groups", icon: Users, tone: "bg-indigo-500/12 text-indigo-600" },
          { label: "Total Members", value: stats.members, sub: "Across all teams", icon: UserCheck, tone: "bg-emerald-500/12 text-emerald-600" },
          { label: "Workspaces", value: stats.workspaces, sub: "Linked spaces", icon: FolderKanban, tone: "bg-rose-500/12 text-rose-600" },
          { label: "Teams with Lead", value: stats.withLead, sub: `${stats.total - stats.withLead} unassigned`, icon: Users, tone: "bg-amber-500/12 text-amber-600" },
        ].map((k) => {
          const Icon = k.icon;
          return (
            <div key={k.label} className="rounded-2xl border border-border/80 bg-card p-4 shadow-xs">
              <div className="flex items-center gap-2.5">
                <span className={`flex h-8 w-8 items-center justify-center rounded-full ${k.tone}`}>
                  <Icon className="h-4 w-4" />
                </span>
                <span className="text-xs font-medium text-muted-foreground">{k.label}</span>
              </div>
              <p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums text-foreground">{k.value}</p>
              <p className="mt-1 text-[11px] text-muted-foreground">{k.sub}</p>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="space-y-5 xl:col-span-8">
          <div className="rounded-2xl border border-border/80 bg-card p-5 shadow-xs">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-foreground">Team Capacity & Coverage</h2>
                <p className="text-xs text-muted-foreground">Member and workspace distribution across teams</p>
              </div>
              <Badge variant="outline" className="rounded-full text-[11px] font-normal tabular-nums">{stats.total} teams</Badge>
            </div>
            {teams && teams.length > 0 ? (
              <div className="space-y-3">
                {teams.slice(0, 5).map((t) => {
                  const pct = stats.members > 0 ? Math.max(8, Math.round(((t.member_count ?? 0) / stats.members) * 100)) : 20;
                  return (
                    <div key={t.id} className="grid grid-cols-12 items-center gap-3">
                      <div className="col-span-5 sm:col-span-4 flex items-center gap-2.5 min-w-0">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-foreground">
                          {t.name?.charAt(0)?.toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-foreground">{t.name}</p>
                          <p className="truncate text-[11px] text-muted-foreground">{t.lead_name || "No lead assigned"}</p>
                        </div>
                      </div>
                      <div className="col-span-5 sm:col-span-6">
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                          <div className="h-full rounded-full bg-indigo-500/80" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                      <div className="col-span-2 text-right text-xs font-semibold tabular-nums text-foreground">
                        {t.member_count ?? 0} mbrs
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="py-6 text-center text-xs text-muted-foreground">Create a team to view capacity metrics.</p>
            )}
          </div>

          <div className="rounded-2xl border border-border/80 bg-card p-4 sm:p-5 shadow-xs">
            <div className="mb-3">
              <h2 className="text-sm font-semibold text-foreground">Team Directory</h2>
            </div>
            {teams && teams.length > 0 ? (
              <DataTable columns={columns} data={teams} searchPlaceholder="Search teams..." />
            ) : (
              <EmptyState title="No teams yet" description="Create your first team to get started." icon={Users} />
            )}
          </div>
        </div>

        <div className="space-y-4 xl:col-span-4">
          <div className="rounded-2xl border border-border/80 bg-card p-5 shadow-xs space-y-3">
            <h2 className="text-sm font-semibold text-foreground">Team Highlights</h2>
            <div className="rounded-2xl bg-indigo-50/75 dark:bg-indigo-950/25 p-4">
              <p className="text-xs font-semibold text-foreground">Workspace Allocation</p>
              <p className="mt-1 text-xs text-muted-foreground">
                <span className="font-semibold tabular-nums text-foreground">{stats.workspaces}</span> workspaces linked across{" "}
                <span className="font-semibold tabular-nums text-foreground">{stats.total}</span> active teams.
              </p>
            </div>
            <div className="rounded-2xl bg-emerald-50/75 dark:bg-emerald-950/25 p-4">
              <p className="text-xs font-semibold text-foreground">Leadership Coverage</p>
              <p className="mt-1 text-xs text-muted-foreground">
                <span className="font-semibold tabular-nums text-foreground">{stats.withLead}</span> of{" "}
                <span className="font-semibold tabular-nums text-foreground">{stats.total}</span> teams have a designated team lead.
              </p>
            </div>
            <div className="rounded-2xl bg-rose-50/75 dark:bg-rose-950/25 p-4">
              <p className="text-xs font-semibold text-foreground">Average Team Size</p>
              <p className="mt-1 text-xs text-muted-foreground">
                <span className="font-semibold tabular-nums text-foreground">
                  {stats.total > 0 ? (stats.members / stats.total).toFixed(1) : "0.0"}
                </span>{" "}
                members per team on average.
              </p>
            </div>
          </div>
        </div>
      </div>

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
