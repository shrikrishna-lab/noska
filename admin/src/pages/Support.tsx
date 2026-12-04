import { useState, useEffect, useRef, useMemo } from "react";
import { Portal } from "@/components/ui/Portal";
import { useAuth } from "@/lib/auth";
import { PageHeader } from "@/components/ui/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { useSupportTickets, useSupportMessages, useSendSupportMessage, useUpdateTicketStatus, useDeleteTicket, useRealtimeInvalidate, useAdminUsers, type DbAdminUser } from "@/lib/queries";
import { sendEmail } from "@/lib/email";
import { buildAdminReplyEmail, excerpt } from "../../../supabase/functions/support-notify/email";
import { formatRelativeTime, initialsFromName } from "@/lib/utils";
import { LoadingState } from "@/components/ui/LoadingState";
import { EmptyState } from "@/components/ui/EmptyState";
import type { SupportTicket, SupportMessage } from "@/lib/types";
import { MessageSquare, Send, Monitor, Gamepad2, X, Loader2, Trash2, UserCheck, Clock, Search, UserPlus, UserX, ArrowUpNarrowWide, Inbox, Sparkles, CheckCircle2, RefreshCw, Download } from "lucide-react";
import toast from "react-hot-toast";

const priorityColors: Record<string, "secondary" | "warning" | "destructive" | "default"> = {
  low: "secondary", medium: "default", high: "warning", urgent: "destructive",
};
const statusColors: Record<string, "secondary" | "warning" | "default" | "success" | "destructive"> = {
  open: "destructive", in_progress: "warning", pending: "secondary", resolved: "success", closed: "default",
};
const PRIORITY_RANK: Record<string, number> = { urgent: 0, high: 1, medium: 2, low: 3 };

const STATUS_TABS = ["all", "open", "in_progress", "pending", "resolved", "closed"] as const;
type StatusTab = (typeof STATUS_TABS)[number];

