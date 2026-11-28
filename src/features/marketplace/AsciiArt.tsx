import React, { useEffect, useState } from "react";

const BRAILLE_SPINNER = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
const HALFTONE_GLYPHS = [" ", "·", "∘", "•", "░", "▒", "•", "∘", "·", " "];

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false,
  );
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);
  return reduced;
}

/** Crisp braille spinner for status pills and live sync indicators. */
export function AsciiSpinner({ className = "" }: { className?: string }) {
  const reduced = usePrefersReducedMotion();
  const [frame, setFrame] = useState(0);

  useEffect(() => {
    if (reduced) return;
    const id = window.setInterval(() => {
      setFrame((f) => (f + 1) % BRAILLE_SPINNER.length);
    }, 95);
    return () => window.clearInterval(id);
  }, [reduced]);

  return (
    <span aria-hidden="true" className={`font-mono inline-block w-[1ch] text-center ${className}`}>
      {reduced ? "●" : BRAILLE_SPINNER[frame]}
    </span>
  );
}

/** Subtle animated ASCII halftone wave backdrop for the hero section. */
export function AsciiHalftoneBackdrop() {
  const reduced = usePrefersReducedMotion();
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (reduced) return;
    const id = window.setInterval(() => {
      setTick((t) => (t + 1) % 120);
    }, 160);
    return () => window.clearInterval(id);
  }, [reduced]);

  const rows = 9;
  const cols = 64;
  const lines: string[] = [];
  for (let r = 0; r < rows; r++) {
    let line = "";
    for (let c = 0; c < cols; c++) {
      // Soft radial fade near center where the hero headline sits
      const dx = (c - cols / 2) / (cols / 2);
      const dy = (r - rows / 2) / (rows / 2);
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < 0.42) {
        line += " ";
        continue;
      }
      const wave = Math.sin(c * 0.22 + r * 0.55 - tick * 0.25) + Math.cos(c * 0.11 - tick * 0.15);
      const idx = Math.max(
        0,
        Math.min(HALFTONE_GLYPHS.length - 1, Math.floor(((wave + 2) / 4) * HALFTONE_GLYPHS.length)),
      );
      line += HALFTONE_GLYPHS[idx];
    }
    lines.push(line);
  }

  return (
    <pre
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none font-mono text-[11px] leading-[1.35] tracking-[0.25em] text-[#8c887f]/25 flex flex-col items-center justify-center"
    >
      {lines.map((l, i) => (
        <span key={i}>{l}</span>
      ))}
    </pre>
  );
}

/** Blinking editorial cursor for the hero headline. */
export function AsciiBlinkingCursor() {
  const reduced = usePrefersReducedMotion();
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    if (reduced) return;
    const id = window.setInterval(() => setVisible((v) => !v), 540);
    return () => window.clearInterval(id);
  }, [reduced]);

  return (
    <span
      aria-hidden="true"
      className={`inline-block w-[2px] h-[0.9em] align-middle ml-1.5 bg-[#1c1b18] transition-opacity duration-100 ${
        visible ? "opacity-85" : "opacity-15"
      }`}
    />
  );
}

/** Animated ASCII progress bar for the Noska Market Hub sync card. */
export function AsciiProgressBar({ percent }: { percent: number }) {
  const total = 14;
  const filled = Math.round((Math.max(0, Math.min(100, percent)) / 100) * total);
  const bar = "█".repeat(filled) + "░".repeat(total - filled);
  return (
    <span className="font-mono text-[10px] tracking-tight text-[#706c64]">
      [{bar}] {percent}%
    </span>
  );
}
