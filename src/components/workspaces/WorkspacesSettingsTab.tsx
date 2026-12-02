import React, { useState, useEffect, useMemo } from "react";
import {
  Layers,
  Plus,
  Check,
  Copy,
  Users,
  Download,
  Trash2,
  AlertTriangle,
  Lock,
  Building2,
  Briefcase,
  Rocket,
  Zap,
  Globe,
  Cpu,
  Palette,
  BookOpen,
  Code2,
  Terminal,
  Folder,
  Heart,
  Type,
  ArrowRightLeft,
  type LucideIcon,
} from "lucide-react";
import { useWorkspaceState, useWorkspaceActions } from "../../contexts/WorkspaceContext";
import { useEntitlements } from "../../hooks/billing/useEntitlements";
import {
  updateWorkspace,
  deleteWorkspace,
  type WorkspaceRow,
} from "../../features/workspaces/service";
import { CreateWorkspaceModal } from "./CreateWorkspaceModal";
import { WorkspaceMembersModal } from "./WorkspaceMembersModal";

const ICON_OPTIONS: Array<{ id: string; label: string; icon: LucideIcon }> = [
  { id: "letter", label: "Letter", icon: Type },
  { id: "layers", label: "Layers", icon: Layers },
  { id: "building", label: "Company", icon: Building2 },
  { id: "briefcase", label: "Work", icon: Briefcase },
  { id: "rocket", label: "Launch", icon: Rocket },
  { id: "zap", label: "Fast", icon: Zap },
  { id: "globe", label: "Global", icon: Globe },
  { id: "cpu", label: "Tech", icon: Cpu },
  { id: "palette", label: "Design", icon: Palette },
  { id: "book", label: "Docs", icon: BookOpen },
  { id: "code", label: "Code", icon: Code2 },
  { id: "terminal", label: "CLI", icon: Terminal },
  { id: "folder", label: "Files", icon: Folder },
  { id: "heart", label: "Life", icon: Heart },
];

const COLOR_OPTIONS: Array<{ id: string; label: string; swatch: string }> = [
  { id: "dark", label: "Midnight", swatch: "#18181b" },
  { id: "indigo", label: "Indigo", swatch: "#4f46e5" },
  { id: "emerald", label: "Emerald", swatch: "#059669" },
  { id: "amber", label: "Amber", swatch: "#d97706" },
  { id: "rose", label: "Rose", swatch: "#e11d48" },
  { id: "violet", label: "Violet", swatch: "#7c3aed" },
  { id: "cyan", label: "Cyan", swatch: "#0891b2" },
  { id: "ocean", label: "Ocean", swatch: "#0284c7" },
];

interface WorkspacesSettingsTabProps {
  onToast?: (message: string) => void;
  onOpenBilling?: () => void;
}

