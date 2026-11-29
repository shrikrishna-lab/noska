import { useState, type ChangeEvent } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { PageHeader } from "@/components/ui/PageHeader";
import { LoadingState } from "@/components/ui/LoadingState";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { adminApi } from "@/lib/admin-api";
import { SUPABASE_ENABLED } from "@/lib/supabase";
import { RotateCcw, RefreshCw, History, Camera, Upload, FileText, CheckCircle2 } from "lucide-react";
import toast from "react-hot-toast";

interface ParsedBackup {
  exportedAt?: string;
  tables: string[];
  data: Record<string, Array<Record<string, unknown>>>;
}

export function DatabaseRollback() {
  const qc = useQueryClient();
  const [message, setMessage] = useState<string | null>(null);
  const [uploadedBackup, setUploadedBackup] = useState<ParsedBackup | null>(null);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["admin", "database", "snapshots"],
    queryFn: async () => {
      if (!SUPABASE_ENABLED) return { snapshots: [], pageVersions: [], auditLogs: [] };
      return adminApi.database.listSnapshots(25);
    },
  });

  const restoreTableMut = useMutation({
    mutationFn: async (vars: { table: string; rows: Array<Record<string, unknown>>; snapshotName: string }) => {
      return adminApi.database.restoreSnapshot(vars.table, vars.rows, vars.snapshotName);
    },
    onSuccess: (res) => {
      const msg = `Rolled back public.${res.table} (${res.count} rows restored).`;
      setMessage(msg);
      toast.success(msg);
      qc.invalidateQueries({ queryKey: ["admin", "database"] });
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : "Table rollback failed";
      setMessage(msg);
      toast.error(msg);
    },
  });

  const rollbackVersionMut = useMutation({
    mutationFn: async (versionId: string) => adminApi.database.rollbackPageVersion(versionId),
    onSuccess: (res) => {
      const msg = `Rolled back page "${res.page?.title || res.page?.id}" to selected version.`;
      setMessage(msg);
      toast.success(msg);
      qc.invalidateQueries({ queryKey: ["admin", "database"] });
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : "Version rollback failed";
      setMessage(msg);
      toast.error(msg);
    },
  });

  const handleBackupUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { exportedAt?: string; data?: Record<string, Array<Record<string, unknown>>> };
      if (!parsed?.data || typeof parsed.data !== "object") {
        throw new Error("Invalid Noska backup JSON (missing data object).");
      }
      const tables = Object.keys(parsed.data);
      setUploadedBackup({ exportedAt: parsed.exportedAt, tables, data: parsed.data });
      toast.success(`Loaded backup with ${tables.length} tables`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to parse backup file");
    } finally {
      e.target.value = "";
    }
  };

  const restoreAllTables = async (dataMap: Record<string, Array<Record<string, unknown>>>, label: string) => {
    for (const [table, rows] of Object.entries(dataMap)) {
      if (Array.isArray(rows) && rows.length > 0) {
        await restoreTableMut.mutateAsync({ table, rows, snapshotName: label });
      }
    }
  };

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div className="rounded-3xl border border-border/80 bg-stone-100/75 dark:bg-stone-900/40 p-5 sm:p-6 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Database Rollback &amp; Restore</h1>
          <p className="mt-1 text-sm text-muted-foreground">Roll back live database tables from saved snapshots, uploaded .json backups, or row version history</p>
        </div>
        <Button variant="outline" size="sm" className="h-9 rounded-full bg-background px-4 text-xs" onClick={() => refetch()}>
          <RefreshCw className="mr-1.5 h-3.5 w-3.5" />Refresh
        </Button>
      </div>

      {message && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-sm">
          <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-2.5 text-sm text-destructive">
          {error instanceof Error ? error.message : "Failed to load rollback data"}
        </div>
      )}

      {isLoading ? (
        <LoadingState count={4} />
      ) : (
        <Tabs defaultValue="snapshots" className="space-y-4">
          <TabsList>
            <TabsTrigger value="snapshots">Saved DB Snapshots ({data?.snapshots.length ?? 0})</TabsTrigger>
            <TabsTrigger value="upload">Restore Backup File (.json)</TabsTrigger>
            <TabsTrigger value="versions">Row Version History ({data?.pageVersions.length ?? 0})</TabsTrigger>
            <TabsTrigger value="audit">DB Mutation Trail ({data?.auditLogs.length ?? 0})</TabsTrigger>
          </TabsList>

          <TabsContent value="snapshots" className="space-y-4">
            {data?.snapshots && data.snapshots.length > 0 ? (
              data.snapshots.map((snap) => {
                const snapData = snap.metadata?.data ?? {};
                const tables = Object.keys(snapData);
                const label = snap.metadata?.name || snap.target_id || snap.id;
                return (
                  <Card key={snap.id}>
                    <CardHeader className="flex flex-row items-center justify-between gap-3">
                      <div>
                        <CardTitle className="text-sm font-medium flex items-center gap-2">
                          <Camera className="h-4 w-4 text-muted-foreground" />
                          {label}
                        </CardTitle>
                        <p className="text-xs text-muted-foreground mt-1">
                          {new Date(snap.created_at).toLocaleString()} · {snap.metadata?.totalRows ?? 0} rows across {tables.length} tables
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={restoreTableMut.isPending || tables.length === 0}
                        onClick={() => restoreAllTables(snapData, label)}
                      >
                        <RotateCcw className="h-3.5 w-3.5 mr-1" />Rollback All Tables
                      </Button>
                    </CardHeader>
                    <CardContent className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {tables.map((t) => {
                        const rows = snapData[t] ?? [];
                        return (
                          <div key={t} className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs">
                            <div>
                              <p className="font-mono font-semibold">{t}</p>
                              <p className="text-muted-foreground">{rows.length} rows</p>
                            </div>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={restoreTableMut.isPending || rows.length === 0}
                              onClick={() => restoreTableMut.mutate({ table: t, rows, snapshotName: label })}
                            >
                              <RotateCcw className="h-3 w-3 mr-1" />Rollback
                            </Button>
                          </div>
                        );
                      })}
                    </CardContent>
                  </Card>
                );
              })
            ) : (
              <Card>
                <CardContent className="py-10 text-center text-sm text-muted-foreground">
                  No saved DB snapshots yet. Go to <strong>Backup & Export</strong> and click <strong>Save Live Snapshot</strong> before making changes.
                </CardContent>
              </Card>
            )}
          </TabsContent>

          <TabsContent value="upload" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium flex items-center gap-2">
                  <Upload className="h-4 w-4 text-muted-foreground" />
                  Upload Backup JSON to Roll Back Tables
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={handleBackupUpload}
                  className="block w-full text-sm text-muted-foreground file:mr-4 file:rounded-md file:border file:bg-secondary file:px-3 file:py-1.5 file:text-xs file:font-medium"
                />
                {uploadedBackup && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <p className="text-xs text-muted-foreground">
                        Exported: {uploadedBackup.exportedAt ? new Date(uploadedBackup.exportedAt).toLocaleString() : "Unknown"} · {uploadedBackup.tables.length} tables
                      </p>
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={restoreTableMut.isPending}
                        onClick={() => restoreAllTables(uploadedBackup.data, "uploaded_json_backup")}
                      >
                        <RotateCcw className="h-3.5 w-3.5 mr-1" />Restore All Tables
                      </Button>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {uploadedBackup.tables.map((t) => {
                        const rows = uploadedBackup.data[t] ?? [];
                        return (
                          <div key={t} className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs">
                            <div>
                              <p className="font-mono font-semibold">{t}</p>
                              <p className="text-muted-foreground">{rows.length} rows</p>
                            </div>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={restoreTableMut.isPending || rows.length === 0}
                              onClick={() => restoreTableMut.mutate({ table: t, rows, snapshotName: "uploaded_json_backup" })}
                            >
                              <RotateCcw className="h-3 w-3 mr-1" />Restore
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="versions">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium flex items-center gap-2">
                  <FileText className="h-4 w-4 text-muted-foreground" />
                  Database Page Version Snapshots ({data?.pageVersions.length ?? 0})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 max-h-[460px] overflow-y-auto">
                {data?.pageVersions && data.pageVersions.length > 0 ? (
                  data.pageVersions.map((v) => (
                    <div key={v.id} className="flex items-center justify-between rounded-lg border p-3 gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{v.title || "Untitled"}</p>
                        <p className="text-[11px] text-muted-foreground font-mono truncate">
                          page: {v.page_id} · {new Date(v.created_at).toLocaleString()}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={rollbackVersionMut.isPending}
                        onClick={() => rollbackVersionMut.mutate(v.id)}
                      >
                        <RotateCcw className="h-3.5 w-3.5 mr-1" />Rollback Version
                      </Button>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-muted-foreground py-6 text-center">No row version snapshots recorded yet.</p>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="audit">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium flex items-center gap-2">
                  <History className="h-4 w-4 text-muted-foreground" />
                  Recent Database Mutation Audit Trail ({data?.auditLogs.length ?? 0})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 max-h-[460px] overflow-y-auto">
                {data?.auditLogs && data.auditLogs.length > 0 ? (
                  data.auditLogs.map((log) => (
                    <div key={log.id} className="rounded-lg border p-2.5 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="secondary">{log.action}</Badge>
                        <span className="text-muted-foreground">{new Date(log.created_at).toLocaleString()}</span>
                      </div>
                      <p className="text-muted-foreground font-mono truncate">
                        {log.target_type}: {log.target_id} {log.admin_email ? `· ${log.admin_email}` : ""}
                      </p>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-muted-foreground py-6 text-center">No audit entries found.</p>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
