import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { MacWindow } from './MacWindow';
import { DashboardShell } from './DashboardShell';

/**
 * Hero visual: Noska's real workspace chrome (tab strip + floating sidebar +
 * topbar + interactive doc/canvas/graph/AI panes) inside a window frame,
 * auto-cycling smoothly and allowing direct clicks on any mode tab.
 */
export function HeroScene() {
  const ref = useRef<HTMLDivElement>(null);
  const px = useSpring(useMotionValue(0.5), { stiffness: 55, damping: 22 });
  const py = useSpring(useMotionValue(0.5), { stiffness: 55, damping: 22 });
  const [mode, setMode] = useState('doc');
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const order = ['doc', 'canvas', 'graph', 'ai'];
    const id = setInterval(() => {
      setMode((prev) => {
        const idx = order.indexOf(prev);
        return order[(idx + 1) % order.length];
      });
    }, 3600);
    return () => clearInterval(id);
  }, [paused]);

  const handleSelectMode = (nextMode: string) => {
    setMode(nextMode);
    setPaused(true);
  };

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    px.set((e.clientX - rect.left) / rect.width);
    py.set((e.clientY - rect.top) / rect.height);
  };

  const handleLeave = () => {
    px.set(0.5);
    py.set(0.5);
    setPaused(false);
  };

  const mainX = useTransform(px, [0, 1], [-6, 6]);
  const mainY = useTransform(py, [0, 1], [-4, 4]);

  return (
    <div ref={ref} className="hero-scene" onMouseMove={handleMove} onMouseLeave={handleLeave}>
      <motion.div
        className="hero-scene-main"
        style={{ x: mainX, y: mainY }}
        initial={{ opacity: 0, y: 16, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
      >
        <MacWindow title="" className="hero-scene-window">
          <div className="hero-scene-dash-stage">
            <DashboardShell mode={mode} onModeChange={handleSelectMode} instanceId="hero" />
          </div>
        </MacWindow>
      </motion.div>
    </div>
  );
}
