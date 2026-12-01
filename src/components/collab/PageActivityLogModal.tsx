import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { X, ScrollText, Eye, GitFork, Shield, Edit3, Users, Trash2 } from "lucide-react";
import { supabase } from "../../lib/supabase";
import {
  fetchPageCollaborators,
  updateCollaboratorRole,
  revokeCollaborator,
  type PageCollaborator,
  type ShareRole,
} from "../../lib/share/access";

interface ActivityRow {
  id: string;
  page_id: string;
  user_id: string;
  user_name: string | null;
  action: string;
  detail: string | null;
  created_at: string;
}

interface PageActivityLogModalProps {
  pageId: string;
  pageTitle?: string;
  isOwner: boolean;
  onClose: () => void;
  onToast?: (msg: string) => void;
}

type LogTab = "all" | "access" | "edits" | "views";

export default function PageActivityLogModal({
  pageId,
  pageTitle,
  isOwner,
  onClose,
  onToast,
}: PageActivityLogModalProps) {
  const [tab, setTab] = useState<LogTab>("all");
  const [logs, setLogs] = useState<ActivityRow[]>([]);
  const [collaborators, setCollaborators] = useState<PageCollaborator[]>([]);
  const [loading, setLoading] = useState(true);

  const loadAll = async () => {
    setLoading(true);
    try {
      const sb = supabase as unknown as { from(t: string): any };
      const [actRes, collabList] = await Promise.all([
        sb
          .from("collab_activity")
          .select("id,page_id,user_id,user_name,action,detail,created_at")
          .eq("page_id", pageId)
          .order("created_at", { ascending: false })
          .limit(60),
        fetchPageCollaborators(pageId).catch(() => [] as PageCollaborator[]),
      ]);
      if (!actRes.error && Array.isArray(actRes.data)) {
        setLogs(actRes.data as ActivityRow[]);
      }
      setCollaborators(collabList);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, [pageId]);

  const filteredLogs = useMemo(() => {
    return logs.filter((l) => {
      const a = (l.action || "").toLowerCase();
      if (tab === "access") return /share|invite|role|access|revoke|publish/.test(a);
      if (tab === "edits") return /edit|update|create|block|rename/.test(a);
      if (tab === "views") return /view|fork|open|copy/.test(a);
      return true;
    });
  }, [logs, tab]);

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/40 backdrop-blur-xs p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
        <div className="w-full max-w-lg rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#1e1e1e] shadow-2xl overflow-hidden flex flex-col max-h-[82vh]">
          <div className="flex items-center justify-between px-4 py-3 border-b border-black/[0.07] dark:border-white/[0.08]">
            <div className="flex items-center gap-2 min-w-0">
              <ScrollText size={15} className="text-neutral-600 dark:text-neutral-300 shrink-0" />
              <div className="min-w-0">
                <div className="text-sm font-semibold text-neutral-900 dark:text-white truncate">
                  Activity & Access Log
                </div>
                <div className="text-[11px] text-neutral-500 truncate">
                  {pageTitle || "Untitled"}
                </div>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>

          <div className="flex gap-1 px-4 pt-2.5 pb-2 border-b border-black/[0.05] dark:border-white/[0.06] text-xs">
            {(
              [
                ["all", "All"],
                ["access", "Access & Shares"],
                ["edits", "Edits"],
                ["views", "Views & Forks"],
              ] as Array<[LogTab, string]>
            ).map(([k, label]) => (
              <button
                key={k}
                onClick={() => setTab(k)}
                className={`px-2.5 py-1 rounded-lg font-medium transition cursor-pointer ${
                  tab === k
                    ? "bg-neutral-900 text-white dark:bg-white dark:text-neutral-900"
                    : "text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {/* Access holders management */}
            <div className="rounded-xl border border-black/[0.07] dark:border-white/[0.08] bg-neutral-50/70 dark:bg-white/[0.02] p-3 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                <span className="flex items-center gap-1.5">
                  <Users size={12} /> Access Holders ({collaborators.length})
                </span>
              </div>
              {collaborators.length === 0 ? (
                <p className="text-xs text-neutral-500">No invited collaborators on this page.</p>
              ) : (
                <div className="space-y-1.5">
                  {collaborators.map((c) => (
                    <div key={c.user_id} className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-neutral-800 dark:text-neutral-200 truncate">
                        {c.user_name || c.user_id}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {isOwner ? (
                          <>
                            <select
                              value={c.role}
                              onChange={async (e) => {
                                const nextRole = e.target.value as ShareRole;
                                await updateCollaboratorRole(pageId, c.user_id, nextRole).catch(() => {});
                                onToast?.(`Updated ${c.user_name} to ${nextRole}`);
                                void loadAll();
                              }}
                              className="rounded-md border border-black/10 dark:border-white/10 bg-white dark:bg-[#252525] px-1.5 py-0.5 text-[11px]"
                            >
                              <option value="viewer">Viewer</option>
                              <option value="commenter">Commenter</option>
                              <option value="editor">Editor</option>
                            </select>
                            <button
                              onClick={async () => {
                                await revokeCollaborator(pageId, c.user_id).catch(() => {});
                                onToast?.(`Removed ${c.user_name}`);
                                void loadAll();
                              }}
                              className="p-1 rounded hover:bg-red-500/10 text-neutral-400 hover:text-red-500 cursor-pointer"
                              title="Revoke access"
                            >
                              <Trash2 size={12} />
                            </button>
                          </>
                        ) : (
                          <span className="rounded bg-black/5 dark:bg-white/10 px-2 py-0.5 text-[10.5px] capitalize text-neutral-600 dark:text-neutral-300">
                            {c.role}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Real activity timeline */}
            <div className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                Activity Timeline
              </div>
              {loading ? (
                <div className="py-8 text-center text-xs text-neutral-500">Loading logs…</div>
              ) : filteredLogs.length === 0 ? (
                <div className="py-8 text-center text-xs text-neutral-500">
                  No logged activity in this category yet.
                </div>
              ) : (
                <div className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                  {filteredLogs.map((l) => {
                    const act = l.action.toLowerCase();
                    const Icon = /fork/.test(act)
                      ? GitFork
                      : /view/.test(act)
                        ? Eye
                        : /share|invite|role|access|publish/.test(act)
                          ? Shield
                          : Edit3;
                    return (
                      <div key={l.id} className="py-2.5 flex items-start gap-2.5 text-xs">
                        <div className="mt-0.5 h-6 w-6 rounded-lg bg-neutral-100 dark:bg-white/[0.06] flex items-center justify-center text-neutral-600 dark:text-neutral-300 shrink-0">
                          <Icon size={12} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-neutral-900 dark:text-neutral-100">
                            <span className="font-semibold">{l.user_name || "User"}</span>{" "}
                            <span className="text-neutral-600 dark:text-neutral-400">{l.action}</span>
                          </div>
                          {l.detail && (
                            <div className="text-[11px] text-neutral-500 mt-0.5">{l.detail}</div>
                          )}
                          <div className="text-[10px] text-neutral-400 mt-0.5">
                            {new Date(l.created_at).toLocaleString()}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>,
    document.body
  );
}
