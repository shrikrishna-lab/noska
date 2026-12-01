import React, { useEffect, useRef } from "react";
import type { GraphDisplaySettings, GraphEdgeModel, GraphNodeModel } from "./graphModel";
import type { SpatialForceSimulation } from "./graphPhysics";

export interface PresenceDot {
  userId: string;
  name: string;
  color: string;
}

interface GraphCanvas2DProps {
  nodes: GraphNodeModel[];
  edges: GraphEdgeModel[];
  simulation: SpatialForceSimulation;
  activeId?: string | null;
  selectedIds: Set<string>;
  hoveredNodeId: string | null;
  hoveredEdgeId: string | null;
  presenceByPageId: Map<string, PresenceDot[]>;
  display: GraphDisplaySettings;
  pan: { x: number; y: number };
  scale: number;
  darkMode: boolean;
  reducedMotion: boolean;
  onPanChange: (pan: { x: number; y: number }) => void;
  onScaleChange: (scale: number) => void;
  onHoverNode: (node: GraphNodeModel | null, pos: { x: number; y: number } | null, modKey: boolean) => void;
  onHoverEdge: (edge: GraphEdgeModel | null, pos: { x: number; y: number } | null) => void;
  onClickNode: (node: GraphNodeModel, shiftKey: boolean) => void;
  onClickSuggestedEdge: (edge: GraphEdgeModel, pos: { x: number; y: number }) => void;
  onDragEnd: () => void;
  onLassoSelect: (ids: string[]) => void;
}

function getNodeRadius(node: GraphNodeModel, display: GraphDisplaySettings): number {
  if (!display.sizeByDegree) return display.nodeSize;
  return display.nodeSize + Math.min(12, Math.sqrt(node.degree) * 2.2);
}

