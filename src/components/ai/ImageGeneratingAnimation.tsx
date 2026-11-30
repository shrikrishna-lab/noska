import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Code2, Image as ImageIcon } from 'lucide-react';

interface ImageGeneratingAnimationProps {
  visible: boolean;
  prompt?: string;
}

/**
 * Editorial image-generation status & live canvas shimmer card for Noska AI Space.
 * Runs a lightweight 60fps dot-grid sweep on <canvas> and tracks elapsed seconds
 * without causing React re-renders in parent message lists.
 */
const ImageGeneratingAnimation = React.memo(function ImageGeneratingAnimation({
  visible,
  prompt,
}: ImageGeneratingAnimationProps) {
  const shouldReduceMotion = useReducedMotion();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);

  useEffect(() => {
    if (!visible) {
      setElapsedMs(0);
      return;
    }
    const started = performance.now();
    const timer = window.setInterval(() => {
      setElapsedMs(performance.now() - started);
    }, 100);
    return () => window.clearInterval(timer);
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const start = performance.now();

    const render = (now: number) => {
      const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
      const width = canvas.clientWidth || 360;
      const height = canvas.clientHeight || 110;
      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      const isDark = document.documentElement.classList.contains('dark');
      const t = shouldReduceMotion ? 1.0 : (now - start) / 1000;

      // Smooth Lissajous focal point
      const orbX = width * 0.5 + Math.sin(t * 0.9) * (width * 0.28);
      const orbY = height * 0.52 + Math.sin(t * 1.45 + 0.6) * (height * 0.22);

      // Warm sage-emerald & slate luminous wash (matches Noska editorial palette)
      const wash = ctx.createRadialGradient(orbX, orbY, 4, orbX, orbY, 105);
      wash.addColorStop(0, isDark ? 'rgba(110, 195, 145, 0.18)' : 'rgba(92, 138, 102, 0.14)');
      wash.addColorStop(1, 'rgba(92, 138, 102, 0)');
      ctx.fillStyle = wash;
      ctx.fillRect(0, 0, width, height);

      const cols = 18;
      const rows = 6;
      const padX = 18;
      const padY = 14;
      const stepX = (width - padX * 2) / (cols - 1);
      const stepY = (height - padY * 2) / (rows - 1);

      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const x = padX + col * stepX;
          const y = padY + row * stepY;
          const dist = Math.hypot(x - orbX, y - orbY);
          const influence = Math.max(0, 1 - dist / 86);
          const eased = influence * influence * (3 - 2 * influence);
          const radius = 1.15 + eased * 3.2;

          ctx.beginPath();
          ctx.arc(x, y, radius, 0, Math.PI * 2);
          if (eased > 0.05) {
            const alpha = (isDark ? 0.24 : 0.2) + eased * 0.55;
            ctx.fillStyle = isDark
              ? `rgba(134, 219, 168, ${alpha.toFixed(3)})`
              : `rgba(82, 128, 92, ${alpha.toFixed(3)})`;
          } else {
            ctx.fillStyle = isDark ? 'rgba(255, 255, 255, 0.09)' : 'rgba(28, 27, 24, 0.09)';
          }
          ctx.fill();
        }
      }

      ctx.restore();
      if (!shouldReduceMotion) {
        rafId = requestAnimationFrame(render);
      }
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [visible, shouldReduceMotion]);

  if (!visible) return null;

  const elapsedFormatted = `${(elapsedMs / 1000).toFixed(1)}s`;

  return (
    <motion.div
      initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className="flex items-start gap-3 py-2"
      role="status"
      aria-live="polite"
      aria-label="Generating image"
    >
      {/* Editorial <> glyph matching reference */}
      <div className="mt-3 shrink-0 text-[var(--muted)]">
        <Code2 size={15} strokeWidth={2} />
      </div>

      <div className="flex-1 max-w-[440px] space-y-2">
        {/* Status Card */}
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5 shadow-xs space-y-2">
          <div className="text-[13px] font-semibold tracking-tight text-[var(--text)] leading-snug">
            Generating image...
          </div>

          <div className="flex items-center gap-2 text-[12.5px] font-medium text-emerald-700 dark:text-emerald-400">
            <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-emerald-500/12 border border-emerald-500/20 shrink-0">
              <ImageIcon size={12} strokeWidth={2} />
            </span>
            <span>Image artifact</span>
          </div>

          <div className="flex items-center justify-between gap-3 pt-0.5">
            <span className="text-[12px] text-[var(--muted)] truncate">
              {prompt ? `Rendering “${prompt}”` : 'Running the creative engines...'}
            </span>
            <span className="text-[11px] font-mono tabular-nums text-[var(--muted)] shrink-0">
              {elapsedFormatted}
            </span>
          </div>
        </div>

        {/* Smooth live dot-grid preview */}
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)]/80 overflow-hidden">
          <canvas
            ref={canvasRef}
            className="w-full h-[96px] block"
          />
        </div>
      </div>
    </motion.div>
  );
});

export default ImageGeneratingAnimation;
