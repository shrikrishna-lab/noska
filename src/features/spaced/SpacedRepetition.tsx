import React, { useState, useMemo, useCallback, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { FloatingPortal } from "../../components/ui/FloatingPortal";
import {
  Brain,
  X,
  RotateCcw,
  Flame,
  Trophy,
  Zap,
  Clock,
  Check,
  CheckCircle2,
  Eye,
  Inbox,
  Undo2,
  SkipForward,
  PauseCircle,
  Trash2,
} from "lucide-react";
import {
  getActiveScheduler,
  isBlockDue,
  preferredSchedulerName,
  removedReviewState,
  setPreferredScheduler,
  type ReviewState,
} from "./scheduler";
import { cardSides } from "../study/studyCards";
import LearningAnalytics from "../study/LearningAnalytics";

const RATINGS = [
  { quality: 1, label: "Again", hint: "Reset", tone: "border-rose-200 bg-rose-50/80 text-rose-700 hover:bg-rose-100", key: "1" },
  { quality: 3, label: "Hard", hint: "Shorter", tone: "border-amber-200 bg-amber-50/80 text-amber-800 hover:bg-amber-100", key: "2" },
  { quality: 4, label: "Good", hint: "Standard", tone: "border-emerald-200 bg-emerald-50/80 text-emerald-700 hover:bg-emerald-100", key: "3" },
  { quality: 5, label: "Easy", hint: "Longer", tone: "border-[#d5cfc3] bg-[var(--surface-1)] text-[var(--text)] hover:bg-[var(--surface-2)]", key: "4" },
];

interface QueueItem {
  block: { id: string; text?: string; review?: ReviewState; study?: { answer?: string } };
  pageId: string;
  pageTitle: string;
}

export default function SpacedRepetition({
  pages,
  onBlockPatch,
  onClose,
  onToast,
}: {
  pages: Array<{ id: string; title?: string; trashed?: boolean; blocks?: Array<Record<string, unknown>> }>;
  onBlockPatch: (pageId: string, blockId: string, patch: Record<string, unknown>) => void;
  onClose: () => void;
  onToast?: (message: string) => void;
}) {
  const [cardIndex, setCardIndex] = useState(0);
  const [showAnswer, setShowAnswer] = useState(false);
  const [sessionStats, setSessionStats] = useState({ reviewed: 0, correct: 0 });
  const [view, setView] = useState<"review" | "dashboard" | "insights">("review");
  const [, forceTick] = useState(0);

  const [queue, setQueue] = useState<QueueItem[]>([]);
  const touchedRef = useRef(false);

  useEffect(() => {
    if (touchedRef.current) return;
    const cards: QueueItem[] = [];
    for (const page of pages) {
      if (page.trashed) continue;
      for (const raw of page.blocks || []) {
        const block = raw as { id: string; text?: string; review?: ReviewState; study?: { answer?: string } };
        if (block.review && isBlockDue(block)) {
          cards.push({ block, pageId: page.id, pageTitle: page.title || "Untitled" });
        }
      }
    }
    setQueue(cards);
  }, [pages]);

  const allReviewableCards = useMemo(() => {
    const cards: QueueItem[] = [];
    let suspended = 0;
    for (const page of pages) {
      if (page.trashed) continue;
      for (const raw of page.blocks || []) {
        const block = raw as { id: string; text?: string; review?: ReviewState; study?: { answer?: string } };
        if (!block.review) continue;
        if (block.review.suspended) {
          suspended += 1;
          continue;
        }
        cards.push({ block, pageId: page.id, pageTitle: page.title || "Untitled" });
      }
    }
    return { cards, suspended };
  }, [pages]);

  const currentCard = queue[cardIndex];
  const isComplete = cardIndex >= queue.length;

  const historyRef = useRef<Array<{ item: QueueItem; prevReview: ReviewState; wasCorrect: boolean }>>([]);

  const handleRate = useCallback(
    (quality: number) => {
      if (!currentCard) return;
      const prevReview = currentCard.block.review ?? {};
      historyRef.current.push({ item: currentCard, prevReview, wasCorrect: quality >= 3 });
      touchedRef.current = true;
      onBlockPatch(currentCard.pageId, currentCard.block.id, getActiveScheduler().schedule(prevReview, quality));
      setSessionStats((s) => ({ reviewed: s.reviewed + 1, correct: s.correct + (quality >= 3 ? 1 : 0) }));
      setShowAnswer(false);
      setCardIndex((i) => i + 1);
    },
    [currentCard, onBlockPatch],
  );

  const undoLast = useCallback(() => {
    const entry = historyRef.current.pop();
    if (!entry) return;
    onBlockPatch(entry.item.pageId, entry.item.block.id, entry.prevReview as Record<string, unknown>);
    setSessionStats((s) => ({
      reviewed: Math.max(0, s.reviewed - 1),
      correct: Math.max(0, s.correct - (entry.wasCorrect ? 1 : 0)),
    }));
    setShowAnswer(false);
    setCardIndex((i) => Math.max(0, i - 1));
  }, [onBlockPatch]);

  const skipCard = useCallback(() => {
    if (!currentCard) return;
    touchedRef.current = true;
    setShowAnswer(false);
    setCardIndex((i) => i + 1);
  }, [currentCard]);

  const suspendCard = useCallback(() => {
    if (!currentCard) return;
    touchedRef.current = true;
    onBlockPatch(currentCard.pageId, currentCard.block.id, {
      ...(currentCard.block.review ?? {}),
      suspended: true,
    });
    onToast?.("Card suspended — you can restore it anytime from review settings");
    setShowAnswer(false);
    setCardIndex((i) => i + 1);
  }, [currentCard, onBlockPatch, onToast]);

  const removeCard = useCallback(() => {
    if (!currentCard) return;
    touchedRef.current = true;
    onBlockPatch(currentCard.pageId, currentCard.block.id, removedReviewState());
    onToast?.("Removed from review queue");
    setShowAnswer(false);
    setCardIndex((i) => i + 1);
  }, [currentCard, onBlockPatch, onToast]);

  const restartSession = useCallback(() => {
    historyRef.current = [];
    touchedRef.current = false;
    setCardIndex(0);
    setSessionStats({ reviewed: 0, correct: 0 });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (isComplete) return;
      const target = e.target as HTMLElement | null;
      if (target && /input|textarea|select/i.test(target.tagName)) return;
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        if (!showAnswer) setShowAnswer(true);
        return;
      }
      if (showAnswer) {
        const rating = RATINGS.find((r) => r.key === e.key);
        if (rating) {
          e.preventDefault();
          handleRate(rating.quality);
          return;
        }
      }
      const k = e.key.toLowerCase();
      if (k === "u" && historyRef.current.length > 0) {
        e.preventDefault();
        undoLast();
      } else if (k === "s") {
        e.preventDefault();
        skipCard();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showAnswer, isComplete, handleRate, undoLast, skipCard, onClose]);

  const totalCards = allReviewableCards.cards.length;
  const mastery =
    totalCards > 0
      ? Math.round(
          (allReviewableCards.cards.filter((c) => (c.block.review?.repetition ?? 0) >= 3).length / totalCards) * 100,
        )
      : 0;

  const streak = allReviewableCards.cards.filter((c) => {
    const lastReview = c.block.review?.lastReview;
    if (!lastReview) return false;
    return Date.now() - new Date(lastReview).getTime() < 86400000 * 2;
  }).length;

  const retention = sessionStats.reviewed > 0 ? Math.round((sessionStats.correct / sessionStats.reviewed) * 100) : 0;

  return (
    <FloatingPortal onClose={onClose}>
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[9999] pointer-events-auto flex items-center justify-center bg-black/45 p-6 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        initial={{ scale: 0.97, opacity: 0, y: 12 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.97, opacity: 0, y: 8 }}
        transition={{ duration: 0.2, ease: [0.32, 0.72, 0, 1] }}
        className="flex w-[560px] max-w-full flex-col overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface-1)] text-[var(--text)] shadow-[0_25px_60px_-15px_rgba(0,0,0,0.28)]"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface-1)] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <span className="grid h-8 w-8 place-items-center rounded-xl border border-[var(--border)] bg-[var(--surface-1)] text-[var(--text)]">
              <Brain size={16} />
            </span>
            <div>
              <h2 className="text-lg font-normal font-serif leading-none text-[var(--text)]">Spaced Review</h2>
              <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                {queue.length > 0 && !isComplete ? `${queue.length - cardIndex} due in queue` : `${totalCards} total cards`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-0.5">
              {(
                [
                  { id: "review", label: "Cards" },
                  { id: "dashboard", label: "Stats" },
                  { id: "insights", label: "Insights" },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setView(t.id)}
                  className={`rounded-lg px-3 py-1 text-xs font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1c1b18] ${
                    view === t.id ? "bg-[var(--surface-1)] text-[var(--text)] shadow-2xs" : "text-[var(--text-secondary)] hover:text-[var(--text)]"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close review"
              className="grid h-8 w-8 place-items-center rounded-xl border border-[var(--border)] bg-[var(--surface-1)] text-[var(--text-secondary)] transition hover:bg-[var(--surface-2)] hover:text-[var(--text)] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1c1b18]"
            >
              <X size={15} />
            </button>
          </div>
        </div>

        {view === "insights" ? (
          <div className="p-6">
            <LearningAnalytics pages={pages} />
          </div>
        ) : view === "dashboard" ? (
          <div className="p-6 space-y-5">
            <div className="grid grid-cols-3 gap-3">
              <StatCard icon={Brain} label="Total cards" value={totalCards} />
              <StatCard icon={Clock} label="Due now" value={queue.length} />
              <StatCard icon={Trophy} label="Mastery" value={`${mastery}%`} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <StatCard icon={Flame} label="Recent streak" value={streak} />
              <StatCard icon={Zap} label="Reviewed today" value={sessionStats.reviewed} />
            </div>
            {sessionStats.reviewed > 0 && (
              <StatCard icon={Check} label="Session retention" value={`${retention}%`} />
            )}
            {allReviewableCards.suspended > 0 && (
              <p className="text-center text-xs text-[var(--text-secondary)]">
                {allReviewableCards.suspended} suspended card{allReviewableCards.suspended === 1 ? "" : "s"}
              </p>
            )}

            <div className="flex items-center justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] px-4 py-3">
              <div>
                <div className="text-xs font-semibold text-[var(--text)]">Scheduling algorithm</div>
                <div className="text-[11px] text-[var(--text-secondary)]">Cards adapt automatically on their next rating</div>
              </div>
              <select
                value={preferredSchedulerName()}
                onChange={(e) => {
                  setPreferredScheduler(e.target.value as "sm2" | "fsrs");
                  forceTick((t) => t + 1);
                }}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-3 py-1.5 text-xs font-medium text-[var(--text)] outline-none focus-visible:outline-2 focus-visible:outline-[#1c1b18]"
              >
                <option value="sm2">SM-2 (classic)</option>
                <option value="fsrs">FSRS-4.5 (modern)</option>
              </select>
            </div>

            {totalCards === 0 && (
              <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface-1)]/60 p-5 text-center text-xs text-[var(--text-secondary)]">
                No cards yet. Right-click any block and select Add to review, or type <code className="font-mono text-[var(--text)]">/review</code> in the editor.
              </div>
            )}
          </div>
        ) : (
          <div className="flex min-h-[320px] flex-col p-6">
            {isComplete ? (
              <div className="flex flex-1 flex-col items-center justify-center text-center py-6">
                <div className="mb-4 grid h-14 w-14 place-items-center rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] text-[var(--text)]">
                  {sessionStats.reviewed === 0 ? <Inbox size={24} /> : <CheckCircle2 size={24} className="text-emerald-700" />}
                </div>
                <h3 className="text-2xl font-normal font-serif text-[var(--text)]">
                  {sessionStats.reviewed === 0 ? "No cards due" : "Session complete"}
                </h3>
                <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                  <span className="rounded-full border border-[var(--border)] bg-[var(--surface-1)] px-3 py-1 text-xs text-[var(--text-secondary)]">
                    {sessionStats.reviewed === 0 ? `${totalCards} cards total` : `${sessionStats.reviewed} reviewed`}
                  </span>
                  <span className="rounded-full border border-[var(--border)] bg-[var(--surface-1)] px-3 py-1 text-xs text-[var(--text-secondary)]">
                    {sessionStats.reviewed === 0 ? "All caught up" : `${retention}% retention`}
                  </span>
                </div>

                <div className="mt-6 flex items-center gap-2.5">
                  {historyRef.current.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        while (historyRef.current.length) undoLast();
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-4 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-1)] hover:text-[var(--text)] transition cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1c1b18]"
                    >
                      <Undo2 size={13} />
                      Undo session ({historyRef.current.length})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={restartSession}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--text)] px-4 py-2 text-xs font-semibold text-white hover:bg-[#33312c] transition cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1c1b18]"
                  >
                    <RotateCcw size={13} />
                    Review again
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="mb-4 flex items-center gap-3">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--surface-2)]">
                    <motion.div
                      className="h-full rounded-full bg-[var(--text)]"
                      initial={{ width: 0 }}
                      animate={{ width: `${((cardIndex + 1) / queue.length) * 100}%` }}
                      transition={{ duration: 0.2 }}
                    />
                  </div>
                  <span className="font-mono text-xs text-[var(--text-secondary)]">
                    {cardIndex + 1} / {queue.length}
                  </span>
                  {historyRef.current.length > 0 && (
                    <button
                      type="button"
                      onClick={undoLast}
                      title="Undo last answer (U)"
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-1)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text)] cursor-pointer"
                    >
                      <Undo2 size={11} />
                      Undo
                    </button>
                  )}
                </div>

                <AnimatePresence mode="wait">
                  <motion.div
                    key={currentCard.block.id + ":" + cardIndex}
                    initial={{ opacity: 0, x: 14 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -14 }}
                    transition={{ duration: 0.16 }}
                    className="flex flex-1 flex-col"
                  >
                    <div className="mb-2 text-xs font-medium text-[var(--text-secondary)]">{currentCard.pageTitle}</div>

                    <div className="flex min-h-[140px] flex-1 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-6">
                      <p className="text-center text-base leading-7 text-[var(--text)]">
                        {cardSides(currentCard.block).front || "(Empty block)"}
                      </p>
                    </div>

                    {showAnswer &&
                      (() => {
                        const sides = cardSides(currentCard.block);
                        const hasBack = sides.isCloze || Boolean(currentCard.block.study?.answer);
                        if (!hasBack || sides.back === sides.front) return null;
                        return (
                          <motion.div
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="mt-3 rounded-2xl border border-emerald-600/25 bg-emerald-50/70 p-4"
                          >
                            <div className="mb-1 font-mono text-[10px] font-semibold text-emerald-800">Answer</div>
                            <p className="text-sm leading-6 text-[var(--text)]">{sides.back}</p>
                          </motion.div>
                        );
                      })()}

                    <div className="mt-4">
                      {!showAnswer ? (
                        <button
                          type="button"
                          onClick={() => setShowAnswer(true)}
                          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--text)] px-5 py-3 text-xs font-semibold text-white transition hover:bg-[#33312c] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1c1b18]"
                        >
                          <Eye size={14} />
                          <span>Show Answer</span>
                          <kbd className="ml-1 rounded border border-white/25 bg-white/10 px-1.5 py-0.5 font-mono text-[10px]">
                            Space
                          </kbd>
                        </button>
                      ) : (
                        <div className="space-y-3">
                          <div className="text-center text-xs text-[var(--text-secondary)]">How well did you recall?</div>
                          <div className="grid grid-cols-4 gap-2">
                            {RATINGS.map((r) => (
                              <button
                                key={r.quality}
                                type="button"
                                onClick={() => handleRate(r.quality)}
                                className={`flex flex-col items-center gap-0.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1c1b18] ${r.tone}`}
                              >
                                <span>{r.label}</span>
                                <span className="font-mono text-[10px] opacity-70">{r.key}</span>
                              </button>
                            ))}
                          </div>
                          <div className="flex items-center justify-center gap-5 pt-1">
                            <button
                              type="button"
                              onClick={skipCard}
                              title="Skip (S)"
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text)] cursor-pointer"
                            >
                              <SkipForward size={11} /> Skip
                            </button>
                            <button
                              type="button"
                              onClick={suspendCard}
                              title="Suspend card"
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text)] cursor-pointer"
                            >
                              <PauseCircle size={11} /> Suspend
                            </button>
                            <button
                              type="button"
                              onClick={removeCard}
                              title="Remove from review"
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 size={11} /> Remove
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </motion.div>
                </AnimatePresence>
              </>
            )}
          </div>
        )}
      </motion.div>
    </motion.div>
    </FloatingPortal>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ size?: number; className?: string }>;
  label: string;
  value: string | number;
}) {
  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-4">
      <div className="mb-2 flex items-center gap-2 text-[var(--text-secondary)]">
        <Icon size={14} />
        <span className="text-xs font-medium">{label}</span>
      </div>
      <div className="text-2xl font-normal font-serif text-[var(--text)]">{value}</div>
    </div>
  );
}
