import React, { useMemo, useState } from "react";
import { Check, ExternalLink, Plus, Calendar } from "lucide-react";
import {
  classifyTaskDue,
  createOpId,
  type SpaceTaskItem,
  type SpacesMutationPayload,
  type TaskPriority,
} from "../features/spaces/spacesSync";

interface TasksWidgetProps {
  tasks: SpaceTaskItem[];
  onMutate: (mutation: SpacesMutationPayload) => Promise<void>;
  onOpenInNoska: (view: string, pageId?: string | null) => Promise<void>;
}

type TaskFilter = "today" | "overdue" | "all";

const PRIORITY_STYLES: Record<TaskPriority, string> = {
  high: "bg-rose-500/15 text-rose-700 dark:text-rose-300",
  medium: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  low: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
};

export default function TasksWidget({ tasks, onMutate, onOpenInNoska }: TasksWidgetProps) {
  const [filter, setFilter] = useState<TaskFilter>("today");
  const [draftText, setDraftText] = useState("");
  const [priority, setPriority] = useState<TaskPriority | "">("");
  const [dueToday, setDueToday] = useState(true);
  const [optimisticChecked, setOptimisticChecked] = useState<Record<string, boolean>>({});
  const [submitting, setSubmitting] = useState(false);

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const enriched = useMemo(() => {
    return tasks.map((t) => ({
      ...t,
      checked: optimisticChecked[t.id] ?? t.checked,
      dueBucket: classifyTaskDue(t.dueDate, todayIso),
    }));
  }, [tasks, optimisticChecked, todayIso]);

  const counts = useMemo(() => {
    const overdue = enriched.filter((t) => !t.checked && t.dueBucket === "overdue").length;
    const today = enriched.filter((t) => !t.checked && t.dueBucket === "today").length;
    const open = enriched.filter((t) => !t.checked).length;
    return { overdue, today, open };
  }, [enriched]);

  const visibleTasks = useMemo(() => {
    const list = enriched.filter((t) => {
      if (filter === "overdue") return !t.checked && t.dueBucket === "overdue";
      if (filter === "today") return t.dueBucket === "today" || t.dueBucket === "overdue" || !t.dueDate;
      return true;
    });
    return [...list].sort((a, b) => Number(a.checked) - Number(b.checked));
  }, [enriched, filter]);

  const handleToggle = async (task: SpaceTaskItem & { checked: boolean }) => {
    const next = !task.checked;
    setOptimisticChecked((prev) => ({ ...prev, [task.id]: next }));
    try {
      await onMutate({
        opId: createOpId(),
        type: "toggle-task",
        pageId: task.pageId,
        blockId: task.id,
        checked: next,
      });
    } catch {
      // Rollback optimistic change on failure
      setOptimisticChecked((prev) => {
        const copy = { ...prev };
        delete copy[task.id];
        return copy;
      });
    }
  };

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftText.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    try {
      await onMutate({
        opId: createOpId(),
        type: "add-task",
        text: trimmed,
        priority: priority || undefined,
        dueDate: dueToday ? todayIso : undefined,
      });
      setDraftText("");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex h-full flex-col gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <div role="tablist" aria-label="Task filter" className="inline-flex rounded-lg bg-[var(--surface-2)] p-0.5 text-[11px]">
          {(
            [
              { id: "today", label: `Today (${counts.today})` },
              { id: "overdue", label: `Overdue (${counts.overdue})` },
              { id: "all", label: `All (${counts.open})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={filter === tab.id}
              onClick={() => setFilter(tab.id)}
              className={`rounded-md px-2 py-1 font-medium transition cursor-pointer ${
                filter === tab.id
                  ? "bg-[var(--surface)] text-[var(--text)] shadow-xs"
                  : "text-[var(--text-secondary)] hover:text-[var(--text)]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={handleQuickAdd} className="flex flex-col gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg)]/50 p-2">
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            placeholder="Quick add task..."
            aria-label="Quick add task"
            className="min-w-0 flex-1 bg-transparent text-xs text-[var(--text)] placeholder:text-[var(--text-secondary)]/70 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!draftText.trim() || submitting}
            aria-label="Add task"
            className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-[var(--text)] text-[var(--surface)] disabled:opacity-40 cursor-pointer"
          >
            <Plus size={12} />
          </button>
        </div>
        <div className="flex items-center justify-between gap-2 text-[10px] text-[var(--text-secondary)]">
          <div className="flex items-center gap-1">
            {(["high", "medium", "low"] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPriority((prev) => (prev === p ? "" : p))}
                className={`rounded px-1.5 py-0.5 capitalize cursor-pointer ${
                  priority === p ? PRIORITY_STYLES[p] : "hover:bg-black/5 dark:hover:bg-white/10"
                }`}
              >
                {p}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setDueToday((v) => !v)}
            className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 cursor-pointer ${
              dueToday ? "bg-[var(--accent)]/40 text-[var(--text)]" : "hover:bg-black/5 dark:hover:bg-white/10"
            }`}
          >
            <Calendar size={10} />
            <span>{dueToday ? "Due today" : "No date"}</span>
          </button>
        </div>
      </form>

      <div className="flex-1 space-y-1.5 overflow-y-auto pr-0.5">
        {visibleTasks.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border)] p-4 text-center text-[11px] text-[var(--text-secondary)]">
            No tasks in this view.
          </div>
        ) : (
          visibleTasks.map((task) => (
            <div
              key={`${task.pageId}:${task.id}`}
              className="group flex items-start gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2 transition hover:border-[var(--text)]/20"
            >
              <button
                type="button"
                role="checkbox"
                aria-checked={task.checked}
                aria-label={`Mark "${task.text || "task"}" ${task.checked ? "incomplete" : "complete"}`}
                onClick={() => void handleToggle(task)}
                className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded border transition cursor-pointer ${
                  task.checked
                    ? "border-emerald-600 bg-emerald-600 text-white"
                    : "border-[var(--text-secondary)]/50 hover:border-[var(--text)]"
                }`}
              >
                {task.checked && <Check size={10} strokeWidth={3} />}
              </button>
              <div className="min-w-0 flex-1">
                <p className={`text-xs leading-snug break-words ${task.checked ? "line-through opacity-55" : "text-[var(--text)]"}`}>
                  {task.text || "Untitled task"}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-[var(--text-secondary)]">
                  <span className="truncate max-w-[120px]">{task.pageTitle}</span>
                  {task.dueDate && (
                    <span className={task.dueBucket === "overdue" && !task.checked ? "text-rose-600 dark:text-rose-400 font-medium" : ""}>
                      {task.dueDate.slice(0, 10)}
                    </span>
                  )}
                  {task.priority && (
                    <span className={`rounded px-1 py-0.2 capitalize ${PRIORITY_STYLES[task.priority]}`}>
                      {task.priority}
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void onOpenInNoska("page", task.pageId)}
                title="Open page in Noska"
                aria-label="Open page in Noska"
                className="opacity-0 group-hover:opacity-100 focus:opacity-100 grid h-5 w-5 shrink-0 place-items-center rounded text-[var(--text-secondary)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer transition"
              >
                <ExternalLink size={11} />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
