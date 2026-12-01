/**
 * Noska Native Widgets — Best-fit widgets powered strictly by live workspace data.
 * - QuickCaptureWidget: instant scratch/task capture with persisted history
 * - DatabaseSummaryWidget: live inline database row & completion breakdown
 * - WritingStatsWidget: live word count, page count & top written documents
 * - CountdownWidget: live countdown to next due task or configured milestone date
 */
import React, { useEffect, useMemo, useState } from "react";
import { Database, FileText, Hourglass, Plus, Send, CheckCircle2, Trash2 } from "lucide-react";
import { WidgetEmpty } from "../components/WidgetFrame";
import { collectProjects, collectTasks } from "../shared";
import type { WidgetConfigField, WidgetProps } from "../types";

// ── 1. Quick Capture ──────────────────────────────────────────────────────────

interface CapturedItem {
  id: string;
  text: string;
  kind: "note" | "task";
  createdAt: string;
}

const CAPTURE_KEY = "noska_quick_capture_v1";

function readCaptures(): CapturedItem[] {
  try {
    const raw = localStorage.getItem(CAPTURE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeCaptures(items: CapturedItem[]): void {
  try {
    localStorage.setItem(CAPTURE_KEY, JSON.stringify(items.slice(0, 20)));
  } catch {
    /* ignore storage quota */
  }
}

export function QuickCaptureWidget({ ctx }: WidgetProps) {
  const [draft, setDraft] = useState("");
  const [kind, setKind] = useState<"note" | "task">("note");
  const [items, setItems] = useState<CapturedItem[]>(() => readCaptures());

  const handleCapture = (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    const entry: CapturedItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text,
      kind,
      createdAt: new Date().toISOString(),
    };
    const next = [entry, ...items].slice(0, 20);
    setItems(next);
    writeCaptures(next);
    setDraft("");
    ctx.actions.onToast?.(kind === "task" ? "Captured to quick queue — click + to open in workspace" : "Captured note");
  };

  const removeItem = (id: string) => {
    const next = items.filter((item) => item.id !== id);
    setItems(next);
    writeCaptures(next);
  };

  return (
    <div className="flex h-full flex-col justify-between gap-2 p-1 select-none">
      <form onSubmit={handleCapture} className="space-y-1.5">
        <div className="flex items-center gap-1.5 rounded-xl border border-black/[0.08] dark:border-white/[0.08] bg-black/[0.02] dark:bg-white/[0.03] px-2.5 py-1.5">
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={kind === "task" ? "Capture a task..." : "Capture a quick thought..."}
            className="min-w-0 flex-1 bg-transparent text-xs text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 outline-none"
          />
          <button
            type="submit"
            disabled={!draft.trim()}
            title="Save capture"
            className="rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 p-1 disabled:opacity-30 cursor-pointer transition-opacity"
          >
            <Send size={11} />
          </button>
        </div>

        <div className="flex items-center justify-between text-[10px]">
          <div className="flex items-center gap-1">
            {(["note", "task"] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setKind(k)}
                className={`rounded-md px-2 py-0.5 font-semibold capitalize transition-colors cursor-pointer ${
                  kind === k
                    ? "bg-neutral-900 text-white dark:bg-white dark:text-neutral-900"
                    : "text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200"
                }`}
              >
                {k}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => ctx.actions.onNew(kind === "task" ? "todo" : "page")}
            className="inline-flex items-center gap-1 font-medium text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
          >
            <Plus size={10} />
            New {kind}
          </button>
        </div>
      </form>

      <div className="flex-1 overflow-y-auto space-y-1 scrollbar-thin">
        {items.length === 0 ? (
          <p className="py-4 text-center text-[11px] text-neutral-400">
            Zero-friction inbox. Capture ideas or tasks here.
          </p>
        ) : (
          items.slice(0, 4).map((item) => (
            <div
              key={item.id}
              className="group flex items-center justify-between gap-2 rounded-lg border border-black/[0.04] dark:border-white/[0.05] px-2 py-1 text-[11px]"
            >
              <span className="truncate text-neutral-700 dark:text-neutral-200">
                <span className="mr-1.5 text-[9px] uppercase tracking-wider text-neutral-400">
                  {item.kind}
                </span>
                {item.text}
              </span>
              <button
                type="button"
                onClick={() => removeItem(item.id)}
                title="Dismiss"
                className="opacity-0 group-hover:opacity-100 text-neutral-400 hover:text-rose-500 transition-opacity cursor-pointer"
              >
                <Trash2 size={11} />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

// ── 2. Database Summary ───────────────────────────────────────────────────────

export function DatabaseSummaryWidget({ ctx, size }: WidgetProps) {
  const databases = useMemo(() => {
    const projects = collectProjects(ctx.pages);
    if (projects.length > 0) return projects;
    const raw: Array<{ pageId: string; pageTitle: string; pageIcon?: string; total: number; done: number; percent: number }> = [];
    for (const page of ctx.pages) {
      if (page.trashed) continue;
      for (const block of page.blocks ?? []) {
        if (block.type === "database") {
          const rows = Array.isArray((block as { databaseData?: { rows?: unknown[] } }).databaseData?.rows)
            ? (block as { databaseData?: { rows?: unknown[] } }).databaseData!.rows!.length
            : 0;
          raw.push({
            pageId: page.id,
            pageTitle: page.title || "Untitled Database",
            pageIcon: page.icon,
            total: rows,
            done: 0,
            percent: 0,
          });
        }
      }
    }
    return raw;
  }, [ctx.pages]);

  if (databases.length === 0) {
    return (
      <WidgetEmpty
        icon={<Database size={18} className="text-neutral-400" />}
        title="No databases yet"
        hint="Create a database inside any page to see row counts and status here."
      />
    );
  }

  const totalRows = databases.reduce((sum, db) => sum + db.total, 0);
  const limit = size === "small" ? 2 : 4;

  return (
    <div className="flex h-full flex-col justify-between gap-2 p-1 select-none">
      <div className="flex items-baseline justify-between">
        <span className="text-xs font-semibold text-neutral-500">
          {databases.length} database{databases.length === 1 ? "" : "s"}
        </span>
        <span className="font-mono text-sm font-bold text-neutral-900 dark:text-white">
          {totalRows} rows
        </span>
      </div>

      <div className="flex-1 space-y-1.5 overflow-y-auto scrollbar-thin">
        {databases.slice(0, limit).map((db) => (
          <button
            key={db.pageId}
            type="button"
            onClick={() => ctx.actions.onSelect(db.pageId)}
            className="flex w-full items-center justify-between gap-2 rounded-xl border border-black/[0.05] dark:border-white/[0.06] bg-black/[0.02] dark:bg-white/[0.03] px-2.5 py-1.5 text-left hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="text-xs shrink-0">{db.pageIcon || "🗂️"}</span>
              <span className="truncate text-xs font-medium text-neutral-800 dark:text-neutral-200">
                {db.pageTitle}
              </span>
            </span>
            <span className="shrink-0 font-mono text-[11px] font-semibold text-neutral-500">
              {db.done > 0 ? `${db.done}/${db.total}` : `${db.total} rows`}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

// ── 3. Writing / Word Count ───────────────────────────────────────────────────

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function WritingStatsWidget({ ctx, size }: WidgetProps) {
  const stats = useMemo(() => {
    const active = ctx.pages.filter((p) => !p.trashed);
    const docs = active.map((page) => {
      const words = (page.blocks ?? []).reduce((sum, block) => {
        const b = block as { content?: unknown; text?: unknown };
        const raw = typeof b.content === "string" ? b.content : typeof b.text === "string" ? b.text : "";
        return sum + countWords(raw);
      }, 0);
      return {
        id: page.id,
        title: page.title || "Untitled",
        icon: page.icon,
        words,
      };
    });
    const totalWords = docs.reduce((sum, d) => sum + d.words, 0);
    const topDocs = [...docs].sort((a, b) => b.words - a.words).slice(0, size === "small" ? 2 : 3);
    return { pageCount: active.length, totalWords, topDocs };
  }, [ctx.pages, size]);

  if (stats.pageCount === 0) {
    return (
      <WidgetEmpty
        icon={<FileText size={18} className="text-neutral-400" />}
        title="No pages written yet"
        hint="Start writing in any page to track total words and reading time."
      />
    );
  }

  const readingMins = Math.max(1, Math.round(stats.totalWords / 200));

  return (
    <div className="flex h-full flex-col justify-between gap-2 p-1 select-none">
      <div className="flex items-baseline justify-between">
        <div>
          <p className="font-mono text-2xl font-bold tracking-tight text-neutral-900 dark:text-white">
            {stats.totalWords.toLocaleString()}
          </p>
          <p className="text-[11px] text-neutral-500">
            words across {stats.pageCount} page{stats.pageCount === 1 ? "" : "s"} · ~{readingMins}m read
          </p>
        </div>
      </div>

      <div className="space-y-1">
        {stats.topDocs.map((doc) => (
          <button
            key={doc.id}
            type="button"
            onClick={() => ctx.actions.onSelect(doc.id)}
            className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1 text-left hover:bg-black/[0.04] dark:hover:bg-white/[0.05] transition-colors cursor-pointer"
          >
            <span className="truncate text-[11.5px] font-medium text-neutral-700 dark:text-neutral-200">
              {doc.icon ? `${doc.icon} ` : ""}{doc.title}
            </span>
            <span className="shrink-0 font-mono text-[10.5px] text-neutral-500">
              {doc.words.toLocaleString()}w
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

// ── 4. Countdown ──────────────────────────────────────────────────────────────

export const COUNTDOWN_CONFIG_SCHEMA: WidgetConfigField[] = [
  { key: "label", label: "Target label", type: "text", defaultValue: "" },
  { key: "targetDate", label: "Target date (YYYY-MM-DD)", type: "text", defaultValue: "" },
];

export function CountdownWidget({ config, ctx }: WidgetProps) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);

  const target = useMemo(() => {
    const manualDate = typeof config.targetDate === "string" ? config.targetDate.trim() : "";
    const manualLabel = typeof config.label === "string" ? config.label.trim() : "";
    if (manualDate) {
      const ts = Date.parse(manualDate);
      if (Number.isFinite(ts)) {
        return {
          label: manualLabel || "Milestone",
          ts,
          source: "Custom target",
          pageId: null as string | null,
        };
      }
    }

    const upcoming = collectTasks(ctx.pages)
      .filter((t) => !t.checked && t.due && Number.isFinite(Date.parse(t.due)))
      .map((t) => ({ label: t.text, ts: Date.parse(t.due!), pageId: t.pageId }))
      .filter((t) => t.ts >= now - 86_400_000)
      .sort((a, b) => a.ts - b.ts)[0];

    if (upcoming) {
      return { ...upcoming, source: "Next due task" };
    }
    return null;
  }, [config.label, config.targetDate, ctx.pages, now]);

  if (!target) {
    return (
      <WidgetEmpty
        icon={<Hourglass size={18} className="text-neutral-400" />}
        title="No upcoming deadline"
        hint="Add a due date to a task or set a target date in widget settings."
      />
    );
  }

  const diffMs = target.ts - now;
  const isPast = diffMs < 0;
  const absDays = Math.floor(Math.abs(diffMs) / 86_400_000);
  const absHours = Math.floor((Math.abs(diffMs) % 86_400_000) / 3_600_000);

  return (
    <div className="flex h-full flex-col justify-between p-1 select-none">
      <div className="flex items-center justify-between text-[10.5px] font-medium text-neutral-500">
        <span>{target.source}</span>
        {isPast ? (
          <span className="text-rose-500 font-semibold">Overdue</span>
        ) : (
          <CheckCircle2 size={12} className="text-emerald-500" />
        )}
      </div>

      <div className="my-auto">
        <p className="font-mono text-2xl font-bold tracking-tight text-neutral-900 dark:text-white">
          {absDays > 0 ? `${absDays}d ${absHours}h` : `${absHours}h`}
        </p>
        <p className="mt-0.5 truncate text-xs font-medium text-neutral-700 dark:text-neutral-200">
          {isPast ? `${target.label} (ago)` : `until ${target.label}`}
        </p>
      </div>

      {target.pageId ? (
        <button
          type="button"
          onClick={() => ctx.actions.onSelect(target.pageId!)}
          className="self-start text-[11px] font-medium text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
        >
          Open source page →
        </button>
      ) : (
        <span className="text-[10.5px] text-neutral-400">
          {new Date(target.ts).toLocaleDateString()}
        </span>
      )}
    </div>
  );
}
