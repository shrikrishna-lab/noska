import { useState, useMemo } from "react";
import { createPortal } from "react-dom";
import toast from "react-hot-toast";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { PageHeader } from "@/components/ui/PageHeader";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { RoleBadgePill } from "@/components/ui/RoleBadge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  useUsers,
  useBannedUsers,
  useBanUser,
  useHardBanUser,
  useUnbanUser,
  useDeleteUserData,
  useUpdateUserProfile,
  useAdminUsers,
  useRealtimeInvalidate,
  type AdminUserRow,
} from "@/lib/queries";
import { formatRelativeTime, initialsFromName } from "@/lib/utils";
import { LoadingState } from "@/components/ui/LoadingState";
import { EmptyState } from "@/components/ui/EmptyState";
import { useAuth } from "@/lib/auth";
import { hasRole } from "@/lib/rbac";
import {
  Ban,
  Trash2,
  ExternalLink,
  Users as UsersIcon,
  ShieldCheck,
  UserCheck,
  Clock,
  Copy,
  Download,
  Send,
  Undo2,
  UserCog,
  X,
} from "lucide-react";
import { ComposerModal, type ComposerInitialTarget } from "@/pages/UserNotifications";
import { useCommandCenter } from "@/components/ui/AdminCommandCenter";
import { useNavigate } from "react-router-dom";

type UserFilter = "all" | "active" | "banned" | "with_email" | "no_email" | "special_role";

const USER_ROLES = ["user", "moderator", "beta", "vip", "staff"] as const;

const ROLE_STYLES: Record<string, string> = {
  user: "bg-zinc-500/10 text-zinc-400 border-zinc-500/20",
  moderator: "bg-cyan-500/10 text-cyan-400 border-cyan-500/30",
  beta: "bg-fuchsia-500/10 text-fuchsia-400 border-fuchsia-500/30",
  vip: "bg-amber-500/10 text-amber-400 border-amber-500/30",
  staff: "bg-emerald-500/10 text-emerald-400 border-emerald-500/30",
};

