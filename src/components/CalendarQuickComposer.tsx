import React, { useMemo, useState } from "react";
import {
  Bell,
  ChevronDown,
  ChevronUp,
  Clock,
  FileText,
  Flag,
  Plus,
  Repeat,
  Users,
  X,
} from "lucide-react";
import type { Page } from "../lib/supabaseService";
import type { Event } from "./ui/event-manager";
import { buildRecurrenceRule, type RepeatFrequency } from "../lib/calendar/recurrence";

export type ComposerMode = "event" | "reminder";

export interface CalendarQuickComposerProps {
  date: Date;
  mode: ComposerMode;
  pages?: Page[];
  defaultStartTime?: string;
  defaultDurationMinutes?: number;
  defaultCategory?: string;
  onCreateEvent?: (event: Omit<Event, "id">) => void;
  onAddReminder?: (input: {
    text: string;
    date: string;
    priority: "high" | "medium" | "low";
    emailNotify?: boolean;
  }) => void;
  onClose: () => void;
}

const DURATION_PRESETS = [15, 30, 60, 120] as const;

const REMINDER_OPTIONS: Array<{ label: string; value: number | null }> = [
  { label: "None", value: null },
  { label: "5m before", value: 5 },
  { label: "15m before", value: 15 },
  { label: "30m before", value: 30 },
  { label: "1h before", value: 60 },
];

const COLOR_OPTIONS: Array<{ id: string; label: string; swatch: string }> = [
  { id: "blue", label: "Blue", swatch: "#3b82f6" },
  { id: "purple", label: "Purple", swatch: "#8b5cf6" },
  { id: "green", label: "Green", swatch: "#10b981" },
  { id: "amber", label: "Amber", swatch: "#f59e0b" },
  { id: "rose", label: "Rose", swatch: "#f43f5e" },
  { id: "cyan", label: "Cyan", swatch: "#06b6d4" },
];

const PRIORITY_OPTIONS: Array<{ id: "urgent" | "high" | "medium" | "low"; label: string }> = [
  { id: "urgent", label: "Urgent" },
  { id: "high", label: "High" },
  { id: "medium", label: "Medium" },
  { id: "low", label: "Low" },
];

function addMinutesToTimeStr(timeStr: string, minutes: number): string {
  const [hh, mm] = timeStr.split(":").map((n) => parseInt(n, 10) || 0);
  const total = (hh * 60 + mm + minutes) % (24 * 60);
  const nh = Math.floor((total < 0 ? total + 24 * 60 : total) / 60);
  const nm = (total < 0 ? total + 24 * 60 : total) % 60;
  return `${String(nh).padStart(2, "0")}:${String(nm).padStart(2, "0")}`;
}

function diffMinutes(startStr: string, endStr: string): number {
  const [sh, sm] = startStr.split(":").map((n) => parseInt(n, 10) || 0);
  const [eh, em] = endStr.split(":").map((n) => parseInt(n, 10) || 0);
  const diff = (eh * 60 + em) - (sh * 60 + sm);
  return diff > 0 ? diff : 60;
}

