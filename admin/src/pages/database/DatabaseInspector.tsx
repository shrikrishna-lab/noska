import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { PageHeader } from "@/components/ui/PageHeader";
import { LoadingState } from "@/components/ui/LoadingState";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { adminApi } from "@/lib/admin-api";
import { adminSelect } from "@/lib/queries";
import { supabase, getAdminToken, SUPABASE_ENABLED } from "@/lib/supabase";
import { Table2, RefreshCw, Download } from "lucide-react";

const TABLES = [
  "workspaces",
  "pages",
  "teams",
  "feature_flags",
  "audit_events",
  "feedback",
  "roadmap_items",
  "demo_requests",
];

export function DatabaseInspector() {
  const [table, setTable] = useState(TABLES[0]);
  const [offset, setOffset] = useState(0);
  const limit = 25;

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["admin", "database", "inspect", table, offset],
    queryFn: async () => {
      if (!SUPABASE_ENABLED) return { table, total: 0, rows: [] };
      try {
        return await adminApi.database.inspectTable(table, limit, offset);
      } catch {
        const token = getAdminToken();
        const [rows, countRes] = await Promise.all([
          adminSelect<Record<string, unknown>>(table, "*", { limit: offset + limit }),
          supabase && token
            ? supabase.rpc("admin_count", { p_session_token: token, p_table: table }).then((r) => r.data ?? 0, () => 0)
            : Promise.resolve(0),
        ]);
        return {
          table,
          total: Number(countRes ?? rows.length),
          rows: rows.slice(offset, offset + limit),
        };
      }
    },
  });

  const exportCsv = () => {
    const rows = data?.rows ?? [];
    if (rows.length === 0) return;
    const keys = Object.keys(rows[0]);
    const esc = (v: unknown) => `"${String(typeof v === "object" && v !== null ? JSON.stringify(v) : (v ?? "")).replace(/"/g, '""')}"`;
    const csv = [keys.map(esc).join(","), ...rows.map((r) => keys.map((k) => esc(r[k])).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${table}-${Date.now()}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div className="rounded-3xl border border-border/80 bg-gradient-to-r from-lime-100/60 via-amber-50/40 to-card dark:from-lime-950/20 dark:via-card dark:to-card p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">Table Inspector</h1>
            <p className="mt-1 text-sm text-muted-foreground">Read-only allowlisted table browser with live pagination and CSV export</p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" className="h-9 rounded-full bg-background/90 text-xs" onClick={() => refetch()}>
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" />Refresh
            </Button>
            <Button variant="outline" size="sm" className="h-9 rounded-full bg-background/90 text-xs" onClick={exportCsv} disabled={!data?.rows?.length}>
              <Download className="mr-1.5 h-3.5 w-3.5" />Export CSV
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {TABLES.map((t) => (
            <Button
              key={t}
              size="sm"
              variant={table === t ? "default" : "outline"}
              onClick={() => { setTable(t); setOffset(0); }}
              className="h-7 rounded-full font-mono text-xs"
            >
              {t}
            </Button>
          ))}
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-2.5 text-sm text-destructive">
          {error instanceof Error ? error.message : "Failed to inspect table (deploy admin-api if needed)"}
        </div>
      )}

      {isLoading ? (
        <LoadingState count={4} />
      ) : (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-sm font-medium flex items-center gap-2 font-mono">
              <Table2 className="h-4 w-4 text-muted-foreground" />
              {table} ({data?.total ?? 0} total)
            </CardTitle>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - limit))}>
                Prev
              </Button>
              <Button size="sm" variant="outline" disabled={!data || offset + limit >= data.total} onClick={() => setOffset(offset + limit)}>
                Next
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {data?.rows && data.rows.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b text-left text-muted-foreground">
                      {Object.keys(data.rows[0]).slice(0, 7).map((col) => (
                        <th key={col} className="py-2 pr-3 font-mono font-medium">{col}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.rows.map((row, idx) => (
                      <tr key={String(row.id ?? idx)} className="border-b last:border-0 hover:bg-muted/30">
                        {Object.keys(data.rows[0]).slice(0, 7).map((col) => (
                          <td key={col} className="py-2 pr-3 max-w-[240px] truncate font-mono">
                            {typeof row[col] === "object" && row[col] !== null ? JSON.stringify(row[col]) : String(row[col] ?? "—")}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground py-6 text-center">No rows in {table}.</p>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
