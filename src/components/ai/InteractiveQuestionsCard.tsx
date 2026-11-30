import React, { useMemo, useState } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  LayoutList,
  MessageSquarePlus,
  Send,
  SkipForward,
  Sparkles,
  X,
} from "lucide-react";

export interface InteractiveQuestionItem {
  id: string;
  question: string;
  options?: string[];
  placeholder?: string;
}

interface InteractiveQuestionsCardProps {
  messageText: string;
  userPrompt?: string;
  priorUserMessages?: string[];
  onSubmitAnswers: (formattedAnswers: string) => void;
  disabled?: boolean;
}

function cleanQuestionText(raw: string): string {
  return raw
    .replace(/§\s*(\d+(?:\.\d+)?)/g, "Section $1")
    .replace(/[*_`]+/g, "")
    .trim()
    .replace(/^\d+[.)]\s*/, "")
    .replace(/^[-•]+\s*/, "")
    .trim();
}

function isQuestionAlreadyAnsweredInChat(question: string, priorUserMessages?: string[]): boolean {
  if (!priorUserMessages || priorUserMessages.length === 0) return false;
  const qNorm = question.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
  if (qNorm.length < 12) return false;
  const qWords = new Set(qNorm.split(" ").filter((w) => w.length > 3));
  if (qWords.size === 0) return false;

  return priorUserMessages.some((msg) => {
    // Check explicit Q&A format previously submitted in chat
    const answerMatches = msg.match(/\d+\.\s+([^\n]+)\nAnswer:\s*([^\n]+)/g);
    if (answerMatches) {
      for (const block of answerMatches) {
        const blockNorm = block.toLowerCase().replace(/[^a-z0-9\s]/g, " ");
        let hits = 0;
        for (const w of qWords) {
          if (blockNorm.includes(w)) hits++;
        }
        if (hits / qWords.size >= 0.7 && !/\(skipped\)/i.test(block)) {
          return true;
        }
      }
    }
    return false;
  });
}

/**
 * Extracts structured or natural-language questions from an AI response when
 * the user asked the AI to ask them questions (or when the AI asks clarifying questions).
 */
export function extractInteractiveQuestions(
  messageText: string,
  userPrompt?: string,
  priorUserMessages?: string[],
): InteractiveQuestionItem[] {
  if (!messageText) return [];
  const wantsQuestions = Boolean(
    userPrompt && /\b(ask me|interview me|question(?:s)?\s+(?:for|to)\s+me|quiz me|tell me about)\b/i.test(userPrompt),
  );

  // 1. Check explicit <<QUESTIONS>>[...]<<QUESTIONS>> JSON block
  const jsonMatch = /<<QUESTIONS>>([\s\S]*?)<<\/QUESTIONS>>/i.exec(messageText);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[1].trim());
      if (Array.isArray(parsed)) {
        const items = parsed
          .filter((q) => q && typeof q.question === "string" && q.question.trim())
          .map((q, idx) => ({
            id: `q-${idx}`,
            question: cleanQuestionText(String(q.question)),
            options: Array.isArray(q.options)
              ? q.options.map((o) => String(o).replace(/[*_`]+/g, "").trim()).filter(Boolean)
              : undefined,
            placeholder: typeof q.placeholder === "string" ? q.placeholder : undefined,
          }))
          .filter((q) => !isQuestionAlreadyAnsweredInChat(q.question, priorUserMessages));
        if (items.length > 0) return items.slice(0, 10);
      }
    } catch {
      // fall through to heuristic extraction
    }
  }

  // Only auto-extract heuristic questions when the user asked to be interviewed/questioned
  if (!wantsQuestions) return [];

  const clean = messageText
    .replace(/<think(?:ing)?\b[^>]*>[\s\S]*?<\/think(?:ing)?>/gi, "")
    .replace(/```[\s\S]*?```/g, "")
    .replace(/§\s*(\d+(?:\.\d+)?)/g, "Section $1");

  const lines = clean.split("\n").map((l) => l.trim()).filter(Boolean);
  const questions: InteractiveQuestionItem[] = [];

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const isNumberedOrBulleted = /^(?:\*\*|\*)?\s*(?:\d+[.)]|[-*•])\s+/.test(rawLine);
    const cleaned = cleanQuestionText(rawLine);
    if (!cleaned.includes("?") || cleaned.length < 10) continue;

    // If commentary follows the question on the same line (e.g. "1. Why X? Commentary."),
    // extract up to the last '?' on numbered/question lines so all 10 questions are captured.
    const lastQIdx = cleaned.lastIndexOf("?");
    const line = cleaned.endsWith("?")
      ? cleaned
      : isNumberedOrBulleted && lastQIdx >= 10
        ? cleaned.slice(0, lastQIdx + 1).trim()
        : "";

    if (!line || line.length < 10) continue;
    if (isQuestionAlreadyAnsweredInChat(line, priorUserMessages)) continue;

    // Detect inline "A or B?" binary/multi options if clearly stated
    let options: string[] | undefined;
    const orMatch = /\b(?:is it|prefer|choose)\s+([^?,]+?)\s+or\s+([^?]+)\?$/i.exec(line);
    if (orMatch) {
      const optA = orMatch[1].trim().replace(/^the\s+/i, "");
      const optB = orMatch[2].trim().replace(/^the\s+/i, "");
      if (optA.length >= 2 && optA.length <= 42 && optB.length >= 2 && optB.length <= 42) {
        options = [optA, optB];
      }
    }

    questions.push({
      id: `q-${questions.length}`,
      question: line,
      options,
    });
    if (questions.length >= 10) break;
  }

  return questions;
}

