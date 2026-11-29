import { useState } from "react";
import { motion } from "framer-motion";
import { ScrollText, RefreshCw, Search, Filter, Terminal, AlertCircle, Info, AlertTriangle, Bug, XCircle } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { LoadingState } from "@/components/ui/LoadingState";
import { EmptyState } from "@/components/ui/EmptyState";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useLogEntries } from "@/lib/monitoring/hooks";
import type { LogEntry } from "@/lib/monitoring/types";

const LEVEL_ICON: Record<string, typeof AlertCircle> = {
  error: XCircle,
  warn: AlertTriangle,
  info: Info,
  debug: Bug,
};

const LEVEL_BADGE: Record<string, string> = {
  error: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400",
  warn: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400",
  info: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400",
  debug: "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-400",
};

// Only sources that actually exist: audit trail and Resend email delivery.
const SOURCES = ["all", "audit", "email"];
const LEVELS = ["all", "info", "error"];

export function MonitoringLogs() {
  const [level, setLevel] = useState("all");
  const [source, setSource] = useState("all");
  const [search, setSearch] = useState("");
  const { data: logs, isLoading, refetch, isRefetching } = useLogEntries({ level, source, search: search || undefined });

  if (isLoading) {
    return (
      <div className="p-6">
        <PageHeader title="Logs" description="Platform audit trail and email delivery logs" />
        <LoadingState count={10} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-5">
      {/* Cardiology-style dark-accented header + filter pills */}
      <div className="rounded-3xl border border-border/80 bg-stone-100/75 dark:bg-stone-900/40 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">Platform Logs</h1>
            <p className="mt-1 text-sm text-muted-foreground">Chronological audit trail and email delivery timeline</p>
          </div>
          <Button variant="outline" size="sm" className="h-9 rounded-full bg-background px-4 text-xs" onClick={() => refetch()} disabled={isRefetching}>
            <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isRefetching ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {LEVELS.map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => setLevel(l)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                level === l ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900" : "bg-background text-muted-foreground hover:text-foreground border border-border/70"
              }`}
            >
              {l}
            </button>
          ))}
          <span className="mx-1 h-4 w-px bg-border" />
          {SOURCES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSource(s)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                source === s ? "bg-lime-300 text-zinc-950 font-semibold" : "bg-background text-muted-foreground hover:text-foreground border border-border/70"
              }`}
            >
              {s.replace("_", " ")}
            </button>
          ))}
          <div className="relative ml-auto w-full sm:w-56">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search logs..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-8 w-full rounded-full border border-border/80 bg-background pl-8 pr-3 text-xs outline-none focus:border-primary"
            />
          </div>
        </div>
      </div>

      {!logs || logs.length === 0 ? (
        <EmptyState title="No logs" description="No log entries match your filters." />
      ) : (
        <div className="rounded-3xl border border-border/80 bg-card p-5 sm:p-6 shadow-xs">
          <div className="relative pl-6 space-y-3 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-px before:bg-border">
            {logs.map((entry, i) => {
              const LevelIcon = LEVEL_ICON[entry.level];
              return (
                <motion.div
                  key={entry.id}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: Math.min(i * 0.01, 0.25) }}
                  className="relative"
                >
                  <span
                    className={`absolute -left-[22px] top-4 h-3 w-3 rounded-full border-2 border-card ${
                      entry.level === "error" ? "bg-rose-500" : entry.level === "warn" ? "bg-amber-400" : "bg-lime-400"
                    }`}
                  />
                  <div className="flex items-start gap-3 rounded-2xl border border-border/70 bg-background/70 px-4 py-3 transition-colors hover:bg-muted/40">
                    <LevelIcon className={`mt-0.5 h-4 w-4 shrink-0 ${entry.level === "error" ? "text-red-500" : entry.level === "warn" ? "text-yellow-500" : "text-muted-foreground"}`} />
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge className={LEVEL_BADGE[entry.level]}>{entry.level}</Badge>
                        <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                          {entry.source.replace("_", " ")}
                        </span>
                        <span className="ml-auto text-[11px] tabular-nums text-muted-foreground">
                          {new Date(entry.timestamp).toLocaleTimeString()}
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm text-foreground">{entry.message}</p>
                      {entry.detail && <p className="mt-0.5 text-xs text-muted-foreground">{entry.detail}</p>}
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>

          <p className="mt-5 text-center text-xs text-muted-foreground tabular-nums">
            Showing {logs.length} entries (auto-refreshes every 15s)
          </p>
        </div>
      )}
    </div>
  );
}
