import React from "react";
import { 
  ZoomIn, 
  ZoomOut, 
  Maximize, 
  Crosshair, 
  Sparkles, 
  Type, 
  Play, 
  Pause, 
  Download, 
  Circle,
  SlidersHorizontal
} from "lucide-react";
import GraphLayoutMenu from "./GraphLayoutMenu";

interface GraphControlsProps {
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFitGraph: () => void;
  onCenterGraph: () => void;
  onAutoArrange: () => void;
  showLabels: boolean;
  onToggleLabels: () => void;
  animated: boolean;
  onToggleAnimation: () => void;
  onExport: () => void;
  activeLayout: string;
  onApplyLayout: (layoutId: string) => void;
  sizeByConnections: boolean;
  onToggleSizeByConnections: () => void;
}

export default function GraphControls({
  onZoomIn,
  onZoomOut,
  onFitGraph,
  onCenterGraph,
  onAutoArrange,
  showLabels,
  onToggleLabels,
  animated,
  onToggleAnimation,
  onExport,
  activeLayout,
  onApplyLayout,
  sizeByConnections,
  onToggleSizeByConnections
}: GraphControlsProps) {
  const buttons = [
    { icon: <ZoomIn size={13.5} strokeWidth={2} />, label: "Zoom In", onClick: onZoomIn },
    { icon: <ZoomOut size={13.5} strokeWidth={2} />, label: "Zoom Out", onClick: onZoomOut },
    { icon: <Maximize size={13.5} strokeWidth={2} />, label: "Fit View", onClick: onFitGraph },
    { icon: <Crosshair size={13.5} strokeWidth={2} />, label: "Center Graph", onClick: onCenterGraph },
    { 
      icon: <Sparkles size={13.5} strokeWidth={2} className="text-amber-500" />, 
      label: "Auto Arrange (Force Physics)", 
      onClick: onAutoArrange 
    },
    { 
      icon: <Type size={13.5} strokeWidth={2} />, 
      label: showLabels ? "Hide Labels" : "Show Labels", 
      onClick: onToggleLabels, 
      active: showLabels 
    },
    { 
      icon: <Circle size={13.5} strokeWidth={2} />, 
      label: sizeByConnections ? "Uniform Node Size" : "Scale by Connections", 
      onClick: onToggleSizeByConnections, 
      active: sizeByConnections 
    },
    { 
      icon: animated ? <Pause size={13.5} strokeWidth={2} /> : <Play size={13.5} strokeWidth={2} />, 
      label: animated ? "Pause Animation" : "Play Animation", 
      onClick: onToggleAnimation, 
      active: animated 
    },
    { icon: <Download size={13.5} strokeWidth={2} />, label: "Export JSON", onClick: onExport }
  ];

  return (
    <div className="flex items-center gap-0.5 h-9 px-2 rounded-full bg-background/85 backdrop-blur-xl border border-border/60 shadow-[0_6px_20px_rgba(0,0,0,0.06)] dark:shadow-[0_8px_24px_rgba(0,0,0,0.35)] select-none">
      <GraphLayoutMenu activeLayout={activeLayout} onApply={onApplyLayout} />
      <div className="w-px h-3.5 bg-border mx-1 shrink-0" />
      {buttons.map((btn, index) => (
        <button
          key={index}
          type="button"
          onClick={btn.onClick}
          title={btn.label}
          aria-label={btn.label}
          className={`relative group flex items-center justify-center w-7 h-7 rounded-full transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
            btn.active
              ? "bg-foreground text-background shadow-2xs font-semibold"
              : "text-muted-foreground hover:bg-muted hover:text-foreground"
          }`}
        >
          {btn.icon}
          <span className="absolute top-full left-1/2 -translate-x-1/2 mt-2 px-2 py-1 rounded-md bg-foreground text-background text-[10.5px] font-medium opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity whitespace-nowrap shadow-lg z-50">
            {btn.label}
          </span>
        </button>
      ))}
    </div>
  );
}
