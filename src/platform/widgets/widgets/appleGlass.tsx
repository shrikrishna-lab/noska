import React, { useEffect, useState } from "react";
import { Sun, Moon, Clock, CheckCircle2, Circle, Calendar } from "lucide-react";
import type { WidgetRuntimeContext } from "../types";

export function AppleAnalogClockWidget({ config }: { ctx: WidgetRuntimeContext; config: Record<string, unknown> }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const hours = now.getHours();
  const minutes = now.getMinutes();
  const isPm = hours >= 12;
  const h12 = String(hours % 12 || 12).padStart(2, "0");
  const mm = String(minutes).padStart(2, "0");
  const hourAngle = ((hours % 12) + minutes / 60) * 30;
  const minAngle = minutes * 6;
  const showSeconds = config.showSeconds !== false;
  const secAngle = now.getSeconds() * 6;

  return (
    <div className="relative flex flex-col items-center justify-between p-2 h-full min-h-[152px] select-none">
      <div className="w-full flex items-center justify-between">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.07] dark:border-white/[0.12] bg-white/80 dark:bg-white/[0.08] px-2.5 py-0.5 text-[11px] font-mono font-semibold text-neutral-900 dark:text-white shadow-2xs">
          <span>{h12}</span>
          <span className="opacity-60">{mm}</span>
          <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
        </div>
        <span className="grid h-6 w-6 place-items-center rounded-full border border-black/[0.07] dark:border-white/[0.12] bg-white/80 dark:bg-white/[0.08] text-[10px] font-semibold text-neutral-600 dark:text-neutral-300">
          {isPm ? "P" : "A"}
        </span>
      </div>

      <svg viewBox="0 0 120 120" className="w-28 h-28">
        {Array.from({ length: 24 }).map((_, i) => {
          const a = (i / 24) * Math.PI * 2 - Math.PI / 2;
          const major = i % 2 === 0;
          const r1 = major ? 44 : 47;
          const r2 = 53;
          return (
            <line
              key={i}
              x1={60 + Math.cos(a) * r1}
              y1={60 + Math.sin(a) * r1}
              x2={60 + Math.cos(a) * r2}
              y2={60 + Math.sin(a) * r2}
              stroke={major ? "#65a30d" : "currentColor"}
              strokeOpacity={major ? 0.9 : 0.25}
              strokeWidth={major ? 2 : 1}
              strokeLinecap="round"
            />
          );
        })}
        <line
          x1="60"
          y1="60"
          x2={60 + Math.sin((hourAngle * Math.PI) / 180) * 26}
          y2={60 - Math.cos((hourAngle * Math.PI) / 180) * 26}
          stroke="currentColor"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <line
          x1="60"
          y1="60"
          x2={60 + Math.sin((minAngle * Math.PI) / 180) * 38}
          y2={60 - Math.cos((minAngle * Math.PI) / 180) * 38}
          stroke="#65a30d"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        {showSeconds && (
          <line
            x1="60"
            y1="60"
            x2={60 + Math.sin((secAngle * Math.PI) / 180) * 42}
            y2={60 - Math.cos((secAngle * Math.PI) / 180) * 42}
            stroke="#f59e0b"
            strokeWidth="1"
            strokeLinecap="round"
          />
        )}
        <circle cx="60" cy="60" r="3.2" fill="currentColor" />
      </svg>
    </div>
  );
}

