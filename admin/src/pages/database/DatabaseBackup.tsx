import { useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { adminApi } from "@/lib/admin-api";
import { SUPABASE_ENABLED } from "@/lib/supabase";
import { Download, HardDriveDownload, CheckCircle2, FileCode2, Camera } from "lucide-react";
import toast from "react-hot-toast";

const TABLE_GROUPS: Array<{ label: string; tables: string[] }> = [
  {
    label: "Core Data",
    tables: ["pages", "workspaces", "teams", "user_profiles", "feature_flags", "platform_settings"],
  },
  {
    label: "Auth, MCP & Agents",
    tables: ["oauth_apps", "user_api_keys", "noska_webhook_endpoints", "automations", "agent_execution_settings", "ai_kill_switches"],
  },
  {
    label: "Billing & Revenue",
    tables: ["billing_plans", "billing_subscriptions", "billing_config"],
  },
  {
    label: "CMS, Growth & Operations",
    tables: ["roadmap_items", "feedback", "support_tickets", "demo_requests", "audit_events", "landing_content", "email_templates", "changelog_entries", "blog_posts", "legal_pages"],
  },
];

const ALL_TABLES = TABLE_GROUPS.flatMap((g) => g.tables);

function sqlLiteral(val: unknown): string {
  if (val === null || val === undefined) return "NULL";
  if (typeof val === "number" || typeof val === "boolean") return String(val);
  if (typeof val === "object") return `'${JSON.stringify(val).replace(/'/g, "''")}'::jsonb`;
  return `'${String(val).replace(/'/g, "''")}'`;
}

const TABLE_CONFLICT_KEY: Record<string, string> = {
  agent_execution_settings: "user_id",
  billing_config: "key",
};

function buildSqlRestore(data: Record<string, Array<Record<string, unknown>>>): string {
  const lines: string[] = [
    `-- Noska Database Backup & Restore Script`,
    `-- Exported at ${new Date().toISOString()}`,
    `BEGIN;`,
    ``,
  ];
  for (const [table, rows] of Object.entries(data)) {
    if (!rows.length) continue;
    const conflictCol = TABLE_CONFLICT_KEY[table] ?? "id";
    lines.push(`-- Table: public.${table} (${rows.length} rows)`);
    for (const row of rows) {
      const cols = Object.keys(row);
      if (!cols.length) continue;
      const colList = cols.map((c) => `"${c}"`).join(", ");
      const valList = cols.map((c) => sqlLiteral(row[c])).join(", ");
      const updates = cols
        .filter((c) => c !== conflictCol)
        .map((c) => `"${c}" = EXCLUDED."${c}"`)
        .join(", ");
      lines.push(
        updates
          ? `INSERT INTO public."${table}" (${colList}) VALUES (${valList}) ON CONFLICT ("${conflictCol}") DO UPDATE SET ${updates};`
          : `INSERT INTO public."${table}" (${colList}) VALUES (${valList}) ON CONFLICT DO NOTHING;`,
      );
    }
    lines.push(``);
  }
  lines.push(`COMMIT;`);
  return lines.join("\n");
}

export function DatabaseBackup() {
  const [selected, setSelected] = useState<string[]>(["pages", "workspaces", "teams", "feature_flags", "platform_settings"]);
  const [snapshotName, setSnapshotName] = useState("");
  const [running, setRunning] = useState<"json" | "sql" | "snapshot" | null>(null);
  const [summary, setSummary] = useState<{ label: string; tables: number; rows: number; bytes: number; at: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const toggleTable = (t: string) => {
    setSelected((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));
  };

  const downloadFile = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const runExport = async (format: "json" | "sql") => {
    if (!SUPABASE_ENABLED || selected.length === 0) return;
    setRunning(format);
    setError(null);
    try {
      const res = await adminApi.database.backupExport(selected, 1000);
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
      const content =
        format === "json"
          ? JSON.stringify({ exportedAt: res.exportedAt, source: "Noska Admin Database Backup", tables: res.tables, totalRows: res.totalRows, data: res.data }, null, 2)
          : buildSqlRestore(res.data);

      downloadFile(
        content,
        `noska-db-backup-${stamp}.${format}`,
        format === "json" ? "application/json;charset=utf-8" : "application/sql;charset=utf-8",
      );
      setSummary({
        label: format === "json" ? "Exported JSON Backup" : "Exported SQL Restore Script",
        tables: res.tables.length,
        rows: res.totalRows,
        bytes: content.length,
        at: new Date().toLocaleTimeString(),
      });
      toast.success(`Backup downloaded (${res.totalRows} rows)`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Backup failed");
    } finally {
      setRunning(null);
    }
  };

  const saveLiveSnapshot = async () => {
    if (!SUPABASE_ENABLED || selected.length === 0) return;
    setRunning("snapshot");
    setError(null);
    try {
      const name = snapshotName.trim() || `Pre-change Snapshot (${new Date().toLocaleString()})`;
      const res = await adminApi.database.createSnapshot(name, selected, 500);
      const meta = (res.snapshot?.metadata ?? {}) as { totalRows?: number };
      setSnapshotName("");
      setSummary({
        label: `Saved Live DB Snapshot "${name}"`,
        tables: selected.length,
        rows: meta.totalRows ?? 0,
        bytes: JSON.stringify(res.snapshot ?? {}).length,
        at: new Date().toLocaleTimeString(),
      });
      toast.success("Live DB snapshot saved — ready in Rollback & Restore");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Snapshot failed");
    } finally {
      setRunning(null);
    }
  };

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div className="rounded-3xl border border-border/80 bg-stone-100/75 dark:bg-stone-900/40 p-5 sm:p-6 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Database Backup &amp; Snapshots</h1>
          <p className="mt-1 text-sm text-muted-foreground">Export JSON/SQL restore backups or save live DB snapshots for one-click rollback</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" className="h-9 rounded-full bg-background px-4 text-xs" onClick={() => runExport("sql")} disabled={running !== null || selected.length === 0}>
            <FileCode2 className="mr-1.5 h-3.5 w-3.5" />
            {running === "sql" ? "Generating SQL..." : "Download SQL (.sql)"}
          </Button>
          <Button size="sm" className="h-9 rounded-full bg-foreground px-4 text-xs text-background hover:bg-foreground/90" onClick={() => runExport("json")} disabled={running !== null || selected.length === 0}>
            <Download className="mr-1.5 h-3.5 w-3.5" />
            {running === "json" ? "Exporting..." : "Download Backup (.json)"}
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-2.5 text-sm text-destructive">
          {error}
        </div>
      )}

      {summary && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-sm">
          <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
          <span>
            {summary.label}: {summary.rows} rows across {summary.tables} tables ({Math.max(1, Math.round(summary.bytes / 1024))} KB) at {summary.at}.
          </span>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <Camera className="h-4 w-4 text-muted-foreground" />
            Save Live DB Snapshot (for Rollback & Restore)
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col sm:flex-row gap-2">
          <Input
            placeholder="Snapshot label (e.g. Before billing config update)"
            value={snapshotName}
            onChange={(e) => setSnapshotName(e.target.value)}
            className="sm:max-w-md"
          />
          <Button variant="secondary" onClick={saveLiveSnapshot} disabled={running !== null || selected.length === 0}>
            <Camera className="h-3.5 w-3.5 mr-1.5" />
            {running === "snapshot" ? "Saving Snapshot..." : "Save Live Snapshot"}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <HardDriveDownload className="h-4 w-4 text-muted-foreground" />
            Select Tables ({selected.length}/{ALL_TABLES.length})
          </CardTitle>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setSelected(ALL_TABLES)}>Select All</Button>
            <Button variant="ghost" size="sm" onClick={() => setSelected([])}>Clear</Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          {TABLE_GROUPS.map((group) => (
            <div key={group.label} className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{group.label}</p>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {group.tables.map((t) => {
                  const active = selected.includes(t);
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => toggleTable(t)}
                      className={`flex items-center justify-between rounded-lg border px-3 py-2.5 text-xs font-mono transition ${
                        active ? "border-primary bg-primary/10 font-semibold" : "hover:bg-muted/40"
                      }`}
                    >
                      <span className="truncate">{t}</span>
                      <Badge variant={active ? "default" : "secondary"}>{active ? "Included" : "Skip"}</Badge>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
