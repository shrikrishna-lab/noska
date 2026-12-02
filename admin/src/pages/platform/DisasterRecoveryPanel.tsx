import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  DatabaseBackup,
  ExternalLink,
  History,
  Lock,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Siren,
  Sparkles,
} from "lucide-react";
import toast from "react-hot-toast";
import { adminApi } from "@/lib/admin-api";
import { useAuth } from "@/lib/auth";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface DrOverviewData {
  projectRef: string;
  backupStatus: {
    live: boolean;
    pitrEnabled: boolean | null;
    walgEnabled: boolean | null;
    backups: Array<{ id?: string; status?: string; inserted_at?: string }>;
    earliestRestorablePoint: string | null;
    lastSuccessfulBackupAt: string | null;
    note: string;
  };
  stagingConfigured: boolean;
  alertsConfig: {
    sentryConfigured: boolean;
    posthogConfigured: boolean;
    thresholds: Array<{ source: string; rule: string; wired: boolean }>;
  };
  deletedLedgerCount: number;
  snapshots: Array<{ id: string; created_at: string; admin_email?: string; metadata?: { name?: string; totalRows?: number; tables?: string[] } }>;
  requests: Array<{
    id: string;
    snapshot_id: string;
    snapshot_name: string;
    target_env: "staging" | "production";
    status: string;
    requested_by_email: string;
    approved_by_email?: string | null;
    staging_dry_run_id?: string | null;
    resurrection_flagged?: Array<{ table: string; rowId: string; matchedDeletedId: string; reason: string }>;
    created_at: string;
  }>;
  drills: Array<{
    id: string;
    drill_type: string;
    target_env: string;
    snapshot_name?: string | null;
    status: string;
    duration_ms: number;
    resurrection_blocked_count: number;
    notes?: string | null;
    triggered_by_email: string;
    created_at: string;
  }>;
  recentMigrations: Array<{ version: string }>;
}

const SEV_LEVELS = [
  { level: "SEV1", summary: "Platform down for all users — immediate response", tone: "bg-rose-50 border-rose-200 text-rose-900" },
  { level: "SEV2", summary: "Feature broken for subset of users — respond within 1 hour", tone: "bg-amber-50 border-amber-200 text-amber-900" },
  { level: "SEV3", summary: "Minor issue, no user impact — respond within 24 hours", tone: "bg-slate-50 border-slate-200 text-slate-800" },
];

const RUNBOOK_STEPS = [
  { step: "1. Check System Health dashboard", to: "/monitoring/infrastructure" },
  { step: "2. Check Sentry for error spikes", to: "/monitoring/errors" },
  { step: "3. Check Supabase project status page", href: "https://status.supabase.com" },
  { step: "4. Check Vercel deployment status", to: "/monitoring/deployments" },
  { step: "5. Review recent deployments for problematic changes", to: "/monitoring/deployments" },
  { step: "6. Rollback if issue is deployment-related (vercel rollback)" },
  { step: "7. Restore database from backup if data corruption" },
  { step: "8. Notify users if SEV1 incident", to: "/broadcasts" },
];

