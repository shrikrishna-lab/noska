import { useState } from "react";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { PageHeader } from "@/components/ui/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useBannedUsers, useUnbanUser, useRealtimeInvalidate } from "@/lib/queries";
import { formatRelativeTime } from "@/lib/utils";
import { LoadingState } from "@/components/ui/LoadingState";
import { EmptyState } from "@/components/ui/EmptyState";
import type { BannedUser } from "@/lib/types";
import { ShieldOff, Loader2 } from "lucide-react";
import toast from "react-hot-toast";

const banTypeColors: Record<string, "destructive" | "warning"> = { hard: "destructive", soft: "warning" };

const columns: Column<BannedUser>[] = [
  { key: "email", label: "User", sortable: true, render: (row) => (
    <div>
      <p className="font-medium">{row.user_name || "Unknown"}</p>
      <p className="text-xs text-muted-foreground">{row.email}</p>
    </div>
  )},
  { key: "ban_type", label: "Type", sortable: true, render: (row) => <Badge variant={banTypeColors[row.ban_type] ?? "default"}>{row.ban_type}</Badge> },
  { key: "reason", label: "Reason", sortable: true, render: (row) => <span className="max-w-[200px] truncate">{row.reason}</span> },
  { key: "expires_at", label: "Expires", sortable: true, render: (row) => row.expires_at ? <span className="text-muted-foreground">{formatRelativeTime(row.expires_at)}</span> : <span className="text-muted-foreground">Permanent</span> },
  { key: "created_at", label: "Banned At", sortable: true, render: (row) => <span className="text-muted-foreground">{formatRelativeTime(row.created_at)}</span> },
  { key: "lifted_at", label: "Status", sortable: true, render: (row) => row.lifted_at ? <Badge variant="success">Lifted</Badge> : <Badge variant="destructive">Active</Badge> },
];

export function BannedUsers() {
  const { data: banned, isLoading } = useBannedUsers();
  const unbanUser = useUnbanUser();
  const [unbanning, setUnbanning] = useState<string | null>(null);
  useRealtimeInvalidate(["admin", "banned-users"], "user_profiles");

  const handleUnban = async (userId: string) => {
    setUnbanning(userId);
    try {
      await unbanUser.mutateAsync(userId);
      toast.success("User unbanned successfully");
    } catch {
      toast.error("Failed to unban user");
    }
    setUnbanning(null);
  };

  const actionColumn: Column<BannedUser> = {
    key: "actions", label: "", className: "text-right w-[100px]",
    render: (row) => !row.lifted_at ? (
      <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => handleUnban(row.user_id)} disabled={unbanning === row.user_id}>
        {unbanning === row.user_id ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <ShieldOff className="mr-1 h-3 w-3" />}
        Unban
      </Button>
    ) : null,
  };

  if (isLoading) return <div className="p-6"><PageHeader title="Banned Users" description="Manage banned platform users" /><LoadingState count={5} /></div>;

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Banned Users</h1>
          <p className="mt-1 text-sm text-muted-foreground">Soft bans restrict access; hard bans also remove user data</p>
        </div>
        <span className="inline-flex h-9 items-center rounded-full border border-rose-200 bg-rose-500/10 px-4 text-xs font-medium tabular-nums text-rose-700">
          {banned?.length ?? 0} restricted
        </span>
      </div>
      <div className="rounded-3xl border border-border/80 bg-card p-5 shadow-xs">
        {banned && banned.length > 0 ? (
          <DataTable columns={[...columns, actionColumn]} data={banned} searchPlaceholder="Search banned users..." />
        ) : (
          <EmptyState title="No banned users" description="Banned users will appear here when users are banned from the platform." />
        )}
      </div>
    </div>
  );
}
