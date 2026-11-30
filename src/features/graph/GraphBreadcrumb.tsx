import React from "react";
import { ChevronRight, Network } from "lucide-react";

interface GraphBreadcrumbProps {
  activeNodeClusterName?: string;
  totalNodesCount: number;
}

export default function GraphBreadcrumb({ activeNodeClusterName, totalNodesCount }: GraphBreadcrumbProps) {
  const nodeLabel = totalNodesCount === 1 ? "1 node" : `${totalNodesCount} nodes`;

  return (
    <div className="flex items-center gap-2 h-9 px-3 rounded-full bg-background/85 backdrop-blur-xl border border-border/60 shadow-[0_6px_20px_rgba(0,0,0,0.06)] dark:shadow-[0_8px_24px_rgba(0,0,0,0.35)] text-xs font-medium text-foreground select-none">
      <div className="w-5 h-5 rounded-md bg-sky-500/12 border border-sky-500/25 flex items-center justify-center text-sky-600 dark:text-sky-400">
        <Network size={12} strokeWidth={2.2} />
      </div>
      <span className="font-semibold tracking-tight">Knowledge Graph</span>
      {activeNodeClusterName && (
        <>
          <ChevronRight size={11} className="text-muted-foreground/60" />
          <span className="text-sky-600 dark:text-sky-400 font-medium max-w-[120px] truncate">
            {activeNodeClusterName}
          </span>
        </>
      )}
      <div className="h-3 w-px bg-border mx-0.5" />
      <span className="px-2 py-0.5 rounded-full text-[10.5px] font-medium tabular-nums bg-muted/70 text-muted-foreground border border-border/50">
        {nodeLabel}
      </span>
    </div>
  );
}
