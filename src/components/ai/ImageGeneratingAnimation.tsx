import React, { useEffect, useRef } from 'react';

interface ImageGeneratingAnimationProps {
  visible: boolean;
  prompt?: string;
}

/**
 * Dot-matrix luminous orb animation for image generation, inspired by
 * tactile glass-orb & dot-grid motion systems.
 * Runs on a high-DPI <canvas> at 60fps with zero React rerenders and
 * respects prefers-reduced-motion.
 */
const ImageGeneratingAnimation = React.memo(function ImageGeneratingAnimation({
  visible,
  prompt,
}: ImageGeneratingAnimationProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!visible) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    const start = performance.now();

    const render = (now: number) => {
      const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
      const width = canvas.clientWidth || 320;
      const height = canvas.clientHeight || 190;
      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      const isDark = document.documentElement.classList.contains('dark');
      const t = reducedMotion ? 1.2 : (now - start) / 1000;

      // Smooth figure-eight / Lissajous path for the luminous orb
      const orbX = width * 0.5 + Math.sin(t * 0.85) * (width * 0.24);
      const orbY = height * 0.54 + Math.sin(t * 1.45 + 0.7) * (height * 0.2);

      // Cycle hue softly between periwinkle-blue (225) and coral-rose (350)
      const hueMix = (Math.sin(t * 0.55) + 1) * 0.5;
      const rCol = Math.round(115 + hueMix * 110);
      const gCol = Math.round(135 - hueMix * 25);
      const bCol = Math.round(225 - hueMix * 85);

      // Subtle ambient radial wash behind the orb
      const wash = ctx.createRadialGradient(orbX, orbY, 4, orbX, orbY, 95);
      wash.addColorStop(0, `rgba(${rCol}, ${gCol}, ${bCol}, ${isDark ? 0.22 : 0.16})`);
      wash.addColorStop(1, `rgba(${rCol}, ${gCol}, ${bCol}, 0)`);
      ctx.fillStyle = wash;
      ctx.fillRect(0, 0, width, height);

      // Fine dot-matrix grid
      const cols = 13;
      const rows = 9;
      const padX = 24;
      const padY = 18;
      const stepX = (width - padX * 2) / (cols - 1);
      const stepY = (height - padY * 2) / (rows - 1);

      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const x = padX + col * stepX;
          const y = padY + row * stepY;
          const dx = x - orbX;
          const dy = y - orbY;
          const dist = Math.hypot(dx, dy);

          // Proximity falloff: dots near the orb bloom in size and color
          const influence = Math.max(0, 1 - dist / 84);
          const eased = influence * influence * (3 - 2 * influence);
          const radius = 1.25 + eased * 6.2;

          ctx.beginPath();
          ctx.arc(x, y, radius, 0, Math.PI * 2);
          if (eased > 0.04) {
            const alpha = (isDark ? 0.25 : 0.2) + eased * (isDark ? 0.7 : 0.65);
            ctx.fillStyle = `rgba(${rCol}, ${gCol}, ${bCol}, ${alpha.toFixed(3)})`;
          } else {
            ctx.fillStyle = isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(28, 27, 24, 0.11)';
          }
          ctx.fill();
        }
      }

      // Frosted glass orb with specular highlight
      const orbRadius = 15;
      const orbGrad = ctx.createRadialGradient(
        orbX - 4,
        orbY - 5,
        2,
        orbX,
        orbY,
        orbRadius
      );
      orbGrad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
      orbGrad.addColorStop(0.55, `rgba(${Math.min(255, rCol + 65)}, ${Math.min(255, gCol + 65)}, ${Math.min(255, bCol + 45)}, 0.68)`);
      orbGrad.addColorStop(1, `rgba(${rCol}, ${gCol}, ${bCol}, 0.28)`);

      ctx.beginPath();
      ctx.arc(orbX, orbY, orbRadius, 0, Math.PI * 2);
      ctx.fillStyle = orbGrad;
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.stroke();

      ctx.restore();
      if (!reducedMotion) {
        rafId = requestAnimationFrame(render);
      }
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      className="noska-message-enter my-2 w-full max-w-[320px] rounded-3xl border border-black/[0.06] dark:border-white/[0.08]
        bg-gradient-to-b from-white/95 to-[#f6f4f8]/95 dark:from-[#1b1b22]/95 dark:to-[#15151a]/95
        shadow-[0_12px_36px_rgba(90,95,160,0.12)] dark:shadow-[0_12px_36px_rgba(0,0,0,0.45)]
        backdrop-blur-md overflow-hidden"
      role="status"
      aria-live="polite"
      aria-label="Generating image"
    >
      <div className="px-4 pt-3.5 pb-1">
        <p className="text-[13.5px] font-semibold tracking-tight text-[#1c1b18] dark:text-[#f2f0f5] leading-snug">
          Generating your{' '}
          <span className="bg-gradient-to-r from-indigo-400 via-purple-400 to-rose-400 bg-clip-text text-transparent">
            Image
          </span>
        </p>
        {prompt && (
          <p className="mt-0.5 text-[11px] text-[#706c64] dark:text-[#a09c94] truncate">
            {prompt}
          </p>
        )}
      </div>

      <div className="px-2 pb-2">
        <canvas
          ref={canvasRef}
          className="w-full h-[176px] rounded-2xl block"
        />
      </div>
    </div>
  );
});

export default ImageGeneratingAnimation;