export function Users() {
  const { data: users, isLoading } = useUsers();
  const { data: bannedUsers } = useBannedUsers();
  const { data: adminUsers } = useAdminUsers();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { trigger, showSuccess } = useCommandCenter();
  const canBan = user ? hasRole(user, "admin") : false;
  const canEdit = user ? hasRole(user, "support") : false;

  const banUser = useBanUser();
  const hardBanUser = useHardBanUser();
  const unbanUser = useUnbanUser();
  const deleteUser = useDeleteUserData();
  const updateUserProfile = useUpdateUserProfile();

  const [filter, setFilter] = useState<UserFilter>("all");
  const [roleTarget, setRoleTarget] = useState<AdminUserRow | null>(null);
  const [roleDraft, setRoleDraft] = useState<string>("user");

  useRealtimeInvalidate(["admin", "users"], "user_profiles");
  useRealtimeInvalidate(["admin", "banned-users"], "banned_users");

  const bannedMap = useMemo(() => {
    const map = new Map<string, { ban_type?: string; reason?: string }>();
    for (const b of bannedUsers ?? []) {
      const uid = (b as { user_id?: string }).user_id;
      if (uid) {
        map.set(uid, {
          ban_type: (b as { ban_type?: string }).ban_type,
          reason: (b as { reason?: string }).reason,
        });
      }
    }
    return map;
  }, [bannedUsers]);

  const adminEmailMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const a of adminUsers ?? []) {
      if (a.email) map.set(a.email.trim().toLowerCase(), a.role);
    }
    return map;
  }, [adminUsers]);

  const stats = useMemo(() => {
    const all = users ?? [];
    const weekAgo = Date.now() - 7 * 86400000;
    let banned = 0;
    let recent = 0;
    let elevated = 0;
    for (const u of all) {
      if (bannedMap.has(u.id)) banned++;
      if (u.created_at && new Date(u.created_at).getTime() >= weekAgo) recent++;
      const adminRole = u.email ? adminEmailMap.get(u.email.trim().toLowerCase()) : undefined;
      if ((u.role && u.role !== "user") || adminRole) elevated++;
    }
    return {
      total: all.length,
      active: Math.max(0, all.length - banned),
      banned,
      recent,
      elevated,
    };
  }, [users, bannedMap, adminEmailMap]);

  const filteredUsers = useMemo(() => {
    const all = users ?? [];
    return all.filter((u) => {
      const isBanned = bannedMap.has(u.id);
      if (filter === "active") return !isBanned;
      if (filter === "banned") return isBanned;
      if (filter === "with_email") return Boolean(u.email?.trim());
      if (filter === "no_email") return !u.email?.trim();
      if (filter === "special_role") {
        const adminRole = u.email ? adminEmailMap.get(u.email.trim().toLowerCase()) : undefined;
        return Boolean((u.role && u.role !== "user") || adminRole);
      }
      return true;
    });
  }, [users, filter, bannedMap, adminEmailMap]);

  const handleExportCsv = () => {
    const rows = filteredUsers.map((u) => [
      u.id,
      u.user_name || "",
      u.username || "",
      u.email || "",
      u.role || "user",
      bannedMap.has(u.id) ? "banned" : "active",
      u.country || "",
      u.city || "",
      u.created_at || "",
    ]);
    const header = ["id", "name", "username", "email", "role", "status", "country", "city", "created_at"];
    const csv = [header, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `noska-users-${filter}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showSuccess(`Exported ${filteredUsers.length} users to CSV`);
  };

  const [roleTarget, setRoleTarget] = useState<AdminUserRow | null>(null);
  const [roleDraft, setRoleDraft] = useState("user");
  const [announceTarget, setAnnounceTarget] = useState<ComposerInitialTarget | null>(null);

  const handleSaveRole = async () => {
    if (!roleTarget) return;
    try {
      await updateUserProfile.mutateAsync({ id: roleTarget.id, role: roleDraft });
      showSuccess(`Updated role for ${roleTarget.user_name || roleTarget.username || roleTarget.id} to ${roleDraft}`);
      setRoleTarget(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update user role");
    }
  };

  const columns: Column<AdminUserRow>[] = [
    {
      key: "user_name",
      label: "User",
      sortable: true,
      render: (row) => {
        const ban = bannedMap.get(row.id);
        return (
          <div className="flex items-center gap-3">
            <Avatar className="h-8 w-8">
              {row.avatar_url ? <AvatarImage src={row.avatar_url} alt={row.user_name || "User"} /> : null}
              <AvatarFallback className="text-[10px]">{initialsFromName(row.user_name || row.email || "?")}</AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="font-medium hover:underline truncate">{row.user_name || "Unnamed"}</p>
                {ban && (
                  <Badge variant="destructive" className="text-[10px] px-1.5 py-0">
                    {ban.ban_type === "hard" ? "Hard Ban" : "Banned"}
                  </Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground truncate">
                {row.email || (row.username ? `@${row.username}` : "No email")}
              </p>
            </div>
          </div>
        );
      },
    },
    {
      key: "username",
      label: "Username",
      sortable: true,
      render: (row) => (row.username ? <span className="font-mono text-xs">@{row.username}</span> : <span className="text-muted-foreground">—</span>),
      hideOnMobile: true,
    },
    {
      key: "role",
      label: "Role",
      sortable: true,
      render: (row) => {
        const role = row.role || "user";
        const adminRole = row.email ? adminEmailMap.get(row.email.trim().toLowerCase()) : undefined;
        return (
          <div className="flex flex-wrap items-center gap-1.5">
            <RoleBadgePill role={role} />
            {adminRole && (
              <RoleBadgePill role={adminRole} />
            )}
          </div>
        );
      },
    },
    {
      key: "country",
      label: "Location",
      sortable: true,
      hideOnMobile: true,
      render: (row) => {
        const loc = [row.city, row.country].filter(Boolean).join(", ");
        return loc ? <span className="text-xs text-muted-foreground">{loc}</span> : <span className="text-muted-foreground">—</span>;
      },
    },
    {
      key: "created_at",
      label: "Joined",
      sortable: true,
      render: (row) => (row.created_at ? <span className="text-muted-foreground">{formatRelativeTime(row.created_at)}</span> : "—"),
    },
  ];

  const actionColumn: Column<AdminUserRow> = {
    key: "actions",
    label: "",
    className: "text-right w-[320px]",
    render: (row) => {
      const isBanned = bannedMap.has(row.id);
      return (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 text-xs"
            onClick={() => navigate(`/users/${row.id}`)}
          >
            <ExternalLink className="mr-1 h-3.5 w-3.5" /> Manage
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            title="Copy User ID"
            onClick={() => {
              void navigator.clipboard?.writeText(row.id);
              showSuccess("Copied User ID");
            }}
          >
            <Copy className="h-3.5 w-3.5" />
          </Button>
          {canEdit && (
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              title="Send announcement"
              aria-label={`Send announcement to ${row.user_name || row.email || row.id}`}
              onClick={() =>
                setAnnounceTarget({
                  id: row.id,
                  label: row.user_name || row.username || row.email || row.id,
                  email: row.email,
                })
              }
            >
              <Send className="h-3.5 w-3.5" />
            </Button>
          )}
          {canEdit && (
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              title="Change Role"
              onClick={() => {
                setRoleTarget(row);
                setRoleDraft(row.role || "user");
              }}
            >
              <UserCog className="h-3.5 w-3.5" />
            </Button>
          )}
          {canBan && (
            <>
              {isBanned ? (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs text-emerald-500 hover:text-emerald-400"
                    onClick={async () => {
                      try {
                        await unbanUser.mutateAsync(row.id);
                        showSuccess(`Unbanned ${row.user_name || row.email || row.id}`);
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : "Unban failed");
                      }
                    }}
                >
                  <Undo2 className="mr-1 h-3.5 w-3.5" /> Unban
                </Button>
              ) : (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => {
                    trigger({
                      type: "ban_user",
                      meta: { email: row.email || row.username || "User Account" },
                      onConfirm: async (payload) => {
                        try {
                          const reason = payload?.input || "No reason specified";
                          const isPermanent = payload?.duration === "permanent";
                          if (isPermanent) {
                            await hardBanUser.mutateAsync({ user_id: row.id, reason });
                          } else {
                            await banUser.mutateAsync({
                              user_id: row.id,
                              reason,
                              ban_type: "soft",
                              expires_at:
                                payload?.duration === "7_days"
                                  ? new Date(Date.now() + 7 * 86400000).toISOString()
                                  : new Date(Date.now() + 30 * 86400000).toISOString(),
                            });
                          }
                          showSuccess(`Banned user ${row.user_name || row.email || row.username}`);
                        } catch (err) {
                          toast.error(err instanceof Error ? err.message : "Ban failed");
                        }
                      },
                    });
                  }}
                >
                  <Ban className="mr-1 h-3.5 w-3.5" /> Ban
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                className="h-7 text-xs text-destructive"
                onClick={() => {
                  trigger({
                    type: "delete_user",
                    meta: { email: row.email || row.username || "User Account" },
                    onConfirm: async () => {
                        try {
                          await deleteUser.mutateAsync(row.id);
                          showSuccess(`Deleted user data for ${row.user_name || row.email || row.username}`);
                        } catch (err) {
                          toast.error(err instanceof Error ? err.message : "Delete failed");
                        }
                    },
                  });
                }}
              >
                <Trash2 className="mr-1 h-3.5 w-3.5" /> Delete
              </Button>
            </>
          )}
        </div>
      );
    },
  };

  if (isLoading) {
    return (
      <div className="p-6">
        <PageHeader title="Users" description="Manage all platform users — updates in real time" />
        <LoadingState count={6} />
      </div>
    );
  }

  const recentUsers = (users ?? []).slice(0, 4);

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Users</h1>
          <p className="mt-1 text-sm text-muted-foreground">Manage platform accounts, roles, bans, and user profiles</p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={handleExportCsv}
          disabled={filteredUsers.length === 0}
          className="h-9 rounded-full bg-foreground px-4 text-xs font-medium text-background hover:bg-foreground/90 hover:text-background"
        >
          <Download className="mr-1.5 h-3.5 w-3.5" /> Export CSV
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          { label: "Total Users", value: stats.total, sub: `${stats.recent} joined in 7 days`, icon: UsersIcon, tone: "bg-indigo-500/12 text-indigo-600" },
          { label: "Active Accounts", value: stats.active, sub: "In good standing", icon: UserCheck, tone: "bg-emerald-500/12 text-emerald-600" },
          { label: "Banned Accounts", value: stats.banned, sub: "Restricted access", icon: Ban, tone: "bg-rose-500/12 text-rose-600" },
          { label: "Special Roles", value: stats.elevated, sub: "Elevated permissions", icon: ShieldCheck, tone: "bg-amber-500/12 text-amber-600" },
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
        <div className="rounded-2xl border border-border/80 bg-card p-5 shadow-xs xl:col-span-8">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-foreground">Recent Signups</h2>
              <p className="text-xs text-muted-foreground">Latest accounts registered on the platform</p>
            </div>
            <Badge variant="outline" className="rounded-full text-[11px] font-normal tabular-nums">{stats.recent} this week</Badge>
          </div>
          {recentUsers.length > 0 ? (
            <div className="space-y-2.5">
              {recentUsers.map((u) => {
                const isBanned = bannedMap.has(u.id);
                const label = u.user_name || u.username || u.email || "Unknown user";
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => navigate(`/users/${u.id}`)}
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-border/60 bg-background/60 px-3.5 py-2.5 text-left transition-colors hover:bg-muted/50"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-foreground">
                        {label.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-foreground">{label}</p>
                        <p className="truncate text-[11px] text-muted-foreground">{u.email || "No email"}</p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge variant={isBanned ? "destructive" : "secondary"} className="text-[10px] capitalize">
                        {isBanned ? "Banned" : u.role || "user"}
                      </Badge>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="py-6 text-center text-xs text-muted-foreground">No users registered yet.</p>
          )}
        </div>

        <div className="rounded-2xl border border-border/80 bg-card p-5 shadow-xs space-y-3 xl:col-span-4">
          <h2 className="text-sm font-semibold text-foreground">Directory Highlights</h2>
          <div className="rounded-2xl bg-indigo-50/75 dark:bg-indigo-950/25 p-3.5">
            <p className="text-xs font-semibold text-foreground">New Signups (7d)</p>
            <p className="mt-1 text-xs text-muted-foreground">
              <span className="font-semibold tabular-nums text-foreground">{stats.recent}</span> accounts created in the last 7 days.
            </p>
          </div>
          <div className="rounded-2xl bg-emerald-50/75 dark:bg-emerald-950/25 p-3.5">
            <p className="text-xs font-semibold text-foreground">Elevated Access</p>
            <p className="mt-1 text-xs text-muted-foreground">
              <span className="font-semibold tabular-nums text-foreground">{stats.elevated}</span> users hold non-standard platform roles.
            </p>
          </div>
          <div className="rounded-2xl bg-rose-50/75 dark:bg-rose-950/25 p-3.5">
            <p className="text-xs font-semibold text-foreground">Moderation Status</p>
            <p className="mt-1 text-xs text-muted-foreground">
              <span className="font-semibold tabular-nums text-foreground">{stats.banned}</span> banned {stats.banned === 1 ? "account" : "accounts"} currently enforced.
            </p>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-border/80 bg-card p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-foreground">User Directory</h2>
          <div className="flex flex-wrap items-center gap-1.5">
            {([
              { id: "all", label: "All" },
              { id: "active", label: "Active" },
              { id: "banned", label: "Banned" },
              { id: "with_email", label: "With Email" },
              { id: "no_email", label: "No Email" },
              { id: "special_role", label: "Special Roles" },
            ] as const).map((item) => (
              <Button
                key={item.id}
                size="sm"
                variant={filter === item.id ? "default" : "outline"}
                className="h-7 rounded-full text-xs"
                onClick={() => setFilter(item.id)}
              >
                {item.label}
              </Button>
            ))}
          </div>
        </div>

        {filteredUsers.length > 0 ? (
          <DataTable
            columns={[...columns, actionColumn]}
            data={filteredUsers}
            searchPlaceholder="Search users by name, email, username..."
            onRowClick={(row) => navigate(`/users/${row.id}`)}
          />
        ) : (
          <EmptyState title="No matching users" description="Try another filter or wait for users to sign up." />
        )}
      </div>

      {roleTarget && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm" onClick={() => setRoleTarget(null)}>
          <Card className="w-full max-w-sm mx-4" onClick={(e) => e.stopPropagation()}>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">Change User Role</CardTitle>
              <Button variant="ghost" size="icon" onClick={() => setRoleTarget(null)}><X className="h-4 w-4" /></Button>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-xs text-muted-foreground">
                Set platform role for <strong>{roleTarget.user_name || roleTarget.username || roleTarget.email || roleTarget.id}</strong>
              </p>
              <select
                value={roleDraft}
                onChange={(e) => setRoleDraft(e.target.value)}
                className="w-full rounded-lg border bg-background px-3 py-2 text-sm capitalize"
              >
                {USER_ROLES.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setRoleTarget(null)}>Cancel</Button>
                <Button onClick={() => void handleSaveRole()} disabled={updateUserProfile.isPending}>
                  {updateUserProfile.isPending ? "Saving..." : "Save Role"}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>,
        document.body
      )}
      {announceTarget && (
        <ComposerModal
          initialTarget={announceTarget}
          onClose={() => setAnnounceTarget(null)}
        />
      )}
    </div>
  );
}
