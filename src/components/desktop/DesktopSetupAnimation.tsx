import React, { useEffect, useState } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import packageJson from "../../../package.json";

interface DesktopSetupAnimationProps {
  onComplete: () => void;
  autoProgress?: boolean;
}

const STAGE_LABELS = [
  "NOTES & DOCS",
  "TASKS & SPACES",
  "AI AGENTS",
  "AUTOMATIONS",
] as const;

const ENJOY_WORDS = ["Enjoy", "your", "updated", "Noska", "Desktop."];

/** Illustrated Noska objects scrolling in parallax behind the walking cat. */
function ParallaxSceneObjects({ reducedMotion }: { reducedMotion: boolean }) {
  const renderCluster = () => (
    <div className="flex shrink-0 items-end gap-24 pr-24">
      {/* Stacked Books */}
      <svg width="110" height="92" viewBox="0 0 110 92" fill="none" className="shrink-0">
        <rect x="14" y="64" width="82" height="18" rx="4" fill="#D96B43" stroke="#2D2A26" strokeWidth="1.8" />
        <rect x="20" y="68" width="54" height="3" rx="1.5" fill="#FBF9F2" fillOpacity="0.65" />
        <rect x="20" y="45" width="72" height="19" rx="4" fill="#5D6B42" stroke="#2D2A26" strokeWidth="1.8" />
        <path d="M74 45V59L78 55L82 59V45" fill="#E6B655" stroke="#2D2A26" strokeWidth="1.4" />
        <rect x="26" y="28" width="58" height="17" rx="4" fill="#E8DFCF" stroke="#2D2A26" strokeWidth="1.8" />
        <circle cx="88" cy="82" r="5" fill="#A6A39B" fillOpacity="0.5" />
      </svg>

      {/* Fountain Pen & Ink */}
      <svg width="96" height="106" viewBox="0 0 96 106" fill="none" className="shrink-0">
        <rect x="26" y="66" width="32" height="24" rx="6" fill="#2D2A26" />
        <rect x="33" y="60" width="18" height="8" rx="2" fill="#57534E" />
        <g transform="rotate(-26 52 46)">
          <rect x="45" y="10" width="13" height="54" rx="4" fill="#E04E26" stroke="#2D2A26" strokeWidth="1.8" />
          <path d="M45 64L51.5 80L58 64H45Z" fill="#E6B655" stroke="#2D2A26" strokeWidth="1.6" />
          <line x1="51.5" y1="68" x2="51.5" y2="79" stroke="#2D2A26" strokeWidth="1.3" />
        </g>
      </svg>

      {/* Friendly AI Bot Companion */}
      <svg width="104" height="118" viewBox="0 0 104 118" fill="none" className="shrink-0">
        <line x1="52" y1="12" x2="52" y2="26" stroke="#2D2A26" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="52" cy="10" r="5" fill="#E04E26" stroke="#2D2A26" strokeWidth="1.6" />
        <rect x="22" y="26" width="60" height="44" rx="14" fill="#F3EFE6" stroke="#2D2A26" strokeWidth="2" />
        <rect x="31" y="37" width="42" height="20" rx="8" fill="#1C1B18" />
        <circle cx="43" cy="47" r="3.5" fill="#84CC16" />
        <circle cx="61" cy="47" r="3.5" fill="#84CC16" />
        <rect x="32" y="74" width="40" height="24" rx="10" fill="#7D8C5C" stroke="#2D2A26" strokeWidth="1.8" />
        <ellipse cx="52" cy="108" rx="24" ry="4" fill="#2D2A26" fillOpacity="0.14" />
      </svg>

      {/* Ruled Note & AI Spark */}
      <svg width="98" height="100" viewBox="0 0 98 100" fill="none" className="shrink-0">
        <rect x="16" y="20" width="62" height="72" rx="8" fill="#FBF9F2" stroke="#2D2A26" strokeWidth="1.8" />
        <line x1="26" y1="38" x2="66" y2="38" stroke="#C7C2B6" strokeWidth="2" strokeLinecap="round" />
        <line x1="26" y1="50" x2="62" y2="50" stroke="#C7C2B6" strokeWidth="2" strokeLinecap="round" />
        <line x1="26" y1="62" x2="52" y2="62" stroke="#C7C2B6" strokeWidth="2" strokeLinecap="round" />
        <path d="M74 10L77 18L85 21L77 24L74 32L71 24L63 21L71 18L74 10Z" fill="#E04E26" />
      </svg>
    </div>
  );

  if (reducedMotion) {
    return (
      <div className="pointer-events-none absolute inset-x-0 bottom-[82px] flex items-end justify-center opacity-90">
        {renderCluster()}
      </div>
    );
  }

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-[82px] overflow-hidden opacity-95">
      <motion.div
        className="flex w-max items-end"
        animate={{ x: ["0%", "-50%"] }}
        transition={{ duration: 11, ease: "linear", repeat: Infinity }}
      >
        {renderCluster()}
        {renderCluster()}
      </motion.div>
    </div>
  );
}

