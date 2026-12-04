import { useMemo, useState } from "react";
import { Building2, Plus, Pencil, Trash2, RotateCcw, Check, X, Users, LifeBuoy, KeyRound, ExternalLink } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase, SUPABASE_ENABLED } from "@/lib/supabase";
import {
  useWorkspaces,
  useCreateWorkspace,
  useUpdateWorkspace,
  useDeleteWorkspace,
  useRestoreWorkspace,
  useTeams,
  useSupportTickets,
  useApiKeys,
  useUserApiKeys,
  type DbWorkspace,
} from "@/lib/queries";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { formatRelativeTime } from "@/lib/utils";
import toast from "react-hot-toast";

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

interface UserWorkspaceCompanySectionProps {
  clerkUserId?: string | null;
  profileId: string;
  userEmail?: string | null;
  pages?: Array<{
    id: string;
    title?: string | null;
    trashed?: boolean | null;
    workspace_id?: string | null;
  }>;
  canManage: boolean;
}

export function UserWorkspaceCompanySection({
  clerkUserId,
  profileId,
  userEmail,
  pages = [],
  canManage,
}: UserWorkspaceCompanySectionProps) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { data: allWorkspaces } = useWorkspaces();
  const { data: allTeams } = useTeams();
  const { data: allTickets } = useSupportTickets();
  const { data: allApiKeys } = useApiKeys();
  const { data: allPersonalApiKeys } = useUserApiKeys();

  const createWs = useCreateWorkspace();
  const updateWs = useUpdateWorkspace();
  const deleteWs = useDeleteWorkspace();
  const restoreWs = useRestoreWorkspace();

  const [newWsName, setNewWsName] = useState("");
  const [newWsColor, setNewWsColor] = useState("dark");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");

  const userWorkspaces = useMemo(() => {
    const ids = new Set([clerkUserId, profileId].filter(Boolean) as string[]);
    return (allWorkspaces ?? []).filter((w) => w.owner_id && ids.has(w.owner_id));
  }, [allWorkspaces, clerkUserId, profileId]);

  const userTeams = useMemo(() => {
    const ids = new Set([clerkUserId, profileId].filter(Boolean) as string[]);
    return (allTeams ?? []).filter((t) => {
      const createdBy = (t as { created_by?: string | null }).created_by;
      return createdBy && ids.has(createdBy);
    });
  }, [allTeams, clerkUserId, profileId]);

  const userTickets = useMemo(() => {
    const ids = new Set([clerkUserId, profileId].filter(Boolean) as string[]);
    const normalizedEmail = userEmail?.trim().toLowerCase();
    return (allTickets ?? []).filter((t) => {
      const uid = (t as { user_id?: string | null }).user_id;
      const temail = (t as { email?: string | null }).email?.trim().toLowerCase();
      return (uid && ids.has(uid)) || (normalizedEmail && temail === normalizedEmail);
    });
  }, [allTickets, clerkUserId, profileId, userEmail]);

  const userApiKeys = useMemo(() => {
    const ids = new Set([clerkUserId, profileId].filter(Boolean) as string[]);
    const personal = (allPersonalApiKeys ?? [])
      .filter((k) => k.user_id && ids.has(k.user_id))
      .map((k) => ({
        id: k.id,
        name: k.name,
        prefix: k.key_prefix,
        usage_this_month: 0,
        revoked_at: k.revoked_at,
        table: "user_api_keys" as const,
      }));
    const legacy = (allApiKeys ?? [])
      .filter((k) => {
        const createdBy = (k as { created_by?: string | null }).created_by;
        return createdBy && ids.has(createdBy);
      })
      .map((k) => ({
        id: k.id,
        name: k.name,
        prefix: k.prefix,
        usage_this_month: (k as { usage_this_month?: number }).usage_this_month ?? 0,
        revoked_at: null as string | null,
        table: "api_keys" as const,
      }));
    return [...personal, ...legacy];
  }, [allPersonalApiKeys, allApiKeys, clerkUserId, profileId]);

  const pageCountForWs = (wsId: string) =>
    pages.filter((p) => !p.trashed && p.workspace_id === wsId).length;

  const adminToken = () => localStorage.getItem("noska_admin_token") || "";

  const handleCreate = async () => {
    const trimmed = newWsName.trim();
    if (!trimmed) return;
    try {
      await createWs.mutateAsync({
        name: trimmed,
        owner_id: clerkUserId || profileId,
        color: newWsColor,
      });
      setNewWsName("");
      toast.success(`Created workspace "${trimmed}"`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to create workspace");
    }
  };

  const handleSaveRename = async (ws: DbWorkspace) => {
    const trimmed = editName.trim();
    if (!trimmed) return;
    try {
      await updateWs.mutateAsync({ id: ws.id, data: { name: trimmed } });
      setEditingId(null);
      toast.success("Workspace renamed");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to rename workspace");
    }
  };

  const handleSoftDelete = async (ws: DbWorkspace) => {
    try {
      await updateWs.mutateAsync({ id: ws.id, data: { deleted_at: new Date().toISOString() } });
      toast.success(`Soft-deleted "${ws.name}"`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to soft-delete workspace");
    }
  };

  const handleRestore = async (ws: DbWorkspace) => {
    try {
      await restoreWs.mutateAsync(ws.id);
      toast.success(`Restored "${ws.name}"`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to restore workspace");
    }
  };

  const handlePermanentDelete = async (ws: DbWorkspace) => {
    try {
      await deleteWs.mutateAsync(ws.id);
      toast.success(`Permanently deleted "${ws.name}"`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to delete workspace");
    }
  };

  const handleUpdateTicket = async (ticketId: string, patch: { status?: string; priority?: string }) => {
    if (!SUPABASE_ENABLED || !supabase) return;
    const { error } = await supabase.rpc("admin_update", {
      p_session_token: adminToken(),
      p_table: "support_tickets",
      p_id: ticketId,
      p_data: { ...patch, last_update: new Date().toISOString() },
      p_min_role: "support",
    });
    if (error) {
      toast.error(error.message || "Failed to update ticket");
    } else {
      toast.success("Ticket updated");
      qc.invalidateQueries({ queryKey: ["admin", "support"] });
    }
  };

  const handleRevokeApiKey = async (keyId: string, name: string) => {
    if (!SUPABASE_ENABLED || !supabase) return;
    const { error } = await supabase.rpc("admin_delete", {
      p_session_token: adminToken(),
      p_table: "api_keys",
      p_id: keyId,
      p_min_role: "admin",
    });
    if (error) {
      toast.error(error.message || "Failed to revoke API key");
    } else {
      toast.success(`Revoked API key "${name}"`);
      qc.invalidateQueries({ queryKey: ["admin", "api-keys"] });
    }
  };

  return (
    <div className="space-y-6">
      {/* Workspaces owned by user */}
      <Card>
        <CardHeader className="pb-3 flex flex-row items-center justify-between gap-3">
          <CardTitle className="text-sm flex items-center gap-2">
            <Building2 className="h-4 w-4" /> Workspaces ({userWorkspaces.length})
          </CardTitle>
          {canManage && (
            <div className="flex items-center gap-1.5">
              <Input
                value={newWsName}
                onChange={(e) => setNewWsName(e.target.value)}
                placeholder="New workspace name..."
                className="h-8 w-44 text-xs"
                onKeyDown={(e) => {
                  if (e.key === "Enter") void handleCreate();
                }}
              />
              <select
                value={newWsColor}
                onChange={(e) => setNewWsColor(e.target.value)}
                className="h-8 rounded-md border bg-background px-2 text-xs"
              >
                {Object.keys(COLOR_SWATCHES).map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <Button size="sm" className="h-8 text-xs" onClick={() => void handleCreate()} disabled={!newWsName.trim() || createWs.isPending}>
                <Plus className="h-3.5 w-3.5 mr-1" /> Add
              </Button>
            </div>
          )}
        </CardHeader>
        <CardContent>
          {userWorkspaces.length > 0 ? (
            <div className="space-y-2">
              {userWorkspaces.map((ws) => (
                <div key={ws.id} className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="h-7 w-7 rounded-lg flex items-center justify-center text-white text-xs font-bold shrink-0"
                      style={{ backgroundColor: (ws.color && COLOR_SWATCHES[ws.color]) || "#18181b" }}
                    >
                      {ws.name?.charAt(0)?.toUpperCase() || "W"}
                    </div>
                    <div className="min-w-0">
                      {editingId === ws.id ? (
                        <div className="flex items-center gap-1">
                          <Input
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="h-7 text-xs w-44"
                            autoFocus
                            onKeyDown={(e) => {
                              if (e.key === "Enter") void handleSaveRename(ws);
                              if (e.key === "Escape") setEditingId(null);
                            }}
                          />
                          <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => void handleSaveRename(ws)}>
                            <Check className="h-3.5 w-3.5 text-emerald-500" />
                          </Button>
                          <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setEditingId(null)}>
                            <X className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-medium truncate">{ws.name}</p>
                          {ws.deleted_at ? (
                            <Badge variant="destructive" className="text-[10px]">Deleted</Badge>
                          ) : (
                            <Badge variant="secondary" className="text-[10px]">Active</Badge>
                          )}
                          <Badge variant="outline" className="text-[10px]">
                            {pageCountForWs(ws.id)} pages
                          </Badge>
                        </div>
                      )}
                      <p className="text-[11px] text-muted-foreground font-mono">
                        {ws.id.slice(0, 12)}... · {ws.created_at ? formatRelativeTime(ws.created_at) : "—"}
                      </p>
                    </div>
                  </div>
                  {canManage && editingId !== ws.id && (
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        title="Rename workspace"
                        onClick={() => {
                          setEditingId(ws.id);
                          setEditName(ws.name);
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      {ws.deleted_at ? (
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-emerald-500"
                          title="Restore workspace"
                          onClick={() => void handleRestore(ws)}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                        </Button>
                      ) : (
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-amber-500"
                          title="Soft-delete workspace"
                          onClick={() => void handleSoftDelete(ws)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-[11px] text-destructive"
                        title="Permanent delete"
                        onClick={() => void handlePermanentDelete(ws)}
                      >
                        Purge
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No workspaces owned by this user.</p>
          )}
        </CardContent>
      </Card>

      {/* Support Tickets, Teams & API Keys */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <CardTitle className="text-sm flex items-center gap-2">
              <LifeBuoy className="h-4 w-4" /> Support Tickets ({userTickets.length})
            </CardTitle>
            <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => navigate("/support")}>
              <ExternalLink className="h-3 w-3 mr-1" /> Open
            </Button>
          </CardHeader>
          <CardContent>
            {userTickets.length > 0 ? (
              <div className="space-y-2 max-h-[240px] overflow-y-auto">
                {userTickets.map((tk) => (
                  <div key={tk.id} className="rounded-lg border px-3 py-2 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-medium truncate">{tk.subject}</p>
                      <span className="text-[10px] text-muted-foreground shrink-0">
                        {tk.created_at ? formatRelativeTime(tk.created_at) : "—"}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <select
                        value={tk.status || "open"}
                        onChange={(e) => void handleUpdateTicket(tk.id, { status: e.target.value })}
                        className="h-6 rounded border bg-background px-1.5 text-[11px]"
                      >
                        <option value="open">open</option>
                        <option value="in_progress">in_progress</option>
                        <option value="resolved">resolved</option>
                        <option value="closed">closed</option>
                      </select>
                      <select
                        value={tk.priority || "normal"}
                        onChange={(e) => void handleUpdateTicket(tk.id, { priority: e.target.value })}
                        className="h-6 rounded border bg-background px-1.5 text-[11px]"
                      >
                        <option value="low">low</option>
                        <option value="normal">normal</option>
                        <option value="high">high</option>
                        <option value="urgent">urgent</option>
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No support tickets from this user.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <CardTitle className="text-sm flex items-center gap-2">
              <Users className="h-4 w-4" /> Teams Created ({userTeams.length})
            </CardTitle>
            <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => navigate("/teams")}>
              <ExternalLink className="h-3 w-3 mr-1" /> Open
            </Button>
          </CardHeader>
          <CardContent>
            {userTeams.length > 0 ? (
              <div className="space-y-2 max-h-[240px] overflow-y-auto">
                {userTeams.map((t) => (
                  <div key={t.id} className="flex items-center justify-between rounded-lg border px-3 py-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{t.name}</p>
                      <p className="text-[11px] text-muted-foreground truncate">{t.description || "No description"}</p>
                    </div>
                    <Badge variant="secondary" className="text-[10px]">
                      {(t as { member_count?: number }).member_count ?? 0} members
                    </Badge>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No teams created by this user.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <CardTitle className="text-sm flex items-center gap-2">
              <KeyRound className="h-4 w-4" /> API Keys ({userApiKeys.length})
            </CardTitle>
            <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => navigate("/api-keys")}>
              <ExternalLink className="h-3 w-3 mr-1" /> Open
            </Button>
          </CardHeader>
          <CardContent>
            {userApiKeys.length > 0 ? (
              <div className="space-y-2 max-h-[240px] overflow-y-auto">
                {userApiKeys.map((k) => (
                  <div key={k.id} className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2">
                    <div className="min-w-0">
                      <p className="text-xs font-medium truncate">{k.name}</p>
                      <p className="text-[10px] font-mono text-muted-foreground">{k.prefix}… · {(k as { usage_this_month?: number }).usage_this_month ?? 0} reqs</p>
                    </div>
                    {canManage && (
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-destructive shrink-0"
                        title="Revoke API key"
                        onClick={() => void handleRevokeApiKey(k.id, k.name)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No API keys created by this user.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
