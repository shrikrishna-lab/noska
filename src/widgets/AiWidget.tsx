import React, { useEffect, useState } from "react";
import { Check, Send, Sparkles, ListTodo, FileText } from "lucide-react";
import {
  createOpId,
  type SpaceAiProposedTask,
  type SpaceAiResponse,
  type SpaceNoteItem,
  type SpacesMutationPayload,
} from "../features/spaces/spacesSync";

interface AiWidgetProps {
  notes: SpaceNoteItem[];
  aiResult?: SpaceAiResponse;
  onMutate: (mutation: SpacesMutationPayload) => Promise<void>;
}

export default function AiWidget({ notes, aiResult, onMutate }: AiWidgetProps) {
  const [prompt, setPrompt] = useState("");
  const [selectedNoteId, setSelectedNoteId] = useState<string>("");
  const [selectedTaskIds, setSelectedTaskIds] = useState<Set<string>>(new Set());
  const [confirmingTasks, setConfirmingTasks] = useState(false);

  const proposed: SpaceAiProposedTask[] = aiResult?.proposedTasks ?? [];

  useEffect(() => {
    if (proposed.length > 0) {
      setSelectedTaskIds(new Set(proposed.map((t) => t.id)));
    } else {
      setSelectedTaskIds(new Set());
    }
  }, [aiResult?.opId, proposed.length]);

  const sendRequest = async (mode: "chat" | "summarize-note" | "extract-tasks", customPrompt?: string) => {
    const text = (customPrompt ?? prompt).trim();
    if (!text) return;
    await onMutate({
      opId: createOpId(),
      type: "ai-request",
      mode,
      prompt: text,
      noteId: selectedNoteId || undefined,
    });
    if (!customPrompt) setPrompt("");
  };

  const handleConfirmTasks = async () => {
    const chosen = proposed.filter((t) => selectedTaskIds.has(t.id));
    if (chosen.length === 0 || confirmingTasks) return;
    setConfirmingTasks(true);
    try {
      for (const task of chosen) {
        await onMutate({
          opId: createOpId(),
          type: "add-task",
          text: task.text,
          priority: task.priority,
        });
      }
      setSelectedTaskIds(new Set());
    } finally {
      setConfirmingTasks(false);
    }
  };

  const isPending = aiResult?.status === "pending";

  return (
    <div className="flex h-full flex-col gap-2.5">
      <div className="flex items-center gap-1.5">
        <select
          value={selectedNoteId}
          onChange={(e) => setSelectedNoteId(e.target.value)}
          aria-label="Context note"
          className="min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--bg)]/60 px-2 py-1 text-[11px] text-[var(--text)] focus:outline-none"
        >
          <option value="">No note context</option>
          {notes.map((n) => (
            <option key={n.id} value={n.id}>
              {n.title || "Untitled"}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={!selectedNoteId || isPending}
          onClick={() => void sendRequest("summarize-note", "Summarize this note.")}
          title="Summarize selected note"
          className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-2 py-1 text-[10px] font-medium text-[var(--text)] hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-40 cursor-pointer"
        >
          <FileText size={11} />
          <span>Summarize</span>
        </button>
        <button
          type="button"
          disabled={!selectedNoteId || isPending}
          onClick={() => void sendRequest("extract-tasks", "Extract actionable tasks from this note.")}
          title="Convert selected note to tasks"
          className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-2 py-1 text-[10px] font-medium text-[var(--text)] hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-40 cursor-pointer"
        >
          <ListTodo size={11} />
          <span>Tasks</span>
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--bg)]/40 p-2.5 text-xs">
        {!aiResult ? (
          <div className="flex h-full flex-col items-center justify-center gap-1.5 text-center text-[11px] text-[var(--text-secondary)]">
            <Sparkles size={16} />
            <p>Ask Noska AI or pick a note above to summarize or extract tasks.</p>
          </div>
        ) : aiResult.status === "pending" ? (
          <p className="text-[11px] text-[var(--text-secondary)] animate-pulse">Thinking via Noska AI proxy...</p>
        ) : aiResult.status === "error" ? (
          <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-2 text-[11px] text-rose-700 dark:text-rose-300">
            {aiResult.error || "AI request could not be completed."}
          </div>
        ) : (
          <div className="space-y-2">
            <p className="whitespace-pre-wrap leading-relaxed text-[var(--text)]">{aiResult.text}</p>

            {proposed.length > 0 && (
              <div className="mt-2 space-y-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                  Confirm Tasks to Create ({selectedTaskIds.size}/{proposed.length})
                </p>
                {proposed.map((item) => {
                  const checked = selectedTaskIds.has(item.id);
                  return (
                    <label key={item.id} className="flex items-start gap-2 text-[11px] text-[var(--text)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          setSelectedTaskIds((prev) => {
                            const next = new Set(prev);
                            if (next.has(item.id)) next.delete(item.id);
                            else next.add(item.id);
                            return next;
                          });
                        }}
                        className="mt-0.5"
                      />
                      <span className="leading-snug">{item.text}</span>
                    </label>
                  );
                })}
                <button
                  type="button"
                  disabled={selectedTaskIds.size === 0 || confirmingTasks}
                  onClick={() => void handleConfirmTasks()}
                  className="mt-1 inline-flex w-full items-center justify-center gap-1 rounded-lg bg-[var(--text)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--surface)] disabled:opacity-40 cursor-pointer"
                >
                  <Check size={11} />
                  <span>{confirmingTasks ? "Adding..." : `Add ${selectedTaskIds.size} Selected Tasks`}</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendRequest("chat");
        }}
        className="flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5"
      >
        <input
          type="text"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Ask Noska AI..."
          aria-label="Ask Noska AI"
          disabled={isPending}
          className="min-w-0 flex-1 bg-transparent text-xs text-[var(--text)] placeholder:text-[var(--text-secondary)]/70 focus:outline-none"
        />
        <button
          type="submit"
          disabled={!prompt.trim() || isPending}
          aria-label="Send prompt"
          className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-[var(--text)] text-[var(--surface)] disabled:opacity-40 cursor-pointer"
        >
          <Send size={11} />
        </button>
      </form>
    </div>
  );
}
