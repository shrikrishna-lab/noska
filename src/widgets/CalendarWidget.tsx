import React, { useMemo, useState } from "react";
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, ExternalLink, Plus } from "lucide-react";
import {
  createOpId,
  type SpaceCalendarEvent,
  type SpacesMutationPayload,
} from "../features/spaces/spacesSync";

interface CalendarWidgetProps {
  events: SpaceCalendarEvent[];
  onMutate: (mutation: SpacesMutationPayload) => Promise<void>;
  onOpenInNoska: (view: string, pageId?: string | null) => Promise<void>;
}

export default function CalendarWidget({ events, onMutate, onOpenInNoska }: CalendarWidgetProps) {
  const [viewMode, setViewMode] = useState<"agenda" | "month">("agenda");
  const [selectedDay, setSelectedDay] = useState(() => new Date().toISOString().slice(0, 10));
  const [cursorMonth, setCursorMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState("");
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("10:00");

  const eventsByDay = useMemo(() => {
    const map = new Map<string, SpaceCalendarEvent[]>();
    for (const evt of events) {
      const day = evt.startTime.slice(0, 10);
      const list = map.get(day) ?? [];
      list.push(evt);
      map.set(day, list);
    }
    return map;
  }, [events]);

  const agendaEvents = useMemo(() => {
    return events.filter((e) => e.startTime.slice(0, 10) >= selectedDay).slice(0, 20);
  }, [events, selectedDay]);

  const selectedDayEvents = useMemo(
    () => eventsByDay.get(selectedDay) ?? [],
    [eventsByDay, selectedDay]
  );

  const monthCells = useMemo(() => {
    const year = cursorMonth.getFullYear();
    const month = cursorMonth.getMonth();
    const firstWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ iso: string | null; dayNum: number | null }> = [];
    for (let i = 0; i < firstWeekday; i++) cells.push({ iso: null, dayNum: null });
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      cells.push({ iso, dayNum: d });
    }
    return cells;
  }, [cursorMonth]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    const startIso = new Date(`${selectedDay}T${startTime}:00`).toISOString();
    const endIso = new Date(`${selectedDay}T${endTime}:00`).toISOString();
    await onMutate({
      opId: createOpId(),
      type: "create-calendar-event",
      title: trimmed,
      startTime: startIso,
      endTime: endIso,
      category: "Personal",
    });
    setTitle("");
    setShowCreate(false);
  };

  return (
    <div className="flex h-full flex-col gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <div role="tablist" aria-label="Calendar view" className="inline-flex rounded-lg bg-[var(--surface-2)] p-0.5 text-[11px]">
          {(["agenda", "month"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={viewMode === m}
              onClick={() => setViewMode(m)}
              className={`rounded-md px-2.5 py-1 font-medium capitalize transition cursor-pointer ${
                viewMode === m
                  ? "bg-[var(--surface)] text-[var(--text)] shadow-xs"
                  : "text-[var(--text-secondary)] hover:text-[var(--text)]"
              }`}
            >
              {m}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="inline-flex items-center gap-1 rounded-lg bg-[var(--text)] px-2 py-1 text-[11px] font-medium text-[var(--surface)] cursor-pointer"
        >
          <Plus size={11} />
          <span>Event</span>
        </button>
      </div>

      {showCreate && (
        <form onSubmit={handleCreate} className="space-y-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg)]/50 p-2">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={`New event on ${selectedDay}...`}
            aria-label="Event title"
            className="w-full bg-transparent text-xs text-[var(--text)] placeholder:text-[var(--text-secondary)]/70 focus:outline-none"
          />
          <div className="flex items-center justify-between gap-2 text-[10px]">
            <div className="flex items-center gap-1">
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                aria-label="Start time"
                className="rounded border border-[var(--border)] bg-[var(--surface)] px-1 py-0.5 text-[var(--text)]"
              />
              <span>–</span>
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                aria-label="End time"
                className="rounded border border-[var(--border)] bg-[var(--surface)] px-1 py-0.5 text-[var(--text)]"
              />
            </div>
            <button
              type="submit"
              disabled={!title.trim()}
              className="rounded-md bg-[var(--text)] px-2 py-0.5 font-medium text-[var(--surface)] disabled:opacity-40 cursor-pointer"
            >
              Add
            </button>
          </div>
        </form>
      )}

      {viewMode === "month" && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)]/40 p-2">
          <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-[var(--text)]">
            <button
              type="button"
              aria-label="Previous month"
              onClick={() => setCursorMonth((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1))}
              className="rounded p-0.5 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <ChevronLeft size={13} />
            </button>
            <span>
              {cursorMonth.toLocaleDateString(undefined, { month: "short", year: "numeric" })}
            </span>
            <button
              type="button"
              aria-label="Next month"
              onClick={() => setCursorMonth((d) => new Date(d.getFullYear(), d.getMonth() + 1, 1))}
              className="rounded p-0.5 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <ChevronRight size={13} />
            </button>
          </div>
          <div className="grid grid-cols-7 gap-0.5 text-center text-[10px] text-[var(--text-secondary)]">
            {["S", "M", "T", "W", "T", "F", "S"].map((w, idx) => (
              <span key={idx} className="py-0.5 font-medium">{w}</span>
            ))}
            {monthCells.map((cell, idx) => {
              if (!cell.iso) return <span key={idx} />;
              const hasEvents = eventsByDay.has(cell.iso);
              const isSelected = cell.iso === selectedDay;
              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => setSelectedDay(cell.iso!)}
                  className={`relative rounded py-1 text-[11px] cursor-pointer ${
                    isSelected
                      ? "bg-[var(--text)] text-[var(--surface)] font-semibold"
                      : "hover:bg-black/5 dark:hover:bg-white/10 text-[var(--text)]"
                  }`}
                >
                  {cell.dayNum}
                  {hasEvents && (
                    <span
                      className={`absolute bottom-0.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full ${
                        isSelected ? "bg-[var(--surface)]" : "bg-[var(--accent)]"
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex-1 space-y-1.5 overflow-y-auto pr-0.5">
        {(viewMode === "month" ? selectedDayEvents : agendaEvents).length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-[var(--border)] p-4 text-center text-[11px] text-[var(--text-secondary)]">
            <CalendarIcon size={16} />
            <span>No upcoming events</span>
          </div>
        ) : (
          (viewMode === "month" ? selectedDayEvents : agendaEvents).map((evt) => (
            <div
              key={evt.id}
              className="group flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-[var(--text)]">{evt.title}</p>
                <p className="mt-0.5 text-[10px] text-[var(--text-secondary)]">
                  {evt.startTime.slice(0, 10)} · {new Date(evt.startTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  {evt.category ? ` · ${evt.category}` : ""}
                </p>
              </div>
              {evt.pageId && (
                <button
                  type="button"
                  onClick={() => void onOpenInNoska("page", evt.pageId)}
                  aria-label="Open task page in Noska"
                  className="opacity-0 group-hover:opacity-100 grid h-5 w-5 place-items-center rounded text-[var(--text-secondary)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <ExternalLink size={11} />
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
