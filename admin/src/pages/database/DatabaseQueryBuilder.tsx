import { useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { adminSelect } from "@/lib/queries";
import { Play, Download, Search } from "lucide-react";

const QUERY_TABLES = [
  "pages",
  "workspaces",
  "teams",
  "feature_flags",
  "audit_events",
  "feedback",
  "roadmap_items",
  "demo_requests",
];

export function DatabaseQueryBuilder() {
  const [table, setTable] = useState("pages");
  const [selectCols, setSelectCols] = useState("*");
  const [eqCol, setEqCol] = useState("");
  const [eqVal, setEqVal] = useState("");
  const [orderCol, setOrderCol] = useState("created_at desc");
  const [limit, setLimit] = useState(25);
  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [error, setError] = useState<string | null>(null);
  const [ranOnce, setRanOnce] = useState(false);

  const runQuery = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminSelect<Record<string, unknown>>(table, selectCols.trim() || "*", {
        order: orderCol.trim() || undefined,
        limit: Math.min(Math.max(Number(limit) || 25, 1), 200),
        eq: eqCol.trim() && eqVal.trim() ? [eqCol.trim(), eqVal.trim()] : undefined,
      });
      setRows(data);
      setRanOnce(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Query failed");
    } finally {
      setLoading(false);
    }
  };

  const exportCsv = () => {
    if (!rows.length) return;
    const keys = Object.keys(rows[0]);
    const esc = (v: unknown) => `"${String(typeof v === "object" && v !== null ? JSON.stringify(v) : (v ?? "")).replace(/"/g, '""')}"`;
    const csv = [keys.map(esc).join(","), ...rows.map((r) => keys.map((k) => esc(r[k])).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `query-${table}-${Date.now()}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div className="rounded-3xl border border-border/80 bg-gradient-to-r from-lime-100/60 via-amber-50/40 to-card dark:from-lime-950/20 dark:via-card dark:to-card p-5 sm:p-6 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Query Explorer</h1>
          <p className="mt-1 text-sm text-muted-foreground">Run safe, parameterized queries against live PostgreSQL tables</p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" className="h-9 rounded-full bg-foreground px-4 text-xs text-background hover:bg-foreground/90" onClick={runQuery} disabled={loading}>
            <Play className="mr-1.5 h-3.5 w-3.5" />{loading ? "Running..." : "Run Query"}
          </Button>
          <Button size="sm" variant="outline" className="h-9 rounded-full bg-background/90 px-4 text-xs" onClick={exportCsv} disabled={rows.length === 0}>
            <Download className="mr-1.5 h-3.5 w-3.5" />CSV
          </Button>
        </div>
      </div>

      <Card className="rounded-3xl border-border/80 shadow-xs">
        <CardContent className="pt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="text-xs font-medium text-muted-foreground">Table</label>
            <select
              value={table}
              onChange={(e) => setTable(e.target.value)}
              className="mt-1 w-full rounded-md border bg-background px-2.5 py-2 text-xs font-mono"
            >
              {QUERY_TABLES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Columns</label>
            <Input value={selectCols} onChange={(e) => setSelectCols(e.target.value)} className="mt-1 text-xs font-mono" placeholder="*" />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Filter Column</label>
            <Input value={eqCol} onChange={(e) => setEqCol(e.target.value)} className="mt-1 text-xs font-mono" placeholder="e.g. trashed" />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Filter Value</label>
            <Input value={eqVal} onChange={(e) => setEqVal(e.target.value)} className="mt-1 text-xs font-mono" placeholder="e.g. true" />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Order / Limit</label>
            <div className="mt-1 flex gap-1.5">
              <Input value={orderCol} onChange={(e) => setOrderCol(e.target.value)} className="text-xs font-mono" placeholder="created_at desc" />
              <Input type="number" value={limit} onChange={(e) => setLimit(Number(e.target.value))} className="w-20 text-xs font-mono" />
            </div>
          </div>
        </CardContent>
      </Card>

      {error && (
        <div className="mb-4 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-2.5 text-sm text-destructive">
          {error}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <Search className="h-4 w-4 text-muted-foreground" />
            Results ({rows.length} rows)
          </CardTitle>
        </CardHeader>
        <CardContent>
          {rows.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    {Object.keys(rows[0]).slice(0, 8).map((col) => (
                      <th key={col} className="py-2 pr-3 font-mono font-medium">{col}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, idx) => (
                    <tr key={String(row.id ?? idx)} className="border-b last:border-0 hover:bg-muted/30">
                      {Object.keys(rows[0]).slice(0, 8).map((col) => (
                        <td key={col} className="py-2 pr-3 max-w-[220px] truncate font-mono">
                          {typeof row[col] === "object" && row[col] !== null ? JSON.stringify(row[col]) : String(row[col] ?? "—")}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground py-8 text-center">
              {ranOnce ? "Query returned 0 rows." : "Click Run Query to inspect live records."}
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
