import React, { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Plus,
  Share2,
  Trash2,
  Video,
  X,
} from "lucide-react";
import type { Event } from "./ui/event-manager";
import type { MeetingRecord } from "../lib/meetingStore";
import type { InboxReminder } from "../lib/reminders";

interface EditorialCalendarAgendaProps {
  events: Event[];
  meetings?: MeetingRecord[];
  reminders?: InboxReminder[];
  onSelectPage?: (pageId: string) => void;
  onCreateEvent: (event: Omit<Event, "id">) => void;
  onUpdateEvent: (id: string, updated: Partial<Event>) => void;
  onDeleteEvent: (id: string) => void;
  onToast?: (msg: string) => void;
}

interface AgendaEntry {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  startTime: Date;
  endTime: Date;
  color: string;
  done: boolean;
  attendees: string[];
  meetingUrl?: string;
  pageId?: string;
  isEditableEvent: boolean;
  rawEvent?: Event;
}

function accentColorHex(color: string): string {
  switch (color) {
    case "green":
      return "#10b981";
    case "purple":
      return "#8b5cf6";
    case "amber":
      return "#f59e0b";
    case "rose":
      return "#ef4444";
    case "cyan":
      return "#06b6d4";
    case "blue":
    default:
      return "#3b82f6";
  }
}

