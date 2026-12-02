import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, ChevronRight, CalendarDays, CheckSquare, Clock, ExternalLink, Layers, Star, X } from "lucide-react";
import type { Page } from "../lib/supabaseService";
import { PageIcon } from "./PageIcon";
import { plainText, timeAgo } from "../utils/helpers";
import { usePrefersReducedMotion } from "./ui/loaderContract";

interface MonthCalendarProps {
  pages: Page[];
  onSelect?: (pageId: string) => void;
  compact?: boolean;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

interface ReviewState {
  nextReview?: string;
}

interface ReviewItem {
  pageId: string;
  pageTitle: string;
  pageIcon: string;
  text: string;
  nextReview: string;
}

/** Build a real calendar month grid for a given month (cells for the
 * leading empty weekday slots, then days 1..daysInMonth). Today is only
 * highlighted when it falls inside the viewed month. */
export function buildMonthGrid(year: number, month: number, today = new Date()) {
  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const isSameMonth = today.getFullYear() === year && today.getMonth() === month;

  const cells: Array<{ day: number; isToday: boolean } | null> = [];
  for (let i = 0; i < firstWeekday; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push({ day: d, isToday: isSameMonth && d === today.getDate() });

  return { year, month, daysInMonth, cells };
}

/** Pages grouped by the local day-of-month of their `updatedAt`, for a
 * specific month — a page only lands on a cell if it was last edited in
 * that month. */
function byDayOfMonth(pages: Page[], year: number, month: number) {
  const map = new Map<number, Page[]>();
  for (const p of pages) {
    const date = new Date(p.updatedAt as string);
    if (!date.getTime()) continue;
    if (date.getFullYear() !== year || date.getMonth() !== month) continue;
    const arr = map.get(date.getDate()) || [];
    arr.push(p);
    map.set(date.getDate(), arr);
  }
  return map;
}

export default function MonthCalendar({ pages, onSelect, compact = false }: MonthCalendarProps) {
  const now = new Date();
  const reducedMotion = usePrefersReducedMotion();
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());
  const [direction, setDirection] = useState<1 | -1>(1);
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [liveNow, setLiveNow] = useState(() => new Date());

  useEffect(() => {
    const t = setInterval(() => setLiveNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);

  const { cells } = useMemo(() => buildMonthGrid(viewYear, viewMonth, liveNow), [viewYear, viewMonth, liveNow]);
  const byDay = useMemo(() => byDayOfMonth(pages, viewYear, viewMonth), [pages, viewYear, viewMonth]);

  const selectedPages = selectedDay ? byDay.get(selectedDay) || [] : [];

  const stats = useMemo(() => {
    const nowIso = liveNow.toISOString();
    let pagesThisMonth = 0;
    let pagesToday = 0;
    let openTasks = 0;
    let reviewsDue = 0;
    for (const p of pages) {
      if (p.trashed) continue;
      const upd = new Date(p.updatedAt as string);
      if (upd.getFullYear() === liveNow.getFullYear() && upd.getMonth() === liveNow.getMonth()) pagesThisMonth++;
      if (upd.toDateString() === liveNow.toDateString()) pagesToday++;
      for (const b of p.blocks || []) {
        if (b.type === "todo" && !b.checked) openTasks++;
        const review = b.review as ReviewState | undefined;
        if (review && (!review.nextReview || review.nextReview <= nowIso)) reviewsDue++;
      }
    }
    return { pagesThisMonth, pagesToday, openTasks, reviewsDue };
  }, [pages, liveNow]);

  const upcomingReviews = useMemo(() => {
    const items: ReviewItem[] = [];
    const horizon = new Date(liveNow);
    horizon.setDate(horizon.getDate() + 7);
    for (const p of pages) {
      if (p.trashed) continue;
      for (const b of p.blocks || []) {
        const review = b.review as ReviewState | undefined;
        if (!review || !review.nextReview) continue;
        const when = new Date(review.nextReview);
        if (when <= horizon) {
          items.push({
            pageId: p.id,
            pageTitle: p.title || "Untitled",
            pageIcon: p.icon,
            text: (b.text || "").slice(0, 40),
            nextReview: review.nextReview
          });
        }
      }
    }
    return items.sort((a, b) => new Date(a.nextReview).getTime() - new Date(b.nextReview).getTime()).slice(0, 6);
  }, [pages, liveNow]);

  const weekAhead = useMemo(() => {
    const days: Array<{ date: Date; pages: Page[] }> = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(liveNow);
      d.setDate(d.getDate() + i);
      days.push({
        date: d,
        pages: pages.filter((p) => {
          const upd = new Date(p.updatedAt as string);
          return upd.toDateString() === d.toDateString() && !p.trashed;
        })
      });
    }
    return days;
  }, [pages, liveNow]);

  const studyLoad = useMemo(() => {
    if (selectedDay === null) return null;
    const selected = new Date(viewYear, viewMonth, selectedDay, 23, 59, 59);
    const daysAway = Math.ceil((selected.getTime() - liveNow.getTime()) / 86_400_000);
    if (daysAway <= 0) return null;

    interface ReviewFull { nextReview?: string; suspended?: boolean; easeFactor?: number }
    const topics = new Map<string, { label: string; pageId: string; pageIcon: string; cards: number; struggling: number }>();
    let cardsLanding = 0;

    for (const p of pages) {
      if (p.trashed) continue;
      const tags = Array.isArray(p.tags) ? p.tags.filter((t): t is string => typeof t === "string") : [];
      const label = tags[0] || p.title || "Untitled";
      for (const b of p.blocks || []) {
        const review = b.review as ReviewFull | undefined;
        if (!review || review.suspended || !review.nextReview) continue;
        const when = new Date(review.nextReview).getTime();
        if (when > selected.getTime() || when < new Date(liveNow).setHours(0, 0, 0, 0)) continue;
        cardsLanding += 1;
        const t = topics.get(label) ?? { label, pageId: p.id, pageIcon: p.icon, cards: 0, struggling: 0 };
        t.cards += 1;
        if ((review.easeFactor ?? 2.5) < 2.35) t.struggling += 1;
        topics.set(label, t);
      }
    }

    const topTopics = [...topics.values()].sort((a, b) => b.struggling - a.struggling || b.cards - a.cards).slice(0, 3);
    return {
      daysAway,
      cardsLanding,
      dailyPace: Math.ceil(cardsLanding / daysAway),
      heavy: cardsLanding / daysAway > 15,
      topTopics,
    };
  }, [selectedDay, viewYear, viewMonth, pages, liveNow]);

  const prevMonth = () => {
    setDirection(-1);
    setSelectedDay(null);
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };
  const nextMonth = () => {
    setDirection(1);
    setSelectedDay(null);
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };
  const goToday = () => {
    const t = new Date();
    const nextVal = t.getFullYear() * 12 + t.getMonth();
    const curVal = viewYear * 12 + viewMonth;
    setDirection(nextVal >= curVal ? 1 : -1);
    setViewYear(t.getFullYear());
    setViewMonth(t.getMonth());
    setSelectedDay(null);
  };

  const todayPage = (() => {
    const t = new Date();
    return MONTHS[t.getMonth()] + " " + t.getDate() + ", " + t.getFullYear();
  })();

  const monthKey = `${viewYear}-${viewMonth}`;

  if (compact) {
    return (
      <div className="grid grid-cols-7 gap-1.5">
        {WEEKDAYS.map((w) => (
          <div key={w} className="pb-1 text-center text-[9px] font-semibold uppercase tracking-wider text-[var(--muted)]">
            {w}
          </div>
        ))}
        {cells.map((cell, i) =>
          cell ? (
            <motion.div
              key={i}
              whileHover={reducedMotion ? undefined : { y: -1 }}
              transition={{ duration: 0.16, ease: EASE_OUT }}
              className={`min-h-12 rounded-lg border p-1 transition-colors ${
                cell.isToday
                  ? "border-[var(--accent)] bg-[var(--accent)]/10"
                  : "border-[var(--border)] bg-[var(--panel)]"
              }`}
            >
              <div className={`${cell.isToday ? "font-bold text-[var(--accent)]" : "text-[var(--muted)]"} text-[10px] tabular-nums`}>
                {cell.day}
              </div>
              <div className="mt-0.5 space-y-0.5">
                {(byDay.get(cell.day) || []).slice(0, 2).map((p) => (
                  <button
                    key={p.id}
                    onClick={() => onSelect?.(p.id)}
                    className="flex w-full items-center gap-1 truncate rounded bg-[var(--surface)] px-1 py-0.5 text-left text-[9.5px] text-[var(--text)] transition-colors hover:bg-[var(--hover)]"
                  >
                    <PageIcon icon={p.icon} size={9} />
                    <span className="truncate">{p.title || "Untitled"}</span>
                  </button>
                ))}
                {(byDay.get(cell.day) || []).length > 2 && (
                  <div className="px-1 text-[9px] text-[var(--muted)]">
                    +{(byDay.get(cell.day) || []).length - 2} more
                  </div>
                )}
              </div>
            </motion.div>
          ) : (
            <div key={i} />
          )
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Toolbar: month title + segmented navigation pill */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] shadow-xs">
              <CalendarDays size={15} />
            </div>
            <AnimatePresence mode="popLayout" initial={false} custom={direction}>
              <motion.h2
                key={monthKey}
                custom={direction}
                initial={reducedMotion ? false : { opacity: 0, y: direction * 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reducedMotion ? undefined : { opacity: 0, y: direction * -10 }}
                transition={{ duration: reducedMotion ? 0 : 0.24, ease: EASE_OUT }}
                className="text-lg font-semibold tracking-tight text-[var(--text)]"
              >
                {MONTHS[viewMonth]} <span className="font-normal text-[var(--muted)]">{viewYear}</span>
              </motion.h2>
            </AnimatePresence>
          </div>
          <div className="mt-1 flex items-center gap-1.5 pl-10.5 text-[11px] text-[var(--muted)]">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse motion-reduce:animate-none" />
            <span>Live · {todayPage}</span>
          </div>
        </div>

        <div className="inline-flex items-center rounded-xl border border-[var(--border)] bg-[var(--surface)] p-0.5 shadow-xs">
          <motion.button
            type="button"
            whileTap={reducedMotion ? undefined : { scale: 0.94 }}
            onClick={prevMonth}
            title="Previous month"
            aria-label="Previous month"
            className="grid h-7 w-7 place-items-center rounded-lg text-[var(--secondary)] transition-colors hover:bg-[var(--hover)] hover:text-[var(--text)] cursor-pointer"
          >
            <ChevronLeft size={14} />
          </motion.button>
          <motion.button
            type="button"
            whileTap={reducedMotion ? undefined : { scale: 0.96 }}
            onClick={goToday}
            className="rounded-lg px-3 py-1 text-xs font-medium text-[var(--text)] transition-colors hover:bg-[var(--hover)] cursor-pointer"
          >
            Today
          </motion.button>
          <motion.button
            type="button"
            whileTap={reducedMotion ? undefined : { scale: 0.94 }}
            onClick={nextMonth}
            title="Next month"
            aria-label="Next month"
            className="grid h-7 w-7 place-items-center rounded-lg text-[var(--secondary)] transition-colors hover:bg-[var(--hover)] hover:text-[var(--text)] cursor-pointer"
          >
            <ChevronRight size={14} />
          </motion.button>
        </div>
      </div>

      {/* Real-time stats strip */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {[
          { label: "Pages this month", value: stats.pagesThisMonth, icon: null, warn: false },
          { label: "Edited today", value: stats.pagesToday, icon: null, warn: false },
          { label: "Open tasks", value: stats.openTasks, icon: <CheckSquare size={14} className="text-[var(--secondary)]" />, warn: false },
          { label: "Reviews due", value: stats.reviewsDue, icon: null, warn: stats.reviewsDue > 0 },
        ].map((item) => (
          <motion.div
            key={item.label}
            whileHover={reducedMotion ? undefined : { y: -1 }}
            transition={{ duration: 0.18, ease: EASE_OUT }}
            className={`rounded-xl border px-3.5 py-2.5 transition-colors ${
              item.warn
                ? "border-[var(--danger)]/40 bg-[var(--danger)]/[0.06]"
                : "border-[var(--border)] bg-[var(--surface)]/70"
            }`}
          >
            <div className="flex items-center gap-1.5 text-xl font-semibold tracking-tight tabular-nums text-[var(--text)]">
              {item.icon}
              <span>{item.value}</span>
            </div>
            <div className="mt-0.5 text-[11px] text-[var(--muted)]">{item.label}</div>
          </motion.div>
        ))}
      </div>

      {/* Month grid with directional slide + crossfade */}
      <div className="overflow-hidden">
        <div className="grid grid-cols-7 gap-1.5 pb-1.5">
          {WEEKDAYS.map((w) => (
            <div key={w} className="text-center text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
              {w}
            </div>
          ))}
        </div>

        <AnimatePresence mode="wait" initial={false} custom={direction}>
          <motion.div
            key={monthKey}
            custom={direction}
            initial={reducedMotion ? false : { opacity: 0, x: direction * 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reducedMotion ? undefined : { opacity: 0, x: direction * -20 }}
            transition={{ duration: reducedMotion ? 0 : 0.24, ease: EASE_OUT }}
            className="grid grid-cols-7 gap-1.5"
          >
            {cells.map((cell, i) =>
              cell ? (
                <motion.div
                  key={`${monthKey}-${cell.day}`}
                  whileHover={reducedMotion ? undefined : { y: -1 }}
                  whileTap={reducedMotion ? undefined : { scale: 0.99 }}
                  transition={{ duration: 0.16, ease: EASE_OUT }}
                  onClick={() => setSelectedDay(selectedDay === cell.day ? null : cell.day)}
                  className={`min-h-28 cursor-pointer rounded-xl border p-2 transition-colors ${
                    selectedDay === cell.day
                      ? "border-[var(--text)] bg-[var(--hover)] shadow-xs"
                      : cell.isToday
                      ? "border-[var(--accent)]/60 bg-[var(--accent)]/[0.06]"
                      : "border-[var(--border)] bg-[var(--panel)] hover:border-[var(--muted)]/50 hover:bg-[var(--surface)]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] tabular-nums transition-colors ${
                        cell.isToday
                          ? "bg-[var(--text)] font-semibold text-[var(--bg)]"
                          : selectedDay === cell.day
                          ? "font-semibold text-[var(--text)]"
                          : "font-medium text-[var(--muted)]"
                      }`}
                    >
                      {cell.day}
                    </span>
                    {(byDay.get(cell.day) || []).length > 0 && (
                      <span className="text-[9.5px] tabular-nums text-[var(--muted)]">
                        {(byDay.get(cell.day) || []).length}
                      </span>
                    )}
                  </div>
                  <div className="mt-1.5 space-y-1">
                    {(byDay.get(cell.day) || []).slice(0, 3).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelect?.(p.id);
                        }}
                        className="flex w-full items-center gap-1.5 truncate rounded-lg border border-transparent bg-[var(--surface)] px-1.5 py-1 text-left text-[11px] text-[var(--text)] transition-all hover:border-[var(--border)] hover:bg-[var(--hover)] cursor-pointer"
                      >
                        <PageIcon icon={p.icon} size={11} />
                        <span className="truncate">{p.title || "Untitled"}</span>
                      </button>
                    ))}
                    {(byDay.get(cell.day) || []).length > 3 && (
                      <div className="px-1 text-[10px] font-medium text-[var(--muted)]">
                        +{(byDay.get(cell.day) || []).length - 3} more
                      </div>
                    )}
                  </div>
                </motion.div>
              ) : (
                <div key={`empty-${i}`} className="min-h-28 rounded-xl bg-[var(--surface)]/25" />
              )
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Day detail panel with smooth reveal */}
      <AnimatePresence initial={false}>
        {selectedDay !== null && (
          <motion.div
            key={`detail-${monthKey}-${selectedDay}`}
            initial={reducedMotion ? false : { opacity: 0, y: 8, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reducedMotion ? undefined : { opacity: 0, y: 6, scale: 0.99 }}
            transition={{ duration: reducedMotion ? 0 : 0.22, ease: EASE_OUT }}
            className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text)]">
                <Layers size={14} className="text-[var(--accent)]" />
                <span>
                  {WEEKDAYS[new Date(viewYear, viewMonth, selectedDay).getDay()]}, {MONTHS[viewMonth]} {selectedDay}
                </span>
                {new Date(viewYear, viewMonth, selectedDay).toDateString() === liveNow.toDateString() && (
                  <span className="rounded-full bg-[var(--text)] px-2 py-0.5 text-[9.5px] font-medium text-[var(--bg)]">
                    Today
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] tabular-nums text-[var(--muted)]">
                  {selectedPages.length} page{selectedPages.length !== 1 ? "s" : ""}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedDay(null)}
                  aria-label="Close day detail"
                  className="grid h-6 w-6 place-items-center rounded-lg text-[var(--muted)] transition-colors hover:bg-[var(--hover)] hover:text-[var(--text)] cursor-pointer"
                >
                  <X size={13} />
                </button>
              </div>
            </div>

            {selectedPages.length === 0 ? (
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-dashed border-[var(--border)] bg-[var(--panel)] px-3.5 py-3 text-xs text-[var(--muted)]">
                <Clock size={13} />
                No pages edited on this day. Open a page and edit it to pin it here.
              </div>
            ) : (
              <div className="mt-3 space-y-1.5">
                {selectedPages.map((p) => (
                  <motion.button
                    key={p.id}
                    type="button"
                    whileHover={reducedMotion ? undefined : { x: 2 }}
                    transition={{ duration: 0.15, ease: EASE_OUT }}
                    onClick={() => onSelect?.(p.id)}
                    className="flex w-full items-start gap-2.5 rounded-xl border border-[var(--border)]/60 bg-[var(--panel)] px-3.5 py-2.5 text-left transition-colors hover:bg-[var(--hover)] cursor-pointer"
                  >
                    <PageIcon icon={p.icon} size={14} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-medium text-[var(--text)]">{p.title || "Untitled"}</span>
                        <span className="shrink-0 text-[10px] text-[var(--muted)]">{timeAgo(p.updatedAt)}</span>
                      </div>
                      <div className="mt-0.5 truncate text-[11px] text-[var(--secondary)]">
                        {plainText(p).slice(0, 80) || "Empty page"}
                      </div>
                      <div className="mt-1 flex items-center gap-2 text-[10px] text-[var(--muted)]">
                        <span>{p.blocks?.length || 0} blocks</span>
                        {p.favorite && <Star size={10} className="fill-current text-[var(--muted)]" />}
                      </div>
                    </div>
                    <ExternalLink size={12} className="mt-1 shrink-0 text-[var(--muted)]" />
                  </motion.button>
                ))}
              </div>
            )}

            {studyLoad && (
              <div className={`mt-3 rounded-xl border p-3.5 ${studyLoad.heavy ? "border-[var(--warning)]/40 bg-[var(--warning)]/[0.06]" : "border-[var(--border)] bg-[var(--panel)]"}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-[var(--text)]">
                    Study load · {studyLoad.daysAway} day{studyLoad.daysAway === 1 ? "" : "s"} out
                  </span>
                  <span className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${studyLoad.heavy ? "bg-[var(--warning)]/15 text-[var(--warning)]" : "bg-[var(--hover)] text-[var(--secondary)]"}`}>
                    {studyLoad.cardsLanding} card{studyLoad.cardsLanding === 1 ? "" : "s"} land before this day
                  </span>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--secondary)]">
                  Pace it: ~{studyLoad.dailyPace} card{studyLoad.dailyPace === 1 ? "" : "s"}/day keeps you even.
                  {studyLoad.heavy && " That's a heavy window — start weak topics early."}
                </p>
                {studyLoad.topTopics.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {studyLoad.topTopics.map((t) => (
                      <button
                        key={t.label}
                        type="button"
                        onClick={() => onSelect?.(t.pageId)}
                        className="flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[10px] font-medium text-[var(--text)] transition-colors hover:bg-[var(--hover)] cursor-pointer"
                        title={`${t.cards} cards landing${t.struggling ? ` · ${t.struggling} struggling` : ""}`}
                      >
                        <PageIcon icon={t.pageIcon} size={9} />
                        {t.label}
                        {t.struggling > 0 && <span className="font-bold text-[var(--danger)]">{t.struggling}</span>}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Next 7 days agenda */}
      <div>
        <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
          <CalendarDays size={13} />
          Next 7 days
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {weekAhead.map((d) => {
            const isToday = d.date.toDateString() === liveNow.toDateString();
            return (
              <motion.div
                key={d.date.toDateString()}
                whileHover={reducedMotion ? undefined : { y: -1 }}
                transition={{ duration: 0.16, ease: EASE_OUT }}
                className={`rounded-xl border p-2 transition-colors ${
                  isToday ? "border-[var(--accent)]/50 bg-[var(--accent)]/[0.05]" : "border-[var(--border)] bg-[var(--panel)]"
                }`}
              >
                <div className={`text-center text-[10px] font-semibold uppercase tracking-wide ${isToday ? "text-[var(--accent)]" : "text-[var(--muted)]"}`}>
                  {WEEKDAYS[d.date.getDay()].slice(0, 2)}
                </div>
                <div className={`mt-0.5 text-center text-xs tabular-nums ${isToday ? "font-bold text-[var(--text)]" : "font-medium text-[var(--secondary)]"}`}>
                  {d.date.getDate()}
                </div>
                <div className="mt-1.5 space-y-1">
                  {d.pages.slice(0, 2).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onSelect?.(p.id)}
                      className="flex w-full items-center gap-1 truncate rounded-md bg-[var(--surface)] px-1.5 py-0.5 text-left text-[9.5px] text-[var(--text)] transition-colors hover:bg-[var(--hover)] cursor-pointer"
                    >
                      <PageIcon icon={p.icon} size={8} />
                      <span className="truncate">{p.title || "Untitled"}</span>
                    </button>
                  ))}
                  {d.pages.length > 2 && <div className="px-1 text-[9px] text-[var(--muted)]">+{d.pages.length - 2}</div>}
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>

      {/* Upcoming reviews */}
      {upcomingReviews.length > 0 && (
        <div>
          <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
            <Clock size={13} />
            Upcoming reviews
          </div>
          <div className="space-y-1.5">
            {upcomingReviews.map((r, i) => (
              <motion.button
                key={`${r.pageId}-${i}`}
                type="button"
                whileHover={reducedMotion ? undefined : { x: 2 }}
                transition={{ duration: 0.15, ease: EASE_OUT }}
                onClick={() => onSelect?.(r.pageId)}
                className="flex w-full items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-left transition-colors hover:bg-[var(--hover)] cursor-pointer"
              >
                <PageIcon icon={r.pageIcon} size={13} />
                <div className="min-w-0 flex-1 truncate text-xs text-[var(--text)]">
                  <span className="font-medium">{r.pageTitle}</span>
                  {r.text && <span className="text-[var(--secondary)]"> · {r.text}</span>}
                </div>
                <span
                  className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-medium ${
                    new Date(r.nextReview) <= liveNow ? "bg-[var(--danger)]/15 text-[var(--danger)]" : "bg-[var(--hover)] text-[var(--secondary)]"
                  }`}
                >
                  {new Date(r.nextReview) <= liveNow ? "due" : timeAgo(r.nextReview)}
                </span>
              </motion.button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
