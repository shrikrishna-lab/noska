import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

interface OnboardingTransitionOverlayProps {
  workspaceName: string;
  username?: string | null;
  onDone: () => void;
}

const LEFT_ASCII_HAND = [
  "     _.-._            ",
  "   /| | | |_          ",
  "  | | | | | |         ",
  "  |_|_|_|_| |   ____  ",
  "  |         \\__/   _) ",
  "  |   YOU        __)  ",
  "  |             _)    ",
  "   \\___________/      ",
].join("\n");

const RIGHT_ASCII_HAND = [
  "            _.-._     ",
  "          _| | | |\\   ",
  "         | | | | | |  ",
  "  ____   | |_|_|_|_|  ",
  " (_   \\__/         |  ",
  "  (__    NOSKA     |  ",
  "    (_             |  ",
  "      \\___________/   ",
].join("\n");

const CLASPED_ASCII_HANDSHAKE = [
  "        _.-._   _.-._        ",
  "      /| | | \\_/ | | |\\      ",
  "     | | | | / \\ | | | |     ",
  "     | |_|_|/   \\|_|_| |     ",
  "     |   \\  CLASP  /   |     ",
  "     |    \\_______/    |     ",
  "      \\_______________/      ",
].join("\n");

function playIntroAudio() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    if (ctx.state === "suspended") void ctx.resume();
    const now = ctx.currentTime;

    const tone = (freq: number, offset: number, dur: number, type: OscillatorType, gainPeak: number, endFreq?: number) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + offset);
      if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, now + offset + dur);
      g.gain.setValueAtTime(0.0001, now + offset);
      g.gain.exponentialRampToValueAtTime(gainPeak, now + offset + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, now + offset + dur);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + dur + 0.02);
    };

    tone(392, 0.02, 0.16, "triangle", 0.075, 440);
    tone(493.88, 0.18, 0.16, "triangle", 0.075, 523.25);
    tone(587.33, 0.34, 0.16, "triangle", 0.075, 659.25);
    tone(659.25, 0.48, 0.2, "triangle", 0.085, 783.99);

    [261.63, 329.63, 392.0, 493.88].forEach((f, i) => tone(f, 0.95 + i * 0.04, 1.1, "sine", 0.04));
    tone(783.99, 1.4, 0.45, "sine", 0.055);
    tone(1046.5, 1.52, 0.65, "sine", 0.05);

    setTimeout(() => { ctx.close().catch(() => {}); }, 3200);
  } catch {
    // Ignore
  }
}

function playHandshakeSound() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    if (ctx.state === "suspended") void ctx.resume();
    const now = ctx.currentTime;

    const chime = (freq: number, offset: number, dur: number, peak: number) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + offset);
      g.gain.setValueAtTime(0.0001, now + offset);
      g.gain.exponentialRampToValueAtTime(peak, now + offset + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + offset + dur);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + dur + 0.02);
    };

    chime(523.25, 0, 0.35, 0.08);
    chime(659.25, 0.07, 0.4, 0.075);
    chime(783.99, 0.14, 0.55, 0.07);
    chime(1046.5, 0.22, 0.85, 0.065);

    setTimeout(() => { ctx.close().catch(() => {}); }, 1300);
  } catch {
    // Ignore
  }
}

