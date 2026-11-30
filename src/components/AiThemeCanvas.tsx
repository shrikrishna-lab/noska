import React, { useEffect, useRef } from "react";
import type { AiThemeSpec } from "../lib/aiTheme";

// Pixel-mosaic sprites (inspired by Koi Mosaic & Honu Lagoon):
// . = empty, W = white/surface, A = accent, G = gold, L = leaf green, D = dark ink, P = petal pink
const KOI_MOSAIC_SPRITE = [
  "....WW......",
  "...WWWW.....",
  "..WWAAWW....",
  "..WAAAAW....",
  "..WAAAAWW...",
  "..WWAAWWW...",
  "...WWWWDD...",
  "....WWWW....",
  "...WW..WW...",
];

const LILY_PAD_SPRITE = [
  "..LLL...",
  ".LLLLL..",
  "LLLPPLL.",
  "LLLPPPL.",
  ".LLLLL..",
  "..LLL...",
];

const HONU_MOSAIC_SPRITE = [
  "...AA...",
  ".AAAAAA.",
  "AAAGGGAA",
  ".AAAGAA.",
  "AA.AA.AA",
  "...AA...",
];

const CARD_RANKS = ["A", "K", "Q", "J", "10"];
const CARD_SUITS = ["♠", "♥", "♦", "♣"];

function getProtectedRects(): DOMRect[] {
  const nodes = document.querySelectorAll(
    '[data-ai-chat-input="true"], textarea:focus, input:focus',
  );
  const rects: DOMRect[] = [];
  nodes.forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) rects.push(r);
  });
  return rects;
}

function isNearProtected(x: number, y: number, rects: DOMRect[], pad = 48): boolean {
  for (const r of rects) {
    if (
      x >= r.left - pad &&
      x <= r.right + pad &&
      y >= r.top - pad &&
      y <= r.bottom + pad
    ) {
      return true;
    }
  }
  return false;
}

