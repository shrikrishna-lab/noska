import React from "react";
import { Globe, Focus, Clock, LayoutTemplate, RotateCcw, Maximize } from "lucide-react";

interface GraphControlsProps {
  scope: "global" | "local";
  onToggleScope: (scope: "global" | "local") => void;
  timeTravelActive: boolean;
  onToggleTimeTravel: () => void;
  selectedCount: number;
  onSendToCanvas: () => void;
  onResetLayout: () => void;
  onFitGraph: () => void;
}

export default function GraphControls({
  scope,
  onToggleScope,
  timeTravelActive,
  onToggleTimeTravel,
  selectedCount,
  onSendToCanvas,
  onResetLayout,
  onFitGraph,
}: GraphControlsProps) {
  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      <div className="flex items-center p-0.5 rounded-full bg-background/90 backdrop-blur-xl border border-border/70 shadow-sm">
        <button
          type="button"
          onClick={() => onToggleScope("global")}
          className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium transition cursor-pointer ${
            scope === "global" ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Globe size={12} />
          <span>Global</span>
        </button>
        <button
          type="button"
          onClick={() => onToggleScope("local")}
          className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium transition cursor-pointer ${
            scope === "local" ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Focus size={12} />
          <span>Local</span>
        </button>
      </div>

      <button
        type="button"
        onClick={onToggleTimeTravel}
        title="Time-travel version history"
        className={`flex items-center gap-1 h-8 px-2.5 rounded-full border text-xs font-medium transition cursor-pointer ${
          timeTravelActive
            ? "bg-amber-500/15 border-amber-500/40 text-amber-600 dark:text-amber-300"
            : "bg-background/90 border-border/70 text-muted-foreground hover:text-foreground"
        }`}
      >
        <Clock size={12} />
        <span className="hidden md:inline">Time Travel</span>
      </button>

      <button
        type="button"
        onClick={onSendToCanvas}
        title="Send selected (or visible) nodes to Infinite Canvas"
        className="flex items-center gap-1 h-8 px-2.5 rounded-full bg-background/90 border border-border/70 text-xs font-medium text-muted-foreground hover:text-foreground transition cursor-pointer"
      >
        <LayoutTemplate size={12} />
        <span className="hidden md:inline">
          {selectedCount > 0 ? `To Canvas (${selectedCount})` : "To Canvas"}
        </span>
      </button>

      <button
        type="button"
        onClick={onResetLayout}
        title="Reset layout"
        className="h-8 w-8 rounded-full bg-background/90 border border-border/70 flex items-center justify-center text-muted-foreground hover:text-foreground transition cursor-pointer"
      >
        <RotateCcw size={12} />
      </button>

      <button
        type="button"
        onClick={onFitGraph}
        title="Fit graph"
        className="h-8 w-8 rounded-full bg-background/90 border border-border/70 flex items-center justify-center text-muted-foreground hover:text-foreground transition cursor-pointer"
      >
        <Maximize size={12} />
      </button>
    </div>
  );
}
