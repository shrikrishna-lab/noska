import { useState } from "react";
import { Portal } from "@/components/ui/Portal";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { PageHeader } from "@/components/ui/PageHeader";
import { Badge } from "@/components/ui/badge";
import { RoleBadgePill } from "@/components/ui/RoleBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { supabase, SUPABASE_ENABLED, getAdminToken } from "@/lib/supabase";
import { useAdminUsers, useInviteAdmin, useDeleteAdmin, useUpdateAdminRole, type DbAdminUser, useRealtimeInvalidate } from "@/lib/queries";
import { useAuth } from "@/lib/auth";
import { initialsFromName } from "@/lib/utils";
import { LoadingState } from "@/components/ui/LoadingState";
import { EmptyState } from "@/components/ui/EmptyState";
import { Plus, Shield, Trash2, X, Loader2, Search, ShieldCheck, UserCheck, Users } from "lucide-react";
import toast from "react-hot-toast";
import { useConfirmDialog } from "@/components/ui/ConfirmationDialog";
import { ROLE_CAPABILITIES, ROLE_DESCRIPTIONS, ROLE_LABELS } from "@/lib/rbac";
import { Card, CardContent } from "@/components/ui/card";

const roleColors: Record<string, "default" | "destructive" | "secondary" | "success" | "warning"> = {
  super_admin: "destructive", admin: "default", developer: "secondary", support: "success", marketing: "warning",
};
const roleLabels: Record<string, string> = ROLE_LABELS;