function drawGraphGrid(ctx: CanvasRenderingContext2D, width: number, height: number, ink: string) {
  ctx.save();
  ctx.strokeStyle = ink;
  ctx.globalAlpha = 0.055;
  ctx.lineWidth = 1;
  const step = 20;
  for (let x = 0; x < width; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = 0; y < height; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawMosaicSprite(
  ctx: CanvasRenderingContext2D,
  sprite: string[],
  x: number,
  y: number,
  cell: number,
  palette: Record<string, string>,
  glyphs: string[],
  alpha: number,
  flipX = false,
) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `600 ${Math.max(8, Math.round(cell * 0.68))}px ui-monospace, monospace`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  for (let row = 0; row < sprite.length; row++) {
    const line = sprite[row];
    for (let col = 0; col < line.length; col++) {
      const key = line[col];
      if (key === ".") continue;
      const color = palette[key] ?? palette.A;
      const drawCol = flipX ? line.length - 1 - col : col;
      const cx = x + drawCol * (cell + 1);
      const cy = y + row * (cell + 1);

      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(cx, cy, cell, cell, 2.5);
      ctx.fill();

      ctx.fillStyle = key === "W" ? "rgba(24,24,24,0.45)" : "rgba(255,255,255,0.72)";
      const ch = glyphs[(row * 5 + col) % glyphs.length];
      ctx.fillText(ch, cx + cell / 2, cy + cell / 2 + 0.5);
    }
  }
  ctx.restore();
}

export const AiThemeCanvas: React.FC<{
  theme: AiThemeSpec | null;
  contained?: boolean;
}> = ({ theme, contained = false }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!theme) return;
    const canvas = canvasRef.current;
    if (!ctxAvailable(canvas)) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const chars = Array.from(theme.ascii.characters || "$:St;");
    const frameInterval = 1000 / theme.ascii.fps;

    let width = 800;
    let height = 600;
    let rafId = 0;
    let lastDraw = 0;
    let hidden = document.hidden;

    const resize = () => {
      const parent = contained ? canvas.parentElement : null;
      const rect = parent ? parent.getBoundingClientRect() : null;
      width = rect && rect.width > 0 ? rect.width : window.innerWidth;
      height = rect && rect.height > 0 ? rect.height : window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    // Side-margin placement keeps the center chat reading column crystal clear.
    const koiSwimmers = Array.from({ length: Math.max(4, Math.round(6 * theme.ascii.density)) }, (_, i) => {
      const onLeft = i % 2 === 0;
      return {
        x: onLeft ? 28 + (i * 22) % 90 : Math.max(width - 210, width * 0.76),
        y: 65 + ((i * 135) % Math.max(height - 180, 220)),
        vx: (onLeft ? 0.25 : -0.25) * theme.ascii.speed,
        vy: (i % 2 === 0 ? -0.35 : 0.35) * theme.ascii.speed,
        onLeft,
        phase: i * 1.3,
      };
    });

    const cards = Array.from({ length: Math.max(6, Math.round(10 * theme.ascii.density)) }, (_, i) => {
      const onLeft = i % 2 === 0;
      return {
        x: onLeft ? 24 + (i * 29) % 120 : Math.max(width - 155, width * 0.8),
        y: 50 + ((i * 120) % Math.max(height - 140, 220)),
        vx: (onLeft ? 0.16 : -0.16) * theme.ascii.speed,
        vy: (i % 3 === 0 ? 0.24 : -0.22) * theme.ascii.speed,
        rank: CARD_RANKS[i % CARD_RANKS.length],
        suit: CARD_SUITS[i % CARD_SUITS.length],
        phase: i * 0.9,
        accented: i % 2 === 1,
      };
    });

    const matrixCols = Math.max(12, Math.floor((width / 22) * theme.ascii.density));
    const drops = Array.from({ length: matrixCols }, (_, i) => ({
      x: (i + 0.5) * (width / matrixCols),
      y: Math.random() * height,
      speed: (2.2 + Math.random() * 2.4) * theme.ascii.speed,
      len: 6 + (i % 7),
    }));

    const count = Math.max(14, Math.round(52 * theme.ascii.density));
    const particles = Array.from({ length: count }, (_, i) => ({
      x: (i / count) * width + Math.random() * 40,
      y: Math.random() * height,
      vx: theme.ascii.scene === "rain" ? -0.45 * theme.ascii.speed : (Math.random() - 0.5) * 0.6 * theme.ascii.speed,
      vy:
        theme.ascii.scene === "rain"
          ? (2.5 + Math.random() * 1.8) * theme.ascii.speed
          : theme.ascii.scene === "ember"
            ? -(0.85 + Math.random() * 1.1) * theme.ascii.speed
            : (Math.random() - 0.5) * 0.4 * theme.ascii.speed,
      glyph: chars[i % chars.length],
      phase: Math.random() * Math.PI * 2,
      alpha: 0.28 + Math.random() * 0.35,
    }));

    const drawCenterVignette = () => {
      if (width < 520) return;
      const grad = ctx.createRadialGradient(
        width * 0.5,
        height * 0.5,
        Math.min(width, height) * 0.12,
        width * 0.5,
        height * 0.5,
        width * 0.48,
      );
      grad.addColorStop(0, `${theme.colors.bg}cc`);
      grad.addColorStop(0.55, `${theme.colors.bg}55`);
      grad.addColorStop(1, `${theme.colors.bg}00`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    };

    const drawFrame = (now: number) => {
      ctx.clearRect(0, 0, width, height);
      const protectedRects = getProtectedRects();

      if (theme.ascii.scene === "koi" || theme.ascii.scene === "lagoon") {
        drawGraphGrid(ctx, width, height, theme.colors.ink);
        const isLagoon = theme.ascii.scene === "lagoon";
        const palette: Record<string, string> = isLagoon
          ? { W: "#f8fafc", A: theme.colors.accent, G: "#eab308", L: "#22c55e", D: "#1e293b", P: "#f472b6" }
          : { W: "#ffffff", A: theme.colors.accent, G: "#e8a838", L: "#2e8b57", D: "#2b2d2f", P: "#f29cb8" };

        // Lily pads / reef clusters in corners
        drawMosaicSprite(ctx, LILY_PAD_SPRITE, 26, height - 125, 10, palette, chars, 0.85);
        drawMosaicSprite(ctx, LILY_PAD_SPRITE, width - 120, 72, 10, palette, chars, 0.85);

        const sprite = isLagoon ? HONU_MOSAIC_SPRITE : KOI_MOSAIC_SPRITE;
        for (let i = 0; i < koiSwimmers.length; i++) {
          const koi = koiSwimmers[i];
          if (!reducedMotion) {
            koi.y += koi.vy;
            koi.x += Math.sin(now * 0.0014 + koi.phase) * 0.35 * theme.ascii.speed;
            if (koi.y > height + 40) koi.y = -110;
            if (koi.y < -120) koi.y = height + 30;
          }
          const near = isNearProtected(koi.x + 50, koi.y + 40, protectedRects, 56);
          drawMosaicSprite(
            ctx,
            sprite,
            koi.x,
            koi.y,
            11,
            palette,
            chars,
            near ? 0.12 : 0.9,
            !koi.onLeft,
          );
        }
        drawCenterVignette();
        return;
      }

      if (theme.ascii.scene === "garden") {
        // Botanical layered leaves & coral blossom on left and right margins (Paper Garden style)
        const sway = reducedMotion ? 0 : Math.sin(now * 0.0012 * theme.ascii.speed) * 4;
        ctx.save();
        // Left botanical stems
        ctx.fillStyle = "#8aa57d";
        for (let i = 0; i < 7; i++) {
          ctx.globalAlpha = 0.36 + (i % 2) * 0.14;
          ctx.beginPath();
          ctx.ellipse(42 + (i % 2) * 34 + sway * 0.5, height - 70 - i * 44, 32, 14, -0.5 + (i % 2) * 0.25, 0, Math.PI * 2);
          ctx.fill();
        }
        // Right botanical stems + blossom
        for (let i = 0; i < 7; i++) {
          ctx.fillStyle = i % 2 === 0 ? "#7a9a6c" : "#9bb38e";
          ctx.globalAlpha = 0.45;
          ctx.beginPath();
          ctx.ellipse(width - 48 - (i % 2) * 38 - sway, height * 0.38 + i * 40, 34, 14, 0.55 - (i % 2) * 0.2, 0, Math.PI * 2);
          ctx.fill();
        }
        // Coral layered blossom
        const bx = width - 85 - sway * 0.5;
        const by = height - 105;
        ctx.fillStyle = theme.colors.accent;
        ctx.globalAlpha = 0.72;
        ctx.beginPath();
        ctx.arc(bx, by, 26, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#f2a08b";
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        ctx.arc(bx - 3, by - 3, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        drawCenterVignette();
        return;
      }

      if (theme.ascii.scene === "halftone") {
        // Halftone Dawn sweeping dot arcs in bottom-right & top-left corners
        const pulse = reducedMotion ? 0 : Math.sin(now * 0.0014 * theme.ascii.speed) * 0.15;
        ctx.save();
        const originX = width - 40;
        const originY = height - 40;
        const rings = 14;
        for (let r = 2; r < rings; r++) {
          const radius = r * 20;
          const dots = Math.max(10, Math.round(r * 3.5));
          for (let d = 0; d < dots; d++) {
            const angle = Math.PI + (d / dots) * (Math.PI * 0.65) + pulse * 0.1;
            const dx = originX + Math.cos(angle) * radius;
            const dy = originY + Math.sin(angle) * radius;
            if (dx < 0 || dy < 0) continue;
            const near = isNearProtected(dx, dy, protectedRects, 44);
            ctx.globalAlpha = near ? 0.06 : Math.max(0.15, 0.72 - r * 0.035);
            ctx.fillStyle = r < 9 ? theme.colors.accent : theme.colors.ink;
            ctx.beginPath();
            ctx.arc(dx, dy, Math.max(1.8, 5.2 - r * 0.24), 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
        drawCenterVignette();
        return;
      }

      if (theme.ascii.scene === "card") {
        drawGraphGrid(ctx, width, height, theme.colors.ink);
        ctx.font = "600 11.5px ui-monospace, SFMono-Regular, Menlo, monospace";
        for (const c of cards) {
          if (!reducedMotion) {
            c.x += c.vx;
            c.y += c.vy + Math.sin(now * 0.0014 + c.phase) * 0.2;
            if (c.x > width + 90) c.x = -90;
            if (c.x < -90) c.x = width + 90;
            if (c.y > height + 90) c.y = -90;
            if (c.y < -90) c.y = height + 90;
          }
          const near = isNearProtected(c.x + 30, c.y + 30, protectedRects, 64);
          ctx.globalAlpha = near ? 0.06 : 0.62;
          ctx.fillStyle = c.accented ? theme.colors.accent : theme.colors.ink;
          const rPad = c.rank.length === 2 ? c.rank : `${c.rank} `;
          const lines = [
            "┌─────┐",
            `│${rPad} ${c.suit} │`,
            `│  ${c.suit}  │`,
            `│ ${c.suit} ${rPad}│`,
            "└─────┘",
          ];
          for (let row = 0; row < lines.length; row++) {
            ctx.fillText(lines[row], c.x, c.y + row * 13);
          }
        }
        ctx.globalAlpha = 1;
        drawCenterVignette();
        return;
      }

      if (theme.ascii.scene === "matrix") {
        ctx.font = "600 13px ui-monospace, SFMono-Regular, Menlo, monospace";
        for (let i = 0; i < drops.length; i++) {
          const d = drops[i];
          if (!reducedMotion) {
            d.y += d.speed;
            if (d.y > height + d.len * 15) d.y = -20;
          }
          for (let k = 0; k < d.len; k++) {
            const cy = d.y - k * 14;
            if (cy < -15 || cy > height + 15) continue;
            const near = isNearProtected(d.x, cy, protectedRects, 42);
            ctx.globalAlpha = near ? 0.04 : k === 0 ? 0.78 : Math.max(0.08, 0.45 - k * 0.05);
            ctx.fillStyle = k === 0 ? theme.colors.ink : theme.colors.accent;
            const ch = chars[(i + k + Math.floor(now / 180)) % chars.length];
            ctx.fillText(ch, d.x, cy);
          }
        }
        ctx.globalAlpha = 1;
        drawCenterVignette();
        return;
      }

      if (theme.ascii.scene === "waves") {
        ctx.font = "500 13px ui-monospace, SFMono-Regular, Menlo, monospace";
        const rows = Math.max(4, Math.round(8 * theme.ascii.density));
        for (let r = 0; r < rows; r++) {
          const baseY = ((r + 1) / (rows + 1)) * height;
          for (let x = 12; x < width; x += 24) {
            const y = baseY + Math.sin(x * 0.015 + now * 0.002 * theme.ascii.speed + r) * 14;
            const near = isNearProtected(x, y, protectedRects, 44);
            ctx.globalAlpha = near ? 0.04 : 0.4;
            ctx.fillStyle = r % 2 === 0 ? theme.colors.accent : theme.colors.ink;
            const ch = chars[(r + Math.floor(x / 24)) % chars.length];
            ctx.fillText(ch, x, y);
          }
        }
        ctx.globalAlpha = 1;
        drawCenterVignette();
        return;
      }

      ctx.font = "500 13px ui-monospace, SFMono-Regular, Menlo, monospace";
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (!reducedMotion) {
          p.x += p.vx;
          p.y += p.vy;
          if (p.x > width + 20) p.x = -20;
          if (p.x < -20) p.x = width + 20;
          if (p.y > height + 20) p.y = -20;
          if (p.y < -20) p.y = height + 20;
        }
        const twinkle =
          theme.ascii.scene === "stars" || theme.ascii.scene === "ember"
            ? 0.65 + 0.35 * Math.sin(now * 0.003 + p.phase)
            : 1;
        const near = isNearProtected(p.x, p.y, protectedRects, 44);
        ctx.globalAlpha = near ? 0.04 : p.alpha * twinkle;
        ctx.fillStyle = i % 3 === 0 ? theme.colors.accent : theme.colors.ink;
        ctx.fillText(p.glyph, p.x, p.y);
      }
      ctx.globalAlpha = 1;
      drawCenterVignette();
    };

    const tick = (now: number) => {
      if (hidden || reducedMotion) return;
      if (now - lastDraw >= frameInterval) {
        lastDraw = now;
        drawFrame(now);
      }
      rafId = window.requestAnimationFrame(tick);
    };

    const onVisibility = () => {
      hidden = document.hidden;
      if (!hidden && !reducedMotion) {
        lastDraw = 0;
        rafId = window.requestAnimationFrame(tick);
      } else if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    drawFrame(performance.now());
    if (!reducedMotion && !hidden) {
      rafId = window.requestAnimationFrame(tick);
    }

    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [theme, contained]);

  if (!theme) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={
        contained
          ? "pointer-events-none absolute inset-0 z-0"
          : "pointer-events-none fixed inset-0 z-[1]"
      }
    />
  );
};

function ctxAvailable(canvas: HTMLCanvasElement | null): canvas is HTMLCanvasElement {
  return Boolean(canvas);
}