function ChatPanel({ ticket, adminNameById, onClose }: {
  ticket: SupportTicket;
  adminNameById: Map<string, string>;
  onClose: () => void;
}) {
  const { user: admin } = useAuth();
  const { data: messages, isLoading } = useSupportMessages(ticket.id);
  const sendMsg = useSendSupportMessage();
  const updateStatus = useUpdateTicketStatus();
  const deleteTicket = useDeleteTicket();
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [notifyUser, setNotifyUser] = useState(ticket.status === "open");
  const bottomRef = useRef<HTMLDivElement>(null);

  // Live updates: support_messages is relayed through admin_realtime_outbox.
  useRealtimeInvalidate(["admin", "support-messages", ticket.id], "support_messages");

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = async () => {
    if (!text.trim() || !admin) return;
    setSending(true);
    try {
      const body = text.trim();
      await sendMsg.mutateAsync({
        ticket_id: ticket.id,
        sender_type: "admin",
        sender_name: admin.name,
        message: body,
      });
      setText("");
      // Only send email notification when explicitly enabled (defaults ON for first reply on open tickets,
      // then OFF for follow-up chat messages so users aren't spammed on every message).
      if (notifyUser && ticket.email) {
        const mail = buildAdminReplyEmail({
          ticket_number: ticket.ticket_number || ticket.id.slice(0, 8),
          user_name: ticket.user_name,
          subject: ticket.subject,
          admin_name: admin.name,
          reply_excerpt: excerpt(body),
        });
        void sendEmail({ to: ticket.email, subject: mail.subject, html: mail.html, text: mail.text }).then((r) => {
          if (r.error) toast.error(`Reply sent, but notification email failed: ${r.error}`);
        });
      }
      setNotifyUser(false);
      if (ticket.status === "open") {
        await updateStatus.mutateAsync({ id: ticket.id, status: "in_progress", assignedTo: admin.id });
      }
    } catch {
      toast.error("Failed to send message");
    }
    setSending(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleScreenShare = async () => {
    if (!admin) return;
    try {
      await sendMsg.mutateAsync({
        ticket_id: ticket.id,
        sender_type: "admin",
        sender_name: admin.name,
        message: "📺 Admin has requested screen share with the user. The user will be prompted to start sharing their screen.",
      });
      toast.success("Screen share request sent to user");
    } catch {
      toast.error("Failed to send screen share request");
    }
  };

  const handleTakeControl = async () => {
    if (!admin) return;
    try {
      await sendMsg.mutateAsync({
        ticket_id: ticket.id,
        sender_type: "admin",
        sender_name: admin.name,
        message: "🕹️ Admin has requested to take control of the user's session. The user will be prompted to grant control.",
      });
      toast.success("Take control request sent to user");
    } catch {
      toast.error("Failed to send take control request");
    }
  };

  const handleStatusChange = async (status: string) => {
    try {
      await updateStatus.mutateAsync({ id: ticket.id, status, assignedTo: admin?.id || null });
      // Leave a visible timeline entry so the user sees what happened.
      if (status !== ticket.status) {
        await sendMsg.mutateAsync({
          ticket_id: ticket.id,
          sender_type: "admin",
          sender_name: admin?.name || "Support",
          message: `🔔 Ticket status changed to ${status.replace("_", " ")}.`,
        });
      }
      toast.success(`Ticket marked as ${status}`);
    } catch {
      toast.error("Failed to update status");
    }
  };

  const handlePriorityChange = async (priority: string) => {
    try {
      await updateStatus.mutateAsync({ id: ticket.id, priority });
      toast.success(`Priority set to ${priority}`);
    } catch {
      toast.error("Failed to update priority");
    }
  };

  const handleAssign = async (adminId: string) => {
    try {
      await updateStatus.mutateAsync({
        id: ticket.id,
        assignedTo: adminId === "__none__" ? null : adminId,
      });
      toast.success(adminId === "__none__" ? "Ticket unassigned" : `Assigned to ${adminNameById.get(adminId) || "admin"}`);
    } catch {
      toast.error("Failed to assign ticket");
    }
  };

  const handleDelete = async () => {
    if (!confirm("Delete this ticket and all messages?")) return;
    try {
      await deleteTicket.mutateAsync(ticket.id);
      toast.success("Ticket deleted");
      onClose();
    } catch {
      toast.error("Failed to delete ticket");
    }
  };

  const assigneeName = ticket.assigned_to ? adminNameById.get(ticket.assigned_to) || "Unknown admin" : null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <Portal>
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="flex h-[82vh] w-full max-w-2xl flex-col rounded-xl border bg-background shadow-2xl">
        <div className="flex items-center justify-between gap-2 border-b p-4">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 truncate font-semibold">
              {ticket.subject}
              {ticket.ticket_number && (
                <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                  {ticket.ticket_number}
                </span>
              )}
            </h2>
            <p className="truncate text-xs text-muted-foreground">
              {ticket.user_name} {ticket.email ? `<${ticket.email}>` : ""}
              {assigneeName ? ` · Assigned to ${assigneeName}` : " · Unassigned"}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Select value={ticket.status} onValueChange={handleStatusChange}>
              <SelectTrigger className="h-8 w-[130px] text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="open">Open</SelectItem>
                <SelectItem value="in_progress">In Progress</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="resolved">Resolved</SelectItem>
                <SelectItem value="closed">Closed</SelectItem>
              </SelectContent>
            </Select>
            <Button variant="ghost" size="icon" onClick={handleDelete} title="Delete ticket">
              <Trash2 className="h-4 w-4 text-destructive" />
            </Button>
            <Button variant="ghost" size="icon" onClick={onClose}><X className="h-4 w-4" /></Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-b bg-muted/30 px-4 py-2">
          <Button variant="outline" size="sm" className="h-7 text-xs" onClick={handleScreenShare}>
            <Monitor className="mr-1 h-3.5 w-3.5" /> Screen Share
          </Button>
          <Button variant="outline" size="sm" className="h-7 text-xs" onClick={handleTakeControl}>
            <Gamepad2 className="mr-1 h-3.5 w-3.5" /> Take Control
          </Button>
          <Select value={ticket.priority} onValueChange={handlePriorityChange}>
            <SelectTrigger className="h-7 w-[110px] text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="low">Low</SelectItem>
              <SelectItem value="medium">Medium</SelectItem>
              <SelectItem value="high">High</SelectItem>
              <SelectItem value="urgent">Urgent</SelectItem>
            </SelectContent>
          </Select>
          <Select value={ticket.assigned_to || "__none__"} onValueChange={handleAssign}>
            <SelectTrigger className="h-7 w-[150px] text-xs">
              <SelectValue placeholder="Assign…" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__none__">Unassigned</SelectItem>
              {admin?.id && <SelectItem value={admin.id}>Assign to me ({admin.name})</SelectItem>}
              {[...adminNameById.entries()]
                .filter(([id]) => id !== admin?.id)
                .map(([id, name]) => (
                  <SelectItem key={id} value={id}>{name}</SelectItem>
                ))}
            </SelectContent>
          </Select>
          <div className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
            <Badge variant={priorityColors[ticket.priority] ?? "default"} className="text-[10px]">{ticket.priority}</Badge>
            <Badge variant="outline" className="text-[10px]">{ticket.category}</Badge>
          </div>
        </div>

        {(ticket.description || ticket.platform) && (
          <div className="border-b bg-muted/20 px-4 py-2 text-xs text-muted-foreground">
            {ticket.description && <p className="line-clamp-3 whitespace-pre-wrap">{ticket.description}</p>}
            {ticket.platform && <p className="mt-1 font-mono text-[10px]">via {ticket.platform}</p>}
          </div>
        )}

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {isLoading ? (
            <div className="flex h-full items-center justify-center"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
          ) : messages && messages.length > 0 ? (
            messages.map((msg) => <ChatBubble key={msg.id} message={msg} isAdmin={msg.sender_type === "admin"} />)
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-muted-foreground">No messages yet. Start the conversation.</div>
          )}
          <div ref={bottomRef} />
        </div>

        <div className="border-t p-3 space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {[
              { label: "Investigating", text: "Hi! We are looking into this right now and will update you shortly." },
              { label: "Need details", text: "Could you share a screenshot or steps to reproduce so we can resolve this faster?" },
              { label: "Fixed", text: "Good news — this has been resolved! Please refresh your workspace and let us know if you need anything else." },
              { label: "Feature logged", text: "Thank you for the suggestion! We've logged this feature request with our product team." },
            ].map((c) => (
              <button
                key={c.label}
                type="button"
                onClick={() => setText(c.text)}
                className="rounded-md border bg-muted/50 px-2 py-0.5 text-[11px] text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
              >
                {c.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <Input
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Type a message..."
              className="flex-1"
              disabled={sending}
            />
            {ticket.email && (
              <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground whitespace-nowrap cursor-pointer select-none" title="Send email notification to user for this message">
                <input
                  type="checkbox"
                  checked={notifyUser}
                  onChange={(e) => setNotifyUser(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-border"
                />
                <span>Email user</span>
              </label>
            )}
            <Button size="icon" onClick={handleSend} disabled={!text.trim() || sending}>
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </Button>
          </div>
        </div>
      </div>
    </div>
    </Portal>
  );
}

function ChatBubble({ message, isAdmin }: { message: SupportMessage; isAdmin: boolean }) {
  const isSystem = message.message.startsWith("📺") || message.message.startsWith("🕹️") || message.message.startsWith("🔔");
  if (isSystem) {
    return (
      <div className="flex justify-center">
        <div className="rounded-full bg-muted px-4 py-1.5 text-xs italic text-muted-foreground">
          {message.message.replace(/^[^\s]+\s/, "")}
        </div>
      </div>
    );
  }
  return (
    <div className={`flex ${isAdmin ? "justify-end" : "justify-start"}`}>
      <div className={`flex max-w-[80%] gap-2 ${isAdmin ? "flex-row-reverse" : ""}`}>
        <Avatar className="h-7 w-7 shrink-0">
          <AvatarFallback className="text-[9px]">{initialsFromName(message.sender_name)}</AvatarFallback>
        </Avatar>
        <div>
          <div className={`rounded-2xl px-3 py-2 text-sm ${isAdmin ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
            {message.message}
          </div>
          <p className={`mt-0.5 text-[10px] text-muted-foreground ${isAdmin ? "text-right" : "text-left"}`}>
            {message.sender_name} · {formatRelativeTime(message.created_at)}
          </p>
        </div>
      </div>
    </div>
  );
}

export function Support() {
  const { user: admin } = useAuth();
  const { data: tickets, isLoading, refetch, isFetching } = useSupportTickets();
  const { data: admins } = useAdminUsers();
  const updateStatus = useUpdateTicketStatus();
  const [activeTicket, setActiveTicket] = useState<SupportTicket | null>(null);
  const [tab, setTab] = useState<StatusTab>("all");
  const [query, setQuery] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [unassignedOnly, setUnassignedOnly] = useState(false);
  const [urgentFirst, setUrgentFirst] = useState(true);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  useRealtimeInvalidate(["admin", "support-tickets"], "support_tickets", "*");

  const adminNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const a of (admins as DbAdminUser[] | undefined) || []) map.set(a.id, a.name);
    return map;
  }, [admins]);

  const tabCounts = useMemo(() => {
    const list = tickets || [];
    return {
      all: list.length,
      open: list.filter((t) => t.status === "open").length,
      in_progress: list.filter((t) => t.status === "in_progress").length,
      pending: list.filter((t) => t.status === "pending").length,
      resolved: list.filter((t) => t.status === "resolved").length,
      closed: list.filter((t) => t.status === "closed").length,
    };
  }, [tickets]);

  const categories = useMemo(() => {
    const set = new Set<string>(["feature", "bug", "technical", "billing", "integrations", "account"]);
    for (const t of tickets || []) {
      if (t.category) set.add(t.category);
    }
    return Array.from(set);
  }, [tickets]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = (tickets || []).filter((t) => {
      if (tab !== "all" && t.status !== tab) return false;
      if (priorityFilter !== "all" && t.priority !== priorityFilter) return false;
      if (categoryFilter !== "all" && t.category !== categoryFilter) return false;
      if (unassignedOnly && t.assigned_to) return false;
      if (!q) return true;
      return (
        t.subject.toLowerCase().includes(q) ||
        (t.email || "").toLowerCase().includes(q) ||
        (t.user_name || "").toLowerCase().includes(q) ||
        (t.ticket_number || "").toLowerCase().includes(q)
      );
    });
    if (urgentFirst) {
      list.sort((a, b) => (PRIORITY_RANK[a.priority] ?? 9) - (PRIORITY_RANK[b.priority] ?? 9)
        || +new Date(b.last_update) - +new Date(a.last_update));
    }
    return list;
  }, [tickets, tab, query, priorityFilter, categoryFilter, unassignedOnly, urgentFirst]);

  async function handleQuickResolve(ticket: SupportTicket) {
    setResolvingId(ticket.id);
    try {
      await updateStatus.mutateAsync({
        id: ticket.id,
        status: "resolved",
        assignedTo: ticket.assigned_to ?? admin?.id,
      });
      toast.success(`Resolved "${ticket.subject}"`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update ticket");
    } finally {
      setResolvingId(null);
    }
  }

  if (isLoading) return <div className="p-6"><PageHeader title="Support Tickets" description="Manage customer support with live chat" /><LoadingState count={5} /></div>;

  const activeTabLabel = tab === "all" ? "All tickets" : `${tab.replace("_", " ").replace(/^\w/, (c) => c.toUpperCase())} queue`;

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6">
      <PageHeader
        title="Support Tickets"
        description="Triage customer requests, inspect details, and respond in live chat"
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              onClick={() => {
                const rows = visible.map((t) => [
                  t.ticket_number || t.id,
                  t.subject.replace(/"/g, '""'),
                  t.category,
                  t.priority,
                  t.status,
                  t.email || "",
                  t.created_at,
                ].map((v) => `"${String(v)}"`).join(","));
                const csv = ["Ticket,Subject,Category,Priority,Status,Email,Created", ...rows].join("\n");
                const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download = `noska-support-tickets-${new Date().toISOString().slice(0, 10)}.csv`;
                a.click();
                URL.revokeObjectURL(url);
                toast.success(`Exported ${visible.length} tickets`);
              }}
              title="Export visible tickets to CSV"
            >
              <Download className="mr-1.5 h-3.5 w-3.5" /> Export CSV
            </Button>
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => { void refetch(); toast.success("Refreshed"); }} disabled={isFetching}>
              <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} /> Refresh
            </Button>
          </div>
        }
      />

      {/* Folder-tabbed triage workspace */}
      <div className="rounded-3xl border border-border/70 bg-muted/30 p-3 sm:p-5">
        <div className="flex flex-wrap items-end gap-1.5 px-1">
          {STATUS_TABS.map((s) => {
            const isActive = tab === s;
            const count = tabCounts[s];
            const label = s === "all" ? "All tickets" : s === "in_progress" ? "In progress" : s.charAt(0).toUpperCase() + s.slice(1);
            return (
              <button
                key={s}
                type="button"
                onClick={() => setTab(s)}
                className={`group inline-flex items-center gap-2 rounded-t-2xl px-4 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-card text-foreground shadow-xs border border-b-0 border-border/80 relative z-10 -mb-px pb-3"
                    : "text-muted-foreground hover:bg-card/60 hover:text-foreground"
                }`}
              >
                <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] ${
                  isActive ? "bg-primary/12 text-primary" : "bg-muted text-muted-foreground"
                }`}>
                  {s === "resolved" ? <CheckCircle2 className="h-3.5 w-3.5" /> : s === "in_progress" ? <Clock className="h-3.5 w-3.5" /> : <Inbox className="h-3.5 w-3.5" />}
                </span>
                <span>{label}</span>
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                  isActive ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                }`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Active folder sheet */}
        <div className="rounded-2xl rounded-tl-none border border-border/80 bg-card p-4 sm:p-6 shadow-xs">
          <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-base font-semibold tracking-tight text-foreground">{activeTabLabel}</h2>
              <p className="text-xs text-muted-foreground">
                Showing <span className="font-medium tabular-nums text-foreground">{visible.length}</span> matching requests
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-56">
                <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search subject, email, NSK-…"
                  className="h-8 pl-8 text-xs"
                />
              </div>
              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger className="h-8 w-[140px] text-xs capitalize">
                  <SelectValue placeholder="Category" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All categories</SelectItem>
                  {categories.map((c) => (
                    <SelectItem key={c} value={c} className="capitalize">{c.replace(/_/g, " ")}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={priorityFilter} onValueChange={setPriorityFilter}>
                <SelectTrigger className="h-8 w-[128px] text-xs">
                  <SelectValue placeholder="Priority" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All priorities</SelectItem>
                  <SelectItem value="urgent">Urgent</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="low">Low</SelectItem>
                </SelectContent>
              </Select>
              <Button
                variant={urgentFirst ? "secondary" : "outline"}
                size="sm"
                className="h-8 text-xs"
                onClick={() => setUrgentFirst((v) => !v)}
                title="Sort urgent tickets first"
              >
                <ArrowUpNarrowWide className="mr-1 h-3.5 w-3.5" /> Urgent first
              </Button>
              <Button
                variant={unassignedOnly ? "secondary" : "outline"}
                size="sm"
                className="h-8 text-xs"
                onClick={() => setUnassignedOnly((v) => !v)}
                title="Show unassigned tickets only"
              >
                <UserX className="mr-1 h-3.5 w-3.5" /> Unassigned
              </Button>
            </div>
          </div>

          {visible.length > 0 ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {visible.map((ticket) => {
                const assignee = ticket.assigned_to ? adminNameById.get(ticket.assigned_to) || "Unknown admin" : null;
                const isDone = ticket.status === "resolved" || ticket.status === "closed";
                const createdLabel = new Date(ticket.created_at).toLocaleDateString("en-US", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                });
                const priorityTone =
                  ticket.priority === "urgent"
                    ? "bg-destructive/12 text-destructive border-destructive/20"
                    : ticket.priority === "high"
                    ? "bg-amber-500/12 text-amber-700 border-amber-500/20"
                    : ticket.priority === "medium"
                    ? "bg-indigo-500/10 text-indigo-700 border-indigo-500/20"
                    : "bg-emerald-500/10 text-emerald-700 border-emerald-500/20";

                return (
                  <div
                    key={ticket.id}
                    className="flex flex-col justify-between rounded-2xl border border-border/80 bg-background/60 p-4 transition-[box-shadow,border-color] hover:border-border hover:shadow-sm"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Avatar className="h-8 w-8 shrink-0 border border-border/60">
                            <AvatarFallback className="bg-muted text-xs font-semibold text-foreground">
                              {initialsFromName(ticket.user_name || ticket.email || "U")}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-foreground">
                              {ticket.user_name || ticket.email || "Anonymous"}
                            </p>
                            <p className="truncate font-mono text-[11px] text-muted-foreground">
                              {ticket.ticket_number || ticket.id.slice(0, 8)}
                            </p>
                          </div>
                        </div>
                        <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-medium capitalize ${priorityTone}`}>
                          {ticket.priority}
                        </span>
                      </div>

                      <div className="mt-3.5 grid grid-cols-2 gap-2">
                        <div className="rounded-xl bg-muted/55 px-3 py-2">
                          <p className="text-[11px] text-muted-foreground">Category</p>
                          <p className="mt-0.5 truncate text-xs font-semibold capitalize text-foreground">
                            {(ticket.category || "general").replace(/_/g, " ")}
                          </p>
                        </div>
                        <div className="rounded-xl bg-muted/55 px-3 py-2">
                          <p className="text-[11px] text-muted-foreground">Created</p>
                          <p className="mt-0.5 truncate text-xs font-semibold tabular-nums text-foreground">
                            {createdLabel}
                          </p>
                        </div>
                      </div>

                      <div className="mt-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="truncate text-sm font-semibold text-foreground">{ticket.subject}</h3>
                          <Badge variant={statusColors[ticket.status] ?? "secondary"} className="shrink-0 text-[10px] capitalize">
                            {ticket.status.replace("_", " ")}
                          </Badge>
                        </div>
                        <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                          {ticket.email ? `${ticket.email} — ` : ""}
                          {ticket.replies} {ticket.replies === 1 ? "reply" : "replies"}, updated {formatRelativeTime(ticket.last_update)}
                          {assignee ? `, assigned to ${assignee}` : ", unassigned"}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="h-9 flex-1 rounded-xl text-xs font-medium"
                        onClick={() => setActiveTicket(ticket)}
                      >
                        <MessageSquare className="mr-1.5 h-3.5 w-3.5" /> View details
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={isDone || resolvingId === ticket.id}
                        className="h-9 flex-1 rounded-xl bg-foreground text-xs font-medium text-background hover:bg-foreground/90 disabled:opacity-55"
                        onClick={() => { void handleQuickResolve(ticket); }}
                      >
                        {resolvingId === ticket.id ? (
                          <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                        )}
                        {isDone ? "Resolved" : "Mark resolved"}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyState
              title={(tickets || []).length === 0 ? "No support tickets" : "No tickets match"}
              description={(tickets || []).length === 0
                ? "Support tickets will appear here once customers submit them."
                : "Try a different search or filter."}
            />
          )}
        </div>
      </div>

      {activeTicket && (
        <ChatPanel
          ticket={activeTicket}
          adminNameById={adminNameById}
          onClose={() => setActiveTicket(null)}
        />
      )}
      <AssignMeHint />
    </div>
  );
}

/** Small helper row under the queue — keeps the "assign to me" flow discoverable. */
function AssignMeHint() {
  const { user } = useAuth();
  if (!user) return null;
  return (
    <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
      <UserPlus className="h-3.5 w-3.5" />
      Signed in as {user.name} — opening a chat and replying auto-assigns open tickets to you.
    </p>
  );
}