export function DisasterRecoveryPanel() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [selectedSnapshotId, setSelectedSnapshotId] = useState("");
  const [targetEnv, setTargetEnv] = useState<"staging" | "production">("staging");
  const [resurrectionAction, setResurrectionAction] = useState<"exclude" | "review_halt">("exclude");
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof adminApi.database.drPreviewRestore>> | null>(null);
  const [confirmInputs, setConfirmInputs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["platform", "dr_overview"],
    queryFn: () => adminApi.database.drOverview() as unknown as Promise<DrOverviewData>,
  });

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["platform", "dr_overview"] });
    void refetch();
  };

  const handlePreview = async () => {
    if (!selectedSnapshotId) return;
    setBusy("preview");
    try {
      const res = await adminApi.database.drPreviewRestore(selectedSnapshotId);
      setPreview(res);
      toast.success(`Diff computed (${res.flaggedResurrections.length} resurrection match(es))`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to preview restore");
    }
    setBusy(null);
  };

  const handleRequestRestore = async () => {
    if (!selectedSnapshotId) return;
    setBusy("request");
    try {
      const latestPassedDrill = (data?.drills ?? []).find((d) => d.status === "passed");
      await adminApi.database.drRequestRestore({
        snapshotId: selectedSnapshotId,
        targetEnv,
        resurrectionAction,
        stagingDryRunId: targetEnv === "production" ? latestPassedDrill?.id ?? null : null,
      });
      toast.success("Restore request created (awaiting second-admin approval)");
      refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to create restore request");
    }
    setBusy(null);
  };

  const handleApprove = async (requestId: string) => {
    setBusy(`approve-${requestId}`);
    try {
      await adminApi.database.drApproveRestore(requestId);
      toast.success("Restore request approved");
      refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Approval failed");
    }
    setBusy(null);
  };

  const handleExecute = async (requestId: string) => {
    const typed = confirmInputs[requestId] ?? "";
    setBusy(`exec-${requestId}`);
    try {
      const res = await adminApi.database.drExecuteRestore(requestId, typed);
      const total = Object.values(res.restoredTables).reduce((a, b) => a + b, 0);
      toast.success(`Restore executed (${total} rows restored, ${res.resurrectionBlocked.length} blocked)`);
      refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Restore execution failed");
    }
    setBusy(null);
  };

  const handleRunDrill = async () => {
    setBusy("drill");
    try {
      const res = await adminApi.database.drRunDrill("manual");
      const status = String((res.drill as { status?: string })?.status ?? "completed");
      toast.success(`Restore drill finished: ${status}`);
      refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Drill failed");
    }
    setBusy(null);
  };

  if (isLoading && !data) {
    return (
      <Card className="rounded-3xl">
        <CardContent className="p-8 text-sm text-muted-foreground">Loading live disaster recovery telemetry...</CardContent>
      </Card>
    );
  }

  const backup = data?.backupStatus;
  const snapshots = data?.snapshots ?? [];
  const drills = data?.drills ?? [];
  const lastDrill = drills[0] ?? null;

  return (
    <div className="space-y-6">
      {/* 1. Hero Live Telemetry Strip */}
      <div className="rounded-3xl border border-border/80 bg-[linear-gradient(135deg,rgba(20,18,16,0.97)_0%,rgba(10,10,12,0.99)_100%)] text-white p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-xl bg-white/10 border border-white/15">
                <DatabaseBackup className="h-4 w-4 text-amber-300" />
              </span>
              <h2 className="text-base font-semibold tracking-tight">Disaster Recovery &amp; Continuity</h2>
              <Badge
                variant="outline"
                className={
                  backup?.live
                    ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-300 text-[10px]"
                    : "border-amber-400/40 bg-amber-500/15 text-amber-300 text-[10px]"
                }
              >
                {backup?.live ? `Live · ${data?.projectRef}` : `Offline · ${data?.projectRef ?? "unknown"}`}
              </Badge>
            </div>
            <p className="text-xs text-zinc-400">{backup?.note ?? "Unknown backup status"}</p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              asChild
              className="h-8 rounded-full border-white/15 bg-white/5 text-xs text-zinc-200 hover:bg-white/10 hover:text-white"
            >
              <Link to="/database/backup">
                Create Snapshot <ArrowRight className="ml-1.5 h-3 w-3" />
              </Link>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={refresh}
              disabled={isFetching}
              className="h-8 rounded-full border-white/15 bg-white/5 text-xs text-zinc-200 hover:bg-white/10 hover:text-white"
            >
              <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
              Refresh
            </Button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
            <p className="text-[11px] font-medium text-zinc-400">Last Automated Backup</p>
            <p className="mt-1.5 text-sm font-semibold tabular-nums">
              {backup?.lastSuccessfulBackupAt ? new Date(backup.lastSuccessfulBackupAt).toLocaleString() : "None / Unknown"}
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
            <p className="text-[11px] font-medium text-zinc-400">PITR Status</p>
            <p className="mt-1.5 text-sm font-semibold">
              {backup?.pitrEnabled === true ? "Enabled" : backup?.pitrEnabled === false ? "Disabled / Unavailable" : "Unknown"}
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
            <p className="text-[11px] font-medium text-zinc-400">Earliest Restorable Point</p>
            <p className="mt-1.5 text-sm font-semibold tabular-nums">
              {backup?.earliestRestorablePoint ? new Date(backup.earliestRestorablePoint).toLocaleString() : "Unknown"}
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
            <p className="text-[11px] font-medium text-zinc-400">Last Restore Drill</p>
            <p className="mt-1.5 text-sm font-semibold tabular-nums">
              {lastDrill ? `${lastDrill.status.toUpperCase()} · ${new Date(lastDrill.created_at).toLocaleDateString()}` : "Never"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-[11px] text-zinc-400 pt-1">
          <span>
            Manual snapshots: <strong className="text-zinc-200 tabular-nums">{snapshots.length}</strong>
          </span>
          <span>
            Deletion ledger guarded: <strong className="text-zinc-200 tabular-nums">{data?.deletedLedgerCount ?? 0}</strong>
          </span>
          <span>
            Staging project:{" "}
            <strong className="text-zinc-200">{data?.stagingConfigured ? "Configured" : "Not configured (simulation drill)"}</strong>
          </span>
        </div>
      </div>

      {/* 2. Guided Restore Pipeline + Resurrection Guard + 2-Admin Gate */}
      <Card className="rounded-3xl border-border/80 shadow-xs">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-amber-500" />
            Guided Snapshot Restore &amp; Resurrection Guard
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-4">
            <Select value={selectedSnapshotId} onValueChange={setSelectedSnapshotId}>
              <SelectTrigger className="h-9 rounded-xl text-xs md:col-span-2">
                <SelectValue placeholder={snapshots.length ? "Select snapshot from admin_audit_log..." : "No snapshots yet — create one first"} />
              </SelectTrigger>
              <SelectContent>
                {snapshots.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.metadata?.name ?? s.id.slice(0, 8)} · {new Date(s.created_at).toLocaleString()} ({s.metadata?.totalRows ?? 0} rows)
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={targetEnv} onValueChange={(v) => setTargetEnv(v as "staging" | "production")}>
              <SelectTrigger className="h-9 rounded-xl text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="staging">Staging</SelectItem>
                <SelectItem value="production">Production (2-Admin Gate)</SelectItem>
              </SelectContent>
            </Select>

            <Select value={resurrectionAction} onValueChange={(v) => setResurrectionAction(v as "exclude" | "review_halt")}>
              <SelectTrigger className="h-9 rounded-xl text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="exclude">Exclude Deleted Rows</SelectItem>
                <SelectItem value="review_halt">Halt on Resurrection</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" className="rounded-full text-xs" onClick={handlePreview} disabled={!selectedSnapshotId || busy === "preview"}>
              <Sparkles className="mr-1.5 h-3.5 w-3.5" />
              Preview Diff &amp; Resurrection Guard
            </Button>
            <Button size="sm" className="rounded-full text-xs" onClick={handleRequestRestore} disabled={!selectedSnapshotId || busy === "request"}>
              <Lock className="mr-1.5 h-3.5 w-3.5" />
              Request {targetEnv === "production" ? "Production" : "Staging"} Restore
            </Button>
          </div>

          {preview && (
            <div className="rounded-2xl border p-4 space-y-3 bg-muted/25">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold">
                  Preview: {preview.snapshotName} ({new Date(preview.snapshotCreatedAt).toLocaleString()})
                </p>
                <Badge variant={preview.flaggedResurrections.length > 0 ? "destructive" : "secondary"} className="text-[10px]">
                  {preview.flaggedResurrections.length} deleted row(s) blocked from resurrection
                </Badge>
              </div>
              {preview.flaggedResurrections.length > 0 && (
                <div className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-900 space-y-1">
                  <p className="font-semibold">Resurrection Guard Matches:</p>
                  {preview.flaggedResurrections.slice(0, 10).map((f, idx) => (
                    <p key={`${f.table}-${f.rowId}-${idx}`} className="font-mono text-[11px]">
                      {f.table} · row={f.rowId} · matched={f.matchedDeletedId} ({f.reason})
                    </p>
                  ))}
                </div>
              )}
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b text-left text-muted-foreground">
                      <th className="py-1.5 pr-3">Table</th>
                      <th className="py-1.5 pr-3">Snapshot</th>
                      <th className="py-1.5 pr-3">Live</th>
                      <th className="py-1.5 pr-3">Writes After Snapshot</th>
                      <th className="py-1.5">Blocked</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.tableDiffs.map((t) => (
                      <tr key={t.table} className="border-b border-border/50">
                        <td className="py-1.5 pr-3 font-mono">{t.table}</td>
                        <td className="py-1.5 pr-3 tabular-nums">{t.snapshotRows}</td>
                        <td className="py-1.5 pr-3 tabular-nums">{t.liveRows}</td>
                        <td className="py-1.5 pr-3 tabular-nums">{t.writesAfterSnapshot}</td>
                        <td className="py-1.5 tabular-nums">{t.blockedResurrections}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {(data?.requests ?? []).length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-muted-foreground">Restore Approval Queue</p>
              {(data?.requests ?? []).map((req) => {
                const expectedPhrase = `RESTORE ${req.target_env.toUpperCase()} ${req.snapshot_name}`;
                const canSelfApprove = req.requested_by_email.toLowerCase() !== (user?.email ?? "").toLowerCase();
                return (
                  <div key={req.id} className="rounded-2xl border p-3.5 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold">{req.snapshot_name}</span>
                        <Badge variant="outline">{req.target_env}</Badge>
                        <Badge variant="secondary">{req.status}</Badge>
                      </div>
                      <span className="text-muted-foreground">
                        Requested by {req.requested_by_email}
                        {req.approved_by_email ? ` · Approved by ${req.approved_by_email}` : ""}
                      </span>
                    </div>
                    {req.status === "pending_approval" && (
                      <Button size="sm" variant="outline" className="rounded-full text-xs" disabled={!canSelfApprove || busy === `approve-${req.id}`} onClick={() => handleApprove(req.id)}>
                        <ShieldCheck className="mr-1.5 h-3.5 w-3.5" />
                        {canSelfApprove ? "Approve as Second Admin" : "Waiting for Second Admin"}
                      </Button>
                    )}
                    {req.status === "approved" && (
                      <div className="flex flex-wrap items-center gap-2">
                        <Input
                          className="h-8 max-w-sm rounded-xl text-xs font-mono"
                          placeholder={`Type: ${expectedPhrase}`}
                          value={confirmInputs[req.id] ?? ""}
                          onChange={(e) => setConfirmInputs((p) => ({ ...p, [req.id]: e.target.value }))}
                        />
                        <Button
                          size="sm"
                          variant="destructive"
                          className="rounded-full text-xs"
                          disabled={(confirmInputs[req.id] ?? "").trim() !== expectedPhrase || busy === `exec-${req.id}`}
                          onClick={() => handleExecute(req.id)}
                        >
                          Execute Restore
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 3. Restore Drills */}
      <Card className="rounded-3xl border-border/80 shadow-xs">
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <CardTitle className="text-sm flex items-center gap-2">
            <History className="h-4 w-4" />
            Restore Drills (Monthly Target · Quarterly Floor)
          </CardTitle>
          <Button size="sm" variant="outline" onClick={handleRunDrill} disabled={busy === "drill"} className="h-8 rounded-full text-xs">
            <Play className="mr-1.5 h-3.5 w-3.5" />
            Run Drill Now
          </Button>
        </CardHeader>
        <CardContent className="space-y-2 text-xs">
          {drills.length === 0 ? (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-amber-900">
              Last drill: <strong>never</strong>. Run a drill to verify snapshot integrity and the resurrection guard.
            </div>
          ) : (
            drills.slice(0, 8).map((d) => (
              <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border p-3">
                <div className="flex items-center gap-2">
                  <Badge variant={d.status === "passed" ? "secondary" : "destructive"} className="text-[10px]">
                    {d.status}
                  </Badge>
                  <span className="font-medium">{d.snapshot_name ?? "No snapshot"}</span>
                  <span className="text-muted-foreground">
                    · {d.target_env} · {d.duration_ms}ms · blocked {d.resurrection_blocked_count}
                  </span>
                </div>
                <span className="text-muted-foreground tabular-nums">{new Date(d.created_at).toLocaleString()}</span>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* 4. Runbook, Alerts & Migration Guardrails */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="rounded-3xl border-border/80 shadow-xs">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center gap-2">
              <Siren className="h-4 w-4 text-rose-500" />
              Incident Runbook (docs/disaster-recovery.md)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="space-y-1.5">
              {SEV_LEVELS.map((s) => (
                <div key={s.level} className={`rounded-xl border px-3 py-2 ${s.tone}`}>
                  <strong>{s.level}:</strong> {s.summary}
                </div>
              ))}
            </div>
            <div className="space-y-1">
              {RUNBOOK_STEPS.map((r) => (
                <div key={r.step} className="flex items-center justify-between rounded-xl border px-3 py-2">
                  <span>{r.step}</span>
                  {r.to && (
                    <Link to={r.to} className="font-medium text-primary hover:underline">
                      Open
                    </Link>
                  )}
                  {r.href && (
                    <a href={r.href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
                      Status <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-border/80 shadow-xs">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              Monitoring Alerts &amp; Migration Safety
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="space-y-1.5">
              {(data?.alertsConfig.thresholds ?? []).map((a) => (
                <div key={a.rule} className="flex items-center justify-between rounded-xl border px-3 py-2">
                  <span>
                    <strong>{a.source}:</strong> {a.rule}
                  </span>
                  <Badge variant={a.wired ? "secondary" : "outline"} className="text-[10px]">
                    {a.wired ? "Wired" : "Unconfigured"}
                  </Badge>
                </div>
              ))}
            </div>
            <div className="rounded-2xl border p-3.5 space-y-1.5 bg-muted/20">
              <p className="font-semibold flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                Migration Safety Rules
              </p>
              <p className="text-muted-foreground leading-relaxed">
                1. Never modify an already-applied migration. 2. Roll back only via a new reversing migration. 3. Never delete an applied migration from git.
              </p>
              <p className="text-[11px] font-mono text-muted-foreground pt-1">
                Latest applied: {(data?.recentMigrations ?? []).slice(0, 3).map((m) => m.version).join(", ") || "unknown"}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
