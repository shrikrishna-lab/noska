import React, { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Check, Sparkles } from "lucide-react";

interface PreferenceCompareCardProps {
  optionAText: string;
  optionBText?: string;
  onChoose: (choice: "A" | "B", chosenText: string) => void;
}

export function extractOptionAB(text: string): { optionA: string; optionB: string } | null {
  if (!text) return null;
  const match = /(?:^|\n)(?:#{1,4}\s*|\*\*)?Option\s+A(?:\*\*|:)?\s*\n([\s\S]*?)\n(?:#{1,4}\s*|\*\*)?Option\s+B(?:\*\*|:)?\s*\n([\s\S]+)/i.exec(text);
  if (match && match[1].trim() && match[2].trim()) {
    return { optionA: match[1].trim(), optionB: match[2].trim() };
  }
  return null;
}

/**
 * A/B preference voting card shown in High/Max (deep) and select Medium (balanced)
 * efforts so users can pick their preferred direction and train Harness feedback.
 */
export const PreferenceCompareCard = React.memo(function PreferenceCompareCard({
  optionAText,
  optionBText,
  onChoose,
}: PreferenceCompareCardProps) {
  const shouldReduceMotion = useReducedMotion();
  const [winner, setWinner] = useState<"A" | "B" | null>(null);

  if (!optionAText || !optionBText) return null;

  const pick = (choice: "A" | "B") => {
    if (winner) return;
    setWinner(choice);
    onChoose(choice, choice === "A" ? optionAText : optionBText);
  };

  return (
    <motion.div
      initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={shouldReduceMotion ? { duration: 0.1 } : { type: "spring", stiffness: 420, damping: 32 }}
      className="mt-3 max-w-[92%] space-y-2.5"
    >
      <div className="flex items-center justify-between px-1 text-[11px] text-[var(--muted)]">
        <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text)]">
          <Sparkles size={12} className="text-sky-500" />
          <span>Which direction do you prefer?</span>
        </span>
        {winner && (
          <span className="text-emerald-600 dark:text-emerald-400 font-medium">
            Selected Option {winner}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        {(
          [
            { key: "A" as const, text: optionAText },
            { key: "B" as const, text: optionBText },
          ]
        ).map((opt) => {
          const isWinner = winner === opt.key;
          const isLoser = winner !== null && winner !== opt.key;
          return (
            <div
              key={opt.key}
              className={`rounded-2xl border p-3.5 flex flex-col justify-between gap-3 transition-all duration-200 ${
                isWinner
                  ? "border-sky-500 bg-sky-500/[0.04] ring-1 ring-sky-500/30"
                  : isLoser
                    ? "border-[var(--border)] bg-[var(--surface)] opacity-55"
                    : "border-[var(--border)] bg-[var(--surface)] hover:border-foreground/30"
              }`}
            >
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                  Option {opt.key}
                </div>
                <p className="text-[12.5px] leading-relaxed text-[var(--text)] line-clamp-6 whitespace-pre-wrap">
                  {opt.text.replace(/§\s*(\d+(?:\.\d+)?)/g, "Section $1")}
                </p>
              </div>
              <button
                type="button"
                disabled={winner !== null}
                onClick={() => pick(opt.key)}
                className={`w-full py-1.5 px-3 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  isWinner
                    ? "bg-sky-600 text-white"
                    : "bg-black/[0.05] dark:bg-white/[0.08] text-[var(--text)] hover:bg-[var(--text)] hover:text-[var(--bg)] disabled:opacity-50"
                }`}
              >
                {isWinner && <Check size={12} />}
                <span>{isWinner ? `Preferred ${opt.key}` : `I prefer ${opt.key}`}</span>
              </button>
            </div>
          );
        })}
      </div>
    </motion.div>
  );
});

export default PreferenceCompareCard;