export default function EditorialCalendarAgenda({
  events,
  meetings = [],
  reminders = [],
  onSelectPage,
  onCreateEvent,
  onUpdateEvent,
  onDeleteEvent,
  onToast,
}: EditorialCalendarAgendaProps) {
  const [anchorDate, setAnchorDate] = useState(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  });
  const [now, setNow] = useState(() => new Date());
  const [addingForIso, setAddingForIso] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftStart, setDraftStart] = useState("10:00");
  const [draftEnd, setDraftEnd] = useState("11:00");
  const [draftCategory, setDraftCategory] = useState("Meetings");

  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(t);
  }, []);

  const days = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(anchorDate);
      d.setDate(anchorDate.getDate() + i);
      return d;
    });
  }, [anchorDate]);

  const entriesByIso = useMemo(() => {
    const map = new Map<string, AgendaEntry[]>();
    const push = (d: Date, entry: AgendaEntry) => {
      if (isNaN(d.getTime())) return;
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const list = map.get(iso) || [];
      list.push(entry);
      map.set(iso, list);
    };

    for (const m of meetings) {
      if (m.status === "cancelled") continue;
      const s = new Date(m.startTime);
      const e = new Date(m.endTime);
      push(s, {
        id: `mtg-${m.id}`,
        title: m.title,
        subtitle: m.description || m.platform.replace("_", " "),
        category: "Meeting",
        startTime: s,
        endTime: e,
        color: "purple",
        done: m.status === "completed",
        attendees: m.attendees || [],
        meetingUrl: m.meetingUrl,
        isEditableEvent: false,
      });
    }

    for (const ev of events) {
      if (ev.id.startsWith("meeting-") && meetings.some((m) => `meeting-${m.id}` === ev.id)) continue;
      const s = new Date(ev.startTime);
      const e = new Date(ev.endTime);
      const isEditable = !ev.id.startsWith("page-") && !ev.id.startsWith("task-") && !ev.id.startsWith("rev-");
      push(s, {
        id: ev.id,
        title: ev.title,
        subtitle: ev.description || ev.category || "Scheduled",
        category: ev.category || "Event",
        startTime: s,
        endTime: e,
        color: ev.color || "blue",
        done: ev.status === "done",
        attendees: ev.attendees || [],
        pageId: ev.pageId,
        isEditableEvent: isEditable,
        rawEvent: ev,
      });
    }

    for (const r of reminders) {
      if (r.dismissed || !r.date) continue;
      const s = new Date(r.date);
      push(s, {
        id: r.id,
        title: r.text,
        subtitle: r.pageTitle ? `Page: ${r.pageTitle}` : "Reminder",
        category: "Reminder",
        startTime: s,
        endTime: new Date(s.getTime() + 1800_000),
        color: "amber",
        done: false,
        attendees: [],
        pageId: r.pageId,
        isEditableEvent: false,
      });
    }

    for (const [k, list] of map.entries()) {
      list.sort((a, b) => a.startTime.getTime() - b.startTime.getTime());
      map.set(k, list);
    }
    return map;
  }, [events, meetings, reminders]);

  const handleShare = () => {
    const lines: string[] = [
      `# ${anchorDate.toLocaleDateString("en-US", { month: "long", year: "numeric" })} Agenda`,
      "",
    ];
    for (const d of days) {
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const list = entriesByIso.get(iso) || [];
      lines.push(`## ${d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}`);
      if (list.length === 0) {
        lines.push("- No scheduled items");
      } else {
        for (const item of list) {
          const t1 = item.startTime.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
          const t2 = item.endTime.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
          lines.push(`- ${t1}-${t2} | ${item.title} (${item.category})`);
        }
      }
      lines.push("");
    }
    navigator.clipboard.writeText(lines.join("\n"));
    onToast?.("7-day agenda copied to clipboard");
  };

  const handleCreateForDay = (e: React.FormEvent, dayDate: Date) => {
    e.preventDefault();
    if (!draftTitle.trim()) return;
    const [sh, sm] = draftStart.split(":").map((n) => parseInt(n, 10) || 0);
    const [eh, em] = draftEnd.split(":").map((n) => parseInt(n, 10) || 0);
    const start = new Date(dayDate);
    start.setHours(sh, sm, 0, 0);
    const end = new Date(dayDate);
    end.setHours(eh, em, 0, 0);
    if (end <= start) end.setTime(start.getTime() + 3600_000);

    onCreateEvent({
      title: draftTitle.trim(),
      description: "",
      startTime: start,
      endTime: end,
      color: draftCategory === "Meetings" ? "purple" : draftCategory === "Focus" ? "green" : "blue",
      category: draftCategory,
      status: "confirmed",
      reminder: true,
      reminderMinutes: 15,
    });
    setDraftTitle("");
    setAddingForIso(null);
  };

  const monthLabel = anchorDate.toLocaleDateString("en-US", { month: "long" });
  const yearLabel = anchorDate.getFullYear();

  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[#f7f6f2] dark:bg-[#14151a] p-5 sm:p-7 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--border)]">
        <div className="flex items-baseline gap-2">
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text)]">{monthLabel}</h2>
          <span className="text-xl sm:text-2xl font-normal text-[var(--muted)] tabular-nums">{yearLabel}</span>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1">
            <button
              type="button"
              onClick={() => {
                const d = new Date(anchorDate);
                d.setDate(d.getDate() - 7);
                setAnchorDate(d);
              }}
              className="p-1.5 rounded-lg text-[var(--secondary)] hover:text-[var(--text)] cursor-pointer"
              title="Previous 7 days"
            >
              <ChevronLeft size={14} />
            </button>
            <button
              type="button"
              onClick={() => {
                const d = new Date();
                d.setHours(0, 0, 0, 0);
                setAnchorDate(d);
              }}
              className="px-2.5 py-1 rounded-lg text-xs font-medium text-[var(--text)] hover:bg-[var(--hover)] cursor-pointer"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => {
                const d = new Date(anchorDate);
                d.setDate(d.getDate() + 7);
                setAnchorDate(d);
              }}
              className="p-1.5 rounded-lg text-[var(--secondary)] hover:text-[var(--text)] cursor-pointer"
              title="Next 7 days"
            >
              <ChevronRight size={14} />
            </button>
          </div>

          <button
            type="button"
            onClick={handleShare}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--text)] text-[var(--bg)] px-4 py-2 text-xs font-semibold hover:opacity-90 transition cursor-pointer"
          >
            <Share2 size={12} />
            <span>Share</span>
          </button>
        </div>
      </div>

      {/* Day Rows */}
      <div className="divide-y divide-[var(--border)]">
        {days.map((d) => {
          const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
          const list = entriesByIso.get(iso) || [];
          const isToday = d.toDateString() === now.toDateString();
          const dayNum = String(d.getDate()).padStart(2, "0");
          const weekday = d.toLocaleDateString("en-US", { weekday: "short" });

          const nextUpcoming = isToday
            ? list.find((item) => item.startTime.getTime() > now.getTime() && !item.done)
            : undefined;
          const minsUntilNext = nextUpcoming
            ? Math.max(1, Math.round((nextUpcoming.startTime.getTime() - now.getTime()) / 60_000))
            : null;

          return (
            <div key={iso} className="py-5 first:pt-1 last:pb-1 grid grid-cols-1 md:grid-cols-[120px_1fr] gap-4 items-start">
              {/* Big Day Number + Weekday */}
              <div className="flex items-start gap-1.5 select-none">
                <span className={`text-4xl sm:text-5xl font-black tracking-tight tabular-nums leading-none ${
                  isToday ? "text-[var(--text)]" : "text-neutral-800 dark:text-neutral-200"
                }`}>
                  {dayNum}
                </span>
                <span className={`text-xs font-semibold mt-1 ${
                  isToday ? "text-rose-500" : "text-rose-500/80"
                }`}>
                  {weekday}
                </span>
              </div>

              {/* Right Column: Time-Blocked Cards + Add */}
              <div className="space-y-2.5 relative">
                {list.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface)]/50 px-4 py-3.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
                      <CalendarDays size={14} />
                      <span>No meetings or events scheduled yet</span>
                    </div>
                  </div>
                ) : (
                  list.map((item, idx) => {
                    const t1 = item.startTime.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
                    const t2 = item.endTime.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
                    const barColor = accentColorHex(item.color);
                    const isHappeningNow =
                      isToday && now >= item.startTime && now <= item.endTime && !item.done;

                    return (
                      <React.Fragment key={item.id}>
                        <motion.div
                          whileHover={{ y: -1 }}
                          className={`group rounded-xl border bg-[var(--surface)] px-4 py-3 flex items-start justify-between gap-4 transition ${
                            isHappeningNow
                              ? "border-rose-500/60 shadow-xs"
                              : "border-[var(--border)] hover:border-[var(--muted)]/50"
                          }`}
                        >
                          <div className="flex items-start gap-4 min-w-0 flex-1">
                            {/* Time Range */}
                            <div className="w-24 shrink-0 text-xs tabular-nums">
                              <span className="font-bold text-[var(--text)]">{t1}</span>
                              <span className="text-[var(--muted)]">-{t2}</span>
                            </div>

                            {/* Colored Vertical Accent Bar */}
                            <div
                              className="w-0.5 self-stretch rounded-full shrink-0"
                              style={{ backgroundColor: barColor }}
                            />

                            {/* Content */}
                            <div
                              className="min-w-0 flex-1 cursor-pointer"
                              onClick={() => {
                                if (item.pageId) onSelectPage?.(item.pageId);
                              }}
                            >
                              <div className="text-[11px] font-medium" style={{ color: barColor }}>
                                {item.category}
                              </div>
                              <div className={`text-sm font-semibold mt-0.5 ${item.done ? "line-through text-[var(--muted)]" : "text-[var(--text)]"}`}>
                                {item.title}
                              </div>
                              {item.subtitle && (
                                <div className="text-[11px] text-[var(--muted)] mt-1 truncate">
                                  {item.subtitle}
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Right Actions & Attendees */}
                          <div className="flex items-center gap-2 shrink-0">
                            {item.attendees.length > 0 && (
                              <div className="flex -space-x-1.5">
                                {item.attendees.slice(0, 3).map((att, aIdx) => (
                                  <span
                                    key={aIdx}
                                    className="size-6 rounded-full bg-[var(--panel)] border border-[var(--border)] text-[10px] font-bold text-[var(--text)] flex items-center justify-center"
                                    title={att}
                                  >
                                    {att.slice(0, 1).toUpperCase()}
                                  </span>
                                ))}
                              </div>
                            )}

                            {item.meetingUrl && (
                              <a
                                href={item.meetingUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--panel)] px-2 py-1 text-[11px] font-medium text-[var(--text)] hover:bg-[var(--hover)]"
                              >
                                <Video size={11} />
                                <ExternalLink size={10} />
                              </a>
                            )}

                            {item.isEditableEvent && item.rawEvent && (
                              <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition">
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateEvent(item.id, {
                                      status: item.done ? "confirmed" : "done",
                                    })
                                  }
                                  className="p-1 rounded-lg text-[var(--muted)] hover:text-emerald-600 cursor-pointer"
                                  title={item.done ? "Mark active" : "Mark done"}
                                >
                                  <Check size={13} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteEvent(item.id)}
                                  className="p-1 rounded-lg text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer"
                                  title="Delete"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            )}
                          </div>
                        </motion.div>

                        {/* Red Current-Time Divider + Next Meeting Countdown */}
                        {isHappeningNow && (
                          <div className="flex items-center gap-2 py-0.5">
                            <span className="size-2 rounded-full bg-rose-500 shrink-0" />
                            <div className="h-[1.5px] flex-1 bg-rose-500/80" />
                            {minsUntilNext !== null && idx < list.length - 1 && (
                              <span className="text-[10.5px] font-medium text-[var(--muted)] tabular-nums">
                                Next item in {minsUntilNext >= 60 ? `${Math.round(minsUntilNext / 60)}h` : `${minsUntilNext}m`}
                              </span>
                            )}
                          </div>
                        )}
                      </React.Fragment>
                    );
                  })
                )}

                {/* Inline Add Form or + Trigger */}
                {addingForIso === iso ? (
                  <form
                    onSubmit={(e) => handleCreateForDay(e, d)}
                    className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 flex flex-wrap items-center gap-2"
                  >
                    <input
                      type="text"
                      value={draftTitle}
                      onChange={(e) => setDraftTitle(e.target.value)}
                      placeholder="Meeting, task, or focus block title..."
                      autoFocus
                      className="flex-1 min-w-[180px] rounded-lg border border-[var(--border)] bg-[var(--panel)] px-3 py-1.5 text-xs text-[var(--text)] outline-none"
                    />
                    <input
                      type="time"
                      value={draftStart}
                      onChange={(e) => setDraftStart(e.target.value)}
                      className="rounded-lg border border-[var(--border)] bg-[var(--panel)] px-2 py-1.5 text-xs text-[var(--text)] outline-none"
                    />
                    <input
                      type="time"
                      value={draftEnd}
                      onChange={(e) => setDraftEnd(e.target.value)}
                      className="rounded-lg border border-[var(--border)] bg-[var(--panel)] px-2 py-1.5 text-xs text-[var(--text)] outline-none"
                    />
                    <select
                      value={draftCategory}
                      onChange={(e) => setDraftCategory(e.target.value)}
                      className="rounded-lg border border-[var(--border)] bg-[var(--panel)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none"
                    >
                      <option value="Meetings">Meetings</option>
                      <option value="Tasks">Tasks</option>
                      <option value="Focus">Focus</option>
                    </select>
                    <button
                      type="submit"
                      disabled={!draftTitle.trim()}
                      className="rounded-lg bg-[var(--text)] text-[var(--bg)] px-3 py-1.5 text-xs font-semibold disabled:opacity-40 cursor-pointer"
                    >
                      Add
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddingForIso(null)}
                      className="p-1.5 text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                    >
                      <X size={13} />
                    </button>
                  </form>
                ) : (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setAddingForIso(iso)}
                      className="size-7 rounded-full border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--hover)] text-[var(--muted)] hover:text-[var(--text)] flex items-center justify-center transition cursor-pointer"
                      title={`Add item on ${d.toLocaleDateString()}`}
                    >
                      <Plus size={13} />
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