/** Articulated illustrated cat walking in place on the horizon. */
function WalkingCat({ reducedMotion }: { reducedMotion: boolean }) {
  const stepTransition = reducedMotion
    ? { duration: 0 }
    : { duration: 0.55, repeat: Infinity, repeatType: "reverse" as const, ease: "easeInOut" as const };

  return (
    <motion.div
      animate={reducedMotion ? undefined : { y: [0, -3, 0] }}
      transition={reducedMotion ? undefined : { duration: 0.55, repeat: Infinity, ease: "easeInOut" }}
      className="relative z-20 flex flex-col items-center"
    >
      <svg width="136" height="114" viewBox="0 0 136 114" fill="none">
        <ellipse cx="68" cy="105" rx="34" ry="5" fill="#1C1B18" fillOpacity="0.16" />

        <motion.path
          d="M35 64C20 58 18 32 23 22"
          stroke="#3E3B38"
          strokeWidth="7"
          strokeLinecap="round"
          style={{ transformOrigin: "35px 64px" }}
          animate={reducedMotion ? undefined : { rotate: [-6, 8, -6] }}
          transition={reducedMotion ? undefined : { duration: 1.1, repeat: Infinity, ease: "easeInOut" }}
        />

        <motion.g
          style={{ transformOrigin: "44px 72px" }}
          animate={reducedMotion ? undefined : { rotate: [-18, 18] }}
          transition={stepTransition}
        >
          <path d="M44 72L40 97" stroke="#2D2A27" strokeWidth="7" strokeLinecap="round" />
          <ellipse cx="42" cy="99" rx="5.5" ry="3.2" fill="#F4F1EA" />
        </motion.g>
        <motion.g
          style={{ transformOrigin: "82px 72px" }}
          animate={reducedMotion ? undefined : { rotate: [18, -18] }}
          transition={stepTransition}
        >
          <path d="M82 72L86 97" stroke="#2D2A27" strokeWidth="7" strokeLinecap="round" />
          <ellipse cx="88" cy="99" rx="5.5" ry="3.2" fill="#F4F1EA" />
        </motion.g>

        <path
          d="M34 62C34 50 48 46 66 47C82 48 92 52 93 64C94 74 82 79 62 79C44 79 34 73 34 62Z"
          fill="#4A4743"
          stroke="#23211E"
          strokeWidth="1.8"
        />
        <path d="M52 49L54 58M62 48L63 57M72 49L72 57" stroke="#2F2C29" strokeWidth="2.2" strokeLinecap="round" />

        <motion.g
          style={{ transformOrigin: "49px 73px" }}
          animate={reducedMotion ? undefined : { rotate: [18, -18] }}
          transition={stepTransition}
        >
          <path d="M49 73L46 99" stroke="#4A4743" strokeWidth="7.5" strokeLinecap="round" />
          <ellipse cx="48" cy="100" rx="5.8" ry="3.3" fill="#FBF9F2" stroke="#23211E" strokeWidth="1.2" />
        </motion.g>
        <motion.g
          style={{ transformOrigin: "77px 73px" }}
          animate={reducedMotion ? undefined : { rotate: [-18, 18] }}
          transition={stepTransition}
        >
          <path d="M77 73L81 99" stroke="#4A4743" strokeWidth="7.5" strokeLinecap="round" />
          <ellipse cx="83" cy="100" rx="5.8" ry="3.3" fill="#FBF9F2" stroke="#23211E" strokeWidth="1.2" />
        </motion.g>

        <path d="M84 56C91 58 94 65 91 73C86 76 80 74 80 66Z" fill="#F6F2E7" />

        <motion.g
          style={{ transformOrigin: "88px 46px" }}
          animate={reducedMotion ? undefined : { rotate: [-2, 3, -2] }}
          transition={reducedMotion ? undefined : { duration: 1.1, repeat: Infinity, ease: "easeInOut" }}
        >
          <path d="M78 33L84 21L92 31Z" fill="#3E3B38" stroke="#23211E" strokeWidth="1.6" />
          <path d="M90 31L97 20L102 33Z" fill="#4A4743" stroke="#23211E" strokeWidth="1.6" />
          <ellipse cx="92" cy="43" rx="15" ry="13" fill="#4A4743" stroke="#23211E" strokeWidth="1.8" />
          <path d="M92 43C99 42 106 45 106 50C102 55 92 55 87 51Z" fill="#F6F2E7" />
          <circle cx="98" cy="41" r="1.8" fill="#1C1B18" />
          <circle cx="105" cy="46" r="1.5" fill="#E04E26" />
        </motion.g>
      </svg>
    </motion.div>
  );
}