export function TimeZoneScrubberWidget() {
  const [offset, setOffset] = useState(1);
  const [selectedHour, setSelectedHour] = useState(() => new Date().getHours());
  const localTime = `${String(selectedHour).padStart(2, "0")}:00`;
  const targetHour = (selectedHour + offset + 24) % 24;
  const targetTime = `${String(targetHour).padStart(2, "0")}:00`;

  return (
    <div className="flex flex-col justify-between gap-3 p-1 select-none">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="grid h-7 w-7 place-items-center rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-white/70 dark:bg-white/[0.06]">
            <Clock size={13} />
          </span>
          <div>
            <div className="text-xs font-semibold text-neutral-900 dark:text-white">Time Zone</div>
            <div className="text-[10px] text-neutral-500">Local {localTime}</div>
          </div>
        </div>
        <select
          value={offset}
          onChange={(e) => setOffset(Number(e.target.value))}
          className="rounded-full border border-black/[0.08] dark:border-white/[0.12] bg-white/80 dark:bg-white/[0.08] px-2.5 py-1 text-[11px] font-medium outline-none cursor-pointer"
        >
          {[-8, -5, 0, 1, 2, 5.5, 8, 9].map((o) => (
            <option key={o} value={o}>
              GMT {o >= 0 ? `+${o}` : o}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="rounded-full bg-indigo-600 text-white px-2.5 py-0.5 text-[11px] font-mono font-semibold">
            {targetTime}
          </span>
          <span className="text-[10px] text-neutral-400">Scrub hour</span>
        </div>
        <input
          type="range"
          min={0}
          max={23}
          value={selectedHour}
          onChange={(e) => setSelectedHour(Number(e.target.value))}
          className="w-full accent-indigo-600 cursor-pointer"
        />
        <div className="flex justify-between text-[9.5px] font-mono text-neutral-400 tabular-nums">
          <span>00</span><span>06</span><span>12</span><span>18</span><span>23</span>
        </div>
      </div>
    </div>
  );
}

export function AppearanceGlassWidget() {
  const [dark, setDark] = useState(() =>
    typeof document !== "undefined" ? document.documentElement.classList.contains("dark") : false
  );

  const toggleMode = (nextDark: boolean) => {
    setDark(nextDark);
    if (typeof document !== "undefined") {
      document.documentElement.classList.toggle("dark", nextDark);
      try {
        localStorage.setItem("theme", nextDark ? "dark" : "light");
      } catch { /* ignore */ }
    }
  };

  return (
    <div className="relative flex flex-col justify-between gap-3 overflow-hidden rounded-xl p-2 select-none">
      <div
        aria-hidden
        className={`pointer-events-none absolute inset-x-0 top-0 h-16 rounded-t-xl transition-all duration-300 ${
          dark
            ? "bg-gradient-to-b from-indigo-950/80 via-slate-900/40 to-transparent"
            : "bg-gradient-to-b from-sky-200/70 via-amber-200/50 to-transparent"
        }`}
      />
      <div className="relative z-10 flex items-center gap-2">
        <span className="grid h-7 w-7 place-items-center rounded-xl bg-white/80 dark:bg-white/10 border border-black/[0.06] dark:border-white/10">
          {dark ? <Moon size={13} /> : <Sun size={13} className="text-amber-500" />}
        </span>
        <div>
          <div className="text-xs font-semibold text-neutral-900 dark:text-white">Appearance</div>
          <div className="text-[10px] text-neutral-500">{dark ? "Night mode" : "Day mode"}</div>
        </div>
      </div>

      <div className="relative z-10 grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => toggleMode(false)}
          className={`rounded-xl py-1.5 text-[11px] font-medium border transition cursor-pointer ${
            !dark
              ? "bg-white text-neutral-900 border-black/15 shadow-xs"
              : "bg-white/5 text-neutral-400 border-transparent hover:text-white"
          }`}
        >
          Day
        </button>
        <button
          type="button"
          onClick={() => toggleMode(true)}
          className={`rounded-xl py-1.5 text-[11px] font-medium border transition cursor-pointer ${
            dark
              ? "bg-neutral-900 text-white border-white/20 shadow-xs"
              : "bg-black/5 text-neutral-600 border-transparent hover:text-neutral-900"
          }`}
        >
          Night
        </button>
      </div>
    </div>
  );
}

export function PlannerSplitGlassWidget({ ctx }: { ctx: WidgetRuntimeContext }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(id);
  }, []);

  const tasks: Array<{ id: string; text: string; checked: boolean; pageId: string }> = [];
  for (const p of ctx.pages ?? []) {
    if (p.trashed) continue;
    for (const b of p.blocks ?? []) {
      if (b.type === "todo" && b.text) {
        tasks.push({ id: b.id, text: b.text, checked: Boolean(b.checked), pageId: p.id });
      }
      if (tasks.length >= 4) break;
    }
    if (tasks.length >= 4) break;
  }

  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  const month = now.toLocaleDateString(undefined, { month: "short" }).toUpperCase();
  const day = now.getDate();
  const weekday = now.toLocaleDateString(undefined, { weekday: "long" });

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-1">
      <div className="rounded-xl bg-black/[0.03] dark:bg-white/[0.04] border border-black/[0.05] dark:border-white/[0.06] p-3 flex flex-col justify-between gap-2">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
            {month} {day}
          </div>
          <div className="text-xs text-neutral-400">{weekday}</div>
        </div>
        <div className="space-y-1.5">
          <div className="text-[10.5px] font-semibold text-neutral-500 flex items-center gap-1">
            <Calendar size={11} /> Tasks & Reminders
          </div>
          {tasks.length === 0 ? (
            <div className="text-[11px] text-neutral-400">No open tasks</div>
          ) : (
            tasks.map((t) => (
              <button
                key={t.id}
                onClick={() => ctx.actions.onSelect(t.pageId)}
                className="w-full flex items-center gap-1.5 text-left text-[11px] text-neutral-800 dark:text-neutral-200 hover:underline truncate cursor-pointer"
              >
                {t.checked ? (
                  <CheckCircle2 size={11} className="text-emerald-500 shrink-0" />
                ) : (
                  <Circle size={11} className="text-neutral-400 shrink-0" />
                )}
                <span className="truncate">{t.text}</span>
              </button>
            ))
          )}
        </div>
      </div>

      <div className="rounded-xl bg-neutral-900 text-white p-3 flex flex-col justify-between">
        <div className="flex items-center justify-between text-[10px] text-neutral-400">
          <span>NOW</span>
          <span className="h-2 w-2 rounded-full bg-amber-400" />
        </div>
        <div className="font-mono text-3xl font-bold tracking-widest tabular-nums text-center py-2">
          {hh}:{mm}
        </div>
        <div className="text-[10px] text-neutral-400 text-center">
          {ctx.pages?.filter((p) => !p.trashed).length ?? 0} active pages
        </div>
      </div>
    </div>
  );
}
