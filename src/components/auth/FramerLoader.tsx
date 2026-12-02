import React, { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import RingLoader from "./RingLoader";
import {
  BRAND_SPLASH_MAX_MS,
  usePrefersReducedMotion,
} from "../ui/loaderContract";

export interface FramerLoaderProps {
  brandName?: string;
  message?: string;
  /** @deprecated Fake progress counters are disabled; kept optional for caller compatibility. */
  counterDuration?: number;
  textColor?: string;
  background?: string;
  onComplete?: () => void;
  autoStart?: boolean;
}

export default function FramerLoader({
  brandName = "Noska®",
  message = "",
  textColor = "#0f172a",
  background = "#f8fafc",
  onComplete,
  autoStart = true,
}: FramerLoaderProps) {
  const reducedMotion = usePrefersReducedMotion();
  const [variant, setVariant] = useState<"visible" | "exit">("visible");
  const completedRef = useRef(false);

  const triggerComplete = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    onComplete?.();
  };

  useEffect(() => {
    if (!autoStart) return;

    if (reducedMotion) {
      triggerComplete();
      return;
    }

    // Exit immediately on next frame; never hold a fixed fake-progress timer.
    const raf = window.requestAnimationFrame(() => {
      setVariant("exit");
    });
    const maxTimer = window.setTimeout(triggerComplete, BRAND_SPLASH_MAX_MS);

    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(maxTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart, reducedMotion]);

  if (reducedMotion && autoStart) {
    return null;
  }

  return (
    <motion.div
      className="fixed inset-0 flex items-center justify-center z-50 overflow-hidden"
      style={{ pointerEvents: "none" }}
    >
      <motion.div
        initial={{ opacity: 1 }}
        animate={
          variant === "exit"
            ? {
                opacity: 0,
                transition: { duration: 0.22, ease: [0.16, 1, 0.3, 1] },
              }
            : { opacity: 1 }
        }
        onAnimationComplete={() => {
          if (variant === "exit") {
            triggerComplete();
          }
        }}
        className="absolute inset-0 flex items-center justify-center backdrop-blur-md"
        style={{ backgroundColor: background, pointerEvents: "auto" }}
      >
        <div
          className="flex flex-col items-center justify-center gap-3 px-8 select-none"
          style={{ color: textColor }}
        >
          <div
            className="text-2xl font-bold tracking-tight uppercase"
            style={{
              fontFamily: '"Inter Display", "Inter", sans-serif',
              letterSpacing: "-0.05em",
              color: textColor,
            }}
          >
            {brandName}
          </div>
          <div className="flex items-center gap-2">
            <RingLoader size={14} color={textColor} />
            {message ? (
              <span className="text-[11px] font-mono tracking-wider uppercase font-medium opacity-60">
                {message}
              </span>
            ) : null}
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