function InviteModal({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("admin");
  const inviteAdmin = useInviteAdmin();
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!name.trim() || !email.trim() || !password.trim()) return;
    setSubmitting(true);
    try {
      await inviteAdmin.mutateAsync({ name, email, role });
      if (SUPABASE_ENABLED && supabase) {
        const sessionToken = getAdminToken();
        const { error: pwdError } = await supabase.rpc("set_admin_password", { p_email: email, p_password: password, p_session_token: sessionToken });
        if (pwdError) throw new Error("Failed to set password: " + pwdError.message);
      }
      toast.success(`Invited ${name} as ${role}`);
      onClose();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Failed to invite admin"); }
    setSubmitting(false);
  };

  return (
    <Portal>
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
      <div className="w-full max-w-md rounded-xl border bg-background p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Invite Admin</h2>
          <Button variant="ghost" size="icon" onClick={onClose}><X className="h-4 w-4" /></Button>
        </div>
        <div className="space-y-4">
          <div className="space-y-2"><Label>Name</Label><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Admin name" /></div>
          <div className="space-y-2"><Label>Email</Label><Input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="admin@example.com" /></div>
          <div className="space-y-2"><Label>Password</Label><Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Set login password" /></div>
          <div className="space-y-2">
            <Label>Role</Label>
            <Select value={role} onValueChange={setRole}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="super_admin">Super Admin</SelectItem>
                <SelectItem value="admin">Admin</SelectItem>
                <SelectItem value="developer">Developer</SelectItem>
                <SelectItem value="support">Support</SelectItem>
                <SelectItem value="marketing">Marketing</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button className="w-full" onClick={handleSubmit} disabled={!name.trim() || !email.trim() || !password.trim() || submitting}>
            {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Invite Admin
          </Button>
        </div>
      </div>
    </div>
    </Portal>
  );
}

export function AdminAccounts() {
  const { confirm } = useConfirmDialog();
  const { data: admins, isLoading } = useAdminUsers();
  const { user: currentUser } = useAuth();
  const deleteAdmin = useDeleteAdmin();
  const updateRole = useUpdateAdminRole();
  const [showInvite, setShowInvite] = useState(false);
  const [editingRole, setEditingRole] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  useRealtimeInvalidate(["admin", "admin-accounts"], "admin_users");

  const filtered = (admins ?? []).filter((a) => {
    const q = search.toLowerCase();
    return !q || a.name.toLowerCase().includes(q) || a.email.toLowerCase().includes(q);
  });

  const stats = {
    total: admins?.length ?? 0,
    superAdmins: admins?.filter((a) => a.role === "super_admin").length ?? 0,
    active: admins?.filter((a) => a.last_login).length ?? 0,
    byRole: {} as Record<string, number>,
  };
  admins?.forEach((a) => { stats.byRole[a.role] = (stats.byRole[a.role] ?? 0) + 1; });

  const columns: Column<DbAdminUser>[] = [
    {
      key: "name", label: "Admin", sortable: true,
      render: (row) => (
        <div className="flex items-center gap-3">
          <Avatar className="h-8 w-8">
            <AvatarFallback className="text-[10px]">{initialsFromName(row.name)}</AvatarFallback>
          </Avatar>
          <div>
            <p className="font-medium">{row.name}</p>
            <p className="text-xs text-muted-foreground">{row.email}</p>
          </div>
        </div>
      ),
    },
    {
      key: "role", label: "Role", sortable: true,
      render: (row) => editingRole === row.id ? (
        <div className="flex items-center gap-1">
          <Select defaultValue={row.role} onValueChange={async (val) => {
            try {
              await updateRole.mutateAsync({ id: row.id, role: val });
              toast.success(`Role updated to ${val}`);
            } catch { toast.error("Failed to update role"); }
            setEditingRole(null);
          }}>
            <SelectTrigger className="h-7 w-32"><SelectValue /></SelectTrigger>
            <SelectContent>
              {Object.entries(roleLabels).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => setEditingRole(null)}><X className="h-3 w-3" /></Button>
        </div>
      ) : (
        <div className="flex items-center gap-1.5">
          <RoleBadgePill role={row.role} labelOverride={roleLabels[row.role] ?? row.role} />
          <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => setEditingRole(row.id)}><Shield className="h-3 w-3" /></Button>
        </div>
      ),
    },
    { key: "last_login", label: "Last Login", sortable: true, render: (row) => row.last_login ? <span className="text-muted-foreground text-xs">{new Date(row.last_login).toLocaleDateString()}</span> : <span className="text-muted-foreground text-xs">Never</span>, hideOnMobile: true },
    {
      key: "actions", label: "", className: "text-right",
      render: (row) => (
        <div className="flex justify-end gap-1">
          <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={async () => {
            if (currentUser?.id === row.id) { toast.error("You cannot delete your own account"); return; }
            if (!await confirm({ title: "Delete Admin", description: `Are you sure you want to delete "${row.name}"? This action cannot be undone.`, variant: "delete", confirmText: "Delete" })) return;
            try { await deleteAdmin.mutateAsync(row.id); toast.success("Admin deleted"); }
            catch (err) { toast.error(err instanceof Error ? err.message : "Failed to delete admin"); }
          }}><Trash2 className="h-3.5 w-3.5" /></Button>
        </div>
      ),
    },
  ];

  if (isLoading) return <div className="p-6"><PageHeader title="Administrator Accounts" description="Manage platform administrators" /><LoadingState count={3} /></div>;

return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Administrator Accounts</h1>
          <p className="mt-1 text-sm text-muted-foreground">Manage platform administrators and role-based access presets</p>
        </div>
        <Button size="sm" onClick={() => setShowInvite(true)} className="h-9 rounded-full bg-foreground px-4 text-xs font-medium text-background hover:bg-foreground/90">
          <Plus className="mr-1.5 h-3.5 w-3.5" /> Invite Admin
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[
          { label: "Total admins", value: stats.total, sub: "Provisioned accounts", icon: Users, tone: "bg-indigo-500/12 text-indigo-600" },
          { label: "Super admins", value: stats.superAdmins, sub: "Full root access", icon: ShieldCheck, tone: "bg-rose-500/12 text-rose-600" },
          { label: "Ever logged in", value: stats.active, sub: "Verified sign-ins", icon: UserCheck, tone: "bg-emerald-500/12 text-emerald-600" },
          { label: "Support team", value: stats.byRole.support ?? 0, sub: "Support operators", icon: Shield, tone: "bg-amber-500/12 text-amber-600" },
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
          <div className="rounded-2xl border border-border/80 bg-card p-4 sm:p-5 shadow-xs space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="text-sm font-semibold text-foreground">Administrator Directory</h2>
              <div className="relative w-full sm:w-64">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                <Input placeholder="Search admins by name or email..." value={search} onChange={(e) => setSearch(e.target.value)} className="h-8 pl-8 text-xs" />
              </div>
            </div>
            {filtered.length > 0 ? (
              <DataTable columns={columns} data={filtered} searchable={false} />
            ) : (
              <EmptyState title={search ? "No matching admins" : "No administrators"} description={search ? "Try a different search term." : "Administrator accounts will appear here once created."} />
            )}
          </div>
        </div>

        <div className="space-y-4 xl:col-span-4">
          <div className="rounded-2xl border border-border/80 bg-card p-5 shadow-xs space-y-3">
            <div>
              <h2 className="text-sm font-semibold text-foreground">Role Access Matrix</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">Enforced by Supabase RPCs on every mutation</p>
            </div>
            <div className="space-y-2.5">
              {Object.entries(ROLE_CAPABILITIES).map(([role, capabilities], idx) => {
                const bg = idx % 3 === 0 ? "bg-indigo-50/75 dark:bg-indigo-950/25" : idx % 3 === 1 ? "bg-emerald-50/75 dark:bg-emerald-950/25" : "bg-rose-50/75 dark:bg-rose-950/25";
                return (
                  <div key={role} className={`rounded-2xl p-3.5 ${bg}`}>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <Badge variant={roleColors[role] ?? "secondary"}>{roleLabels[role] ?? role}</Badge>
                      <span className="text-[11px] font-medium tabular-nums text-muted-foreground">{capabilities.length} areas</span>
                    </div>
                    <p className="mb-2 text-xs text-muted-foreground">{ROLE_DESCRIPTIONS[role as keyof typeof ROLE_DESCRIPTIONS]}</p>
                    <div className="flex flex-wrap gap-1">
                      {capabilities.map((capability) => (
                        <span key={capability} className="rounded-md bg-background/80 px-1.5 py-0.5 text-[10px] text-muted-foreground">
                          {capability.replaceAll("_", " ")}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {showInvite && <InviteModal onClose={() => setShowInvite(false)} />}
    </div>
  );
}
