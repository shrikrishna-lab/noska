import React, { useEffect, useRef, useState } from "react";

const DEFAULT_RAMP = " \u00b7-\u2013\u2014=\u2261>\u00bb";
const FALLBACK_FAMILY = "ui-monospace, SFMono-Regular, Menlo, monospace";

export interface AsciiBrushFont {
  fontSize?: number | string;
  letterSpacing?: number | string;
  lineHeight?: number | string;
  fontStyle?: string;
  fontWeight?: number | string;
  fontFamily?: string;
}

export interface AsciiBrushFieldProps {
  ramp?: string;
  ink?: string;
  opacity?: number;
  font?: AsciiBrushFont;
  brush?: {
    radius?: number;
    strength?: number;
    fade?: number;
  };
  idle?: {
    on?: boolean;
    radius?: number;
    strength?: number;
    speed?: number;
  };
  pauseOffscreen?: boolean;
  reducedMotion?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

function toPx(v: number | string | undefined, em: number, fallback: number): number {
  if (v == null || v === "") return fallback;
  if (typeof v === "number") return v;
  const n = parseFloat(v);
  if (!Number.isFinite(n)) return fallback;
  if (v.endsWith("em")) return n * em;
  if (v.endsWith("%")) return (n / 100) * em;
  return n;
}

function lineRatio(v: number | string | undefined, size: number): number {
  if (v == null || v === "") return 1;
  if (typeof v === "number") return v;
  const n = parseFloat(v);
  if (!Number.isFinite(n)) return 1;
  if (v.endsWith("px")) return n / size;
  if (v.endsWith("%")) return n / 100;
  return n;
}

function resolveFont(f?: AsciiBrushFont) {
  const size = Math.max(4, toPx(f?.fontSize, 16, 13));
  const tracking = toPx(f?.letterSpacing, size, 0);
  const lead = lineRatio(f?.lineHeight, size);
  return {
    size,
    cw: Math.max(4, size + tracking),
    ch: Math.max(4, size * lead),
    css: `${f?.fontStyle || "normal"} ${f?.fontWeight || 400} ${size}px ${f?.fontFamily || FALLBACK_FAMILY}`,
  };
}

function useInView(ref: React.RefObject<HTMLDivElement | null>, active: boolean): boolean {
  const [seen, setSeen] = useState(true);
  useEffect(() => {
    if (!active) return;
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setSeen(true);
      return;
    }
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { threshold: 0.01 });
    io.observe(el);
    return () => io.disconnect();
  }, [ref, active]);
  return active ? seen : true;
}

