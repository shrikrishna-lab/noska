import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ExternalLink, Pin, PinOff, Plus } from "lucide-react";
import {
  createOpId,
  type SpaceNoteItem,
  type SpacesMutationPayload,
} from "../features/spaces/spacesSync";

interface NotesWidgetProps {
  notes: SpaceNoteItem[];
  conflict?: { opId: string; pageId: string; reason: string } | null;
  onMutate: (mutation: SpacesMutationPayload) => Promise<void>;
  onOpenInNoska: (view: string, pageId?: string | null) => Promise<void>;
}

export default function NotesWidget({ notes, conflict, onMutate, onOpenInNoska }: NotesWidgetProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const baseRef = useRef<{ updatedAt?: string; version?: number }>({});
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const selectedNote = useMemo(
    () => notes.find((n) => n.id === selectedId) ?? null,
    [notes, selectedId]
  );

  useEffect(() => {
    if (!selectedNote) return;
    if (!dirty) {
      setTitle(selectedNote.title);
      setBody(selectedNote.body);
      baseRef.current = { updatedAt: selectedNote.updatedAt, version: selectedNote.version };
    }
  }, [selectedNote, dirty]);

  const flushSave = async (force = false) => {
    if (!selectedNote || !dirty) return;
    setSaving(true);
    try {
      await onMutate({
        opId: createOpId(),
        type: "update-note",
        pageId: selectedNote.id,
        title: title.trim() || "Untitled",
        body,
        baseUpdatedAt: baseRef.current.updatedAt,
        baseVersion: baseRef.current.version,
        force,
      });
      setDirty(false);
    } finally {
      setSaving(false);
    }
  };

  // Debounced autosave (600ms)
  useEffect(() => {
    if (!dirty || !selectedNote) return;
    const timer = window.setTimeout(() => {
      void flushSave(false);
    }, 600);
    return () => window.clearTimeout(timer);
  }, [title, body, dirty, selectedNote?.id]);

  // Flush on window blur / beforeunload
  useEffect(() => {
    const handleFlush = () => {
      void flushSave(false);
    };
    window.addEventListener("blur", handleFlush);
    window.addEventListener("beforeunload", handleFlush);
    return () => {
      window.removeEventListener("blur", handleFlush);
      window.removeEventListener("beforeunload", handleFlush);
    };
  });

  const handleCreateNote = async () => {
    await onMutate({
      opId: createOpId(),
      type: "create-note",
      title: "Quick Note",
      body: "",
    });
  };

  const insertFormat = (prefix: string, suffix = "") => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart ?? body.length;
    const end = el.selectionEnd ?? body.length;
    const selected = body.slice(start, end);
    const next = `${body.slice(0, start)}${prefix}${selected}${suffix}${body.slice(end)}`;
    setBody(next);
    setDirty(true);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + prefix.length + selected.length;
      el.setSelectionRange(pos, pos);
    });
  };

  if (selectedNote) {
    const hasConflict = conflict?.pageId === selectedNote.id;
    return (
      <div className="flex h-full flex-col gap-2">
        <div className="flex items-center justify-between gap-1.5">
          <button
            type="button"
            onClick={() => {
              void flushSave(false);
              setSelectedId(null);
              setDirty(false);
            }}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <ArrowLeft size={12} />
            <span>Notes</span>
          </button>

          <div className="flex items-center gap-1">
            <span className="text-[10px] text-[var(--text-secondary)]">
              {saving ? "Saving..." : dirty ? "Unsaved" : "Saved"}
            </span>
            <button
              type="button"
              onClick={() =>
                void onMutate({
                  opId: createOpId(),
                  type: "toggle-note-pin",
                  pageId: selectedNote.id,
                  pinned: !selectedNote.pinned,
                })
              }
              title={selectedNote.pinned ? "Unpin note" : "Pin note"}
              aria-label={selectedNote.pinned ? "Unpin note" : "Pin note"}
              className="grid h-6 w-6 place-items-center rounded-md text-[var(--text-secondary)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              {selectedNote.pinned ? <Pin size={12} /> : <PinOff size={12} />}
            </button>
            <button
              type="button"
              onClick={() => void onOpenInNoska("page", selectedNote.id)}
              title="Open in Full Editor"
              aria-label="Open in Full Editor"
              className="grid h-6 w-6 place-items-center rounded-md text-[var(--text-secondary)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <ExternalLink size={12} />
            </button>
          </div>
        </div>

        {hasConflict && (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-800 dark:text-amber-200">
            <span>{conflict.reason}</span>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setTitle(selectedNote.title);
                  setBody(selectedNote.body);
                  baseRef.current = { updatedAt: selectedNote.updatedAt, version: selectedNote.version };
                  setDirty(false);
                }}
                className="rounded px-1.5 py-0.5 font-medium underline cursor-pointer"
              >
                Reload
              </button>
              <button
                type="button"
                onClick={() => void flushSave(true)}
                className="rounded bg-amber-600 px-1.5 py-0.5 font-medium text-white cursor-pointer"
              >
                Keep mine
              </button>
            </div>
          </div>
        )}

        <input
          type="text"
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            setDirty(true);
          }}
          onBlur={() => void flushSave(false)}
          placeholder="Note title..."
          aria-label="Note title"
          className="rounded-lg border border-[var(--border)] bg-[var(--bg)]/50 px-2.5 py-1.5 text-xs font-semibold text-[var(--text)] focus:outline-none"
        />

        <div className="flex items-center gap-1 text-[10px] text-[var(--text-secondary)]">
          <button
            type="button"
            onClick={() => insertFormat("**", "**")}
            className="rounded px-1.5 py-0.5 font-bold hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            B
          </button>
          <button
            type="button"
            onClick={() => insertFormat("*", "*")}
            className="rounded px-1.5 py-0.5 italic hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            I
          </button>
          <button
            type="button"
            onClick={() => insertFormat("- ")}
            className="rounded px-1.5 py-0.5 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            • List
          </button>
          <button
            type="button"
            onClick={() => insertFormat("[ ] ")}
            className="rounded px-1.5 py-0.5 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            ☐ Todo
          </button>
        </div>

        <textarea
          ref={textareaRef}
          value={body}
          onChange={(e) => {
            setBody(e.target.value);
            setDirty(true);
          }}
          onBlur={() => void flushSave(false)}
          placeholder="Start writing..."
          aria-label="Note content"
          className="min-h-0 flex-1 resize-none rounded-xl border border-[var(--border)] bg-[var(--bg)]/50 p-2.5 text-xs leading-relaxed text-[var(--text)] focus:outline-none"
        />
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-[var(--text-secondary)]">
          {notes.length} {notes.length === 1 ? "note" : "notes"}
        </span>
        <button
          type="button"
          onClick={() => void handleCreateNote()}
          className="inline-flex items-center gap-1 rounded-lg bg-[var(--text)] px-2.5 py-1 text-[11px] font-medium text-[var(--surface)] cursor-pointer"
        >
          <Plus size={11} />
          <span>New Note</span>
        </button>
      </div>

      <div className="flex-1 space-y-1.5 overflow-y-auto pr-0.5">
        {notes.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border)] p-4 text-center text-[11px] text-[var(--text-secondary)]">
            No notes yet. Create one above.
          </div>
        ) : (
          notes.map((note) => (
            <div
              key={note.id}
              onClick={() => {
                setSelectedId(note.id);
                setTitle(note.title);
                setBody(note.body);
                baseRef.current = { updatedAt: note.updatedAt, version: note.version };
                setDirty(false);
              }}
              className="group flex items-start justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2 transition hover:border-[var(--text)]/20 cursor-pointer"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-xs font-medium text-[var(--text)]">
                    {note.title || "Untitled"}
                  </span>
                  {note.pinned && <Pin size={10} className="shrink-0 text-[var(--text-secondary)]" />}
                </div>
                <p className="mt-0.5 line-clamp-2 text-[11px] text-[var(--text-secondary)]">
                  {note.body || "Empty note"}
                </p>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  void onOpenInNoska("page", note.id);
                }}
                title="Open in Full Editor"
                aria-label="Open in Full Editor"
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
