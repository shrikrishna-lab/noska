import { useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { RefreshCw, Bot, Activity, Shield, PlayCircle, CheckSquare, ScrollText, Check, XCircle } from "lucide-react";
import toast from "react-hot-toast";
import { fetchAgentsOverview } from "@/lib/platform-queries";
import { adminApi } from "@/lib/admin-api";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

const TABS = [
  { id: "registered", path: "/agents/registered", label: "Registered Agents", icon: Bot },
  { id: "activity", path: "/agents/activity", label: "Agent Activity", icon: Activity },
  { id: "permissions", path: "/agents/permissions", label: "Agent Permissions", icon: Shield },
  { id: "execution", path: "/agents/execution", label: "Task Execution", icon: PlayCircle },
  { id: "approvals", path: "/agents/approvals", label: "Approval Queue", icon: CheckSquare },
  { id: "logs", path: "/agents/logs", label: "Agent Logs", icon: ScrollText },
] as const;

export default function AgentManagement() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const activeTab = TABS.find((t) => pathname.endsWith(`/${t.id}`) || pathname === t.path)?.id ?? "registered";

  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["platform", "agents_overview"],
    queryFn: fetchAgentsOverview,
  });

  const automations = (data?.automations ?? []) as Array<Record<string, unknown>>;
  const agentRuns = (data?.agentRuns ?? []) as Array<Record<string, unknown>>;
  const runEvents = (data?.runEvents ?? []) as Array<Record<string, unknown>>;
  const settings = (data?.executionSettings ?? []) as Array<Record<string, unknown>>;
  const queue = (data?.eventQueue ?? []) as Array<Record<string, unknown>>;
  const approvalRuns = agentRuns.filter((r) => String(r.status || "").toLowerCase().includes("approval") || String(r.status || "").toLowerCase() === "paused");

  const updateRunStatus = async (id: string, status: string) => {
    try {
      await adminApi.platform.agentUpdateRunStatus(id, status);
      toast.success(`Run marked as ${status}`);
      refetch();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update run");
    }
  };

  const toggleAutomation = async (id: string, enabled: boolean) => {
    try {
      await adminApi.platform.agentToggleAutomation(id, !enabled);
      toast.success(`Automation ${!enabled ? "enabled" : "paused"}`);
      refetch();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update automation");
    }
  };

  const activeAutomations = automations.filter((a) => Boolean(a.enabled)).length;

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div className="rounded-3xl border border-border/80 bg-gradient-to-br from-amber-50/80 via-card to-stone-50 dark:from-amber-950/25 dark:via-card dark:to-card p-6 shadow-xs space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">Agent Management</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Registered agents, execution permissions, live runs, approval queue, and event logs
            </p>
          </div>
          <Button variant="outline" size="sm" className="h-9 rounded-full bg-background/90 px-4 text-xs" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-2xl bg-zinc-900 px-4 py-3 text-white">
            <p className="text-[11px] text-white/70">Registered Agents</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{automations.length}</p>
          </div>
          <div className="rounded-2xl bg-amber-300 px-4 py-3 text-zinc-950">
            <p className="text-[11px] text-zinc-800">Active Automations</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{activeAutomations}</p>
          </div>
          <div className="rounded-2xl border border-border/70 bg-background/85 px-4 py-3">
            <p className="text-[11px] text-muted-foreground">Recent Runs</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">{agentRuns.length}</p>
          </div>
          <div className="rounded-2xl border border-border/70 bg-background/85 px-4 py-3">
            <p className="text-[11px] text-muted-foreground">Execution Queue</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">{queue.length}</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {TABS.map((t) => (
            <Button
              key={t.id}
              variant={activeTab === t.id ? "default" : "outline"}
              size="sm"
              className="h-8 rounded-full text-xs"
              onClick={() => navigate(t.path)}
            >
              <t.icon className="mr-1.5 h-3.5 w-3.5" />
              {t.label}
            </Button>
          ))}
        </div>
      </div>

      {isLoading && <p className="text-sm text-muted-foreground">Loading agent telemetry...</p>}

      {!isLoading && activeTab === "registered" && (
        <Card>
          <CardHeader><CardTitle className="text-sm">Registered Automations & Agents ({automations.length})</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            {automations.length === 0 && <p className="text-muted-foreground">No persisted automations or agents found.</p>}
            {automations.map((a) => (
              <div key={String(a.id)} className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <p className="font-semibold">{String(a.name ?? a.title ?? "Agent")}</p>
                  <p className="text-muted-foreground">{String(a.description ?? "No description")} · Trigger: {String(a.trigger_type ?? "manual")}</p>
                </div>
                <Button size="sm" variant={a.enabled ? "default" : "outline"} onClick={() => toggleAutomation(String(a.id), Boolean(a.enabled))}>
                  {a.enabled ? "Active" : "Paused"}
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {!isLoading && activeTab === "activity" && (
        <Card>
          <CardHeader><CardTitle className="text-sm">Recent Agent Runs ({agentRuns.length})</CardTitle></CardHeader>
          <CardContent className="max-h-[520px] space-y-2 overflow-y-auto text-xs">
            {agentRuns.length === 0 && <p className="text-muted-foreground">No agent runs recorded.</p>}
            {agentRuns.map((r) => (
              <div key={String(r.id)} className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <p className="font-semibold">{String(r.goal ?? r.source_id ?? r.id)}</p>
                  <p className="text-muted-foreground">{String(r.source_kind ?? "ai")} · {r.started_at ? new Date(String(r.started_at)).toLocaleString() : ""}</p>
                </div>
                <Badge variant={String(r.status) === "completed" ? "default" : String(r.status) === "failed" ? "destructive" : "outline"}>
                  {String(r.status ?? "unknown")}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {!isLoading && activeTab === "permissions" && (
        <Card>
          <CardHeader><CardTitle className="text-sm">Workspace Execution Settings & Permissions ({settings.length})</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            {settings.length === 0 && <p className="text-muted-foreground">Using default workspace execution policy (FULL_AUTO_PERMISSIONS for interactive chat, approval-gated for external/delete).</p>}
            {settings.map((s, i) => (
              <div key={String(s.id ?? i)} className="rounded-lg border p-3 font-mono">
                {JSON.stringify(s)}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {!isLoading && activeTab === "execution" && (
        <Card>
          <CardHeader><CardTitle className="text-sm">Event & Task Execution Queue ({queue.length})</CardTitle></CardHeader>
          <CardContent className="max-h-[520px] space-y-2 overflow-y-auto text-xs">
            {queue.length === 0 && <p className="text-muted-foreground">Task execution queue is empty.</p>}
            {queue.map((qItem, i) => (
              <div key={String(qItem.id ?? i)} className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <p className="font-mono font-semibold">{String(qItem.event_type ?? "task")}</p>
                  <p className="text-muted-foreground">{JSON.stringify(qItem.payload ?? {}).slice(0, 160)}</p>
                </div>
                <Badge variant="outline">{String(qItem.status ?? "queued")}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {!isLoading && activeTab === "approvals" && (
        <Card>
          <CardHeader><CardTitle className="text-sm">Pending Approval Queue ({approvalRuns.length})</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            {approvalRuns.length === 0 && <p className="text-muted-foreground">No agent runs awaiting approval.</p>}
            {approvalRuns.map((r) => (
              <div key={String(r.id)} className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <p className="font-semibold">{String(r.goal ?? r.id)}</p>
                  <p className="text-muted-foreground">Status: {String(r.status)}</p>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => updateRunStatus(String(r.id), "completed")}><Check className="mr-1 h-3.5 w-3.5" /> Approve</Button>
                  <Button size="sm" variant="destructive" onClick={() => updateRunStatus(String(r.id), "cancelled")}><XCircle className="mr-1 h-3.5 w-3.5" /> Reject</Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {!isLoading && activeTab === "logs" && (
        <Card>
          <CardHeader><CardTitle className="text-sm">Agent Run Event Logs ({runEvents.length})</CardTitle></CardHeader>
          <CardContent className="max-h-[520px] space-y-2 overflow-y-auto text-xs">
            {runEvents.length === 0 && <p className="text-muted-foreground">No agent run events recorded.</p>}
            {runEvents.map((ev, i) => (
              <div key={String(ev.id ?? i)} className="rounded-lg border p-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-semibold">{String(ev.event_type ?? ev.type ?? "event")}</span>
                  <span className="text-muted-foreground">{ev.created_at ? new Date(String(ev.created_at)).toLocaleString() : ""}</span>
                </div>
                <p className="mt-1 text-muted-foreground">Run: {String(ev.run_id ?? "—")} · Step: {String(ev.step ?? "—")}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
