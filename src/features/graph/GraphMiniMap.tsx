import React, { useEffect, useRef } from "react";
import type { GraphNodeModel } from "./graphModel";
import type { SpatialForceSimulation } from "./graphPhysics";

interface GraphMiniMapProps {
  nodes: GraphNodeModel[];
  simulation: SpatialForceSimulation;
  pan: { x: number; y: number };
  scale: number;
  containerWidth: number;
  containerHeight: number;
  darkMode: boolean;
  onPanChange: (pan: { x: number; y: number }) => void;
}

export default function GraphMiniMap({
  nodes,
  simulation,
  pan,
  scale,
  containerWidth,
  containerHeight,
  darkMode,
  onPanChange,
}: GraphMiniMapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const boundsRef = useRef({ minX: -400, minY: -300, maxX: 400, maxY: 300, s: 1, ox: 0, oy: 0 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const W = 148;
    const H = 96;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr;
    canvas.height = H * dpr;

    let raf = 0;
    const draw = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const n of nodes) {
        const sim = simulation.getNode(n.id);
        if (!sim) continue;
        if (sim.x < minX) minX = sim.x;
        if (sim.y < minY) minY = sim.y;
        if (sim.x > maxX) maxX = sim.x;
        if (sim.y > maxY) maxY = sim.y;
      }
      if (!Number.isFinite(minX)) {
        minX = -300; minY = -200; maxX = 300; maxY = 200;
      }
      const pad = 60;
      minX -= pad; minY -= pad; maxX += pad; maxY += pad;
      const bw = Math.max(100, maxX - minX);
      const bh = Math.max(100, maxY - minY);
      const s = Math.min((W - 12) / bw, (H - 12) / bh);
      const ox = (W - bw * s) / 2 - minX * s;
      const oy = (H - bh * s) / 2 - minY * s;
      boundsRef.current = { minX, minY, maxX, maxY, s, ox, oy };

      for (const n of nodes) {
        const sim = simulation.getNode(n.id);
        if (!sim) continue;
        ctx.beginPath();
        ctx.arc(sim.x * s + ox, sim.y * s + oy, 1.8, 0, Math.PI * 2);
        ctx.fillStyle = n.isLocked ? "#64748b" : n.color;
        ctx.fill();
      }

      // Viewport rectangle
      const vx = (-pan.x / scale) * s + ox;
      const vy = (-pan.y / scale) * s + oy;
      const vw = (containerWidth / scale) * s;
      const vh = (containerHeight / scale) * s;
      ctx.strokeStyle = darkMode ? "rgba(167, 139, 250, 0.8)" : "rgba(109, 40, 217, 0.8)";
      ctx.lineWidth = 1;
      ctx.strokeRect(vx, vy, vw, vh);

      if (simulation.isActive()) {
        raf = requestAnimationFrame(draw);
      }
    };

    draw();
    return () => cancelAnimationFrame(raf);
  }, [nodes, simulation, pan, scale, containerWidth, containerHeight, darkMode]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const { s, ox, oy } = boundsRef.current;
    const wx = (mx - ox) / s;
    const wy = (my - oy) / s;
    onPanChange({
      x: containerWidth / 2 - wx * scale,
      y: containerHeight / 2 - wy * scale,
    });
  };

  return (
    <div className="hidden sm:block absolute bottom-4 right-4 z-20 rounded-xl border border-border/70 bg-background/85 backdrop-blur-md p-1.5 shadow-lg">
      <canvas
        ref={canvasRef}
        onClick={handleClick}
        style={{ width: 148, height: 96 }}
        className="block cursor-pointer rounded-lg"
        title="Click to pan"
      />
    </div>
  );
}