export default function GraphCanvas2D({
  nodes,
  edges,
  simulation,
  activeId,
  selectedIds,
  hoveredNodeId,
  hoveredEdgeId,
  presenceByPageId,
  display,
  pan,
  scale,
  darkMode,
  reducedMotion,
  onPanChange,
  onScaleChange,
  onHoverNode,
  onHoverEdge,
  onClickNode,
  onClickSuggestedEdge,
  onDragEnd,
  onLassoSelect,
}: GraphCanvas2DProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({
    nodes,
    edges,
    activeId,
    selectedIds,
    hoveredNodeId,
    hoveredEdgeId,
    presenceByPageId,
    display,
    pan,
    scale,
    darkMode,
    reducedMotion,
  });
  stateRef.current = {
    nodes,
    edges,
    activeId,
    selectedIds,
    hoveredNodeId,
    hoveredEdgeId,
    presenceByPageId,
    display,
    pan,
    scale,
    darkMode,
    reducedMotion,
  };

  // Eased hover-dim map: smooth transition instead of instant snap
  const dimRef = useRef(0);
  const dragRef = useRef<{
    mode: "none" | "pan" | "node" | "lasso";
    nodeId?: string;
    startX: number;
    startY: number;
    curX: number;
    curY: number;
    moved: boolean;
    panStart: { x: number; y: number };
  }>({ mode: "none", startX: 0, startY: 0, curX: 0, curY: 0, moved: false, panStart: { x: 0, y: 0 } });

  const pinchRef = useRef<{ dist: number; scale: number } | null>(null);

  const screenToWorld = (sx: number, sy: number) => {
    const { pan: p, scale: s } = stateRef.current;
    return { x: (sx - p.x) / s, y: (sy - p.y) / s };
  };

  const hitTestNode = (wx: number, wy: number): GraphNodeModel | null => {
    const { nodes: list, display: disp, scale: s } = stateRef.current;
    const hitPad = 6 / Math.max(0.3, s);
    for (let i = list.length - 1; i >= 0; i--) {
      const n = list[i];
      const sim = simulation.getNode(n.id);
      if (!sim) continue;
      const r = getNodeRadius(n, disp) + hitPad;
      const dx = wx - sim.x;
      const dy = wy - sim.y;
      if (dx * dx + dy * dy <= r * r) return n;
    }
    return null;
  };

  const hitTestEdge = (wx: number, wy: number): GraphEdgeModel | null => {
    const { edges: list, scale: s } = stateRef.current;
    const tol = 7 / Math.max(0.3, s);
    const tolSq = tol * tol;
    for (let i = list.length - 1; i >= 0; i--) {
      const e = list[i];
      const a = simulation.getNode(e.source);
      const b = simulation.getNode(e.target);
      if (!a || !b) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const lenSq = dx * dx + dy * dy;
      if (lenSq < 1) continue;
      let t = ((wx - a.x) * dx + (wy - a.y) * dy) / lenSq;
      t = Math.max(0, Math.min(1, t));
      const px = a.x + t * dx;
      const py = a.y + t * dy;
      const distSq = (wx - px) * (wx - px) + (wy - py) * (wy - py);
      if (distSq <= tolSq) return e;
    }
    return null;
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let running = true;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;
    };
    resize();
    const ro = new ResizeObserver(resize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    const renderFrame = () => {
      if (!running) return;
      const st = stateRef.current;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.width / dpr;
      const h = canvas.height / dpr;

      // Step physics if active (0 CPU when settled!)
      if (!st.reducedMotion && simulation.isActive()) {
        simulation.step();
      } else if (st.reducedMotion && simulation.isActive()) {
        simulation.tickMany(60);
        simulation.stop();
      }

      // Eased hover-dim transition
      const targetDim = st.hoveredNodeId ? 1 : 0;
      dimRef.current += (targetDim - dimRef.current) * 0.22;
      if (Math.abs(targetDim - dimRef.current) < 0.01) dimRef.current = targetDim;

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // Subtle dot grid in world space
      ctx.save();
      ctx.translate(st.pan.x, st.pan.y);
      ctx.scale(st.scale, st.scale);

      const viewLeft = -st.pan.x / st.scale - 60;
      const viewTop = -st.pan.y / st.scale - 60;
      const viewRight = (w - st.pan.x) / st.scale + 60;
      const viewBottom = (h - st.pan.y) / st.scale + 60;

      // Build neighbor set for hovered node
      const hoverNeighbors = new Set<string>();
      if (st.hoveredNodeId) {
        hoverNeighbors.add(st.hoveredNodeId);
        for (const e of st.edges) {
          if (e.source === st.hoveredNodeId) hoverNeighbors.add(e.target);
          if (e.target === st.hoveredNodeId) hoverNeighbors.add(e.source);
        }
      }

      const dimAmt = dimRef.current;

      // 1. Draw edges (skip offscreen)
      for (let i = 0; i < st.edges.length; i++) {
        const e = st.edges[i];
        const a = simulation.getNode(e.source);
        const b = simulation.getNode(e.target);
        if (!a || !b) continue;
        if (
          (a.x < viewLeft && b.x < viewLeft) ||
          (a.x > viewRight && b.x > viewRight) ||
          (a.y < viewTop && b.y < viewTop) ||
          (a.y > viewBottom && b.y > viewBottom)
        ) {
          continue;
        }

        const isHoverConnected =
          st.hoveredNodeId && (e.source === st.hoveredNodeId || e.target === st.hoveredNodeId);
        const isEdgeHovered = st.hoveredEdgeId === e.id;

        let alpha = e.type === "suggested" ? 0.55 : e.type === "tag" ? 0.32 : 0.45;
        if (dimAmt > 0.01) {
          alpha = isHoverConnected ? 0.85 : alpha * (1 - dimAmt * 0.82);
        }
        if (isEdgeHovered) alpha = 0.95;

        ctx.beginPath();
        if (e.type === "suggested") {
          ctx.setLineDash([4 / st.scale, 4 / st.scale]);
          ctx.strokeStyle = st.darkMode
            ? `rgba(251, 191, 36, ${alpha})`
            : `rgba(217, 119, 6, ${alpha})`;
        } else if (e.type === "tag") {
          ctx.setLineDash([5 / st.scale, 4 / st.scale]);
          ctx.strokeStyle = st.darkMode
            ? `rgba(148, 163, 184, ${alpha})`
            : `rgba(100, 116, 139, ${alpha})`;
        } else if (e.type === "canvas") {
          ctx.setLineDash([]);
          ctx.strokeStyle = st.darkMode
            ? `rgba(56, 189, 248, ${alpha})`
            : `rgba(2, 132, 199, ${alpha})`;
        } else {
          ctx.setLineDash([]);
          ctx.strokeStyle = isHoverConnected || isEdgeHovered
            ? st.darkMode
              ? `rgba(167, 139, 250, ${alpha})`
              : `rgba(109, 40, 217, ${alpha})`
            : st.darkMode
              ? `rgba(148, 163, 184, ${alpha})`
              : `rgba(100, 116, 139, ${alpha})`;
        }

        ctx.lineWidth = (st.display.linkThickness * (isEdgeHovered ? 2 : 1)) / Math.max(0.5, st.scale);
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();

        // Arrows if enabled
        if (st.display.showArrows && e.type !== "tag") {
          const angle = Math.atan2(b.y - a.y, b.x - a.x);
          const targetNode = st.nodes.find((n) => n.id === e.target);
          const tr = targetNode ? getNodeRadius(targetNode, st.display) : st.display.nodeSize;
          const ax = b.x - Math.cos(angle) * (tr + 3);
          const ay = b.y - Math.sin(angle) * (tr + 3);
          const head = 5 / Math.max(0.6, st.scale);
          ctx.beginPath();
          ctx.setLineDash([]);
          ctx.moveTo(ax, ay);
          ctx.lineTo(ax - head * Math.cos(angle - Math.PI / 6), ay - head * Math.sin(angle - Math.PI / 6));
          ctx.lineTo(ax - head * Math.cos(angle + Math.PI / 6), ay - head * Math.sin(angle + Math.PI / 6));
          ctx.closePath();
          ctx.fillStyle = ctx.strokeStyle;
          ctx.fill();
        }
      }
      ctx.setLineDash([]);

      // 2. Draw nodes + zoom-faded labels
      const labelAlpha =
        !st.display.showLabels
          ? 0
          : Math.max(0, Math.min(1, (st.scale - st.display.textFadeThreshold) / 0.35));

      for (let i = 0; i < st.nodes.length; i++) {
        const n = st.nodes[i];
        const sim = simulation.getNode(n.id);
        if (!sim) continue;
        if (sim.x < viewLeft || sim.x > viewRight || sim.y < viewTop || sim.y > viewBottom) {
          continue;
        }

        const r = getNodeRadius(n, st.display);
        const isActive = n.id === st.activeId;
        const isHovered = n.id === st.hoveredNodeId;
        const isSelected = st.selectedIds.has(n.id);
        const isBright = !st.hoveredNodeId || hoverNeighbors.has(n.id);
        const nodeAlpha = isBright ? 1 : Math.max(0.14, 1 - dimAmt * 0.86);

        ctx.globalAlpha = nodeAlpha;

        // Focused/selected outer ring
        if (isActive || isHovered || isSelected) {
          ctx.beginPath();
          ctx.arc(sim.x, sim.y, r + 3.5 / Math.max(0.5, st.scale), 0, Math.PI * 2);
          ctx.strokeStyle = isSelected ? "#0ea5e9" : "#8b5cf6";
          ctx.lineWidth = 2 / Math.max(0.5, st.scale);
          ctx.stroke();
        }

        // Circle fill
        ctx.beginPath();
        ctx.arc(sim.x, sim.y, r, 0, Math.PI * 2);
        ctx.fillStyle = isActive ? "#8b5cf6" : n.isLocked ? "#475569" : n.color;
        ctx.fill();

        // Crisp border
        ctx.strokeStyle = st.darkMode ? "#0b0e14" : "#ffffff";
        ctx.lineWidth = 1.2 / Math.max(0.5, st.scale);
        ctx.stroke();

        // Lock indicator inside locked nodes
        if (n.isLocked) {
          ctx.fillStyle = "#ffffff";
          ctx.font = `${Math.max(7, r * 1.1)}px sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("🔒", sim.x, sim.y + 0.5);
        }

        // Live presence dots
        const presence = st.presenceByPageId.get(n.id);
        if (presence && presence.length > 0) {
          presence.slice(0, 3).forEach((p, idx) => {
            const px = sim.x + r * 0.85 + idx * (5 / Math.max(0.5, st.scale));
            const py = sim.y - r * 0.85;
            ctx.beginPath();
            ctx.arc(px, py, 3.2 / Math.max(0.5, st.scale), 0, Math.PI * 2);
            ctx.fillStyle = p.color || "#10b981";
            ctx.fill();
            ctx.strokeStyle = st.darkMode ? "#0b0e14" : "#ffffff";
            ctx.lineWidth = 1 / Math.max(0.5, st.scale);
            ctx.stroke();
          });
        }

        // Label (fades with zoom, or always visible for hovered/active)
        const effLabelAlpha = isHovered || isActive ? 1 : labelAlpha;
        if (effLabelAlpha > 0.04) {
          ctx.globalAlpha = nodeAlpha * effLabelAlpha;
          const fontSize = Math.max(9, Math.min(13, 11 / Math.max(0.6, Math.sqrt(st.scale))));
          ctx.font = `${isActive || isHovered ? "600" : "500"} ${fontSize}px Inter, system-ui, sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "top";
          ctx.fillStyle = st.darkMode ? "#e2e8f0" : "#0f172a";
          const label = n.title.length > 26 ? n.title.slice(0, 25) + "…" : n.title;
          ctx.fillText(label, sim.x, sim.y + r + 4 / Math.max(0.5, st.scale));
        }

        ctx.globalAlpha = 1;
      }

      ctx.restore();

      // Lasso selection rectangle in screen space
      if (dragRef.current.mode === "lasso") {
        const d = dragRef.current;
        const x = Math.min(d.startX, d.curX);
        const y = Math.min(d.startY, d.curY);
        const lw = Math.abs(d.curX - d.startX);
        const lh = Math.abs(d.curY - d.startY);
        ctx.fillStyle = "rgba(14, 165, 233, 0.1)";
        ctx.strokeStyle = "rgba(14, 165, 233, 0.8)";
        ctx.lineWidth = 1.25;
        ctx.fillRect(x, y, lw, lh);
        ctx.strokeRect(x, y, lw, lh);
      }

      ctx.restore();
      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => {
      running = false;
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [simulation]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const w = screenToWorld(sx, sy);

    if (e.shiftKey) {
      const hit = hitTestNode(w.x, w.y);
      if (!hit) {
        dragRef.current = {
          mode: "lasso",
          startX: sx,
          startY: sy,
          curX: sx,
          curY: sy,
          moved: false,
          panStart: stateRef.current.pan,
        };
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
    }

    const hit = hitTestNode(w.x, w.y);
    if (hit) {
      dragRef.current = {
        mode: "node",
        nodeId: hit.id,
        startX: sx,
        startY: sy,
        curX: sx,
        curY: sy,
        moved: false,
        panStart: stateRef.current.pan,
      };
      simulation.pin(hit.id, w.x, w.y);
    } else {
      dragRef.current = {
        mode: "pan",
        startX: sx,
        startY: sy,
        curX: sx,
        curY: sy,
        moved: false,
        panStart: { ...stateRef.current.pan },
      };
    }
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const d = dragRef.current;

    if (d.mode === "node" && d.nodeId) {
      if (Math.hypot(sx - d.startX, sy - d.startY) > 3) d.moved = true;
      const w = screenToWorld(sx, sy);
      simulation.pin(d.nodeId, w.x, w.y);
      return;
    }

    if (d.mode === "pan") {
      if (Math.hypot(sx - d.startX, sy - d.startY) > 3) d.moved = true;
      onPanChange({
        x: d.panStart.x + (sx - d.startX),
        y: d.panStart.y + (sy - d.startY),
      });
      return;
    }

    if (d.mode === "lasso") {
      d.curX = sx;
      d.curY = sy;
      d.moved = true;
      return;
    }

    // Hover detection
    const w = screenToWorld(sx, sy);
    const hitNode = hitTestNode(w.x, w.y);
    if (hitNode) {
      onHoverNode(hitNode, { x: sx, y: sy }, e.metaKey || e.ctrlKey || e.altKey);
      onHoverEdge(null, null);
      e.currentTarget.style.cursor = "pointer";
      return;
    }
    onHoverNode(null, null, false);
    const hitEdge = hitTestEdge(w.x, w.y);
    if (hitEdge) {
      onHoverEdge(hitEdge, { x: sx, y: sy });
      e.currentTarget.style.cursor = hitEdge.type === "suggested" ? "pointer" : "default";
      return;
    }
    onHoverEdge(null, null);
    e.currentTarget.style.cursor = "grab";
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const d = dragRef.current;

    if (d.mode === "node" && d.nodeId) {
      simulation.unpin(d.nodeId);
      if (d.moved) {
        onDragEnd();
      } else {
        const node = stateRef.current.nodes.find((n) => n.id === d.nodeId);
        if (node) onClickNode(node, e.shiftKey);
      }
    } else if (d.mode === "lasso") {
      const minX = Math.min(d.startX, d.curX);
      const maxX = Math.max(d.startX, d.curX);
      const minY = Math.min(d.startY, d.curY);
      const maxY = Math.max(d.startY, d.curY);
      const wMin = screenToWorld(minX, minY);
      const wMax = screenToWorld(maxX, maxY);
      const picked = stateRef.current.nodes
        .filter((n) => {
          const sim = simulation.getNode(n.id);
          return sim && sim.x >= wMin.x && sim.x <= wMax.x && sim.y >= wMin.y && sim.y <= wMax.y;
        })
        .map((n) => n.id);
      onLassoSelect(picked);
    } else if (d.mode === "pan" && !d.moved) {
      const w = screenToWorld(sx, sy);
      const hitEdge = hitTestEdge(w.x, w.y);
      if (hitEdge && hitEdge.type === "suggested") {
        onClickSuggestedEdge(hitEdge, { x: sx, y: sy });
      }
    }

    dragRef.current.mode = "none";
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const { pan: p, scale: s } = stateRef.current;
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    const nextScale = Math.max(0.15, Math.min(3.5, s * factor));
    const ratio = nextScale / s;
    onScaleChange(nextScale);
    onPanChange({
      x: sx - (sx - p.x) * ratio,
      y: sy - (sy - p.y) * ratio,
    });
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length === 2) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      pinchRef.current = { dist, scale: stateRef.current.scale };
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length === 2 && pinchRef.current) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      const next = Math.max(0.15, Math.min(3.5, pinchRef.current.scale * (dist / pinchRef.current.dist)));
      onScaleChange(next);
    }
  };

  const handleTouchEnd = () => {
    pinchRef.current = null;
  };

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onWheel={handleWheel}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className="block h-full w-full touch-none select-none"
    />
  );
}
