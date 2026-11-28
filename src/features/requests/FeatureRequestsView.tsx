import React, { useState, useEffect, useCallback, useMemo } from "react";
import { Sparkles, ThumbsUp, Send, Search, CheckCircle2, Clock, Loader2, RefreshCw } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { useWorkspace } from "../../contexts/WorkspaceContext";

interface FeatureRequestRow {
  id: string;
  user_id: string | null;
  user_email: string | null;
  user_name: string | null;
  workspace_id: string | null;
  category: string;
  title: string;
  description: string;
  priority: string;
  status: string;
  upvotes: number;
  admin_notes: string | null;
  created_at: string;
}

const CATEGORIES = [
  { id: "feature", label: "New Feature" },
  { id: "service", label: "Service Request" },
  { id: "improvement", label: "Improvement" },
  { id: "integration", label: "Integration / Connector" },
  { id: "bug", label: "Bug / Fix" },
];

const PRIORITIES = [
  { id: "low", label: "Low" },
  { id: "medium", label: "Medium" },
  { id: "high", label: "High" },
  { id: "urgent", label: "Urgent" },
];

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  submitted: { label: "Submitted", cls: "bg-slate-500/15 text-slate-600 dark:text-slate-300" },
  under_review: { label: "Under Review", cls: "bg-amber-500/15 text-amber-600 dark:text-amber-300" },
  planned: { label: "Planned", cls: "bg-purple-500/15 text-purple-600 dark:text-purple-300" },
  in_progress: { label: "In Progress", cls: "bg-sky-500/15 text-sky-600 dark:text-sky-300" },
  completed: { label: "Completed", cls: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300" },
  declined: { label: "Declined", cls: "bg-rose-500/15 text-rose-600 dark:text-rose-300" },
};