export default function DesktopSetupAnimation({
  onComplete,
  autoProgress = true,
}: DesktopSetupAnimationProps) {
  const version = packageJson.version || "1.0.1";
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [phase, setPhase] = useState<"walk" | "enjoy">("walk");
  const [activeStage, setActiveStage] = useState(0);

  useEffect(() => {
    const stageTimer = setInterval(() => {
      setActiveStage((prev) => (prev + 1) % STAGE_LABELS.length);
    }, 850);
    return () => clearInterval(stageTimer);
  }, []);

  const onCompleteRef = React.useRef(onComplete);
  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    if (!autoProgress) return;
    const toEnjoy = setTimeout(() => setPhase("enjoy"), prefersReducedMotion ? 900 : 3500);
    const toFinish = setTimeout(() => onCompleteRef.current(), prefersReducedMotion ? 2000 : 5600);
    return () => {
      clearTimeout(toEnjoy);
      clearTimeout(toFinish);
    };
  }, [autoProgress, prefersReducedMotion]);

  return (
    <div className="fixed inset-0 z-[99999] flex flex-col justify-between overflow-hidden select-none bg-gradient-to-b from-[#FBF9F2] via-[#F4F1E8] to-[#C8C5BC] text-[#1C1B18] font-sans">
      <header className="relative z-30 mx-auto flex w-full max-w-5xl items-start justify-between px-8 pt-8 sm:px-12 sm:pt-10">
        <div>
          <h1 className="text-[36px] sm:text-[52px] font-black tracking-[-0.04em] leading-none drop-shadow-[0_3px_0_rgba(224,218,200,0.9)]">
            <span className="text-[#3C4725]">NOSKA</span>
            <span className="text-[#E04E26]">DESKTOP</span>
          </h1>
          <div className="mt-2 flex items-center justify-between text-[11px] sm:text-xs font-bold tracking-[0.16em]">
            <span className="text-[#3C4725]">WORKSPACE OS</span>
            <span className="text-[#E04E26]">v{version}</span>
          </div>
        </div>

        <div className="flex items-center gap-3 pt-1">
          <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold tracking-wider text-[#1C1B18]">
            <span className="h-2.5 w-2.5 rounded-full bg-[#E04E26]" />
            <span>UPDATED</span>
          </div>
          <button
            type="button"
            onClick={onComplete}
            className="rounded-full border border-[#1C1B18]/15 bg-white/70 px-3 py-1 text-[11px] font-semibold text-[#1C1B18]/75 hover:bg-white hover:text-[#1C1B18] transition cursor-pointer"
          >
            Skip
          </button>
        </div>
      </header>

      <main className="relative flex flex-1 items-end justify-center pb-[78px]">
        <AnimatePresence mode="wait">
          {phase === "walk" ? (
            <motion.div
              key="walk-stage"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.35 } }}
              className="relative flex h-full w-full items-end justify-center"
            >
              <ParallaxSceneObjects reducedMotion={prefersReducedMotion} />
              <div className="mb-1">
                <WalkingCat reducedMotion={prefersReducedMotion} />
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="enjoy-stage"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex h-full w-full flex-col items-center justify-center px-6 pb-8 text-center"
            >
              <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 max-w-2xl">
                {ENJOY_WORDS.map((word, idx) => (
                  <motion.span
                    key={word}
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 16, filter: "blur(6px)" }}
                    animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : {
                            delay: idx * 0.11,
                            type: "spring",
                            stiffness: 260,
                            damping: 22,
                          }
                    }
                    className={`text-3xl sm:text-5xl font-semibold tracking-tight ${
                      word === "Noska"
                        ? "text-[#3C4725]"
                        : word === "Desktop."
                          ? "text-[#E04E26]"
                          : "text-[#1C1B18]"
                    }`}
                  >
                    {word}
                  </motion.span>
                ))}
              </div>
              <motion.p
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 0.7, y: 0 }}
                transition={{ delay: prefersReducedMotion ? 0 : 0.75, duration: 0.35 }}
                className="mt-4 text-xs font-medium tracking-wide text-[#3E3B38]"
              >
                Opening your updated workspace…
              </motion.p>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <footer className="relative z-30 border-t border-[#1C1B18]/10 bg-[#B8B5AC]/55 backdrop-blur-xs">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-8 py-4 text-[10.5px] sm:text-xs font-semibold tracking-[0.14em]">
          {STAGE_LABELS.map((label, idx) => (
            <span
              key={label}
              className={`transition-colors duration-300 ${
                idx === activeStage ? "text-[#E04E26]" : "text-[#3E3B38]/80"
              }`}
            >
              {label}
            </span>
          ))}
        </div>
      </footer>
    </div>
  );
}
