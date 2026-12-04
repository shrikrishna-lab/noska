import { useState, useMemo } from "react";
import { Portal } from "@/components/ui/Portal";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { PageHeader } from "@/components/ui/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  useDeletedAccounts, useRestoreAccount, usePermanentDeleteAccount,
  useTrashedPages, useRestoreTrashedPage, usePermanentDeletePage, usePurgeExpiredTrashedPages,
  useDeletedWorkspaces, useRestoreWorkspace, usePermanentDeleteWorkspace,
  useArchivedChats, useRestoreArchivedChat, usePermanentDeleteChat,
  useArchivedAssets, useRestoreArchivedAsset, usePermanentDeleteArchivedAsset,
  useAdminTrashItems, useRestoreAdminTrashItem, usePermanentDeleteAdminTrashItem,
  useRealtimeInvalidate,
  type TrashedPageRow, type DeletedWorkspaceRow, type ArchivedChatRow, type ArchivedAssetRow,
} from "@/lib/queries";
import { formatRelativeTime } from "@/lib/utils";
import { LoadingState } from "@/components/ui/LoadingState";
import { EmptyState } from "@/components/ui/EmptyState";
import { useConfirmDialog } from "@/components/ui/ConfirmationDialog";
import type { DeletedAccount, AdminTrashItem } from "@/lib/types";
import {
  RotateCcw, Trash2, Loader2, Eye, X, Search, Trash2 as TrashIcon,
  Users, FileText, Building2, MessageSquare, LayoutGrid, Layers,
  ShieldCheck, User as UserIcon, RefreshCw, Copy, Check,
} from "lucide-react";
import toast from "react-hot-toast";

type TrashCategory =
  | "all"
  | "accounts"
  | "pages"
  | "workspaces"
  | "ai_chats"
  | "assets"
  | "records";

interface UnifiedTrashRow {
  uid: string;
  id: string;
  category: Exclude<TrashCategory, "all">;
  subCategory: string;
  subCategoryLabel: string;
  title: string;
  subtitle: string;
  deletedBy: string;
  deletedAt: string | null;
  restoredAt: string | null;
  raw: DeletedAccount | TrashedPageRow | DeletedWorkspaceRow | ArchivedChatRow | ArchivedAssetRow | AdminTrashItem;
}

const ROLE_BADGE_STYLES: Record<string, string> = {
  super_admin: "bg-red-500/10 text-red-500 border-red-500/30",
  admin: "bg-violet-500/10 text-violet-500 border-violet-500/30",
  developer: "bg-blue-500/10 text-blue-500 border-blue-500/30",
  support: "bg-emerald-500/10 text-emerald-500 border-emerald-500/30",
  marketing: "bg-amber-500/10 text-amber-500 border-amber-500/30",
  vip: "bg-yellow-500/10 text-yellow-500 border-yellow-500/30",
  moderator: "bg-cyan-500/10 text-cyan-500 border-cyan-500/30",
  user: "bg-slate-500/10 text-slate-500 border-slate-500/25",
};

function initialsFor(name: string | null | undefined): string {
  const s = (name || "?").trim();
  const parts = s.split(/\s+/);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return s.slice(0, 2).toUpperCase();
}