export const CalendarQuickComposer: React.FC<CalendarQuickComposerProps> = ({
  date,
  mode,
  pages = [],
  defaultStartTime = "10:00",
  defaultDurationMinutes = 60,
  defaultCategory = "Tasks",
  onCreateEvent,
  onAddReminder,
  onClose,
}) => {
  const [title, setTitle] = useState("");
  const [startTime, setStartTime] = useState(defaultStartTime);
  const [durationMinutes, setDurationMinutes] = useState<number>(defaultDurationMinutes);
  const [endTime, setEndTime] = useState(() => addMinutesToTimeStr(defaultStartTime, defaultDurationMinutes));
  const [category, setCategory] = useState(defaultCategory);
  const [reminderMinutes, setReminderMinutes] = useState<number | null>(15);

  // Reminder-only state
  const [emailNotify, setEmailNotify] = useState(true);
  const [reminderPriority, setReminderPriority] = useState<"high" | "medium" | "low">("medium");

  // More options (Phase 1 & 2)
  const [showMore, setShowMore] = useState(false);
  const [attendeeInput, setAttendeeInput] = useState("");
  const [attendees, setAttendees] = useState<string[]>([]);
  const [description, setDescription] = useState("");
  const [repeatFreq, setRepeatFreq] = useState<RepeatFrequency>("none");
  const [repeatIntervalDays, setRepeatIntervalDays] = useState<number>(2);
  const [repeatEndDate, setRepeatEndDate] = useState<string>("");
  const [color, setColor] = useState<string>(() =>
    defaultCategory === "Meetings" ? "purple" : defaultCategory === "Focus" ? "green" : "blue",
  );
  const [priority, setPriority] = useState<"urgent" | "high" | "medium" | "low">("medium");
  const [pageQuery, setPageQuery] = useState("");
  const [selectedPageId, setSelectedPageId] = useState<string>("");

  const matchingPages = useMemo(() => {
    const q = pageQuery.trim().toLowerCase();
    const list = pages.filter((p) => !(p as { deletedAt?: unknown }).deletedAt);
    if (!q) return list.slice(0, 8);
    return list.filter((p) => (p.title || "Untitled").toLowerCase().includes(q)).slice(0, 8);
  }, [pages, pageQuery]);

  const selectedPage = useMemo(
    () => pages.find((p) => p.id === selectedPageId) ?? null,
    [pages, selectedPageId],
  );

  const handleStartChange = (nextStart: string) => {
    setStartTime(nextStart);
    setEndTime(addMinutesToTimeStr(nextStart, durationMinutes));
  };

  const handleDurationChip = (mins: number) => {
    setDurationMinutes(mins);
    setEndTime(addMinutesToTimeStr(startTime, mins));
  };

  const handleEndChange = (nextEnd: string) => {
    setEndTime(nextEnd);
    setDurationMinutes(diffMinutes(startTime, nextEnd));
  };

  const commitAttendee = () => {
    const raw = attendeeInput
      .split(/[,\s]+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    if (raw.length === 0) return;
    setAttendees((prev) => Array.from(new Set([...prev, ...raw])));
    setAttendeeInput("");
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const [sh, sm] = (startTime || "10:00").split(":").map((n) => parseInt(n, 10) || 0);
    const start = new Date(date.getFullYear(), date.getMonth(), date.getDate(), sh, sm, 0, 0);

    if (mode === "reminder") {
      onAddReminder?.({
        text: title.trim(),
        date: start.toISOString(),
        priority: reminderPriority,
        emailNotify,
      });
      setTitle("");
      onClose();
      return;
    }

    const [eh, em] = (endTime || addMinutesToTimeStr(startTime, durationMinutes))
      .split(":")
      .map((n) => parseInt(n, 10) || 0);
    const end = new Date(date.getFullYear(), date.getMonth(), date.getDate(), eh, em, 0, 0);
    if (end.getTime() <= start.getTime()) {
      end.setTime(start.getTime() + Math.max(15, durationMinutes) * 60_000);
    }

    const pendingGuests = attendeeInput
      .split(/[,\s]+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    const finalAttendees = Array.from(new Set([...attendees, ...pendingGuests]));
    const recurrenceRule = buildRecurrenceRule(repeatFreq, {
      intervalDays: repeatIntervalDays,
      endDate: repeatEndDate || null,
    });

    onCreateEvent?.({
      title: title.trim(),
      description: description.trim(),
      startTime: start,
      endTime: end,
      color,
      category,
      status: "confirmed",
      priority,
      reminder: reminderMinutes !== null,
      reminderMinutes: reminderMinutes ?? 15,
      ...(finalAttendees.length > 0 ? { attendees: finalAttendees } : {}),
      ...(selectedPageId ? { pageId: selectedPageId } : {}),
      ...(recurrenceRule
        ? {
            recurring: true,
            recurrenceRule,
            ...(repeatEndDate ? { recurrenceEnd: repeatEndDate } : {}),
          }
        : { recurring: false }),
    });

    setTitle("");
    onClose();
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-3 space-y-2.5"
    >
      <div className="flex items-center justify-between text-[11px] font-medium text-[var(--text)]">
        <span>{mode === "reminder" ? "New Reminder" : "New Event / Task"}</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close quick add"
          className="text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
        >
          <X size={13} />
        </button>
      </div>

      {/* Primary Quick Row */}
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={mode === "reminder" ? "Reminder text..." : "Event, meeting, or task title..."}
          autoFocus
          className="flex-1 min-w-[180px] rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs text-[var(--text)] outline-none focus:border-[var(--text)]/40"
        />

        <input
          type="time"
          aria-label="Start time"
          value={startTime}
          onChange={(e) => handleStartChange(e.target.value)}
          className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-xs text-[var(--text)] outline-none tabular-nums"
        />

        {mode === "event" ? (
          <>
            <input
              type="time"
              aria-label="End time"
              value={endTime}
              onChange={(e) => handleEndChange(e.target.value)}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-xs text-[var(--text)] outline-none tabular-nums"
            />

            <select
              aria-label="Category"
              value={category}
              onChange={(e) => {
                const val = e.target.value;
                setCategory(val);
                if (val === "Meetings") setColor("purple");
                else if (val === "Focus") setColor("green");
                else if (val === "Tasks") setColor("blue");
              }}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none"
            >
              <option value="Tasks">Task</option>
              <option value="Meetings">Meeting</option>
              <option value="Focus">Focus Block</option>
              <option value="Personal">Personal</option>
            </select>
          </>
        ) : (
          <>
            <select
              aria-label="Reminder priority"
              value={reminderPriority}
              onChange={(e) => setReminderPriority(e.target.value as "high" | "medium" | "low")}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none"
            >
              <option value="high">High priority</option>
              <option value="medium">Medium priority</option>
              <option value="low">Low priority</option>
            </select>

            <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={emailNotify}
                onChange={(e) => setEmailNotify(e.target.checked)}
              />
              <span>Email alert</span>
            </label>
          </>
        )}

        <button
          type="submit"
          disabled={!title.trim()}
          className="rounded-lg bg-[var(--text)] text-[var(--surface)] px-3.5 py-1.5 text-xs font-medium disabled:opacity-40 cursor-pointer"
        >
          Save
        </button>
      </div>

      {/* Quick Duration + Remind-Before Bar (Events) */}
      {mode === "event" && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[11px] text-[var(--muted)]">
              <Clock size={11} />
            </span>
            {DURATION_PRESETS.map((mins) => {
              const active = durationMinutes === mins;
              return (
                <button
                  key={mins}
                  type="button"
                  onClick={() => handleDurationChip(mins)}
                  className={`px-2 py-0.5 rounded-md text-[11px] tabular-nums border transition-colors cursor-pointer ${
                    active
                      ? "bg-[var(--text)] text-[var(--surface)] border-transparent font-medium"
                      : "bg-[var(--surface)] text-[var(--text-secondary)] border-[var(--border)] hover:text-[var(--text)]"
                  }`}
                >
                  {mins >= 60 ? `${mins / 60}h` : `${mins}m`}
                </button>
              );
            })}

            <span className="mx-1 h-3 w-px bg-[var(--border)]" />

            <label className="inline-flex items-center gap-1 text-[11px] text-[var(--text-secondary)]">
              <Bell size={11} className="text-[var(--muted)]" />
              <select
                aria-label="Remind before"
                value={reminderMinutes === null ? "none" : String(reminderMinutes)}
                onChange={(e) =>
                  setReminderMinutes(e.target.value === "none" ? null : parseInt(e.target.value, 10))
                }
                className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[11px] text-[var(--text)] outline-none"
              >
                {REMINDER_OPTIONS.map((opt) => (
                  <option key={opt.label} value={opt.value === null ? "none" : String(opt.value)}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <button
            type="button"
            onClick={() => setShowMore((v) => !v)}
            aria-expanded={showMore}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text)] cursor-pointer"
          >
            <span>More options</span>
            {showMore ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
          </button>
        </div>
      )}

      {/* Phase 1 & 2 Expanded Options (Events) */}
      {mode === "event" && showMore && (
        <div className="pt-2 border-t border-[var(--border)] space-y-2.5">
          {/* Attendees */}
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
              <Users size={11} className="text-[var(--muted)]" />
              <span>Attendees</span>
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                aria-label="Attendees"
                value={attendeeInput}
                onChange={(e) => setAttendeeInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === ",") {
                    e.preventDefault();
                    commitAttendee();
                  }
                }}
                placeholder="Add guest email (press Enter)..."
                className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs text-[var(--text)] outline-none"
              />
              <button
                type="button"
                onClick={commitAttendee}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[11px] text-[var(--text)] hover:bg-[var(--hover)] cursor-pointer"
              >
                <Plus size={11} />
                <span>Add</span>
              </button>
            </div>
            {attendees.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-0.5">
                {attendees.map((email) => (
                  <span
                    key={email}
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[11px] text-[var(--text)]"
                  >
                    <span>{email}</span>
                    <button
                      type="button"
                      onClick={() => setAttendees((prev) => prev.filter((a) => a !== email))}
                      className="text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                      aria-label={`Remove ${email}`}
                    >
                      <X size={10} />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Description */}
          <div className="space-y-1">
            <label className="block text-[11px] text-[var(--text-secondary)]">
              Description
            </label>
            <textarea
              rows={2}
              aria-label="Description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add notes, agenda, or context..."
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none resize-none"
            />
          </div>

          {/* Repeat + Priority + Colour Row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {/* Repeat */}
            <div className="space-y-1">
              <div className="flex items-center gap-1 text-[11px] text-[var(--text-secondary)]">
                <Repeat size={11} className="text-[var(--muted)]" />
                <span>Repeat</span>
              </div>
              <select
                aria-label="Repeat"
                value={repeatFreq}
                onChange={(e) => setRepeatFreq(e.target.value as RepeatFrequency)}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs text-[var(--text)] outline-none"
              >
                <option value="none">Does not repeat</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="custom">Every N days</option>
              </select>
              {repeatFreq === "custom" && (
                <input
                  type="number"
                  min={1}
                  max={365}
                  aria-label="Repeat interval days"
                  value={repeatIntervalDays}
                  onChange={(e) => setRepeatIntervalDays(Math.max(1, parseInt(e.target.value, 10) || 1))}
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs text-[var(--text)] outline-none tabular-nums"
                />
              )}
              {repeatFreq !== "none" && (
                <input
                  type="date"
                  aria-label="Repeat until"
                  value={repeatEndDate}
                  onChange={(e) => setRepeatEndDate(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[11px] text-[var(--text)] outline-none"
                  title="Optional end date"
                />
              )}
            </div>

            {/* Priority */}
            <div className="space-y-1">
              <div className="flex items-center gap-1 text-[11px] text-[var(--text-secondary)]">
                <Flag size={11} className="text-[var(--muted)]" />
                <span>Priority</span>
              </div>
              <select
                aria-label="Priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as "urgent" | "high" | "medium" | "low")}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs text-[var(--text)] outline-none"
              >
                {PRIORITY_OPTIONS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Colour */}
            <div className="space-y-1">
              <span className="block text-[11px] text-[var(--text-secondary)]">Colour</span>
              <div className="flex items-center gap-1.5 pt-1">
                {COLOR_OPTIONS.map((c) => {
                  const selected = color === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setColor(c.id)}
                      aria-label={`Color ${c.label}`}
                      title={c.label}
                      className={`size-5 rounded-full transition-transform cursor-pointer ${
                        selected ? "ring-2 ring-[var(--text)] ring-offset-1 ring-offset-[var(--panel)] scale-110" : "opacity-80 hover:opacity-100"
                      }`}
                      style={{ backgroundColor: c.swatch }}
                    />
                  );
                })}
              </div>
            </div>
          </div>

          {/* Link a Noska page */}
          {pages.length > 0 && (
            <div className="space-y-1">
              <div className="flex items-center gap-1 text-[11px] text-[var(--text-secondary)]">
                <FileText size={11} className="text-[var(--muted)]" />
                <span>Link a Noska page</span>
              </div>
              {selectedPage ? (
                <div className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs text-[var(--text)]">
                  <span className="truncate">{selectedPage.title || "Untitled"}</span>
                  <button
                    type="button"
                    onClick={() => setSelectedPageId("")}
                    aria-label="Unlink page"
                    className="text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                  >
                    <X size={12} />
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    aria-label="Search Noska pages"
                    value={pageQuery}
                    onChange={(e) => setPageQuery(e.target.value)}
                    placeholder="Search pages to attach..."
                    className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs text-[var(--text)] outline-none"
                  />
                  <select
                    aria-label="Link Noska page"
                    value={selectedPageId}
                    onChange={(e) => setSelectedPageId(e.target.value)}
                    className="max-w-[180px] rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs text-[var(--text)] outline-none"
                  >
                    <option value="">None</option>
                    {matchingPages.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title || "Untitled"}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </form>
  );
};