export default function OnboardingTransitionOverlay({
  workspaceName,
  username,
  onDone,
}: OnboardingTransitionOverlayProps) {
  const [handshakeReady, setHandshakeReady] = useState(false);
  const [shaken, setShaken] = useState(false);
  const [pointer, setPointer] = useState<{ x: number; y: number }>({ x: -300, y: -300 });

  useEffect(() => {
    playIntroAudio();
    const readyTimer = setTimeout(() => setHandshakeReady(true), 2300);
    return () => clearTimeout(readyTimer);
  }, []);

  const triggerHandshake = () => {
    if (shaken) return;
    setShaken(true);
    playHandshakeSound();
    setTimeout(onDone, 1450);
  };

  return (
    <motion.div
      initial={{ opacity: 1 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.03 }}
      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      onPointerMove={(e) => setPointer({ x: e.clientX, y: e.clientY })}
      className="fixed inset-0 z-[120] overflow-hidden select-none"
      style={{
        background: "#FAF8F4",
        cursor: handshakeReady && !shaken ? "none" : "default",
      }}
      aria-label="Opening workspace"
    >
      {/* Beat 1: Kinetic geometric blocks (0s -> 1.05s) */}
      <motion.div
        className="absolute inset-0 pointer-events-none"
        initial={{ opacity: 1 }}
        animate={{ opacity: 0 }}
        transition={{ delay: 0.95, duration: 0.35 }}
      >
        <motion.div
          initial={{ x: -220, y: 80, opacity: 0 }}
          animate={{ x: 0, y: 0, opacity: 1 }}
          transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
          className="absolute top-[10%] left-[8%] w-[28vw] max-w-[260px] h-[24vh] rounded-sm"
          style={{ background: "#F598E4" }}
        />
        <motion.div
          initial={{ scale: 0.65, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.12, duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          className="absolute top-[42%] left-[36%] w-[24vw] max-w-[220px] h-[22vh]"
          style={{
            backgroundColor: "#141414",
            backgroundImage:
              "linear-gradient(to right, rgba(255,255,255,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.22) 1px, transparent 1px)",
            backgroundSize: "14px 14px",
          }}
        />
        <motion.div
          initial={{ x: 200, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          transition={{ delay: 0.2, duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          className="absolute top-[12%] right-0 w-[14vw] max-w-[140px] h-[44vh]"
          style={{ background: "#E59F1F" }}
        />
        <motion.div
          initial={{ y: 180, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.26, duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          className="absolute bottom-0 right-[18%] w-[26vw] max-w-[240px] h-[26vh]"
          style={{ background: "#B8B8B8" }}
        />
      </motion.div>

      {/* Beat 2 & 3: Cobalt Blue + Rising Cream Arch + "hell*!" + ASCII Handshake */}
      <motion.div
        className="absolute inset-0 flex items-end justify-center overflow-hidden"
        style={{ background: "#2474EB" }}
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.88, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      >
        <motion.div
          initial={{ y: "78%" }}
          animate={{ y: "10%" }}
          transition={{ delay: 0.98, duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
          className="w-[130vw] max-w-[1200px] h-[95vh] flex flex-col items-center justify-center px-6 relative"
          style={{
            background: "#F4EDE1",
            borderTopLeftRadius: "9999px",
            borderTopRightRadius: "9999px",
          }}
        >
          {/* Hello Typography */}
          <motion.div
            animate={{ y: handshakeReady ? -42 : 0, scale: handshakeReady ? 0.8 : 1 }}
            transition={{ type: "spring", stiffness: 220, damping: 24 }}
            className="relative flex flex-col items-center"
          >
            <motion.svg
              width="76"
              height="48"
              viewBox="0 0 76 48"
              fill="none"
              className="ml-24 -mb-2"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 1.35, duration: 0.4 }}
            >
              <motion.path
                d="M14 40 C 8 18, 28 8, 32 24 C 35 36, 18 42, 22 24 C 26 8, 52 10, 52 26 C 52 38, 36 38, 42 22 C 47 10, 62 6, 70 8"
                stroke="#1C1B18"
                strokeWidth="2.2"
                strokeLinecap="round"
                fill="none"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ delay: 1.4, duration: 0.75, ease: "easeOut" }}
              />
            </motion.svg>

            <motion.div
              initial={{ y: 28, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 1.25, duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
              className="flex items-center font-extrabold tracking-[-0.04em] leading-none"
              style={{ fontSize: "clamp(54px, 10vw, 112px)", color: "#1C1B18" }}
            >
              <span>hell</span>
              <motion.svg
                viewBox="0 0 100 100"
                className="mx-1"
                style={{ width: "0.88em", height: "0.88em" }}
                initial={{ scale: 0, rotate: -90 }}
                animate={{ scale: 1, rotate: 270 }}
                transition={{ delay: 1.35, duration: 1.25, ease: [0.16, 1, 0.3, 1] }}
              >
                <polygon
                  fill="#66B692"
                  points="50,2 59,25 81,12 73,36 98,38 77,53 95,72 69,71 74,96 52,79 38,99 36,74 11,83 24,60 1,50 24,40 11,17 36,26 38,1 52,21"
                />
              </motion.svg>
              <span>!</span>
            </motion.div>
          </motion.div>

          {/* Beat 3: Equal-Sized ASCII Hands + Real Handshake Animation & Dialog */}
          <AnimatePresence mode="wait">
            {handshakeReady && !shaken && (
              <motion.div
                key="ascii-wait"
                initial={{ opacity: 0, y: 40, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ type: "spring", stiffness: 220, damping: 22 }}
                className="flex flex-col items-center gap-3 -mt-2"
              >
                <motion.button
                  type="button"
                  onClick={triggerHandshake}
                  whileHover={{ scale: 1.04, x: -6 }}
                  whileTap={{ scale: 0.96 }}
                  className="relative rounded-2xl px-5 py-3 border-2 transition-colors"
                  style={{
                    background: "#FFFFFF",
                    borderColor: "#1C1B18",
                    boxShadow: "0 16px 40px rgba(28,27,24,0.12)",
                    cursor: "none",
                  }}
                  aria-label="Shake hands to open workspace"
                >
                  <pre
                    className="font-mono text-[13px] sm:text-[15px] leading-[1.2] font-bold text-left m-0"
                    style={{ color: "#1C1B18" }}
                  >
                    {RIGHT_ASCII_HAND}
                  </pre>
                </motion.button>

                <span
                  className="px-4 py-1.5 rounded-full text-xs font-mono font-semibold"
                  style={{ background: "#1C1B18", color: "#FAF8F4" }}
                >
                  Move your ASCII hand &amp; click to shake
                </span>
              </motion.div>
            )}

            {shaken && (
              <motion.div
                key="ascii-clasp"
                initial={{ opacity: 0, scale: 0.85 }}
                animate={{
                  opacity: 1,
                  scale: 1,
                  y: [0, -14, 10, -10, 6, 0],
                  rotate: [0, -3, 3, -2, 1, 0],
                }}
                transition={{ duration: 0.85, ease: "easeInOut" }}
                className="flex flex-col items-center gap-4 -mt-2"
              >
                <div
                  className="rounded-2xl px-6 py-4 border-2"
                  style={{
                    background: "#1C1B18",
                    borderColor: "#66B692",
                    boxShadow: "0 20px 50px rgba(28,27,24,0.22)",
                  }}
                >
                  <pre
                    className="font-mono text-[13px] sm:text-[15px] leading-[1.2] font-bold text-center m-0"
                    style={{ color: "#E3CFB3" }}
                  >
                    {CLASPED_ASCII_HANDSHAKE}
                  </pre>
                </div>

                {/* Handshake Confirmation Dialog */}
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.15, duration: 0.3 }}
                  className="rounded-2xl px-6 py-4 text-center max-w-[380px]"
                  style={{
                    background: "#FFFFFF",
                    border: "1.5px solid #1C1B18",
                    boxShadow: "0 12px 32px rgba(28,27,24,0.12)",
                  }}
                  role="status"
                >
                  <p className="text-[11px] font-mono font-bold uppercase tracking-wider mb-1" style={{ color: "#2f7d5b" }}>
                    +--- HANDSHAKE CONFIRMED ---+
                  </p>
                  <p className="text-sm font-semibold" style={{ color: "#1C1B18" }}>
                    Nice to meet you{username ? `, @${username}` : ""}! Welcome to {workspaceName || "your workspace"}.
                  </p>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Subtle Skip button */}
          {!shaken && (
            <button
              type="button"
              onClick={onDone}
              className="absolute top-8 right-12 px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer"
              style={{ background: "rgba(28,27,24,0.08)", color: "#5C584F" }}
            >
              Skip
            </button>
          )}
        </motion.div>
      </motion.div>

      {/* Equal-Sized Left ASCII Hand Cursor */}
      {handshakeReady && !shaken && pointer.x > 0 && (
        <div
          aria-hidden="true"
          className="fixed top-0 left-0 pointer-events-none z-[130] rounded-2xl px-5 py-3 border-2"
          style={{
            transform: `translate3d(${pointer.x - 110}px, ${pointer.y - 68}px, 0)`,
            background: "rgba(255,255,255,0.92)",
            borderColor: "#2474EB",
            boxShadow: "0 12px 30px rgba(36,116,235,0.22)",
          }}
        >
          <pre
            className="font-mono text-[13px] sm:text-[15px] leading-[1.2] font-bold text-left m-0"
            style={{ color: "#1C1B18" }}
          >
            {LEFT_ASCII_HAND}
          </pre>
        </div>
      )}
    </motion.div>
  );
}