export const InteractiveQuestionsCard = React.memo(function InteractiveQuestionsCard({
  messageText,
  userPrompt,
  priorUserMessages,
  onSubmitAnswers,
  disabled = false,
}: InteractiveQuestionsCardProps) {
  const shouldReduceMotion = useReducedMotion();
  const questions = useMemo(
    () => extractInteractiveQuestions(messageText, userPrompt, priorUserMessages),
    [messageText, userPrompt, priorUserMessages],
  );

  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [skippedIds, setSkippedIds] = useState<Record<string, boolean>>({});
  const [activeIndex, setActiveIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [viewAll, setViewAll] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [cancelled, setCancelled] = useState(false);

  if (questions.length === 0) return null;

  if (cancelled) {
    return (
      <motion.div
        initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.16 }}
        className="mt-2.5 inline-flex items-center gap-3 px-3.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--muted)]"
      >
        <span>Questions cancelled</span>
        <button
          type="button"
          onClick={() => setCancelled(false)}
          className="text-[11px] font-medium text-[var(--text)] hover:underline cursor-pointer"
        >
          Reopen
        </button>
      </motion.div>
    );
  }

  const safeIndex = Math.min(activeIndex, questions.length - 1);
  const activeQuestion = questions[safeIndex];
  const answeredCount = questions.filter((q) => (answers[q.id] || "").trim().length > 0).length;
  const skippedCount = questions.filter((q) => Boolean(skippedIds[q.id]) && !(answers[q.id] || "").trim()).length;
  const completedCount = answeredCount + skippedCount;
  const progressRatio = questions.length > 0 ? completedCount / questions.length : 0;

  const goToIndex = (nextIdx: number) => {
    const clamped = Math.max(0, Math.min(questions.length - 1, nextIdx));
    setDirection(clamped >= safeIndex ? 1 : -1);
    setActiveIndex(clamped);
  };

  const handleSkipQuestion = (qId: string, idx: number, isSingleStage: boolean) => {
    if (submitted || disabled) return;
    setAnswers((prev) => ({ ...prev, [qId]: "" }));
    setSkippedIds((prev) => ({ ...prev, [qId]: true }));
    if (isSingleStage && idx < questions.length - 1) {
      window.setTimeout(() => goToIndex(idx + 1), 140);
    }
  };

  const handleDone = () => {
    if (disabled || submitted || completedCount === 0) return;
    const formatted = questions
      .map((q, idx) => {
        const ans = (answers[q.id] || "").trim();
        const isSkipped = Boolean(skippedIds[q.id]) && !ans;
        return `${idx + 1}. ${cleanQuestionText(q.question)}\nAnswer: ${
          ans ? ans : isSkipped ? "(Skipped by user)" : "(Not answered)"
        }`;
      })
      .join("\n\n");
    setSubmitted(true);
    onSubmitAnswers(formatted);
  };

  const renderQuestionContent = (q: InteractiveQuestionItem, idx: number, isSingleStage: boolean) => {
    const val = answers[q.id] || "";
    const isAnswered = val.trim().length > 0;
    const isSkipped = Boolean(skippedIds[q.id]) && !isAnswered;

    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2">
            <span
              className={`inline-flex items-center justify-center h-5 min-w-[20px] px-1.5 rounded-full text-[10.5px] font-mono font-semibold tabular-nums transition-colors ${
                isAnswered
                  ? "bg-emerald-500 text-white"
                  : isSkipped
                    ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30"
                    : "bg-black/[0.06] dark:bg-white/[0.08] text-[var(--text)]"
              }`}
            >
              {isAnswered ? <Check size={11} strokeWidth={2.5} /> : isSkipped ? <SkipForward size={10} /> : `Q${idx + 1}`}
            </span>
            {isSingleStage && questions.length > 1 && (
              <span className="text-[10.5px] font-mono uppercase tracking-wider text-[var(--muted)]">
                {idx + 1} of {questions.length}
              </span>
            )}
            {isSkipped && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-amber-500/12 text-amber-700 dark:text-amber-300">
                Skipped
              </span>
            )}
          </div>

          {!submitted && (
            <div className="flex items-center gap-2">
              {isAnswered && (
                <button
                  type="button"
                  onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: "" }))}
                  className="text-[11px] text-[var(--muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
                >
                  Clear
                </button>
              )}
              {isSkipped ? (
                <button
                  type="button"
                  onClick={() => setSkippedIds((prev) => ({ ...prev, [q.id]: false }))}
                  className="text-[11px] font-medium text-[var(--muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
                >
                  Unskip
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleSkipQuestion(q.id, idx, isSingleStage)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium text-[var(--muted)] hover:text-[var(--text)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
                >
                  <SkipForward size={11} />
                  <span>Skip</span>
                </button>
              )}
            </div>
          )}
        </div>

        <label
          htmlFor={`noska-q-input-${q.id}`}
          className={`block text-[14px] font-semibold tracking-tight leading-snug transition-opacity ${
            isSkipped ? "text-[var(--muted)] opacity-75" : "text-[var(--text)]"
          }`}
        >
          {q.question}
        </label>

        {q.options && q.options.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-0.5">
            {q.options.map((opt) => {
              const isSelected = val === opt;
              return (
                <motion.button
                  key={opt}
                  type="button"
                  disabled={submitted || disabled}
                  whileHover={shouldReduceMotion ? undefined : { y: -1 }}
                  whileTap={shouldReduceMotion ? undefined : { scale: 0.96 }}
                  onClick={() => {
                    setSkippedIds((prev) => ({ ...prev, [q.id]: false }));
                    setAnswers((prev) => ({ ...prev, [q.id]: opt }));
                    if (isSingleStage && idx < questions.length - 1) {
                      window.setTimeout(() => goToIndex(idx + 1), 180);
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[12px] font-medium border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                    isSelected
                      ? "bg-[var(--text)] text-[var(--bg)] border-transparent shadow-sm"
                      : "bg-[var(--surface)] text-[var(--text)] border-[var(--border)] hover:border-[var(--text)]/35 hover:bg-black/[0.03] dark:hover:bg-white/[0.06]"
                  }`}
                >
                  {isSelected && <Check size={12} strokeWidth={2.5} />}
                  <span>{opt}</span>
                </motion.button>
              );
            })}
          </div>
        )}

        <div className="relative">
          <input
            id={`noska-q-input-${q.id}`}
            type="text"
            disabled={submitted || disabled}
            value={val}
            onChange={(e) => {
              const nextVal = e.target.value;
              if (nextVal.trim()) {
                setSkippedIds((prev) => ({ ...prev, [q.id]: false }));
              }
              setAnswers((prev) => ({ ...prev, [q.id]: nextVal }));
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                if (isSingleStage && idx < questions.length - 1) {
                  goToIndex(idx + 1);
                } else if (completedCount > 0) {
                  handleDone();
                }
              }
            }}
            placeholder={
              isSkipped
                ? "Skipped — type here anytime to answer instead..."
                : q.options
                  ? "Or drop your own take..."
                  : q.placeholder || "Drop your thoughts here..."
            }
            className="w-full rounded-xl border border-[var(--border)] bg-black/[0.025] dark:bg-white/[0.035] px-3.5 py-2.5 text-[13px] text-[var(--text)] placeholder:text-[var(--muted)]/80 outline-none focus:bg-[var(--surface)] focus:border-[var(--text)]/40 focus-visible:ring-2 focus-visible:ring-[var(--text)]/15 disabled:opacity-60 transition-colors"
          />
        </div>
      </div>
    );
  };

  return (
    <motion.div
      initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 10, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={shouldReduceMotion ? { duration: 0.1 } : { type: "spring", stiffness: 420, damping: 32 }}
      className="mt-3 w-full max-w-[94%] rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-sm overflow-hidden"
    >
      {/* Top Interactive Header & Segmented Progress */}
      <div className="relative px-4 pt-3 pb-2.5 border-b border-[var(--border)]/60 bg-black/[0.015] dark:bg-white/[0.02] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-[var(--text)] text-[var(--bg)] shrink-0">
              {submitted ? <Check size={12} strokeWidth={2.5} /> : <MessageSquarePlus size={12} />}
            </span>
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[12.5px] font-semibold tracking-tight text-[var(--text)] truncate">
                {submitted ? "Responses Locked In" : "Quick Check-In"}
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-mono tabular-nums bg-black/[0.05] dark:bg-white/[0.07] text-[var(--muted)]">
                {completedCount}/{questions.length}
              </span>
            </div>
          </div>

          {questions.length > 1 && (
            <button
              type="button"
              onClick={() => setViewAll((v) => !v)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium text-[var(--muted)] hover:text-[var(--text)] hover:bg-black/[0.05] dark:hover:bg-white/[0.07] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <LayoutList size={12} />
              <span>{viewAll ? "Focus mode" : "View all"}</span>
            </button>
          )}
        </div>

        {/* Clickable Stepper Pills (when > 1 question) */}
        {questions.length > 1 && (
          <div className="flex items-center gap-1.5" role="tablist" aria-label="Question steps">
            {questions.map((q, idx) => {
              const isCurrent = !viewAll && idx === safeIndex;
              const isDone = (answers[q.id] || "").trim().length > 0;
              const isStepSkipped = Boolean(skippedIds[q.id]) && !isDone;
              return (
                <button
                  key={q.id}
                  type="button"
                  role="tab"
                  aria-selected={isCurrent}
                  onClick={() => {
                    if (viewAll) setViewAll(false);
                    goToIndex(idx);
                  }}
                  className={`relative h-1.5 flex-1 rounded-full overflow-hidden transition-colors cursor-pointer ${
                    isCurrent
                      ? "bg-[var(--text)]"
                      : isDone
                        ? "bg-emerald-500/80 hover:bg-emerald-500"
                        : isStepSkipped
                          ? "bg-amber-500/60 hover:bg-amber-500/80"
                          : "bg-black/[0.08] dark:bg-white/[0.1] hover:bg-black/[0.15] dark:hover:bg-white/[0.2]"
                  }`}
                  title={`Question ${idx + 1}${isStepSkipped ? " (Skipped)" : ""}`}
                />
              );
            })}
          </div>
        )}

        {/* Single-question subtle progress line */}
        {questions.length === 1 && (
          <motion.div
            aria-hidden="true"
            initial={false}
            animate={{ scaleX: progressRatio }}
            transition={shouldReduceMotion ? { duration: 0.05 } : { type: "spring", stiffness: 320, damping: 30 }}
            style={{ transformOrigin: "left" }}
            className="absolute bottom-0 left-0 right-0 h-[2px] bg-emerald-500/80"
          />
        )}
      </div>

      {/* Body Stage */}
      <div className="p-4">
        {viewAll || questions.length === 1 ? (
          <div className="space-y-4">
            {questions.map((q, idx) => (
              <div
                key={q.id}
                className={
                  questions.length > 1
                    ? "rounded-xl border border-[var(--border)]/70 bg-black/[0.012] dark:bg-white/[0.018] p-3.5"
                    : ""
                }
              >
                {renderQuestionContent(q, idx, questions.length === 1)}
              </div>
            ))}
          </div>
        ) : (
          <div className="overflow-hidden">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={activeQuestion.id}
                initial={
                  shouldReduceMotion
                    ? { opacity: 1 }
                    : { opacity: 0, x: direction * 20 }
                }
                animate={{ opacity: 1, x: 0 }}
                exit={
                  shouldReduceMotion
                    ? { opacity: 0 }
                    : { opacity: 0, x: direction * -20 }
                }
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              >
                {renderQuestionContent(activeQuestion, safeIndex, true)}
              </motion.div>
            </AnimatePresence>
          </div>
        )}
      </div>

      {/* Footer Navigation & Submit */}
      <div className="flex items-center justify-between gap-2 px-4 py-2.5 bg-black/[0.02] dark:bg-white/[0.02] border-t border-[var(--border)]/60">
        {!viewAll && questions.length > 1 ? (
          <div className="flex items-center gap-1.5">
            <motion.button
              type="button"
              disabled={safeIndex === 0}
              whileTap={shouldReduceMotion ? undefined : { scale: 0.96 }}
              onClick={() => goToIndex(safeIndex - 1)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[11.5px] font-medium border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] disabled:opacity-35 transition-colors cursor-pointer"
            >
              <ArrowLeft size={12} />
              <span>Prev</span>
            </motion.button>
            {safeIndex < questions.length - 1 && (
              <motion.button
                type="button"
                whileTap={shouldReduceMotion ? undefined : { scale: 0.96 }}
                onClick={() => goToIndex(safeIndex + 1)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[11.5px] font-medium border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
              >
                <span>Next</span>
                <ArrowRight size={12} />
              </motion.button>
            )}
          </div>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--muted)]">
            <Sparkles size={11} />
            <span>{submitted ? "Sent to Noska AI" : "Press Enter to submit"}</span>
          </span>
        )}

        <div className="flex items-center gap-2 shrink-0">
          {!submitted && (
            <button
              type="button"
              onClick={() => setCancelled(true)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium text-[var(--muted)] hover:text-[var(--text)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <X size={12} />
              <span>Cancel</span>
            </button>
          )}
          <motion.button
            type="button"
            disabled={submitted || disabled || completedCount === 0}
            whileHover={shouldReduceMotion || completedCount === 0 ? undefined : { y: -1 }}
            whileTap={shouldReduceMotion || completedCount === 0 ? undefined : { scale: 0.96 }}
            onClick={handleDone}
            className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
              submitted
                ? "bg-emerald-600 text-white"
                : completedCount > 0
                  ? "bg-[var(--text)] text-[var(--bg)] shadow-sm hover:opacity-90"
                  : "bg-black/[0.08] dark:bg-white/[0.1] text-[var(--muted)] cursor-not-allowed"
            }`}
          >
            {submitted ? <Check size={12} strokeWidth={2.5} /> : <Send size={12} />}
            <span>{submitted ? "Sent" : "Send"}</span>
          </motion.button>
        </div>
      </div>
    </motion.div>
  );
});

export default InteractiveQuestionsCard;
