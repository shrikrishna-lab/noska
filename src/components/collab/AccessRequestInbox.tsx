import React, { useEffect, useMemo, useState } from "react";
import { Shield, Check, X, Ban, Search, UserCheck } from "lucide-react";
import { supabase } from "../../lib/supabase";
import {
  fetchAllAccessRequestsForOwner,
  respondToAccessRequest,
  blockWorkspaceUser,
  unblockWorkspaceUser,
  fetchBlockedUsers,
  type AccessRequest,
  type BlockedUserRow,
  type ShareRole,
} from "../../lib/share/access";

interface AccessRequestInboxProps {
  pageTitleMap?: Record<string, string>;
  onToast?: (msg: string) => void;
}

const ROLE_OPTIONS: Array<{ value: ShareRole; label: string }> = [
  { value: "co-owner", label: "Manage" },
  { value: "editor", label: "Edit" },
  { value: "commenter", label: "Comment" },
  { value: "viewer", label: "View" },
];

export default function AccessRequestInbox({ pageTitleMap = {}, onToast }: AccessRequestInboxProps) {
  const [requests, setRequests] = useState<AccessRequest[]>([]);
  const [blocked, setBlocked] = useState<BlockedUserRow[]>([]);
  const [filter, setFilter] = useState<"pending" | "decided" | "all" | "blocked">("pending");
  const [search, setSearch] = useState("");
  const [roleDrafts, setRoleDrafts] = useState<Record<string, ShareRole>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const [reqs, blks] = await Promise.all([
        fetchAllAccessRequestsForOwner().catch(() => [] as AccessRequest[]),
        fetchBlockedUsers().catch(() => [] as BlockedUserRow[]),
      ]);
      setRequests(reqs);
      setBlocked(blks);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    const ch = supabase
      .channel("owner_access_requests_inbox")
      .on("postgres_changes", { event: "*", schema: "public", table: "page_access_requests" }, () => {
        void load();
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, []);

  const filteredRequests = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests.filter((r) => {
      if (filter === "pending" && r.status !== "pending") return false;
      if (filter === "decided" && r.status === "pending") return false;
      if (!q) return true;
      const title = (pageTitleMap[r.page_id] || r.page_id).toLowerCase();
      const who = (r.requester_username || r.requester_user_id).toLowerCase();
      return title.includes(q) || who.includes(q);
    });
  }, [requests, filter, search, pageTitleMap]);

  const pendingCount = requests.filter((r) => r.status === "pending").length;

  return (
    <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.08] bg-white dark:bg-[#1b1b1b] p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Shield size={16} className="text-blue-600 dark:text-blue-400" />
          <h3 className="text-sm font-semibold text-neutral-900 dark:text-white">
            Access Request Inbox
          </h3>
          {pendingCount > 0 && (
            <span className="rounded-full bg-blue-600 text-white px-2 py-0.5 text-[10px] font-bold tabular-nums">
              {pendingCount}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 rounded-xl bg-neutral-100 dark:bg-white/[0.05] p-0.5 text-xs">
          {(
            [
              ["pending", `Pending (${pendingCount})`],
              ["decided", "Decided"],
              ["all", "All"],
              ["blocked", `Blocked (${blocked.length})`],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setFilter(k)}
              className={`px-2.5 py-1 rounded-lg font-medium transition cursor-pointer ${
                filter === k
                  ? "bg-white dark:bg-[#2a2a2a] text-neutral-900 dark:text-white shadow-2xs"
                  : "text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {filter !== "blocked" && (
        <div className="relative">
          <Search size={13} className="absolute left-3 top-2.5 text-neutral-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by requester or page title…"
            className="w-full rounded-xl border border-black/[0.08] dark:border-white/[0.08] bg-neutral-50 dark:bg-white/[0.03] pl-8 pr-3 py-1.5 text-xs outline-none"
          />
        </div>
      )}

      {loading ? (
        <div className="py-6 text-center text-xs text-neutral-500">Loading requests…</div>
      ) : filter === "blocked" ? (
        blocked.length === 0 ? (
          <div className="py-6 text-center text-xs text-neutral-500">No blocked users.</div>
        ) : (
          <div className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
            {blocked.map((b) => (
              <div key={b.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <div className="font-semibold text-neutral-900 dark:text-white truncate">
                    {b.blocked_username || b.blocked_user_id}
                  </div>
                  {b.reason && <div className="text-[11px] text-neutral-500">{b.reason}</div>}
                </div>
                <button
                  disabled={busyId === b.id}
                  onClick={async () => {
                    setBusyId(b.id);
                    try {
                      await unblockWorkspaceUser(b.blocked_user_id);
                      onToast?.("User unblocked");
                      await load();
                    } finally {
                      setBusyId(null);
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-black/10 dark:border-white/10 px-2.5 py-1 font-medium hover:bg-neutral-100 dark:hover:bg-white/10 cursor-pointer"
                >
                  <UserCheck size={12} /> Unblock
                </button>
              </div>
            ))}
          </div>
        )
      ) : filteredRequests.length === 0 ? (
        <div className="py-6 text-center text-xs text-neutral-500">No access requests found.</div>
      ) : (
        <div className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
          {filteredRequests.map((r) => {
            const chosenRole = roleDrafts[r.id] || r.role_requested;
            return (
              <div key={r.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-neutral-900 dark:text-white truncate">
                    {r.requester_username || r.requester_user_id}
                    <span className="font-normal text-neutral-500"> requested </span>
                    <span className="capitalize">{r.role_requested}</span>
                    <span className="font-normal text-neutral-500"> on </span>
                    <span>{pageTitleMap[r.page_id] || "Untitled"}</span>
                  </div>
                  {r.message && <p className="text-[11px] text-neutral-500 mt-0.5">“{r.message}”</p>}
                  <div className="text-[10px] text-neutral-400 mt-0.5">
                    {new Date(r.created_at).toLocaleString()} · Status: <span className="capitalize font-medium">{r.status}</span>
                  </div>
                </div>

                {r.status === "pending" && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <select
                      value={chosenRole}
                      onChange={(e) => setRoleDrafts((p) => ({ ...p, [r.id]: e.target.value as ShareRole }))}
                      className="rounded-lg border border-black/10 dark:border-white/10 bg-white dark:bg-[#252525] px-2 py-1 text-[11px]"
                    >
                      {ROLE_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>{o.label}</option>
                      ))}
                    </select>
                    <button
                      disabled={busyId === r.id}
                      onClick={async () => {
                        setBusyId(r.id);
                        try {
                          await respondToAccessRequest(r.id, true, chosenRole);
                          onToast?.("Access approved");
                          await load();
                        } finally {
                          setBusyId(null);
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 px-2.5 py-1 font-medium cursor-pointer disabled:opacity-50"
                    >
                      <Check size={12} /> Approve
                    </button>
                    <button
                      disabled={busyId === r.id}
                      onClick={async () => {
                        setBusyId(r.id);
                        try {
                          await respondToAccessRequest(r.id, false);
                          onToast?.("Request declined");
                          await load();
                        } finally {
                          setBusyId(null);
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-black/10 dark:border-white/10 px-2.5 py-1 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/10 cursor-pointer"
                    >
                      <X size={12} /> Decline
                    </button>
                    <button
                      disabled={busyId === r.id}
                      onClick={async () => {
                        setBusyId(r.id);
                        try {
                          await blockWorkspaceUser(r.requester_user_id, r.requester_username, "Blocked from access inbox");
                          onToast?.("User blocked");
                          await load();
                        } finally {
                          setBusyId(null);
                        }
                      }}
                      title="Block user from requesting access"
                      className="p-1.5 rounded-lg border border-red-500/25 text-red-600 dark:text-red-400 hover:bg-red-500/10 cursor-pointer"
                    >
                      <Ban size={12} />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
