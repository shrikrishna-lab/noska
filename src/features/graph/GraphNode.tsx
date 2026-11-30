import React, { memo } from "react";
import { motion } from "framer-motion";
import { PageIcon } from "@/components/PageIcon";
import { FileText, Star } from "lucide-react";
import { NODE_VARIANTS } from "./GraphAnimations";
import { getPageCluster } from "./GraphLegend";

function GraphNodeComponent({
  page,
  position,
  isActive,
  isDimmed,
  isHighlighted,
  onDrag,
  onClick,
  showLabels = true,
  sizeScale = 1,
  degree = 0
}) {
  const cluster = getPageCluster(page);

  // Custom styling colors based on active selection or node category tags
  const baseBorderColor = isActive 
    ? "var(--accent)" 
    : isHighlighted 
      ? cluster.color 
      : "var(--border-strong)";

  const shadowGlow = isActive
    ? `0 0 16px ${cluster.color}40`
    : isHighlighted
      ? `0 0 10px ${cluster.color}25`
      : "var(--shadow-sm)";

  const nodeOpacity = isDimmed ? 0.35 : 1.0;

  return (
    <motion.div
      variants={NODE_VARIANTS}
      initial="initial"
      animate="animate"
      whileHover="hover"
      whileTap="tap"
      drag
      dragMomentum={false}
      onDrag={(e, info) => onDrag(page.id, info)}
      onClick={(e) => {
        // Prevent click trigger during pan/drag release
        e.stopPropagation();
        onClick(page.id);
      }}
      style={{
        left: position.x,
        top: position.y,
        position: "absolute",
        borderColor: baseBorderColor,
        boxShadow: shadowGlow,
        opacity: nodeOpacity,
        zIndex: isActive ? 40 : isHighlighted ? 35 : 20,
        scale: sizeScale,
        transformOrigin: "center center",
      }}
      className={`w-[176px] rounded-2xl border px-3 py-2 flex flex-col gap-1.5 cursor-grab active:cursor-grabbing select-none transition-[border-color,box-shadow,opacity] duration-150 bg-background/95 backdrop-blur-xl ${
        isActive
          ? "ring-2 ring-sky-500/35 border-sky-500 shadow-[0_10px_26px_rgba(14,165,233,0.18)]"
          : "border-border/70 shadow-[0_4px_16px_rgba(0,0,0,0.05)] dark:shadow-[0_6px_18px_rgba(0,0,0,0.35)] hover:border-foreground/30 hover:shadow-[0_10px_24px_rgba(0,0,0,0.09)]"
      }`}
    >
      {/* Top Row: Icon + Title + Degree */}
      <div className="flex items-center gap-2 min-w-0">
        <div
          className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0"
          style={{ backgroundColor: `${cluster.color}16`, border: `1px solid ${cluster.color}30` }}
        >
          <PageIcon icon={page.icon} size={13} fallback={<FileText size={13} className="text-muted-foreground" />} />
        </div>

        {showLabels && (
          <span className="truncate text-xs font-semibold text-foreground select-none flex-1 leading-tight tracking-tight">
            {page.title || "Untitled"}
          </span>
        )}

        {degree > 0 && (
          <span
            className="shrink-0 min-w-[18px] h-4 px-1.5 rounded-md text-[10px] font-medium tabular-nums flex items-center justify-center select-none border"
            style={{
              backgroundColor: `${cluster.color}14`,
              color: cluster.color,
              borderColor: `${cluster.color}30`
            }}
            title={`${degree} connection${degree === 1 ? "" : "s"}`}
          >
            {degree}
          </span>
        )}
      </div>

      {/* Bottom Row: Cluster + Block Count */}
      {showLabels && (
        <div className="flex items-center justify-between gap-2 text-[10px] text-muted-foreground pl-0.5">
          <span className="flex items-center gap-1.5 truncate">
            <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: cluster.color }} />
            <span className="truncate">{cluster.name}</span>
          </span>
          <span className="shrink-0 tabular-nums">
            {Array.isArray(page.blocks) ? `${page.blocks.length} blocks` : "Page"}
          </span>
        </div>
      )}

      {page.favorite && (
        <Star size={11} className="fill-amber-400 text-amber-400 absolute -top-1 -right-1 select-none" />
      )}
    </motion.div>
  );
}

// React.memo to prevent unnecessary repaints
export default React.memo(GraphNodeComponent);