export function WorkspacesSettingsTab({ onToast, onOpenBilling }: WorkspacesSettingsTabProps) {
  const { workspaceRows, activeWorkspaceId, pages } = useWorkspaceState();
  const { setActiveWorkspaceId, setWorkspaceName, refreshWorkspaceRows } = useWorkspaceActions();
  const { limit: entLimit, used: entUsed, data: entData, refresh: refreshEntitlements } = useEntitlements();
  const wsPlanName = entData?.plan.name ?? "Free";

  const wsLimit = entLimit("max_workspaces");
  const wsUsed = entUsed("max_workspaces");
  const effectiveWsCount = Math.max(wsUsed, workspaceRows.length);
  const isWsLimitReached = wsLimit !== null && effectiveWsCount >= wsLimit;

  const [selectedId, setSelectedId] = useState<string | null>(activeWorkspaceId || workspaceRows[0]?.id || null);
  useEffect(() => {
    if (!selectedId || !workspaceRows.some((w) => w.id === selectedId)) {
      setSelectedId(activeWorkspaceId || workspaceRows[0]?.id || null);
    }
  }, [workspaceRows, activeWorkspaceId, selectedId]);

  const selected = useMemo(
    () => workspaceRows.find((w) => w.id === selectedId) || workspaceRows[0] || null,
    [workspaceRows, selectedId]
  );

  const [nameDraft, setNameDraft] = useState("");
  const [iconDraft, setIconDraft] = useState("letter");
  const [colorDraft, setColorDraft] = useState("dark");
  const [saving, setSaving] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);

  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  useEffect(() => {
    if (selected) {
      setNameDraft(selected.name || "");
      setIconDraft(selected.icon || "letter");
      setColorDraft(selected.color || "dark");
      setDeleteConfirmText("");
    }
  }, [selected?.id, selected?.name, selected?.icon, selected?.color]);

  const selectedIndex = workspaceRows.findIndex((w) => w.id === selected?.id);
  const isSelectedLocked = wsLimit !== null && selectedIndex >= wsLimit;

  const selectedPages = useMemo(() => {
    if (!selected) return [];
    return pages.filter((p) => {
      const wsId = (p as { workspace_id?: string | null }).workspace_id;
      return !p.trashed && (wsId === selected.id || (!wsId && selected.id === workspaceRows[0]?.id));
    });
  }, [pages, selected, workspaceRows]);

  const handleSaveIdentity = async () => {
    if (!selected) return;
    const trimmed = nameDraft.trim();
    if (!trimmed) {
      onToast?.("Workspace name cannot be empty.");
      return;
    }
    setSaving(true);
    try {
      await updateWorkspace(selected.id, {
        name: trimmed,
        icon: iconDraft,
        color: colorDraft,
      });
      if (selected.id === activeWorkspaceId) {
        setWorkspaceName(trimmed);
      }
      await refreshWorkspaceRows();
      onToast?.("Workspace settings saved.");
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : "Failed to save workspace.");
    } finally {
      setSaving(false);
    }
  };

  const handleSwitch = (ws: WorkspaceRow) => {
    setActiveWorkspaceId(ws.id);
    setWorkspaceName(ws.name);
    onToast?.(`Switched to "${ws.name}"`);
  };

  const handleCopyId = () => {
    if (!selected) return;
    navigator.clipboard?.writeText(selected.id);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 1800);
    onToast?.("Workspace ID copied");
  };

  const handleExportWorkspace = (format: "json" | "md") => {
    if (!selected) return;
    const safeName = (selected.name || "workspace").replace(/[^a-z0-9-_]+/gi, "-").toLowerCase();
    let content = "";
    let mime = "application/json";
    let ext = "json";

    if (format === "json") {
      content = JSON.stringify(
        {
          workspace: { id: selected.id, name: selected.name, exportedAt: new Date().toISOString() },
          pages: selectedPages,
        },
        null,
        2
      );
    } else {
      mime = "text/markdown";
      ext = "md";
      content =
        `# ${selected.name}\n\n` +
        selectedPages
          .map((p) => `## ${p.title || "Untitled"}\n\nUpdated: ${p.updatedAt || ""}\n`)
          .join("\n---\n\n");
    }

    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${safeName}-export.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
    onToast?.(`Exported ${selectedPages.length} pages as ${ext.toUpperCase()}`);
  };

  const handleDeleteWorkspace = async () => {
    if (!selected || workspaceRows.length <= 1) return;
    if (deleteConfirmText.trim() !== selected.name.trim()) return;

    setDeleting(true);
    try {
      const deletedId = selected.id;
      const deletedName = selected.name;
      await deleteWorkspace(deletedId);
      const remaining = workspaceRows.filter((w) => w.id !== deletedId);
      if (remaining[0]) {
        setSelectedId(remaining[0].id);
        if (activeWorkspaceId === deletedId) {
          setActiveWorkspaceId(remaining[0].id);
          setWorkspaceName(remaining[0].name);
        }
      }
      await refreshWorkspaceRows();
      await refreshEntitlements?.();
      setDeleteConfirmText("");
      const unlockedNote = remaining.length === 1 && wsLimit === 1
        ? ` Switched to "${remaining[0].name}" (unlocked).`
        : remaining[0]
          ? ` Switched to "${remaining[0].name}".`
          : "";
      onToast?.(`Deleted workspace "${deletedName}".${unlockedNote}`);
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : "Failed to delete workspace.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6 text-[var(--text)] pb-16 font-sans">
      {/* Header */}
      <div className="flex items-start justify-between gap-4 pt-1">
        <div>
          <h1 className="text-[32px] font-normal tracking-tight font-serif text-[var(--text)]">
            Workspaces
          </h1>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Manage all your workspaces, identity, members, exports, and deletion — {wsLimit === null ? `${effectiveWsCount} · Unlimited` : `${effectiveWsCount} of ${wsLimit} used`}.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (isWsLimitReached) {
              onOpenBilling?.();
            } else {
              setCreateOpen(true);
            }
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--text)] hover:bg-black text-white px-3.5 py-2 text-xs font-semibold transition cursor-pointer shrink-0 shadow-xs"
        >
          <Plus size={14} />
          {isWsLimitReached ? "Upgrade for more" : "New workspace"}
        </button>
      </div>

      {/* 1. Workspace Switcher & Selector List */}
      <div className="rounded-2xl bg-[var(--surface-1)] p-4 shadow-sm border border-[var(--border)]/80 space-y-2">
        <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] px-1">
          Your Workspaces
        </div>
        <div className="divide-y divide-[var(--border)]">
          {workspaceRows.map((ws, idx) => {
            const isActive = ws.id === activeWorkspaceId;
            const isSel = ws.id === selected?.id;
            const isLocked = wsLimit !== null && idx >= wsLimit;
            const pageCount = pages.filter((p) => {
              const wsId = (p as { workspace_id?: string | null }).workspace_id;
              return !p.trashed && (wsId === ws.id || (!wsId && idx === 0));
            }).length;

            return (
              <div
                key={ws.id}
                onClick={() => setSelectedId(ws.id)}
                className={`flex items-center justify-between gap-3 px-2.5 py-2.5 rounded-xl transition cursor-pointer ${
                  isSel ? "bg-[var(--surface-1)] shadow-2xs ring-1 ring-[#1c1b18]/10" : "hover:bg-white/60"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  {(() => {
                    const iconMatch = ws.icon && ws.icon !== "letter" ? ICON_OPTIONS.find((o) => o.id === ws.icon) : null;
                    const IconComp = iconMatch?.icon;
                    return (
                      <div
                        className="h-8 w-8 rounded-xl flex items-center justify-center text-white text-xs font-bold shrink-0"
                        style={{
                          backgroundColor:
                            COLOR_OPTIONS.find((c) => c.id === ws.color)?.swatch || "#18181b",
                        }}
                      >
                        {IconComp ? <IconComp size={15} /> : (ws.name || "W").trim().charAt(0).toUpperCase()}
                      </div>
                    );
                  })()}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[var(--text)] truncate">
                        {ws.name}
                      </span>
                      {isActive && (
                        <span className="rounded-md bg-emerald-500/15 text-emerald-700 px-1.5 py-0.5 text-[10px] font-bold">
                          Active
                        </span>
                      )}
                      {isLocked && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 text-amber-700 px-1.5 py-0.5 text-[10px] font-bold">
                          <Lock size={10} /> Locked
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)]">
                      {pageCount} {pageCount === 1 ? "page" : "pages"}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {!isActive && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSwitch(ws);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#e0dbd0] bg-[var(--surface-1)] hover:bg-[#f3efe6] px-2.5 py-1 text-[11px] font-semibold text-[var(--text)] transition cursor-pointer"
                    >
                      <ArrowRightLeft size={11} /> Switch
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 2. Selected Workspace Settings (Notion-style) */}
      {selected && (
        <>
          <div className="rounded-2xl bg-[var(--surface-1)] p-6 shadow-sm border border-[var(--border)]/80 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-[var(--text)]">Workspace Identity</h2>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Customize name, icon, and accent color for "{selected.name}".
                </p>
              </div>
              <button
                type="button"
                disabled={saving || isSelectedLocked}
                onClick={handleSaveIdentity}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--text)] hover:bg-black disabled:opacity-50 text-white px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer"
              >
                <Check size={13} />
                {saving ? "Saving..." : "Save changes"}
              </button>
            </div>

            {/* Name */}
            <div>
              <label className="block text-xs font-semibold text-[var(--text)] mb-1.5">
                Workspace Name
              </label>
              <input
                type="text"
                value={nameDraft}
                disabled={isSelectedLocked}
                onChange={(e) => setNameDraft(e.target.value)}
                maxLength={80}
                className="w-full rounded-xl border border-[#e0dbd0] bg-[var(--surface-1)] px-3 py-2 text-xs text-[var(--text)] font-medium outline-none focus:border-[var(--border-hover)] transition disabled:opacity-60"
                placeholder="Enter workspace name..."
              />
            </div>

            {/* Icon */}
            <div>
              <label className="block text-xs font-semibold text-[var(--text)] mb-1.5">
                Icon
              </label>
              <div className="flex flex-wrap gap-1.5">
                {ICON_OPTIONS.map((item) => {
                  const IconComp = item.icon;
                  const active = iconDraft === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={isSelectedLocked}
                      onClick={() => setIconDraft(item.id)}
                      title={item.label}
                      className={`h-8 w-8 rounded-xl flex items-center justify-center border transition cursor-pointer ${
                        active
                          ? "border-[var(--text)] bg-[var(--text)] text-[var(--bg)]"
                          : "border-[#e0dbd0] bg-[var(--surface-1)] text-[var(--text-secondary)] hover:text-[var(--text)]"
                      }`}
                    >
                      <IconComp size={14} />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Color */}
            <div>
              <label className="block text-xs font-semibold text-[var(--text)] mb-1.5">
                Accent Color
              </label>
              <div className="flex flex-wrap gap-2">
                {COLOR_OPTIONS.map((c) => {
                  const active = colorDraft === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      disabled={isSelectedLocked}
                      onClick={() => setColorDraft(c.id)}
                      title={c.label}
                      className={`h-7 w-7 rounded-full transition cursor-pointer flex items-center justify-center ${
                        active ? "ring-2 ring-offset-2 ring-[#1c1b18]" : "hover:scale-110"
                      }`}
                      style={{ backgroundColor: c.swatch }}
                    >
                      {active && <Check size={12} className="text-white" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Workspace ID */}
            <div className="pt-2 border-t border-[var(--border)] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--text)]">Workspace ID</div>
                <div className="text-[11px] font-mono text-[var(--text-secondary)] truncate">{selected.id}</div>
              </div>
              <button
                type="button"
                onClick={handleCopyId}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#e0dbd0] bg-[var(--surface-1)] hover:bg-[#f3efe6] px-3 py-1.5 text-xs font-semibold text-[var(--text)] transition cursor-pointer shrink-0"
              >
                {copiedId ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                {copiedId ? "Copied" : "Copy ID"}
              </button>
            </div>
          </div>

          {/* 3. Members & Export */}
          <div className="rounded-2xl bg-[var(--surface-1)] p-6 shadow-sm border border-[var(--border)]/80 divide-y divide-[var(--border)]">
            <div className="pb-4 flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-semibold text-[var(--text)]">Members & Access</div>
                <div className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Invite collaborators or remove members from "{selected.name}".
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMembersOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#e0dbd0] bg-[var(--surface-1)] hover:bg-[#f3efe6] px-3.5 py-2 text-xs font-semibold text-[var(--text)] transition cursor-pointer shrink-0"
              >
                <Users size={14} /> Manage Members
              </button>
            </div>

            <div className="pt-4 flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-semibold text-[var(--text)]">Export Workspace Content</div>
                <div className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Download all {selectedPages.length} active pages as JSON or Markdown.
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleExportWorkspace("md")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#e0dbd0] bg-[var(--surface-1)] hover:bg-[#f3efe6] px-3 py-2 text-xs font-semibold text-[var(--text)] transition cursor-pointer"
                >
                  <Download size={13} /> Markdown
                </button>
                <button
                  type="button"
                  onClick={() => handleExportWorkspace("json")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#e0dbd0] bg-[var(--surface-1)] hover:bg-[#f3efe6] px-3 py-2 text-xs font-semibold text-[var(--text)] transition cursor-pointer"
                >
                  <Download size={13} /> JSON
                </button>
              </div>
            </div>
          </div>

          {/* 4. Danger Zone (Notion-style Delete Workspace) */}
          <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="h-8 w-8 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle size={16} />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-rose-900">Danger Zone — Delete Workspace</h3>
                <p className="text-xs text-rose-700 mt-0.5">
                  {workspaceRows.length <= 1
                    ? "You cannot delete your only workspace. Create another workspace first before deleting this one."
                    : `Permanently delete "${selected.name}". This cannot be undone. Type "${selected.name}" below to confirm.`}
                </p>
              </div>
            </div>

            {workspaceRows.length > 1 && (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={deleteConfirmText}
                  onChange={(e) => setDeleteConfirmText(e.target.value)}
                  placeholder={`Type "${selected.name}" to confirm`}
                  className="flex-1 rounded-xl border border-rose-200 bg-[var(--surface-1)] px-3 py-2 text-xs text-[var(--text)] outline-none focus:border-rose-500 transition"
                />
                <button
                  type="button"
                  disabled={deleting || deleteConfirmText.trim() !== selected.name.trim()}
                  onClick={handleDeleteWorkspace}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white px-4 py-2 text-xs font-semibold transition cursor-pointer shrink-0"
                >
                  <Trash2 size={13} />
                  {deleting ? "Deleting..." : "Delete workspace"}
                </button>
              </div>
            )}
          </div>
        </>
      )}

      {/* Modals */}
      <CreateWorkspaceModal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={async (row) => {
          await refreshWorkspaceRows();
          await refreshEntitlements?.();
          setSelectedId(row.id);
          setActiveWorkspaceId(row.id);
          setWorkspaceName(row.name);
        }}
        onOpenBilling={onOpenBilling}
        onToast={onToast}
        wsLimit={wsLimit}
        wsUsed={effectiveWsCount}
        wsPlanName={wsPlanName}
      />

      <WorkspaceMembersModal
        workspace={selected}
        isOpen={membersOpen}
        onClose={() => setMembersOpen(false)}
        onToast={onToast}
        locked={isSelectedLocked}
      />
    </div>
  );
}
