import React, { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  Play,
  Pause,
  RotateCcw,
  Plus,
  Sparkles,
  Wifi,
  WifiOff,
  ChevronLeft,
  ChevronRight,
  Send,
} from "lucide-react";
import type { WidgetProps } from "../types";

interface TodayTodoItem {
  id: string;
  pageId: string;
  pageTitle: string;
  text: string;
  checked: boolean;
  dueDate?: string;
  isOverdue: boolean;
}

interface LocalCalendarItem {
  id: string;
  title: string;
  startTime: string;
  endTime?: string;
  date?: string;
}

function todayIsoDate(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function loadTodayCalendarEvents(todayStr: string): LocalCalendarItem[] {
  try {
    const raw = localStorage.getItem("noska_calendar_events");
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((ev): ev is LocalCalendarItem => Boolean(ev && typeof ev.title === "string"))
      .filter((ev) => !ev.date || ev.date.slice(0, 10) === todayStr)
      .slice(0, 5);
  } catch {
    return [];
  }
}

export function TodayWidget({ ctx, config, size }: WidgetProps) {
  const prefersReducedMotion = useReducedMotion();
  const showCompleted = config.showCompleted === true;
  const showOverdue = config.showOverdue !== false;
  const maxItems = typeof config.maxItems === "number" ? config.maxItems : size === "small" ? 4 : 7;

  const todayStr = todayIsoDate();
  const now = new Date();
  const monthLabel = now.toLocaleDateString(undefined, { month: "short" }).toUpperCase();
  const dayNum = now.getDate();
  const weekdayLabel = now.toLocaleDateString(undefined, { weekday: "long" });

  const calendarEvents = useMemo(() => loadTodayCalendarEvents(todayStr), [todayStr]);

  const todos = useMemo(() => {
    const list: TodayTodoItem[] = [];
    for (const p of ctx.pages ?? []) {
      if (p.trashed) continue;
      for (const b of p.blocks ?? []) {
        if (b.type !== "todo" || !b.text?.trim()) continue;
        const checked = Boolean(b.checked);
        if (checked && !showCompleted) continue;
        const rawDue = typeof b.dueDate === "string" ? b.dueDate.slice(0, 10) : undefined;
        const isOverdue = Boolean(rawDue && rawDue < todayStr && !checked);
        if (isOverdue && !showOverdue) continue;
        // Include items due today, overdue, or undated open tasks
        if (!rawDue || rawDue <= todayStr || checked) {
          list.push({
            id: b.id,
            pageId: p.id,
            pageTitle: p.title || "Untitled",
            text: b.text,
            checked,
            dueDate: rawDue,
            isOverdue,
          });
        }
      }
    }
    list.sort((a, b) => Number(a.checked) - Number(b.checked) || Number(b.isOverdue) - Number(a.isOverdue));
    return list.slice(0, maxItems);
  }, [ctx.pages, showCompleted, showOverdue, maxItems, todayStr]);

  const openCount = todos.filter((t) => !t.checked).length;

  return (
    <div className="flex h-full flex-col justify-between gap-2.5 select-none">
      {/* Apple-style Date + Summary Header */}
      <div className="flex items-center justify-between rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-white/70 dark:bg-white/[0.04] px-3 py-2">
        <div>
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
            <span>{monthLabel}</span>
            <span>{dayNum}</span>
          </div>
          <div className="text-xs font-semibold text-neutral-900 dark:text-white">{weekdayLabel}</div>
        </div>
        <div className="flex items-center gap-1.5 text-[10.5px] font-medium text-neutral-500 dark:text-neutral-400">
          <span className="rounded-lg border border-black/[0.06] dark:border-white/[0.08] bg-black/[0.02] dark:bg-white/[0.04] px-2 py-0.5">
            {calendarEvents.length} events
          </span>
          <span className="rounded-lg border border-black/[0.06] dark:border-white/[0.08] bg-black/[0.02] dark:bg-white/[0.04] px-2 py-0.5">
            {openCount} due
          </span>
        </div>
      </div>

      {/* Events + Tasks list */}
      <div className="flex-1 space-y-1.5 overflow-y-auto pr-0.5 scrollbar-thin">
        {calendarEvents.map((ev) => (
          <div
            key={ev.id}
            className="flex items-center justify-between rounded-xl border border-sky-500/20 bg-sky-500/[0.06] px-2.5 py-1.5 text-[11px]"
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <Calendar size={11} className="text-sky-600 dark:text-sky-400 shrink-0" />
              <span className="truncate font-medium text-neutral-900 dark:text-neutral-100">{ev.title}</span>
            </div>
            <span className="font-mono text-[10px] text-neutral-500 dark:text-neutral-400 shrink-0 ml-2">
              {ev.startTime}
            </span>
          </div>
        ))}

        {todos.length === 0 && calendarEvents.length === 0 ? (
          <div className="flex h-24 flex-col items-center justify-center rounded-xl border border-dashed border-black/[0.08] dark:border-white/[0.1] text-center p-3">
            <p className="text-xs font-medium text-neutral-700 dark:text-neutral-200">Clear schedule today</p>
            <p className="mt-0.5 text-[10.5px] text-neutral-500 dark:text-neutral-400">
              Add a task or event in any page to see it here.
            </p>
          </div>
        ) : (
          todos.map((item) => (
            <motion.div
              key={item.id}
              layout={!prefersReducedMotion}
              className="group flex items-center justify-between gap-2 rounded-xl border border-black/[0.05] dark:border-white/[0.07] bg-black/[0.02] dark:bg-white/[0.03] px-2.5 py-1.5 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors"
            >
              <button
                type="button"
                onClick={() => ctx.actions.onBlockPatch?.(item.pageId, item.id, { checked: !item.checked })}
                aria-label={item.checked ? `Mark ${item.text} incomplete` : `Complete ${item.text}`}
                className="shrink-0 text-neutral-400 hover:text-emerald-500 transition cursor-pointer"
              >
                {item.checked ? (
                  <CheckCircle2 size={13} className="text-emerald-500" />
                ) : (
                  <Circle size={13} />
                )}
              </button>
              <button
                type="button"
                onClick={() => ctx.actions.onSelect(item.pageId)}
                className={`flex-1 truncate text-left text-[11.5px] cursor-pointer ${
                  item.checked
                    ? "line-through text-neutral-400 dark:text-neutral-500"
                    : "text-neutral-800 dark:text-neutral-100"
                }`}
              >
                {item.text}
              </button>
              {item.isOverdue && (
                <span className="rounded px-1.5 py-0.5 text-[9.5px] font-semibold bg-rose-500/10 text-rose-600 dark:text-rose-400 shrink-0">
                  Overdue
                </span>
              )}
            </motion.div>
          ))
        )}
      </div>

      {/* Footer quick action */}
      <div className="flex items-center justify-between pt-1 border-t border-black/[0.05] dark:border-white/[0.07] text-[10px] text-neutral-500 dark:text-neutral-400">
        <span>Noska Native Agenda</span>
        <button
          type="button"
          onClick={() => ctx.actions.onNew("blank")}
          className="inline-flex items-center gap-1 font-semibold text-neutral-800 dark:text-neutral-200 hover:underline cursor-pointer"
        >
          <Plus size={11} /> New note
        </button>
      </div>
    </div>
  );
}

type IslandModule = "agenda" | "focus" | "capture" | "status";

export function NoskaIslandWidget({ ctx, config }: WidgetProps) {
  const prefersReducedMotion = useReducedMotion();
  const enabledModules = useMemo(() => {
    const list: IslandModule[] = [];
    if (config.showAgenda !== false) list.push("agenda");
    if (config.showFocus !== false) list.push("focus");
    if (config.showCapture !== false) list.push("capture");
    if (config.showStatus !== false) list.push("status");
    return list.length > 0 ? list : (["agenda"] as IslandModule[]);
  }, [config.showAgenda, config.showFocus, config.showCapture, config.showStatus]);

  const [moduleIdx, setModuleIdx] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [focusRunning, setFocusRunning] = useState(false);
  const [focusSec, setFocusSec] = useState(25 * 60);
  const [captureText, setCaptureText] = useState("");
  const [online, setOnline] = useState(() => (typeof navigator === "undefined" ? true : navigator.onLine));

  const activeModule = enabledModules[moduleIdx % enabledModules.length];

  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, []);

  useEffect(() => {
    if (!focusRunning) return;
    const id = setInterval(() => {
      setFocusSec((prev) => {
        if (prev <= 1) {
          setFocusRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [focusRunning]);

  const openTasks = useMemo(() => {
    const items: Array<{ id: string; pageId: string; text: string }> = [];
    for (const p of ctx.pages ?? []) {
      if (p.trashed) continue;
      for (const b of p.blocks ?? []) {
        if (b.type === "todo" && !b.checked && b.text?.trim()) {
          items.push({ id: b.id, pageId: p.id, text: b.text });
        }
      }
    }
    return items;
  }, [ctx.pages]);

  const stepModule = (dir: 1 | -1) => {
    setModuleIdx((prev) => (prev + dir + enabledModules.length) % enabledModules.length);
  };

  const mm = String(Math.floor(focusSec / 60)).padStart(2, "0");
  const ss = String(focusSec % 60).padStart(2, "0");

  const handleCaptureSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = captureText.trim();
    if (!val) return;
    try {
      const existing = localStorage.getItem("noska_quick_sticky_note") || "";
      const next = existing ? `${existing}\n${val}` : val;
      localStorage.setItem("noska_quick_sticky_note", next);
    } catch {
      /* ignore */
    }
    setCaptureText("");
    ctx.actions.onToast?.("Saved to Quick Note");
  };

  const theme = String(config.theme || "obsidian");
  const pillSurface =
    theme === "frosted"
      ? "bg-white/85 dark:bg-neutral-900/85 text-neutral-900 dark:text-white border-black/10 dark:border-white/15"
      : theme === "amber"
        ? "bg-stone-900 text-amber-50 border-amber-500/30"
        : "bg-neutral-950 text-white border-white/15";

  return (
    <div className="flex h-full flex-col items-center justify-center p-1 select-none">
      <motion.div
        layout={!prefersReducedMotion}
        transition={prefersReducedMotion ? { duration: 0 } : { type: "spring", stiffness: 380, damping: 30 }}
        onWheel={(e) => {
          if (Math.abs(e.deltaY) > 6) stepModule(e.deltaY > 0 ? 1 : -1);
        }}
        className={`w-full rounded-[24px] border backdrop-blur-xl shadow-xl overflow-hidden ${pillSurface}`}
      >
        {/* Dynamic Island Compact Pill Row */}
        <div className="flex items-center justify-between gap-2 px-3 py-2">
          <button
            type="button"
            onClick={() => stepModule(-1)}
            aria-label="Previous island view"
            className="grid h-6 w-6 place-items-center rounded-full hover:bg-white/10 transition cursor-pointer shrink-0"
          >
            <ChevronLeft size={12} />
          </button>

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="flex flex-1 items-center justify-center gap-2 min-w-0 cursor-pointer"
          >
            {activeModule === "agenda" && (
              <>
                <Calendar size={12} className="text-sky-400 shrink-0" />
                <span className="truncate text-xs font-semibold">
                  {openTasks.length > 0 ? openTasks[0].text : "All caught up"}
                </span>
                <span className="rounded-full bg-white/15 px-1.5 py-0.5 font-mono text-[10px]">
                  {openTasks.length}
                </span>
              </>
            )}
            {activeModule === "focus" && (
              <>
                <Clock size={12} className={focusRunning ? "text-emerald-400 shrink-0" : "text-amber-400 shrink-0"} />
                <span className="font-mono text-xs font-semibold">{mm}:{ss}</span>
                <span className="text-[10.5px] opacity-70">{focusRunning ? "Focusing" : "Paused"}</span>
              </>
            )}
            {activeModule === "capture" && (
              <>
                <Sparkles size={12} className="text-amber-400 shrink-0" />
                <span className="truncate text-xs font-semibold">Quick Capture</span>
              </>
            )}
            {activeModule === "status" && (
              <>
                {online ? <Wifi size={12} className="text-emerald-400 shrink-0" /> : <WifiOff size={12} className="text-amber-400 shrink-0" />}
                <span className="text-xs font-semibold">{online ? "Synced" : "Offline"}</span>
                <span className="text-[10.5px] opacity-70">{ctx.pages.length} pages</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => stepModule(1)}
            aria-label="Next island view"
            className="grid h-6 w-6 place-items-center rounded-full hover:bg-white/10 transition cursor-pointer shrink-0"
          >
            <ChevronRight size={12} />
          </button>
        </div>

        {/* Expanded Interactive Drawer */}
        <AnimatePresence initial={false}>
          {expanded && (
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.18 }}
              className="border-t border-white/10 px-3 py-2.5 text-xs"
            >
              {activeModule === "agenda" && (
                <div className="space-y-1">
                  {openTasks.slice(0, 3).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => ctx.actions.onSelect(t.pageId)}
                      className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left hover:bg-white/10 truncate cursor-pointer"
                    >
                      <Circle size={10} className="shrink-0 opacity-70" />
                      <span className="truncate">{t.text}</span>
                    </button>
                  ))}
                  {openTasks.length === 0 && (
                    <p className="text-center text-[11px] opacity-70">No open tasks across your workspace.</p>
                  )}
                </div>
              )}

              {activeModule === "focus" && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] opacity-80">25m Focus Sprint</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setFocusRunning((r) => !r)}
                      className="inline-flex items-center gap-1 rounded-full bg-white text-neutral-950 px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                    >
                      {focusRunning ? <Pause size={11} /> : <Play size={11} />}
                      <span>{focusRunning ? "Pause" : "Start"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFocusRunning(false);
                        setFocusSec(25 * 60);
                      }}
                      aria-label="Reset focus timer"
                      className="grid h-6 w-6 place-items-center rounded-full bg-white/10 hover:bg-white/20 cursor-pointer"
                    >
                      <RotateCcw size={11} />
                    </button>
                  </div>
                </div>
              )}

              {activeModule === "capture" && (
                <form onSubmit={handleCaptureSubmit} className="flex items-center gap-1.5">
                  <input
                    value={captureText}
                    onChange={(e) => setCaptureText(e.target.value)}
                    placeholder="Capture a quick thought…"
                    className="flex-1 rounded-full bg-white/10 px-3 py-1 text-[11px] text-white placeholder:text-white/50 focus:outline-none"
                  />
                  <button
                    type="submit"
                    aria-label="Save capture"
                    className="grid h-6 w-6 place-items-center rounded-full bg-white text-neutral-950 cursor-pointer"
                  >
                    <Send size={10} />
                  </button>
                </form>
              )}

              {activeModule === "status" && (
                <div className="flex items-center justify-between text-[11px] opacity-85">
                  <span>{online ? "Connected to Noska Cloud" : "Offline — cached snapshot"}</span>
                  <button
                    type="button"
                    onClick={() => ctx.actions.onView?.("home")}
                    className="font-semibold underline cursor-pointer"
                  >
                    Open Noska
                  </button>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
