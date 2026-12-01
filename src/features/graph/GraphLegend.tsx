import React, { useState } from "react";
import { Check, Pencil } from "lucide-react";
import type { GraphGroupRule } from "./graphModel";

interface GraphLegendProps {
  groups: GraphGroupRule[];
  clusters: Array<{ id: string; name: string; color: string; count: number }>;
  onRenameCluster: (clusterId: string, name: string) => void;
}

export default function GraphLegend({ groups, clusters, onRenameCluster }: GraphLegendProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");

  if (groups.length === 0 && clusters.length === 0) return null;

  return (
    <div className="hidden md:flex absolute bottom-16 left-4 z-20 flex-col gap-1.5 rounded-xl border border-border/70 bg-background/85 backdrop-blur-md p-3 text-[11px] shadow-md max-w-[210px]">
      {groups.length > 0 && (
        <div className="space-y-1">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Groups</div>
          {groups.map((g) => (
            <div key={g.id} className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: g.color }} />
              <span className="truncate text-foreground">{g.label || g.query}</span>
            </div>
          ))}
        </div>
      )}

      {clusters.length > 0 && (
        <div className={groups.length > 0 ? "pt-1.5 border-t border-border/60 space-y-1" : "space-y-1"}>
          <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Clusters</div>
          {clusters.slice(0, 6).map((c) => (
            <div key={c.id} className="flex items-center gap-1.5 group">
              <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: c.color }} />
              {editingId === c.id ? (
                <form
                  className="flex items-center gap-1 flex-1 min-w-0"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (draft.trim()) onRenameCluster(c.id, draft.trim());
                    setEditingId(null);
                  }}
                >
                  <input
                    autoFocus
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    className="w-full rounded bg-muted px-1 py-0.5 text-[11px] text-foreground outline-none"
                  />
                  <button type="submit" className="text-emerald-600 cursor-pointer"><Check size={11} /></button>
                </form>
              ) : (
                <>
                  <span className="truncate text-foreground flex-1">{c.name}</span>
                  <span className="text-[10px] text-muted-foreground tabular-nums">{c.count}</span>
                  <button
                    type="button"
                    onClick={() => { setEditingId(c.id); setDraft(c.name); }}
                    className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-foreground cursor-pointer"
                    title="Rename cluster"
                  >
                    <Pencil size={10} />
                  </button>
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
