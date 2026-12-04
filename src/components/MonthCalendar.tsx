import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  CheckSquare,
  Clock,
  ExternalLink,
  Layers,
  Star,
  X,
  Plus,
  Video,
  Bell,
  SlidersHorizontal,
  Trash2,
  Edit3,
  Check,
  FileText,
} from "lucide-react";
import type { Page } from "../lib/supabaseService";
import type { Event } from "./ui/event-manager";
import type { MeetingRecord } from "../lib/meetingStore";
import type { InboxReminder } from "../lib/reminders";
import { PageIcon } from "./PageIcon";
import { plainText, timeAgo } from "../utils/helpers";
import { usePrefersReducedMotion } from "./ui/loaderContract";

interface MonthCalendarProps {
  pages: Page[];
  events?: Event[];
  meetings?: MeetingRecord[];
  reminders?: InboxReminder[];
  onSelect?: (pageId: string) => void;
  onCreateEvent?: (event: Omit<Event, "id">) => void;
  onUpdateEvent?: (id: string, updated: Partial<Event>) => void;
  onDeleteEvent?: (id: string) => void;
  onAddReminder?: (input: {
    text: string;
    date: string;
    priority: "high" | "medium" | "low";
    emailNotify?: boolean;
  }) => void;
  onOpenMeeting?: (meeting: MeetingRecord) => void;
  compact?: boolean;
}

interface MonthCalendarPrefs {
  showMeetings: boolean;
  showTasks: boolean;
  showEvents: boolean;
  showReminders: boolean;
  showPages: boolean;
  weekStartsOnMonday: boolean;
  density: "detailed" | "compact";
}

const PREFS_STORAGE_KEY = "noska_month_cal_prefs_v1";
const DEFAULT_PREFS: MonthCalendarPrefs = {
  showMeetings: true,
  showTasks: true,
  showEvents: true,
  showReminders: true,
  showPages: true,
  weekStartsOnMonday: false,
  density: "detailed",
};

const WEEKDAYS_SUN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEKDAYS_MON = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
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

export interface DayItemBadge {
  id: string;
  kind: "meeting" | "task" | "event" | "reminder" | "page";
  title: string;
  timeLabel?: string;
  done?: boolean;
  pageId?: string;
  eventRef?: Event;
  meetingRef?: MeetingRecord;
  reminderRef?: InboxReminder;
}

