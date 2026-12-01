import React from "react";
import { X, Crosshair, ExternalLink, Lock, Sparkles, Link2, Check, Ban } from "lucide-react";
import { PageIcon } from "@/components/PageIcon";
import type { GraphEdgeModel, GraphNodeModel } from "./graphModel";

interface GraphInfoPanelProps {
  node: GraphNodeModel | null;
  edges: GraphEdgeModel[];
  nodeMap: Map<string, GraphNodeModel>;
  readOnly?: boolean;
  onClose: () => void;
  onCenter: (id: string) => void;
  onOpenPage: (id: string) => void;
  onAcceptSuggestion: (edge: GraphEdgeModel) => void;
  onDismissSuggestion: (edge: GraphEdgeModel) => void;
}

export default function GraphInfoPanel({
  node,
  edges,
  nodeMap,
  readOnly,
  onClose,
  onCenter,
  onOpenPage,
  onAcceptSuggestion,
  onDismissSuggestion,
}: GraphInfoPanelProps) {
  if (!node) return null;

  // Locked encrypted page: never leak title, tags, preview, or links
  if (node.isLocked) {
    return (
      <div className="absolute bottom-4 right-4 sm:bottom-32 z-30 w-72 rounded-2xl border border-border bg-background/95 backdrop-blur-md shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-3 py-2 border-b border-border bg-muted/40">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
            <Lock size={11} /> Locked Page
          </span>
          <button onClick={onClose} className="p-1 rounded hover:bg-muted cursor-pointer" title="Close">
            <X size={12} />
          </button>
        </div>
        <div className="p-3.5 space-y-2.5 text-xs">
          <p className="text-muted-foreground">
            This page is encrypted. Unlock it in the editor to view its title, links, and preview.
          </p>
          <button
            onClick={() => onOpenPage(node.id)}
            className="w-full flex items-center justify-center gap-1.5 rounded-lg bg-foreground text-background py-1.5 text-xs font-medium cursor-pointer"
          >
            <Lock size={12} /> Open to Unlock
          </button>
        </div>
      </div>
    );
  }

  const connected = edges.filter((e) => e.source === node.id || e.target === node.id);
  const directLinks = connected.filter((e) => e.type !== "suggested");
  const suggested = connected.filter((e) => e.type === "suggested");

  return (
    <div className="absolute bottom-4 right-4 sm:bottom-32 z-30 w-72 max-h-[60vh] flex flex-col rounded-2xl border border-border bg-background/95 backdrop-blur-md shadow-xl overflow-hidden">
      <div className="flex items-center justify-between px-3 py-2 border-b border-border bg-muted/40 shrink-0">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          {node.clusterName} · {node.degree} link{node.degree === 1 ? "" : "s"}
        </span>
        <div className="flex gap-1">
          <button onClick={() => onCenter(node.id)} className="p-1 rounded hover:bg-muted cursor-pointer" title="Center">
            <Crosshair size={12} />
          </button>
          <button onClick={onClose} className="p-1 rounded hover:bg-muted cursor-pointer" title="Close">
            <X size={12} />
          </button>
        </div>
      </div>

      <div className="p-3 space-y-3 overflow-y-auto text-xs">
        <div className="flex items-center gap-2">
          <PageIcon icon={node.icon} size={18} fallback={<span>📄</span>} />
          <span className="text-sm font-semibold text-foreground truncate">{node.title}</span>
        </div>

        {node.previewText && (
          <p className="text-[11px] text-muted-foreground leading-relaxed line-clamp-3">
            {node.previewText}
          </p>
        )}

        {node.tags.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {node.tags.map((t) => (
              <span key={t} className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                #{t}
              </span>
            ))}
          </div>
        )}

        {directLinks.length > 0 && (
          <div className="space-y-1">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Connections</div>
            <div className="space-y-1 max-h-28 overflow-y-auto">
              {directLinks.slice(0, 12).map((e) => {
                const otherId = e.source === node.id ? e.target : e.source;
                const other = nodeMap.get(otherId);
                if (!other) return null;
                return (
                  <button
                    key={e.id}
                    onClick={() => onCenter(otherId)}
                    className="w-full flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-left hover:bg-muted transition cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      <Link2 size={10} className="text-muted-foreground shrink-0" />
                      <span className="truncate">{other.isLocked ? "Locked page" : other.title}</span>
                    </span>
                    <span className="text-[9px] text-muted-foreground shrink-0">{e.type}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {!readOnly && suggested.length > 0 && (
          <div className="space-y-1.5 pt-1 border-t border-border/60">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400 flex items-center gap-1">
              <Sparkles size={10} /> Suggested Links
            </div>
            {suggested.slice(0, 5).map((e) => {
              const otherId = e.source === node.id ? e.target : e.source;
              const other = nodeMap.get(otherId);
              if (!other) return null;
              return (
                <div key={e.id} className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-2 space-y-1">
                  <div className="font-medium text-foreground truncate">{other.title}</div>
                  <div className="text-[10px] text-muted-foreground">{e.reason}</div>
                  <div className="flex gap-1.5 pt-0.5">
                    <button
                      onClick={() => onAcceptSuggestion(e)}
                      className="flex items-center gap-1 rounded bg-foreground text-background px-2 py-0.5 text-[10px] font-medium cursor-pointer"
                    >
                      <Check size={10} /> Link [[ ]]
                    </button>
                    <button
                      onClick={() => onDismissSuggestion(e)}
                      className="flex items-center gap-1 rounded border border-border px-2 py-0.5 text-[10px] text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      <Ban size={10} /> Dismiss
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <button
          onClick={() => onOpenPage(node.id)}
          className="w-full flex items-center justify-center gap-1.5 rounded-lg bg-foreground text-background py-1.5 text-xs font-medium hover:opacity-90 transition cursor-pointer"
        >
          <ExternalLink size={12} /> Open Page
        </button>
      </div>
    </div>
  );
}