function formatCategoryLabel(raw: string): string {
  return raw
    .replace(/^noska_/, "")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

const CATEGORY_BADGE_CLASS: Record<string, string> = {
  accounts: "bg-blue-500/10 text-blue-500 border-blue-500/20",
  pages: "bg-amber-500/10 text-amber-500 border-amber-500/20",
  workspaces: "bg-purple-500/10 text-purple-500 border-purple-500/20",
  ai_chats: "bg-emerald-500/10 text-emerald-500 border-emerald-500/20",
  assets: "bg-cyan-500/10 text-cyan-500 border-cyan-500/20",
  records: "bg-rose-500/10 text-rose-500 border-rose-500/20",
};

export function Trash() {
  const { data: accounts, isLoading: accountsLoading, error: accountsError, refetch: refetchAccounts, isFetching: accountsFetching } = useDeletedAccounts();
  const restoreAccount = useRestoreAccount();
  const permanentDeleteAccount = usePermanentDeleteAccount();

  const { data: trashedPages, isLoading: pagesLoading, refetch: refetchPages } = useTrashedPages();
  const restorePage = useRestoreTrashedPage();
  const permanentDeletePage = usePermanentDeletePage();
  const purgeExpiredPages = usePurgeExpiredTrashedPages();

  const expiredPageIds = useMemo(() => {
    const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
    return (trashedPages ?? [])
      .filter((p) => {
        const ts = p.deleted_at || p.updated_at || p.created_at;
        return ts ? new Date(ts).getTime() < cutoff : false;
      })
      .map((p) => p.id);
  }, [trashedPages]);

  const { data: deletedWorkspaces, isLoading: workspacesLoading, refetch: refetchWorkspaces } = useDeletedWorkspaces();
  const restoreWorkspace = useRestoreWorkspace();
  const permanentDeleteWorkspace = usePermanentDeleteWorkspace();

  const { data: archivedChats, isLoading: chatsLoading, refetch: refetchChats } = useArchivedChats();
  const restoreChat = useRestoreArchivedChat();
  const permanentDeleteChat = usePermanentDeleteChat();

  const { data: archivedAssets, isLoading: assetsLoading, refetch: refetchAssets } = useArchivedAssets();
  const restoreAsset = useRestoreArchivedAsset();
  const permanentDeleteAsset = usePermanentDeleteArchivedAsset();

  const { data: adminTrashItems, isLoading: recordsLoading, refetch: refetchRecords } = useAdminTrashItems();
  const restoreTrashItem = useRestoreAdminTrashItem();
  const permanentDeleteTrashItem = usePermanentDeleteAdminTrashItem();

  const { confirm } = useConfirmDialog();
  const [restoring, setRestoring] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [selectedAccount, setSelectedAccount] = useState<DeletedAccount | null>(null);
  const [selectedRecord, setSelectedRecord] = useState<UnifiedTrashRow | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [filterStatus, setFilterStatus] = useState<"all" | "deleted" | "restored">("all");
  const [accountTypeFilter, setAccountTypeFilter] = useState<"all" | "user" | "admin">("all");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [tab, setTab] = useState<TrashCategory>("all");
  const [recordSubCategory, setRecordSubCategory] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");

  const handleRefreshAll = () => {
    void Promise.all([
      refetchAccounts(),
      refetchPages(),
      refetchWorkspaces(),
      refetchChats(),
      refetchAssets(),
      refetchRecords(),
    ]);
    toast.success("Trash refreshed");
  };

  const handleCopyId = (id: string) => {
    void navigator.clipboard?.writeText(id);
    setCopiedId(id);
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
  };

  useRealtimeInvalidate(["admin", "deleted-accounts"], "deleted_accounts");
  useRealtimeInvalidate(["admin", "trashed-pages"], "pages");
  useRealtimeInvalidate(["admin", "deleted-workspaces"], "workspaces");
  useRealtimeInvalidate(["admin", "archived-chats"], "ai_chats");
  useRealtimeInvalidate(["admin", "admin-trash"], "admin_trash");

  const unifiedRows = useMemo<UnifiedTrashRow[]>(() => {
    const list: UnifiedTrashRow[] = [];

    for (const a of accounts ?? []) {
      list.push({
        uid: `accounts:${a.id}`,
        id: a.id,
        category: "accounts",
        subCategory: a.account_type,
        subCategoryLabel: a.account_type === "admin" ? "Admin Account" : "User Account",
        title: a.name || a.email || "Unknown User",
        subtitle: a.email || a.original_id,
        deletedBy: a.deleted_by_name || "Admin",
        deletedAt: a.deleted_at,
        restoredAt: a.restored_at,
        raw: a,
      });
    }

    for (const p of trashedPages ?? []) {
      list.push({
        uid: `pages:${p.id}`,
        id: p.id,
        category: "pages",
        subCategory: "page",
        subCategoryLabel: "Page",
        title: `${p.icon || "📄"} ${p.title || "Untitled"}`,
        subtitle: p.user_id ? `Owner: ${p.user_id}` : p.id.slice(0, 8),
        deletedBy: "User / Admin",
        deletedAt: p.deleted_at || p.updated_at || p.created_at,
        restoredAt: null,
        raw: p,
      });
    }

    for (const w of deletedWorkspaces ?? []) {
      list.push({
        uid: `workspaces:${w.id}`,
        id: w.id,
        category: "workspaces",
        subCategory: "workspace",
        subCategoryLabel: "Workspace",
        title: w.name || "Untitled Workspace",
        subtitle: w.owner_id ? `Owner: ${w.owner_id}` : w.id,
        deletedBy: "User / Admin",
        deletedAt: w.deleted_at,
        restoredAt: null,
        raw: w,
      });
    }

    for (const c of archivedChats ?? []) {
      list.push({
        uid: `ai_chats:${c.id}`,
        id: c.id,
        category: "ai_chats",
        subCategory: c.chat_type || "ai_chat",
        subCategoryLabel: "AI Chat",
        title: c.name || "Untitled Chat",
        subtitle: c.user_id ? `User: ${c.user_id}` : c.id,
        deletedBy: "User",
        deletedAt: c.updated_at || c.created_at,
        restoredAt: null,
        raw: c,
      });
    }

    for (const asset of archivedAssets ?? []) {
      list.push({
        uid: `assets:${asset.assetType}:${asset.id}`,
        id: asset.id,
        category: "assets",
        subCategory: asset.assetType,
        subCategoryLabel: asset.assetType === "noska_dashboards" ? "Dashboard" : "Template",
        title: asset.title || asset.name || "Untitled",
        subtitle: asset.user_id ? `Owner: ${asset.user_id}` : asset.id,
        deletedBy: "User / Admin",
        deletedAt: asset.updated_at || asset.created_at || null,
        restoredAt: null,
        raw: asset,
      });
    }

    for (const r of adminTrashItems ?? []) {
      list.push({
        uid: `records:${r.id}`,
        id: r.id,
        category: "records",
        subCategory: r.category,
        subCategoryLabel: formatCategoryLabel(r.category),
        title: r.title || r.record_id,
        subtitle: r.subtitle || formatCategoryLabel(r.category),
        deletedBy: r.deleted_by_name || "Admin",
        deletedAt: r.deleted_at,
        restoredAt: r.restored_at,
        raw: r,
      });
    }

    return list.sort((a, b) => {
      const ta = a.deletedAt ? new Date(a.deletedAt).getTime() : 0;
      const tb = b.deletedAt ? new Date(b.deletedAt).getTime() : 0;
      return tb - ta;
    });
  }, [accounts, trashedPages, deletedWorkspaces, archivedChats, archivedAssets, adminTrashItems]);

  const recordSubCategories = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of adminTrashItems ?? []) {
      map.set(item.category, (map.get(item.category) ?? 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [adminTrashItems]);

  const categoryCounts = useMemo(() => ({
    all: unifiedRows.length,
    accounts: accounts?.length ?? 0,
    pages: trashedPages?.length ?? 0,
    workspaces: deletedWorkspaces?.length ?? 0,
    ai_chats: archivedChats?.length ?? 0,
    assets: archivedAssets?.length ?? 0,
    records: adminTrashItems?.length ?? 0,
  }), [unifiedRows.length, accounts, trashedPages, deletedWorkspaces, archivedChats, archivedAssets, adminTrashItems]);

  const filteredUnified = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return unifiedRows.filter((row) => {
      if (tab !== "all" && row.category !== tab) return false;
      if (tab === "records" && recordSubCategory !== "all" && row.subCategory !== recordSubCategory) return false;
      if (filterStatus === "deleted" && row.restoredAt) return false;
      if (filterStatus === "restored" && !row.restoredAt) return false;
      if (q) {
        const hay = `${row.title} ${row.subtitle} ${row.subCategoryLabel} ${row.id}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [unifiedRows, tab, recordSubCategory, filterStatus, searchQuery]);

  const filteredAccounts = useMemo(() => {
    if (!accounts) return [];
    const q = searchQuery.trim().toLowerCase();
    return accounts.filter((a) => {
      if (accountTypeFilter !== "all" && a.account_type !== accountTypeFilter) return false;
      if (filterStatus === "deleted" && a.restored_at) return false;
      if (filterStatus === "restored" && !a.restored_at) return false;
      if (q) {
        if (!a.name?.toLowerCase().includes(q) && !a.email?.toLowerCase().includes(q) && !a.original_id?.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [accounts, accountTypeFilter, filterStatus, searchQuery]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleRestoreUnified = async (row: UnifiedTrashRow) => {
    if (!await confirm({
      title: `Restore ${row.subCategoryLabel}`,
      description: `Restore "${row.title}" back to active state?`,
      variant: "confirm",
      confirmText: "Restore",
    })) return;
    setRestoring(row.uid);
    try {
      if (row.category === "accounts") {
        await restoreAccount.mutateAsync(row.id);
      } else if (row.category === "pages") {
        await restorePage.mutateAsync(row.id);
      } else if (row.category === "workspaces") {
        await restoreWorkspace.mutateAsync(row.id);
      } else if (row.category === "ai_chats") {
        await restoreChat.mutateAsync(row.id);
      } else if (row.category === "assets") {
        const asset = row.raw as ArchivedAssetRow;
        await restoreAsset.mutateAsync({ id: asset.id, table: asset.assetType });
      } else if (row.category === "records") {
        await restoreTrashItem.mutateAsync(row.id);
      }
      toast.success(`${row.subCategoryLabel} restored`);
    } catch {
      toast.error(`Failed to restore ${row.subCategoryLabel}`);
    }
    setRestoring(null);
  };

  const handlePermanentDeleteUnified = async (row: UnifiedTrashRow) => {
    if (!await confirm({
      title: `Permanently Delete ${row.subCategoryLabel}`,
      description: `Permanently delete "${row.title}"? This action cannot be undone.`,
      variant: "delete",
      confirmText: "Delete Forever",
    })) return;
    setDeleting(row.uid);
    try {
      if (row.category === "accounts") {
        await permanentDeleteAccount.mutateAsync(row.id);
      } else if (row.category === "pages") {
        await permanentDeletePage.mutateAsync(row.id);
      } else if (row.category === "workspaces") {
        await permanentDeleteWorkspace.mutateAsync(row.id);
      } else if (row.category === "ai_chats") {
        await permanentDeleteChat.mutateAsync(row.id);
      } else if (row.category === "assets") {
        const asset = row.raw as ArchivedAssetRow;
        await permanentDeleteAsset.mutateAsync({ id: asset.id, table: asset.assetType });
      } else if (row.category === "records") {
        await permanentDeleteTrashItem.mutateAsync(row.id);
      }
      toast.success(`${row.subCategoryLabel} permanently deleted`);
      if (selectedRecord?.uid === row.uid) setSelectedRecord(null);
      if (selectedAccount?.id === row.id) setSelectedAccount(null);
    } catch {
      toast.error(`Failed to permanently delete ${row.subCategoryLabel}`);
    }
    setDeleting(null);
  };

  const handleRestoreBulk = async () => {
    if (!selectedIds.size) return;
    if (!await confirm({
      title: "Restore Accounts",
      description: `Restore ${selectedIds.size} selected account${selectedIds.size === 1 ? "" : "s"}?`,
      variant: "confirm",
      confirmText: "Restore All",
    })) return;
    setRestoring("bulk");
    let success = 0;
    for (const id of selectedIds) {
      try {
        await restoreAccount.mutateAsync(id);
        success++;
      } catch { /* skip */ }
    }
    toast.success(`Restored ${success}/${selectedIds.size} account${selectedIds.size === 1 ? "" : "s"}`);
    setRestoring(null);
    setSelectedIds(new Set());
  };

  const handlePermanentDeleteBulk = async () => {
    if (!selectedIds.size) return;
    if (!await confirm({
      title: "Permanently Delete Accounts",
      description: `Permanently delete ${selectedIds.size} selected account${selectedIds.size === 1 ? "" : "s"}? This cannot be undone.`,
      variant: "delete",
      confirmText: "Delete Forever",
    })) return;
    setDeleting("bulk");
    let success = 0;
    for (const id of selectedIds) {
      try {
        await permanentDeleteAccount.mutateAsync(id);
        success++;
      } catch { /* skip */ }
    }
    toast.success(`Permanently deleted ${success}/${selectedIds.size} account${selectedIds.size === 1 ? "" : "s"}`);
    setDeleting(null);
    setSelectedIds(new Set());
  };

  const unifiedColumns: Column<UnifiedTrashRow>[] = [
    {
      key: "title",
      label: "Item",
      sortable: true,
      render: (row) => (
        <div>
          <p className="font-medium">{row.title}</p>
          <p className="text-xs text-muted-foreground font-mono truncate max-w-xs">{row.subtitle}</p>
        </div>
      ),
    },
    {
      key: "subCategoryLabel",
      label: "Category",
      sortable: true,
      render: (row) => (
        <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${CATEGORY_BADGE_CLASS[row.category] ?? ""}`}>
          {row.subCategoryLabel}
        </span>
      ),
    },
    {
      key: "deletedBy",
      label: "Deleted By",
      sortable: true,
      render: (row) => <span className="text-muted-foreground">{row.deletedBy}</span>,
    },
    {
      key: "deletedAt",
      label: "Deleted At",
      sortable: true,
      render: (row) => <span className="text-muted-foreground">{row.deletedAt ? formatRelativeTime(row.deletedAt) : "—"}</span>,
    },
    {
      key: "restoredAt",
      label: "Status",
      sortable: true,
      render: (row) => {
        if (row.restoredAt) {
          return <Badge variant="success">Restored {formatRelativeTime(row.restoredAt)}</Badge>;
        }
        if (row.category === "pages" && row.deletedAt) {
          const msLeft = new Date(row.deletedAt).getTime() + 30 * 24 * 60 * 60 * 1000 - Date.now();
          const daysLeft = Math.ceil(msLeft / (24 * 60 * 60 * 1000));
          return daysLeft <= 0
            ? <Badge variant="destructive">Expired (30d+)</Badge>
            : <Badge variant="outline">Auto-deletes in {daysLeft}d</Badge>;
        }
        return <Badge variant="destructive">In Trash</Badge>;
      },
    },
    {
      key: "uid",
      label: "",
      sortable: false,
      render: (row) => (
        <div className="flex items-center justify-end gap-1">
          <Button
            variant="ghost"
            size="icon"
            title="Inspect details"
            onClick={() => {
              if (row.category === "accounts") setSelectedAccount(row.raw as DeletedAccount);
              else setSelectedRecord(row);
            }}
          >
            <Eye className="h-4 w-4" />
          </Button>
          {!row.restoredAt && (
            <>
              <Button variant="ghost" size="icon" title="Restore" onClick={() => handleRestoreUnified(row)} disabled={restoring === row.uid}>
                {restoring === row.uid ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}
              </Button>
              <Button variant="ghost" size="icon" title="Delete forever" onClick={() => handlePermanentDeleteUnified(row)} disabled={deleting === row.uid}>
                {deleting === row.uid ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4 text-destructive" />}
              </Button>
            </>
          )}
        </div>
      ),
    },
  ];

  const accountColumns: Column<DeletedAccount>[] = [
    {
      key: "select",
      label: "",
      sortable: false,
      render: (row) => (
        <input
          type="checkbox"
          checked={selectedIds.has(row.id)}
          onChange={() => toggleSelect(row.id)}
          className="h-4 w-4 rounded border-gray-300"
        />
      ),
    },
    { key: "name", label: "Account", sortable: true, render: (row) => {
      const isAdmin = row.account_type === "admin";
      const displayName = row.name || (isAdmin ? "Admin Account" : "Workspace User");
      const sub = row.email || row.original_id;
      return (
        <div className="flex items-center gap-3">
          <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
            isAdmin
              ? "bg-amber-500/15 text-amber-600 ring-1 ring-amber-500/30"
              : "bg-blue-500/15 text-blue-600 ring-1 ring-blue-500/30"
          }`}>
            {initialsFor(displayName)}
          </div>
          <div className="min-w-0">
            <p className="font-medium truncate">{displayName}</p>
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span className={row.email ? "" : "font-mono"}>{sub}</span>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); handleCopyId(row.original_id); }}
                title="Copy ID"
                className="inline-flex items-center text-muted-foreground/70 hover:text-foreground"
              >
                {copiedId === row.original_id ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
              </button>
            </div>
          </div>
        </div>
      );
    }},
    { key: "account_type", label: "Account Type", sortable: true, render: (row) => {
      const isAdmin = row.account_type === "admin";
      return (
        <span className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium ${
          isAdmin
            ? "bg-amber-500/10 text-amber-600 border-amber-500/25"
            : "bg-blue-500/10 text-blue-600 border-blue-500/25"
        }`}>
          {isAdmin ? <ShieldCheck className="h-3 w-3" /> : <UserIcon className="h-3 w-3" />}
          {isAdmin ? "Admin" : "User"}
        </span>
      );
    }},
    { key: "role", label: "Role", sortable: true, render: (row) => {
      const displayRole = (row.role || row.account_type || "user").toLowerCase();
      const cls = ROLE_BADGE_STYLES[displayRole] ?? ROLE_BADGE_STYLES.user;
      return (
        <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium capitalize ${cls}`}>
          {displayRole.replace(/_/g, " ")}
        </span>
      );
    }},
    { key: "deleted_by_name", label: "Deleted By", sortable: true, render: (row) => <span className="text-muted-foreground">{row.deleted_by_name || "Unknown"}</span> },
    { key: "deleted_at", label: "Deleted At", sortable: true, render: (row) => <span className="text-muted-foreground">{row.deleted_at ? formatRelativeTime(row.deleted_at) : "—"}</span> },
    { key: "restored_at", label: "Status", sortable: true, render: (row) => row.restored_at ? <Badge variant="success">Restored {formatRelativeTime(row.restored_at)}</Badge> : <Badge variant="destructive">Deleted</Badge> },
    {
      key: "id", label: "", sortable: false,
      render: (row) => (
        <div className="flex items-center justify-end gap-1">
          <Button variant="ghost" size="icon" title="Inspect details" onClick={() => setSelectedAccount(row)}>
            <Eye className="h-4 w-4" />
          </Button>
          {!row.restored_at && (
            <>
              <Button variant="ghost" size="icon" title="Restore account" onClick={() => handleRestoreUnified({
                uid: `accounts:${row.id}`, id: row.id, category: "accounts", subCategory: row.account_type,
                subCategoryLabel: row.account_type === "admin" ? "Admin Account" : "User Account",
                title: row.name || row.email || "Account", subtitle: row.email || row.original_id,
                deletedBy: row.deleted_by_name || "Admin", deletedAt: row.deleted_at, restoredAt: row.restored_at, raw: row,
              })} disabled={restoring === `accounts:${row.id}`}>
                {restoring === `accounts:${row.id}` ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}
              </Button>
              <Button variant="ghost" size="icon" title="Delete forever" onClick={() => handlePermanentDeleteUnified({
                uid: `accounts:${row.id}`, id: row.id, category: "accounts", subCategory: row.account_type,
                subCategoryLabel: row.account_type === "admin" ? "Admin Account" : "User Account",
                title: row.name || row.email || "Account", subtitle: row.email || row.original_id,
                deletedBy: row.deleted_by_name || "Admin", deletedAt: row.deleted_at, restoredAt: row.restored_at, raw: row,
              })} disabled={deleting === `accounts:${row.id}`}>
                {deleting === `accounts:${row.id}` ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4 text-destructive" />}
              </Button>
            </>
          )}
        </div>
      ),
    },
  ];

  const isAnyLoading = accountsLoading || pagesLoading || workspacesLoading || chatsLoading || assetsLoading || recordsLoading;

  const categoryTabs: Array<{ id: TrashCategory; label: string; count: number; icon: typeof TrashIcon }> = [
    { id: "all", label: "All Trash", count: categoryCounts.all, icon: Layers },
    { id: "accounts", label: "Users & Admins", count: categoryCounts.accounts, icon: Users },
    { id: "pages", label: "Pages", count: categoryCounts.pages, icon: FileText },
    { id: "workspaces", label: "Workspaces", count: categoryCounts.workspaces, icon: Building2 },
    { id: "ai_chats", label: "AI Chats", count: categoryCounts.ai_chats, icon: MessageSquare },
    { id: "assets", label: "Dashboards & Templates", count: categoryCounts.assets, icon: LayoutGrid },
    { id: "records", label: "Other Records", count: categoryCounts.records, icon: TrashIcon },
  ];

  if (isAnyLoading && unifiedRows.length === 0) {
    return (
      <div className="p-6">
        <PageHeader title="Trash" description="Restore or permanently delete items across all categories" />
        <LoadingState count={5} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Trash Inventory</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {categoryCounts.all} item{categoryCounts.all === 1 ? "" : "s"} across {categoryTabs.filter((t) => t.id !== "all" && t.count > 0).length} active categories — restore or permanently erase
          </p>
        </div>
        <div className="flex items-center gap-2">
          {expiredPageIds.length > 0 && (
            <Button
              variant="destructive"
              size="sm"
              className="h-9 rounded-full px-4 text-xs"
              disabled={purgeExpiredPages.isPending}
              onClick={async () => {
                if (!await confirm({
                  title: "Purge Expired Trashed Pages",
                  description: `Permanently delete ${expiredPageIds.length} page${expiredPageIds.length === 1 ? "" : "s"} that have been in trash for 30+ days?`,
                  variant: "delete",
                  confirmText: "Purge Expired",
                })) return;
                try {
                  const count = await purgeExpiredPages.mutateAsync(expiredPageIds);
                  toast.success(`Purged ${count} expired page${count === 1 ? "" : "s"}`);
                } catch {
                  toast.error("Failed to purge expired pages");
                }
              }}
            >
              {purgeExpiredPages.isPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Trash2 className="mr-1.5 h-3.5 w-3.5" />}
              Purge Expired ({expiredPageIds.length})
            </Button>
          )}
          <Button variant="outline" size="sm" className="h-9 rounded-full px-4 text-xs" onClick={handleRefreshAll} disabled={accountsFetching}>
            <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${accountsFetching ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Category Tabs */}
      <div className="flex flex-wrap gap-2">
        {categoryTabs.map((c) => {
          const Icon = c.icon;
          const active = tab === c.id;
          return (
            <button
              key={c.id}
              onClick={() => { setTab(c.id); if (c.id !== "records") setRecordSubCategory("all"); }}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? "bg-foreground text-background border-foreground"
                  : "bg-card text-muted-foreground hover:text-foreground hover:bg-muted/50"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{c.label}</span>
              <span className={`ml-0.5 rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${active ? "bg-background/20 text-background" : "bg-muted text-foreground"}`}>
                {c.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Sub-category filter pills when viewing "Other Records" */}
      {tab === "records" && recordSubCategories.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-muted-foreground mr-1">Type:</span>
          <button
            onClick={() => setRecordSubCategory("all")}
            className={`rounded-full px-3 py-1 text-xs font-medium border ${recordSubCategory === "all" ? "bg-secondary text-secondary-foreground" : "text-muted-foreground hover:text-foreground"}`}
          >
            All ({categoryCounts.records})
          </button>
          {recordSubCategories.map(([cat, count]) => (
            <button
              key={cat}
              onClick={() => setRecordSubCategory(cat)}
              className={`rounded-full px-3 py-1 text-xs font-medium border ${recordSubCategory === cat ? "bg-secondary text-secondary-foreground" : "text-muted-foreground hover:text-foreground"}`}
            >
              {formatCategoryLabel(cat)} ({count})
            </button>
          ))}
        </div>
      )}

      {/* Search & Status Filter */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative flex-1 max-w-md min-w-48">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <input
            className="h-9 w-full rounded-full border border-input bg-card pl-9 pr-4 text-xs"
            placeholder="Search by title, name, email, category, or ID..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        <div className="flex gap-1 rounded-full border bg-card p-1">
          {(["all", "deleted", "restored"] as const).map((f) => (
            <button
              key={f}
              className={`px-3 py-1 text-xs font-medium rounded-full transition-colors ${filterStatus === f ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"}`}
              onClick={() => setFilterStatus(f)}
            >
              {f === "all" ? "All" : f === "deleted" ? "In Trash" : "Restored"}
            </button>
          ))}
        </div>
        {tab === "accounts" && (
          <div className="flex gap-1 border rounded-md p-0.5">
            {([
              { id: "all", label: `All (${accounts?.length ?? 0})` },
              { id: "user", label: `Users (${(accounts ?? []).filter((a) => a.account_type === "user").length})` },
              { id: "admin", label: `Admins (${(accounts ?? []).filter((a) => a.account_type === "admin").length})` },
            ] as const).map((t) => (
              <button
                key={t.id}
                className={`px-3 py-1.5 text-xs font-medium rounded-sm transition-colors ${accountTypeFilter === t.id ? "bg-secondary text-secondary-foreground" : "text-muted-foreground hover:text-foreground"}`}
                onClick={() => setAccountTypeFilter(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}
        {tab === "accounts" && selectedIds.size > 0 && (
          <div className="flex gap-2">
            <Button variant="default" size="sm" className="text-green-600" onClick={handleRestoreBulk} disabled={restoring === "bulk"}>
              {restoring === "bulk" ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="mr-1 h-3.5 w-3.5" />}
              Restore ({selectedIds.size})
            </Button>
            <Button variant="outline" size="sm" className="text-destructive" onClick={handlePermanentDeleteBulk} disabled={deleting === "bulk"}>
              {deleting === "bulk" ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <Trash2 className="mr-1 h-3.5 w-3.5 text-destructive" />}
              Delete ({selectedIds.size})
            </Button>
          </div>
        )}
      </div>

      {/* Table Content */}
      {accountsError && tab === "accounts" ? (
        <EmptyState
          icon={TrashIcon}
          title="Failed to load deleted accounts"
          description={(accountsError as Error).message || "Could not fetch deleted accounts."}
        />
      ) : tab === "accounts" ? (
        filteredAccounts.length === 0 ? (
          <EmptyState icon={TrashIcon} title="No deleted accounts" description="Deleted users and admins will appear here." />
        ) : (
          <DataTable columns={accountColumns} data={filteredAccounts} />
        )
      ) : filteredUnified.length === 0 ? (
        <EmptyState
          icon={TrashIcon}
          title={`No items in ${categoryTabs.find((t) => t.id === tab)?.label ?? "Trash"}`}
          description="Deleted, trashed, or archived items in this category will appear here."
        />
      ) : (
        <DataTable columns={unifiedColumns} data={filteredUnified} />
      )}

      {/* Account Detail Modal */}
      {selectedAccount && (
        <Portal>
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={() => setSelectedAccount(null)}>
            <div className="w-full max-w-lg rounded-xl border bg-background p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-lg font-semibold">Account Details</h2>
                <Button variant="ghost" size="icon" onClick={() => setSelectedAccount(null)}><X className="h-4 w-4" /></Button>
              </div>
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Name</Label>
                    <p className="text-sm font-medium">{selectedAccount.name || "Unknown"}</p>
                  </div>
                  <div>
                    <Label>Email</Label>
                    <p className="text-sm font-medium">{selectedAccount.email || "—"}</p>
                  </div>
                  <div>
                    <Label>Account Type</Label>
                    <div className="mt-1">
                      <span className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium ${
                        selectedAccount.account_type === "admin"
                          ? "bg-amber-500/10 text-amber-600 border-amber-500/25"
                          : "bg-blue-500/10 text-blue-600 border-blue-500/25"
                      }`}>
                        {selectedAccount.account_type === "admin" ? <ShieldCheck className="h-3 w-3" /> : <UserIcon className="h-3 w-3" />}
                        {selectedAccount.account_type === "admin" ? "Admin" : "User"}
                      </span>
                    </div>
                  </div>
                  <div>
                    <Label>Original ID</Label>
                    <p className="text-xs font-mono text-muted-foreground break-all">{selectedAccount.original_id}</p>
                  </div>
                  <div>
                    <Label>Deleted By</Label>
                    <p className="text-sm text-muted-foreground">{selectedAccount.deleted_by_name || "Unknown"}</p>
                  </div>
                  <div>
                    <Label>Deleted At</Label>
                    <p className="text-sm text-muted-foreground">{new Date(selectedAccount.deleted_at).toLocaleString()}</p>
                  </div>
                </div>
                {selectedAccount.metadata && Object.keys(selectedAccount.metadata).length > 0 && (
                  <div>
                    <Label>Metadata</Label>
                    <pre className="mt-1 rounded bg-muted p-3 text-xs font-mono whitespace-pre-wrap max-h-40 overflow-y-auto">
                      {JSON.stringify(selectedAccount.metadata, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            </div>
          </div>
        </Portal>
      )}

      {/* Generic Record Detail Modal */}
      {selectedRecord && (
        <Portal>
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={() => setSelectedRecord(null)}>
            <div className="w-full max-w-xl rounded-xl border bg-background p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-lg font-semibold">{selectedRecord.title}</h2>
                  <p className="text-xs text-muted-foreground">{selectedRecord.subCategoryLabel} · {selectedRecord.id}</p>
                </div>
                <Button variant="ghost" size="icon" onClick={() => setSelectedRecord(null)}><X className="h-4 w-4" /></Button>
              </div>
              <div className="space-y-4">
                <pre className="rounded bg-muted p-3 text-xs font-mono whitespace-pre-wrap max-h-80 overflow-y-auto">
                  {JSON.stringify(selectedRecord.raw, null, 2)}
                </pre>
                {!selectedRecord.restoredAt && (
                  <div className="flex items-center gap-2 pt-2">
                    <Button size="sm" onClick={() => handleRestoreUnified(selectedRecord)} disabled={restoring === selectedRecord.uid}>
                      {restoring === selectedRecord.uid ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <RotateCcw className="h-4 w-4 mr-2" />}
                      Restore
                    </Button>
                    <Button variant="destructive" size="sm" onClick={() => handlePermanentDeleteUnified(selectedRecord)} disabled={deleting === selectedRecord.uid}>
                      {deleting === selectedRecord.uid ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Trash2 className="h-4 w-4 mr-2" />}
                      Delete Forever
                    </Button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </Portal>
      )}
    </div>
  );
}