/** Build a real calendar month grid for a given month. */
export function buildMonthGrid(
  year: number,
  month: number,
  today = new Date(),
  weekStartsOnMonday = false
) {
  const rawFirstWeekday = new Date(year, month, 1).getDay();
  const firstWeekday = weekStartsOnMonday ? (rawFirstWeekday + 6) % 7 : rawFirstWeekday;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const isSameMonth = today.getFullYear() === year && today.getMonth() === month;

  const cells: Array<{ day: number; isToday: boolean } | null> = [];
  for (let i = 0; i < firstWeekday; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push({ day: d, isToday: isSameMonth && d === today.getDate() });

  return { year, month, daysInMonth, cells };
}

function byDayOfMonth(pages: Page[], year: number, month: number) {
  const map = new Map<number, Page[]>();
  for (const p of pages) {
    if (p.trashed) continue;
    const date = new Date(p.updatedAt as string);
    if (!date.getTime()) continue;
    if (date.getFullYear() !== year || date.getMonth() !== month) continue;
    const arr = map.get(date.getDate()) || [];
    arr.push(p);
    map.set(date.getDate(), arr);
  }
  return map;
}

function kindBadgeClasses(kind: DayItemBadge["kind"], done?: boolean): string {
  if (done) return "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20 line-through opacity-75";
  switch (kind) {
    case "meeting":
      return "bg-purple-500/12 text-purple-700 dark:text-purple-300 border-purple-500/25";
    case "task":
      return "bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25";
    case "reminder":
      return "bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25";
    case "event":
      return "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25";
    case "page":
    default:
      return "bg-[var(--surface)] text-[var(--text)] border-[var(--border)]";
  }
}

export default function MonthCalendar({
  pages,
  events = [],
  meetings = [],
  reminders = [],
  onSelect,
  onCreateEvent,
  onUpdateEvent,
  onDeleteEvent,
  onAddReminder,
  onOpenMeeting,
  compact = false,
}: MonthCalendarProps) {
  const now = new Date();
  const reducedMotion = usePrefersReducedMotion();
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());
  const [direction, setDirection] = useState<1 | -1>(1);
  const [selectedDay, setSelectedDay] = useState<number | null>(now.getDate());
  const [liveNow, setLiveNow] = useState(() => new Date());
  const [showCustomize, setShowCustomize] = useState(false);

  const [prefs, setPrefs] = useState<MonthCalendarPrefs>(() => {
    try {
      const raw = localStorage.getItem(PREFS_STORAGE_KEY);
      if (raw) return { ...DEFAULT_PREFS, ...JSON.parse(raw) };
    } catch { /* ignore */ }
    return DEFAULT_PREFS;
  });

  useEffect(() => {
    try {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
    } catch { /* ignore */ }
  }, [prefs]);

  // Day-detail quick composer state
  const [composerKind, setComposerKind] = useState<"event" | "reminder" | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftTime, setDraftTime] = useState("10:00");
  const [draftCategory, setDraftCategory] = useState("Tasks");
  const [draftEmailNotify, setDraftEmailNotify] = useState(true);

  // Inline event editing inside day detail
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [editEventTitle, setEditEventTitle] = useState("");
  const [editEventTime, setEditEventTime] = useState("10:00");

  useEffect(() => {
    const t = setInterval(() => setLiveNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);

  const weekdays = prefs.weekStartsOnMonday ? WEEKDAYS_MON : WEEKDAYS_SUN;
  const { cells } = useMemo(
    () => buildMonthGrid(viewYear, viewMonth, liveNow, prefs.weekStartsOnMonday),
    [viewYear, viewMonth, liveNow, prefs.weekStartsOnMonday]
  );
  const byDay = useMemo(() => byDayOfMonth(pages, viewYear, viewMonth), [pages, viewYear, viewMonth]);

  // Combine all items (Meetings, Tasks, Events, Reminders, Pages) per day of viewed month
  const itemsByDay = useMemo(() => {
    const map = new Map<number, DayItemBadge[]>();
    const pushItem = (day: number, item: DayItemBadge) => {
      const arr = map.get(day) || [];
      arr.push(item);
      map.set(day, arr);
    };

    const sameViewedMonth = (d: Date) =>
      !isNaN(d.getTime()) && d.getFullYear() === viewYear && d.getMonth() === viewMonth;

    if (prefs.showMeetings) {
      for (const m of meetings) {
        if (m.status === "cancelled") continue;
        const d = new Date(m.startTime);
        if (!sameViewedMonth(d)) continue;
        pushItem(d.getDate(), {
          id: `mtg-${m.id}`,
          kind: "meeting",
          title: m.title,
          timeLabel: d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          done: m.status === "completed",
          meetingRef: m,
        });
      }
    }

    for (const ev of events) {
      const d = new Date(ev.startTime);
      if (!sameViewedMonth(d)) continue;
      const isMeetingEv = ev.category === "Meetings" || ev.id.startsWith("meeting-");
      const isTaskEv = ev.category === "Tasks" || ev.id.startsWith("task-");
      const isDocEv = ev.category === "Document" || ev.isCreatedPage;

      if (isMeetingEv) {
        if (!prefs.showMeetings) continue;
        // Avoid duplicating if already in meetings list
        if (meetings.some((m) => `meeting-${m.id}` === ev.id)) continue;
      } else if (isTaskEv) {
        if (!prefs.showTasks) continue;
      } else if (isDocEv) {
        if (!prefs.showPages) continue;
      } else if (!prefs.showEvents) {
        continue;
      }

      pushItem(d.getDate(), {
        id: ev.id,
        kind: isMeetingEv ? "meeting" : isTaskEv ? "task" : isDocEv ? "page" : "event",
        title: ev.title,
        timeLabel: d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        done: ev.status === "done",
        pageId: ev.pageId,
        eventRef: ev,
      });
    }

    if (prefs.showReminders) {
      for (const rem of reminders) {
        if (rem.dismissed || !rem.date) continue;
        const d = new Date(rem.date);
        if (!sameViewedMonth(d)) continue;
        pushItem(d.getDate(), {
          id: rem.id,
          kind: "reminder",
          title: rem.text,
          timeLabel: d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          reminderRef: rem,
        });
      }
    }

    if (prefs.showPages) {
      for (const [day, dayPages] of byDay.entries()) {
        for (const p of dayPages) {
          if (events.some((ev) => ev.id === `page-${p.id}`)) continue;
          pushItem(day, {
            id: `pg-${p.id}`,
            kind: "page",
            title: p.title || "Untitled",
            pageId: p.id,
          });
        }
      }
    }

    return map;
  }, [viewYear, viewMonth, prefs, meetings, events, reminders, byDay]);

  const selectedItems = selectedDay ? itemsByDay.get(selectedDay) || [] : [];
  const selectedPages = selectedDay ? byDay.get(selectedDay) || [] : [];

  const stats = useMemo(() => {
    const nowIso = liveNow.toISOString();
    let pagesThisMonth = 0;
    let openTasks = 0;
    let reviewsDue = 0;
    for (const p of pages) {
      if (p.trashed) continue;
      const upd = new Date(p.updatedAt as string);
      if (upd.getFullYear() === viewYear && upd.getMonth() === viewMonth) pagesThisMonth++;
      for (const b of p.blocks || []) {
        if (b.type === "todo" && !b.checked) openTasks++;
        const review = b.review as ReviewState | undefined;
        if (review && (!review.nextReview || review.nextReview <= nowIso)) reviewsDue++;
      }
    }
    const scheduledCount = Array.from(itemsByDay.values()).reduce(
      (acc, list) => acc + list.filter((i) => i.kind !== "page").length,
      0
    );
    return { pagesThisMonth, scheduledCount, openTasks, reviewsDue };
  }, [pages, liveNow, viewYear, viewMonth, itemsByDay]);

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
            nextReview: review.nextReview,
          });
        }
      }
    }
    return items.sort((a, b) => new Date(a.nextReview).getTime() - new Date(b.nextReview).getTime()).slice(0, 6);
  }, [pages, liveNow]);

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
    setSelectedDay(t.getDate());
  };

  const monthKey = `${viewYear}-${viewMonth}`;
  const maxChipsPerCell = prefs.density === "compact" ? 2 : 3;

  const handleCreateOnSelectedDay = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedDay === null || !draftTitle.trim()) return;
    const [hh, mm] = (draftTime || "10:00").split(":").map((n) => parseInt(n, 10) || 0);
    const start = new Date(viewYear, viewMonth, selectedDay, hh, mm, 0);
    const end = new Date(start.getTime() + 3600_000);

    if (composerKind === "reminder" && onAddReminder) {
      onAddReminder({
        text: draftTitle.trim(),
        date: start.toISOString(),
        priority: "medium",
        emailNotify: draftEmailNotify,
      });
    } else if (onCreateEvent) {
      onCreateEvent({
        title: draftTitle.trim(),
        description: "",
        startTime: start,
        endTime: end,
        color: draftCategory === "Meetings" ? "purple" : draftCategory === "Tasks" ? "blue" : "green",
        category: draftCategory,
        status: "confirmed",
        reminder: true,
        reminderMinutes: 15,
      });
    }

    setDraftTitle("");
    setComposerKind(null);
  };

  if (compact) {
    return (
      <div className="grid grid-cols-7 gap-1.5">
        {weekdays.map((w) => (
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
                {(itemsByDay.get(cell.day) || []).slice(0, 2).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (item.pageId) onSelect?.(item.pageId);
                      else if (item.meetingRef) onOpenMeeting?.(item.meetingRef);
                    }}
                    className={`flex w-full items-center gap-1 truncate rounded border px-1 py-0.5 text-left text-[9.5px] transition-colors ${kindBadgeClasses(item.kind, item.done)}`}
                  >
                    <span className="truncate">{item.title}</span>
                  </button>
                ))}
                {(itemsByDay.get(cell.day) || []).length > 2 && (
                  <div className="px-1 text-[9px] text-[var(--muted)]">
                    +{(itemsByDay.get(cell.day) || []).length - 2} more
                  </div>
                )}
              </div>
            </motion.div>
          ) : (
            <div key={i} className="min-h-12 rounded-lg bg-[var(--surface)]/30" />
          )
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="grid h-9 w-9 place-items-center rounded-[12px] border border-[var(--border)] bg-[var(--surface-1)]">
            <CalendarDays size={16} className="text-[var(--text)]" />
          </div>
          <div>
            <div className="flex items-baseline gap-2">
              <h2 className="font-serif text-[22px] font-normal leading-none tracking-tight text-[var(--text)]">
                {MONTHS[viewMonth]}
              </h2>
              <span className="font-serif text-[20px] font-normal text-[var(--muted)] tabular-nums">{viewYear}</span>
            </div>
            <div className="mt-0.5 text-[11px] text-[var(--muted)]">
              {MONTHS[liveNow.getMonth()]} {liveNow.getDate()}, {liveNow.getFullYear()}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowCustomize((v) => !v)}
            className={`inline-flex h-8 items-center gap-1.5 rounded-[10px] border px-3 text-[12px] font-medium transition-colors cursor-pointer ${
              showCustomize
                ? "border-[var(--text)] bg-[var(--text)] text-[var(--surface)]"
                : "border-[var(--border)] bg-[var(--surface-1)] text-[var(--text)] hover:bg-[var(--hover)]"
            }`}
          >
            <SlidersHorizontal size={13} />
            <span>Customize</span>
          </button>

          <div className="flex h-8 items-center gap-0.5 rounded-[10px] border border-[var(--border)] bg-[var(--surface-1)] px-1">
            <button
              type="button"
              onClick={prevMonth}
              aria-label="Previous month"
              className="grid h-6 w-6 place-items-center rounded-[7px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--hover)] hover:text-[var(--text)] cursor-pointer"
            >
              <ChevronLeft size={14} />
            </button>
            <button
              type="button"
              onClick={goToday}
              className="rounded-[7px] px-2.5 py-0.5 text-[12px] font-medium text-[var(--text)] transition-colors hover:bg-[var(--hover)] cursor-pointer"
            >
              Today
            </button>
            <button
              type="button"
              onClick={nextMonth}
              aria-label="Next month"
              className="grid h-6 w-6 place-items-center rounded-[7px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--hover)] hover:text-[var(--text)] cursor-pointer"
            >
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* Customization Panel */}
      <AnimatePresence initial={false}>
        {showCustomize && (
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={reducedMotion ? undefined : { opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                  Visible Calendar Layers
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {([
                    { key: "showMeetings" as const, label: "Meetings", icon: Video },
                    { key: "showTasks" as const, label: "Tasks", icon: CheckSquare },
                    { key: "showEvents" as const, label: "Schedules", icon: Clock },
                    { key: "showReminders" as const, label: "Reminders", icon: Bell },
                    { key: "showPages" as const, label: "Pages", icon: FileText },
                  ]).map((layer) => {
                    const LayerIcon = layer.icon;
                    const active = prefs[layer.key];
                    return (
                      <button
                        key={layer.key}
                        type="button"
                        onClick={() => setPrefs((p) => ({ ...p, [layer.key]: !p[layer.key] }))}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                          active
                            ? "border-[var(--text)] bg-[var(--text)] text-[var(--bg)]"
                            : "border-[var(--border)] bg-[var(--panel)] text-[var(--secondary)] hover:text-[var(--text)]"
                        }`}
                      >
                        <LayerIcon size={12} />
                        <span>{layer.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--panel)] p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setPrefs((p) => ({ ...p, weekStartsOnMonday: false }))}
                    className={`rounded-md px-2.5 py-1 font-medium cursor-pointer ${!prefs.weekStartsOnMonday ? "bg-[var(--surface)] text-[var(--text)] shadow-2xs" : "text-[var(--muted)]"}`}
                  >
                    Sun start
                  </button>
                  <button
                    type="button"
                    onClick={() => setPrefs((p) => ({ ...p, weekStartsOnMonday: true }))}
                    className={`rounded-md px-2.5 py-1 font-medium cursor-pointer ${prefs.weekStartsOnMonday ? "bg-[var(--surface)] text-[var(--text)] shadow-2xs" : "text-[var(--muted)]"}`}
                  >
                    Mon start
                  </button>
                </div>

                <div className="flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--panel)] p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setPrefs((p) => ({ ...p, density: "detailed" }))}
                    className={`rounded-md px-2.5 py-1 font-medium cursor-pointer ${prefs.density === "detailed" ? "bg-[var(--surface)] text-[var(--text)] shadow-2xs" : "text-[var(--muted)]"}`}
                  >
                    Detailed
                  </button>
                  <button
                    type="button"
                    onClick={() => setPrefs((p) => ({ ...p, density: "compact" }))}
                    className={`rounded-md px-2.5 py-1 font-medium cursor-pointer ${prefs.density === "compact" ? "bg-[var(--surface)] text-[var(--text)] shadow-2xs" : "text-[var(--muted)]"}`}
                  >
                    Compact
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Unified Editorial Stat Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border)] rounded-[16px] border border-[var(--border)] bg-[var(--surface-1)]/45 overflow-hidden">
        {[
          { label: "Scheduled this month", value: stats.scheduledCount, icon: CalendarDays },
          { label: "Pages this month", value: stats.pagesThisMonth, icon: FileText },
          { label: "Open tasks", value: stats.openTasks, icon: CheckSquare },
          { label: "Reviews due", value: stats.reviewsDue, icon: Star },
        ].map((item) => {
          const StatIcon = item.icon;
          return (
            <div
              key={item.label}
              className="px-4 py-3"
            >
              <div className="flex items-center justify-between gap-2 text-[var(--text)]">
                <span className="font-serif text-[22px] leading-none tabular-nums">{item.value}</span>
                <StatIcon size={14} className="text-[var(--muted)]" />
              </div>
              <div className="mt-1.5 text-[11px] text-[var(--muted)]">{item.label}</div>
            </div>
          );
        })}
      </div>

      {/* Month grid */}
      <div className="overflow-hidden">
        <div className="grid grid-cols-7 gap-1.5 pb-1.5">
          {weekdays.map((w) => (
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
                  className={`cursor-pointer rounded-xl border p-2 transition-colors ${
                    prefs.density === "compact" ? "min-h-20" : "min-h-28"
                  } ${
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
                    {(itemsByDay.get(cell.day) || []).length > 0 && (
                      <span className="text-[9.5px] font-medium tabular-nums text-[var(--muted)]">
                        {(itemsByDay.get(cell.day) || []).length}
                      </span>
                    )}
                  </div>

                  <div className="mt-1.5 space-y-1">
                    {(itemsByDay.get(cell.day) || []).slice(0, maxChipsPerCell).map((item) => (
                      <div
                        key={item.id}
                        className={`flex items-center gap-1 truncate rounded-md border px-1.5 py-0.5 text-[10.5px] font-medium ${kindBadgeClasses(item.kind, item.done)}`}
                      >
                        {item.timeLabel && (
                          <span className="shrink-0 opacity-75 text-[9.5px] tabular-nums">{item.timeLabel}</span>
                        )}
                        <span className="truncate">{item.title}</span>
                      </div>
                    ))}
                    {(itemsByDay.get(cell.day) || []).length > maxChipsPerCell && (
                      <div className="px-1 text-[10px] font-medium text-[var(--muted)]">
                        +{(itemsByDay.get(cell.day) || []).length - maxChipsPerCell} more
                      </div>
                    )}
                  </div>
                </motion.div>
              ) : (
                <div key={`empty-${i}`} className={`${prefs.density === "compact" ? "min-h-20" : "min-h-28"} rounded-xl bg-[var(--surface)]/25`} />
              )
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Interactive Day Inspector & Quick Add */}
      <AnimatePresence initial={false}>
        {selectedDay !== null && (
          <motion.div
            key={`detail-${monthKey}-${selectedDay}`}
            initial={reducedMotion ? false : { opacity: 0, y: 8, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reducedMotion ? undefined : { opacity: 0, y: 6, scale: 0.99 }}
            transition={{ duration: reducedMotion ? 0 : 0.22, ease: EASE_OUT }}
            className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 shadow-xs space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text)]">
                <Layers size={14} className="text-[var(--accent)]" />
                <span>
                  {WEEKDAYS_SUN[new Date(viewYear, viewMonth, selectedDay).getDay()]}, {MONTHS[viewMonth]} {selectedDay}, {viewYear}
                </span>
                {new Date(viewYear, viewMonth, selectedDay).toDateString() === liveNow.toDateString() && (
                  <span className="rounded-lg bg-[var(--text)] px-2 py-0.5 text-[9.5px] font-medium text-[var(--bg)]">
                    Today
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {onCreateEvent && (
                  <button
                    type="button"
                    onClick={() => {
                      setComposerKind("event");
                      setDraftCategory("Tasks");
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--panel)] hover:bg-[var(--hover)] px-2.5 py-1 text-[11px] font-medium text-[var(--text)] cursor-pointer"
                  >
                    <Plus size={12} />
                    <span>Add Event / Task</span>
                  </button>
                )}
                {onAddReminder && (
                  <button
                    type="button"
                    onClick={() => setComposerKind("reminder")}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--panel)] hover:bg-[var(--hover)] px-2.5 py-1 text-[11px] font-medium text-[var(--text)] cursor-pointer"
                  >
                    <Bell size={12} />
                    <span>Add Reminder</span>
                  </button>
                )}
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

            {/* Quick Add Form for Selected Date */}
            {composerKind && (
              <form onSubmit={handleCreateOnSelectedDay} className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-3 space-y-2.5">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--text)]">
                  <span>{composerKind === "reminder" ? "New Reminder for this date" : "New Schedule / Event / Meeting"}</span>
                  <button type="button" onClick={() => setComposerKind(null)} className="text-[var(--muted)] hover:text-[var(--text)] cursor-pointer">
                    <X size={13} />
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    placeholder={composerKind === "reminder" ? "Reminder text..." : "Event or meeting title..."}
                    autoFocus
                    className="flex-1 min-w-[180px] rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs text-[var(--text)] outline-none"
                  />
                  <input
                    type="time"
                    value={draftTime}
                    onChange={(e) => setDraftTime(e.target.value)}
                    className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none"
                  />
                  {composerKind === "event" ? (
                    <select
                      value={draftCategory}
                      onChange={(e) => setDraftCategory(e.target.value)}
                      className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none"
                    >
                      <option value="Tasks">Task</option>
                      <option value="Meetings">Meeting</option>
                      <option value="Focus">Focus Block</option>
                      <option value="Personal">Personal</option>
                    </select>
                  ) : (
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--secondary)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draftEmailNotify}
                        onChange={(e) => setDraftEmailNotify(e.target.checked)}
                      />
                      <span>Email alert</span>
                    </label>
                  )}
                  <button
                    type="submit"
                    disabled={!draftTitle.trim()}
                    className="rounded-lg bg-[var(--text)] text-[var(--bg)] px-3.5 py-1.5 text-xs font-semibold disabled:opacity-40 cursor-pointer"
                  >
                    Save
                  </button>
                </div>
              </form>
            )}

            {/* Day Items List */}
            {selectedItems.length === 0 && selectedPages.length === 0 ? (
              <div className="flex items-center gap-2 rounded-xl border border-dashed border-[var(--border)] bg-[var(--panel)] px-3.5 py-3 text-xs text-[var(--muted)]">
                <Clock size={13} />
                <span>Nothing scheduled for this day yet. Use the buttons above to add an event, meeting, task, or reminder.</span>
              </div>
            ) : (
              <div className="space-y-1.5">
                {selectedItems.map((item) => {
                  const ev = item.eventRef;
                  const isStoredEditableEvent = Boolean(ev && !ev.id.startsWith("page-") && !ev.id.startsWith("task-") && !ev.id.startsWith("rev-"));

                  if (editingEventId === item.id && ev && onUpdateEvent) {
                    return (
                      <form
                        key={item.id}
                        onSubmit={(e) => {
                          e.preventDefault();
                          const [hh, mm] = (editEventTime || "10:00").split(":").map((n) => parseInt(n, 10) || 0);
                          const nextStart = new Date(ev.startTime);
                          nextStart.setHours(hh, mm, 0, 0);
                          const duration = new Date(ev.endTime).getTime() - new Date(ev.startTime).getTime();
                          const nextEnd = new Date(nextStart.getTime() + Math.max(1800_000, duration));
                          onUpdateEvent(ev.id, { title: editEventTitle.trim() || ev.title, startTime: nextStart, endTime: nextEnd });
                          setEditingEventId(null);
                        }}
                        className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-2.5"
                      >
                        <input
                          type="text"
                          value={editEventTitle}
                          onChange={(e) => setEditEventTitle(e.target.value)}
                          className="flex-1 min-w-[160px] rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs text-[var(--text)] outline-none"
                          autoFocus
                        />
                        <input
                          type="time"
                          value={editEventTime}
                          onChange={(e) => setEditEventTime(e.target.value)}
                          className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs text-[var(--text)] outline-none"
                        />
                        <button type="submit" className="rounded-lg bg-[var(--text)] text-[var(--bg)] px-2.5 py-1 text-xs font-medium cursor-pointer">
                          Save
                        </button>
                        <button type="button" onClick={() => setEditingEventId(null)} className="text-xs text-[var(--muted)] px-2 cursor-pointer">
                          Cancel
                        </button>
                      </form>
                    );
                  }

                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2.5 rounded-xl border border-[var(--border)]/70 bg-[var(--panel)] px-3.5 py-2.5 transition-colors hover:bg-[var(--hover)]"
                    >
                      <div
                        className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer"
                        onClick={() => {
                          if (item.pageId) onSelect?.(item.pageId);
                          else if (item.meetingRef) onOpenMeeting?.(item.meetingRef);
                        }}
                      >
                        {isStoredEditableEvent && onUpdateEvent && ev ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onUpdateEvent(ev.id, { status: ev.status === "done" ? "confirmed" : "done" });
                            }}
                            className={`size-4 rounded border flex items-center justify-center shrink-0 cursor-pointer ${
                              item.done
                                ? "bg-emerald-600 border-emerald-600 text-white"
                                : "border-[var(--border)] bg-[var(--surface)]"
                            }`}
                          >
                            {item.done && <Check size={10} strokeWidth={3} />}
                          </button>
                        ) : (
                          <span className={`px-1.5 py-0.5 rounded text-[9.5px] font-semibold uppercase border shrink-0 ${kindBadgeClasses(item.kind, item.done)}`}>
                            {item.kind}
                          </span>
                        )}

                        <div className="min-w-0 flex-1">
                          <div className={`truncate text-xs font-medium ${item.done ? "line-through text-[var(--muted)]" : "text-[var(--text)]"}`}>
                            {item.title}
                          </div>
                          {item.timeLabel && (
                            <div className="text-[10.5px] text-[var(--muted)] tabular-nums">{item.timeLabel}</div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {item.pageId && (
                          <button
                            type="button"
                            onClick={() => onSelect?.(item.pageId!)}
                            className="p-1 rounded-lg text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                            title="Open page"
                          >
                            <ExternalLink size={12} />
                          </button>
                        )}
                        {isStoredEditableEvent && ev && onUpdateEvent && (
                          <button
                            type="button"
                            onClick={() => {
                              const d = new Date(ev.startTime);
                              setEditEventTitle(ev.title);
                              setEditEventTime(`${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`);
                              setEditingEventId(item.id);
                            }}
                            className="p-1 rounded-lg text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                            title="Edit event"
                          >
                            <Edit3 size={12} />
                          </button>
                        )}
                        {isStoredEditableEvent && ev && onDeleteEvent && (
                          <button
                            type="button"
                            onClick={() => onDeleteEvent(ev.id)}
                            className="p-1 rounded-lg text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer"
                            title="Delete event"
                          >
                            <Trash2 size={12} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Upcoming reviews */}
      {upcomingReviews.length > 0 && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="flex items-center justify-between gap-2 pb-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text)]">
              <Star size={13} className="text-[var(--accent)]" />
              <span>Upcoming spaced-repetition reviews (7d)</span>
            </div>
            <span className="text-[11px] tabular-nums text-[var(--muted)]">{upcomingReviews.length} due</span>
          </div>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {upcomingReviews.map((item, idx) => (
              <button
                key={`${item.pageId}-${idx}`}
                type="button"
                onClick={() => onSelect?.(item.pageId)}
                className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)]/60 bg-[var(--panel)] px-3 py-2 text-left text-xs transition-colors hover:bg-[var(--hover)] cursor-pointer"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <PageIcon icon={item.pageIcon} size={13} />
                  <span className="truncate font-medium text-[var(--text)]">{item.text || item.pageTitle}</span>
                </div>
                <span className="shrink-0 text-[10.5px] tabular-nums text-[var(--muted)]">
                  {new Date(item.nextReview).toLocaleDateString([], { month: "short", day: "numeric" })}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