export default function AsciiBrushField({
  ramp = DEFAULT_RAMP,
  ink = "#14161a",
  opacity = 0.42,
  font,
  brush,
  idle,
  pauseOffscreen = true,
  reducedMotion = true,
  className = "",
  style,
}: AsciiBrushFieldProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const inView = useInView(hostRef, pauseOffscreen);

  const cfg = useRef({ ramp, font, brush, idle, ink, opacity, reducedMotion });
  cfg.current = { ramp, font, brush, idle, ink, opacity, reducedMotion };

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduce =
      cfg.current.reducedMotion !== false &&
      typeof matchMedia === "function" &&
      matchMedia("(prefers-reduced-motion: reduce)").matches;

    let cols = 0;
    let rows = 0;
    let cw = 0;
    let ch = 0;
    let dpr = 1;
    let field = new Float32Array(0);
    let W = 0;
    let H = 0;
    let disposed = false;

    const measure = () => {
      const r = host.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) return false;
      const f = resolveFont(cfg.current.font);
      if (
        Math.abs(r.width - W) < 0.5 &&
        Math.abs(r.height - H) < 0.5 &&
        cw === f.cw &&
        ch === f.ch
      ) {
        return true;
      }
      dpr = Math.min(2, window.devicePixelRatio || 1);
      cw = f.cw;
      ch = f.ch;
      W = r.width;
      H = r.height;
      const nextCols = Math.ceil(W / cw) + 1;
      const nextRows = Math.ceil(H / ch) + 1;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      canvas.style.width = `${W}px`;
      canvas.style.height = `${H}px`;
      const next = new Float32Array(nextCols * nextRows);
      const keepCols = Math.min(cols, nextCols);
      for (let y = 0; y < Math.min(rows, nextRows); y++) {
        next.set(field.subarray(y * cols, y * cols + keepCols), y * nextCols);
      }
      field = next;
      cols = nextCols;
      rows = nextRows;
      return true;
    };

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(() => measure());
      ro.observe(host);
    }
    measure();

    let px = -1;
    let py = -1;
    let hasPrev = false;

    const stamp = (cx: number, cy: number, radius: number, strength: number) => {
      const rad = Math.max(0.5 * Math.min(cw, ch), radius);
      const rx = rad / cw;
      const ry = rad / ch;
      const x0 = Math.max(0, Math.floor(cx - rx));
      const x1 = Math.min(cols - 1, Math.ceil(cx + rx));
      const y0 = Math.max(0, Math.floor(cy - ry));
      const y1 = Math.min(rows - 1, Math.ceil(cy + ry));
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const dx = (x - cx) * cw;
          const dy = (y - cy) * ch;
          const d = Math.sqrt(dx * dx + dy * dy) / rad;
          if (d >= 1) continue;
          const falloff = (1 - d) * (1 - d);
          const i = y * cols + x;
          field[i] = Math.min(1.4, field[i] + falloff * strength);
        }
      }
    };

    const onMove = (e: PointerEvent) => {
      if (!cols || !rows) return;
      const r = host.getBoundingClientRect();
      const cx = (e.clientX - r.left) / cw;
      const cy = (e.clientY - r.top) / ch;
      if (cx < -4 || cy < -4 || cx > cols + 4 || cy > rows + 4) {
        hasPrev = false;
        return;
      }
      const rad = cfg.current.brush?.radius ?? 46;
      const str = cfg.current.brush?.strength ?? 0.5;
      if (hasPrev) {
        const steps = Math.min(24, Math.max(1, Math.round(Math.hypot(cx - px, cy - py))));
        for (let s = 1; s <= steps; s++) {
          const t = s / steps;
          stamp(px + (cx - px) * t, py + (cy - py) * t, rad, str / steps);
        }
      } else {
        stamp(cx, cy, rad, str);
      }
      px = cx;
      py = cy;
      hasPrev = true;
    };

    if (inView) {
      window.addEventListener("pointermove", onMove, { passive: true });
    }

    let raf = 0;
    let last = 0;
    let t0 = 0;

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!last) {
        last = now;
        t0 = now;
      }
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const c = cfg.current;
      const f = resolveFont(c.font);
      if (f.cw !== cw || f.ch !== ch) measure();
      if (!cols || !rows) return;

      if (c.idle?.on !== false && !reduce) {
        const t = ((now - t0) / 1000) * (c.idle?.speed ?? 1);
        const ix = (0.5 + 0.42 * Math.sin(t * 0.31) * Math.cos(t * 0.17)) * cols;
        const iy = (0.5 + 0.4 * Math.sin(t * 0.23 + 1.7)) * rows;
        stamp(ix, iy, c.idle?.radius ?? 60, (c.idle?.strength ?? 0.3) * dt * 6);
      }

      const keep = Math.pow(1 - Math.min(0.98, c.brush?.fade ?? 0.42), dt);
      const glyphs = c.ramp && c.ramp.length ? c.ramp : DEFAULT_RAMP;
      const steps = glyphs.length - 1;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.font = f.css;
      ctx.textBaseline = "top";
      ctx.fillStyle = c.ink ?? "#14161a";

      const oy = (ch - f.size) / 2;
      const alpha = Math.max(0, Math.min(1, c.opacity ?? 0.5));

      for (let i = 0; i < field.length; i++) {
        let v = field[i] * keep;
        if (v < 0.004) {
          field[i] = 0;
          continue;
        }
        field[i] = v;
        if (v > 1) v = 1;
        const g = glyphs[Math.min(steps, Math.round(v * steps))];
        if (!g || g === " ") continue;
        ctx.globalAlpha = alpha * Math.min(1, v * 1.25);
        const x = i % cols;
        const y = (i / cols) | 0;
        ctx.fillText(g, x * cw, y * ch + oy);
      }
      ctx.globalAlpha = 1;
    };

    const still = () => {
      last = 0;
      frame(0);
      cancelAnimationFrame(raf);
      raf = 0;
    };

    if (inView && !reduce) {
      raf = requestAnimationFrame(frame);
    } else if (cols && rows) {
      for (let k = 0; k < 90; k++) {
        const t = k * 0.42;
        stamp(
          (0.5 + 0.42 * Math.sin(t * 0.31) * Math.cos(t * 0.17)) * cols,
          (0.5 + 0.4 * Math.sin(t * 0.23 + 1.7)) * rows,
          cfg.current.idle?.radius ?? 60,
          0.05,
        );
      }
      still();
      if (typeof document !== "undefined" && document.fonts?.ready) {
        document.fonts.ready.then(() => {
          if (!disposed) still();
        });
      }
    }

    return () => {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
      if (ro) ro.disconnect();
    };
  }, [inView]);

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className={className}
      style={{
        position: "relative",
        overflow: "hidden",
        pointerEvents: "none",
        ...style,
      }}
    >
      <canvas ref={canvasRef} style={{ position: "absolute", inset: 0, display: "block" }} />
    </div>
  );
}