export default function FeatureRequestsView({
  currentUserId,
  currentUserEmail,
  currentUserName,
  onToast,
}: {
  currentUserId?: string | null;
  currentUserEmail?: string | null;
  currentUserName?: string | null;
  onToast?: (msg: string) => void;
}) {
  const [{ activeWorkspaceId }] = useWorkspace();
  const [items, setItems] = useState<FeatureRequestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("feature");
  const [priority, setPriority] = useState("medium");
  const [description, setDescription] = useState("");
  const [search, setSearch] = useState("");
  const [filterCat, setFilterCat] = useState("all");
  const [votedIds, setVotedIds] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem("noska_upvoted_requests");
      return new Set(raw ? JSON.parse(raw) : []);
    } catch { return new Set(); }
  });

  const loadRequests = useCallback(async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await (supabase.from as any)("feature_requests")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100);
      if (!error && Array.isArray(data)) {
        setItems(data as FeatureRequestRow[]);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanDesc = description.trim();
    if (!cleanTitle || !cleanDesc) {
      onToast?.("Please enter a title and description");
      return;
    }
    if (!supabase) {
      onToast?.("Database not connected");
      return;
    }
    setSubmitting(true);
    try {
      const { data, error } = await (supabase.from as any)("feature_requests")
        .insert({
          user_id: currentUserId || null,
          user_email: currentUserEmail || null,
          user_name: currentUserName || "Workspace User",
          workspace_id: activeWorkspaceId || null,
          category,
          title: cleanTitle,
          description: cleanDesc,
          priority,
          status: "submitted",
          upvotes: 1,
        })
        .select("*")
        .single();
      if (error) throw error;
      if (data) setItems((prev) => [data as FeatureRequestRow, ...prev]);
      setTitle("");
      setDescription("");
      setCategory("feature");
      setPriority("medium");
      onToast?.("Request submitted! Thank you for your feedback.");
    } catch {
      onToast?.("Failed to submit request");
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpvote = async (row: FeatureRequestRow) => {
    if (votedIds.has(row.id) || !supabase) return;
    const nextVotes = (row.upvotes ?? 1) + 1;
    setItems((prev) => prev.map((r) => (r.id === row.id ? { ...r, upvotes: nextVotes } : r)));
    const nextVoted = new Set(votedIds);
    nextVoted.add(row.id);
    setVotedIds(nextVoted);
    try {
      localStorage.setItem("noska_upvoted_requests", JSON.stringify([...nextVoted]));
      await (supabase.from as any)("feature_requests").update({ upvotes: nextVotes }).eq("id", row.id);
    } catch { /* ignore */ }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((r) => {
      if (filterCat !== "all" && r.category !== filterCat) return false;
      if (q && !`${r.title} ${r.description} ${r.category}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [items, search, filterCat]);

  return (
    <div className="flex-1 overflow-y-auto px-6 py-8 max-w-4xl mx-auto w-full space-y-8">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="size-8 rounded-xl bg-purple-500/15 text-purple-600 dark:text-purple-400 flex items-center justify-center">
              <Sparkles size={16} />
            </div>
            <h1 className="text-xl font-bold text-[var(--text)]">Feature & Service Requests</h1>
          </div>
          <p className="text-sm text-[var(--muted)]">
            Request new features, services, integrations, or improvements — tracked directly by the Noska team.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadRequests()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-2)] cursor-pointer"
        >
          <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
          Refresh
        </button>
      </div>

      {/* Submission Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-5 space-y-4 shadow-xs"
      >
        <h2 className="text-sm font-semibold text-[var(--text)]">Submit a New Request</h2>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-1">
            <label className="block text-xs font-medium text-[var(--muted)] mb-1">Type</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--text)] outline-none"
            >
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-1">
            <label className="block text-xs font-medium text-[var(--muted)] mb-1">Priority</label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--text)] outline-none"
            >
              {PRIORITIES.map((p) => (
                <option key={p.id} value={p.id}>{p.label}</option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-1">
            <label className="block text-xs font-medium text-[var(--muted)] mb-1">Requester</label>
            <input
              disabled
              value={currentUserEmail || currentUserName || "Workspace User"}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs text-[var(--muted)]"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[var(--muted)] mb-1">Title</label>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Add Notion two-way sync, custom AI agent templates..."
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[var(--muted)] mb-1">Details & Use Case</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            placeholder="Describe what you need and how it would improve your workflow..."
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)] resize-none"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting || !title.trim() || !description.trim()}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] text-white px-4 py-2 text-xs font-semibold hover:opacity-90 disabled:opacity-40 cursor-pointer"
          >
            {submitting ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
            Submit Request
          </button>
        </div>
      </form>

      {/* Requests List */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-[var(--text)]">Recent Requests ({filtered.length})</h2>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search requests..."
                className="rounded-xl border border-[var(--border)] bg-[var(--bg)] pl-8 pr-3 py-1.5 text-xs text-[var(--text)] outline-none"
              />
            </div>
            <select
              value={filterCat}
              onChange={(e) => setFilterCat(e.target.value)}
              className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none"
            >
              <option value="all">All types</option>
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <div className="py-10 flex justify-center">
            <Loader2 size={20} className="animate-spin text-[var(--muted)]" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border)] p-8 text-center text-xs text-[var(--muted)]">
            No requests yet. Be the first to submit a feature or service request above!
          </div>
        ) : (
          <div className="space-y-2.5">
            {filtered.map((item) => {
              const st = STATUS_BADGE[item.status] ?? STATUS_BADGE.submitted;
              const hasVoted = votedIds.has(item.id);
              return (
                <div
                  key={item.id}
                  className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-4 flex items-start justify-between gap-4"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[var(--text)]">{item.title}</span>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${st.cls}`}>
                        {st.label}
                      </span>
                      <span className="rounded-md bg-[var(--surface-2)] px-2 py-0.5 text-[10px] text-[var(--muted)]">
                        {CATEGORIES.find((c) => c.id === item.category)?.label ?? item.category}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] whitespace-pre-wrap">{item.description}</p>
                    {item.admin_notes && (
                      <div className="mt-2 rounded-lg bg-purple-500/10 border border-purple-500/20 px-3 py-1.5 text-xs text-purple-700 dark:text-purple-300">
                        <span className="font-semibold">Team Note:</span> {item.admin_notes}
                      </div>
                    )}
                    <div className="flex items-center gap-3 pt-1 text-[11px] text-[var(--muted)]">
                      <span className="inline-flex items-center gap-1">
                        {item.status === "completed" ? <CheckCircle2 size={11} className="text-emerald-500" /> : <Clock size={11} />}
                        {new Date(item.created_at).toLocaleDateString()}
                      </span>
                      <span>Priority: {item.priority}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleUpvote(item)}
                    disabled={hasVoted}
                    className={`shrink-0 flex flex-col items-center justify-center rounded-xl border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                      hasVoted
                        ? "border-purple-500/40 bg-purple-500/10 text-purple-600 dark:text-purple-400"
                        : "border-[var(--border)] hover:bg-[var(--surface-2)] text-[var(--text-secondary)]"
                    }`}
                  >
                    <ThumbsUp size={13} className={hasVoted ? "fill-current" : ""} />
                    <span className="mt-0.5">{item.upvotes ?? 1}</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
