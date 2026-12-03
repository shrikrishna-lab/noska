import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { BookOpen, Plus, SlidersHorizontal, Trash2, X, Check } from "lucide-react";
import type { JournalBook, JournalEntryRecord } from "../journalDb";

interface JournalBookshelfProps {
  books: JournalBook[];
  entries: JournalEntryRecord[];
  activeBookId: string;
  onSelectBook: (book: JournalBook) => void;
  onSaveBook: (book: JournalBook) => void;
  onDeleteBook: (id: string) => void;
}

const COVER_PRESETS = [
  "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=600&q=80&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1501785888041-af3ef285b470?w=600&q=80&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?w=600&q=80&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1441974231531-c6227db76b6e?w=600&q=80&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1519681393784-d120267933ba?w=600&q=80&auto=format&fit=crop",
];

const SPINE_COLORS = ["#18181b", "#0f766e", "#9a3412", "#1e3a8a", "#581c87", "#3f6212"];

export default function JournalBookshelf({
  books,
  entries,
  activeBookId,
  onSelectBook,
  onSaveBook,
  onDeleteBook,
}: JournalBookshelfProps) {
  const [editingBook, setEditingBook] = useState<JournalBook | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [quote, setQuote] = useState("");
  const [coverImage, setCoverImage] = useState(COVER_PRESETS[0]);
  const [spineColor, setSpineColor] = useState(SPINE_COLORS[0]);
  const [shelfSection, setShelfSection] = useState<JournalBook["shelfSection"]>("current");

  const openEditor = (book?: JournalBook, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (book) {
      setEditingBook(book);
      setIsCreating(false);
      setTitle(book.title);
      setSubtitle(book.subtitle);
      setQuote(book.quote);
      setCoverImage(book.coverImage || COVER_PRESETS[0]);
      setSpineColor(book.spineColor || SPINE_COLORS[0]);
      setShelfSection(book.shelfSection);
    } else {
      setEditingBook(null);
      setIsCreating(true);
      setTitle("");
      setSubtitle("Personal thoughts & daily notes");
      setQuote("make it memorable");
      setCoverImage(COVER_PRESETS[0]);
      setSpineColor(SPINE_COLORS[1]);
      setShelfSection("current");
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const nowIso = new Date().toISOString();
    const record: JournalBook = editingBook
      ? {
          ...editingBook,
          title: title.trim(),
          subtitle: subtitle.trim(),
          quote: quote.trim(),
          coverImage: coverImage.trim(),
          spineColor,
          shelfSection,
          updatedAt: nowIso,
        }
      : {
          id: `book_${Date.now()}`,
          title: title.trim(),
          subtitle: subtitle.trim(),
          quote: quote.trim(),
          coverStyle: "landscape",
          coverImage: coverImage.trim(),
          spineColor,
          accentColor: "#10b981",
          shelfSection,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
    onSaveBook(record);
    setEditingBook(null);
    setIsCreating(false);
  };

  const currentBooks = books.filter((b) => b.shelfSection === "current");
  const allBooks = books.filter((b) => b.shelfSection !== "current");

  const renderShelf = (heading: string, list: JournalBook[]) => (
    <div className="space-y-4">
      <div className="flex items-center justify-between px-1">
        <h3 className="text-sm font-semibold text-[var(--text)] tracking-tight">{heading}</h3>
        <span className="text-xs text-[var(--muted)] tabular-nums">{list.length} {list.length === 1 ? "notebook" : "notebooks"}</span>
      </div>

      <div className="relative pb-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-5 px-2">
          {list.map((book) => {
            const entryCount = entries.filter((e) => e.bookId === book.id).length;
            const isActive = book.id === activeBookId;
            return (
              <motion.div
                key={book.id}
                whileHover={{ y: -6, scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                transition={{ type: "spring", stiffness: 360, damping: 26 }}
                onClick={() => onSelectBook(book)}
                className={`group relative aspect-[3/4] rounded-r-2xl rounded-l-md overflow-hidden cursor-pointer shadow-[0_14px_30px_-10px_rgba(0,0,0,0.28)] border transition-all ${
                  isActive ? "ring-2 ring-[var(--accent)] border-transparent" : "border-black/10 dark:border-white/10"
                }`}
              >
                {/* Book Spine */}
                <div
                  className="absolute inset-y-0 left-0 w-4 sm:w-5 z-20 shadow-[inset_-2px_0_4px_rgba(0,0,0,0.3)]"
                  style={{ backgroundColor: book.spineColor || "#18181b" }}
                />

                {/* Cover Background */}
                {book.coverImage ? (
                  <img
                    src={book.coverImage}
                    alt={book.title}
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                ) : (
                  <div className="absolute inset-0 bg-[#f6f3ec] dark:bg-zinc-800" />
                )}

                {/* Soft Editorial Scrim */}
                <div className="absolute inset-0 bg-gradient-to-b from-white/75 via-white/35 to-black/65 dark:from-black/55 dark:via-black/25 dark:to-black/80" />

                {/* Customize Cover Button */}
                <button
                  type="button"
                  onClick={(e) => openEditor(book, e)}
                  className="absolute top-2.5 right-2.5 z-30 size-7 rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition cursor-pointer backdrop-blur-sm"
                  title="Customize notebook cover"
                >
                  <SlidersHorizontal size={12} />
                </button>

                {/* Cover Quote */}
                {book.quote && (
                  <div className="relative z-10 h-full flex flex-col justify-between p-4 pl-7">
                    <div className="pt-4 text-center">
                      <p className="font-serif italic text-xs sm:text-[13px] text-neutral-900 dark:text-white/95 drop-shadow-xs leading-snug">
                        {book.quote}
                      </p>
                    </div>

                    <div className="text-white space-y-0.5">
                      <div className="text-xs sm:text-sm font-bold leading-tight truncate">{book.title}</div>
                      <div className="text-[10px] text-white/80 flex items-center justify-between">
                        <span className="truncate">{book.subtitle}</span>
                        <span className="shrink-0 ml-1 tabular-nums">{entryCount}p</span>
                      </div>
                    </div>
                  </div>
                )}
              </motion.div>
            );
          })}
        </div>
        {/* Tactile Wooden / Linen Shelf Ledge */}
        <div className="mt-3 h-2.5 rounded-full bg-gradient-to-b from-[#e8dfd1] to-[#d6c9b4] dark:from-zinc-800 dark:to-zinc-900 shadow-[0_6px_14px_rgba(0,0,0,0.08)] border border-black/5 dark:border-white/5" />
      </div>
    </div>
  );

  return (
    <div className="w-full max-w-5xl mx-auto space-y-8 py-2">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-[var(--text)] flex items-center gap-2">
            <BookOpen size={18} className="text-[var(--accent)]" />
            <span>Journal Library</span>
          </h2>
          <p className="text-xs text-[var(--muted)]">
            Open any notebook to write in its two-page spread, or customize its cover and spine.
          </p>
        </div>

        <button
          type="button"
          onClick={() => openEditor()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--text)] text-[var(--bg)] px-3.5 py-2 text-xs font-semibold hover:opacity-90 transition cursor-pointer shadow-xs"
        >
          <Plus size={14} />
          <span>New Journal</span>
        </button>
      </div>

      {/* Create / Customize Book Modal */}
      <AnimatePresence>
        {(isCreating || editingBook) && (
          <motion.form
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            onSubmit={handleSubmit}
            className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-lg space-y-4"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
                {editingBook ? "Customize Notebook" : "Create New Notebook"}
              </span>
              <button
                type="button"
                onClick={() => {
                  setEditingBook(null);
                  setIsCreating(false);
                }}
                className="p-1 text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Notebook title"
                autoFocus
                className="rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 py-2 text-xs text-[var(--text)] outline-none"
              />
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="Subtitle"
                className="rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 py-2 text-xs text-[var(--text)] outline-none"
              />
              <input
                type="text"
                value={quote}
                onChange={(e) => setQuote(e.target.value)}
                placeholder="Cover quote (e.g. you're gonna go far)"
                className="rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 py-2 text-xs text-[var(--text)] outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-medium text-[var(--muted)]">Spine:</span>
                {SPINE_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setSpineColor(c)}
                    className="size-6 rounded-full flex items-center justify-center border border-black/15 cursor-pointer"
                    style={{ backgroundColor: c }}
                  >
                    {spineColor === c && <Check size={11} className="text-white" />}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[11px] font-medium text-[var(--muted)]">Cover:</span>
                {COVER_PRESETS.map((url, idx) => (
                  <button
                    key={url}
                    type="button"
                    onClick={() => setCoverImage(url)}
                    className={`size-8 rounded-lg overflow-hidden border-2 cursor-pointer ${
                      coverImage === url ? "border-[var(--text)]" : "border-transparent opacity-70 hover:opacity-100"
                    }`}
                  >
                    <img src={url} alt={`Cover ${idx + 1}`} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>

              <select
                value={shelfSection}
                onChange={(e) => setShelfSection(e.target.value as JournalBook["shelfSection"])}
                className="rounded-xl border border-[var(--border)] bg-[var(--panel)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none"
              >
                <option value="current">Currently Writing</option>
                <option value="all">All Journals</option>
                <option value="archive">Archive</option>
              </select>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[var(--border)]">
              <div>
                {editingBook && books.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteBook(editingBook.id);
                      setEditingBook(null);
                    }}
                    className="inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-medium text-[var(--danger)] hover:bg-[var(--danger)]/10 cursor-pointer"
                  >
                    <Trash2 size={12} />
                    <span>Delete Notebook</span>
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingBook(null);
                    setIsCreating(false);
                  }}
                  className="px-3 py-1.5 text-xs text-[var(--muted)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!title.trim()}
                  className="rounded-xl bg-[var(--text)] text-[var(--bg)] px-4 py-1.5 text-xs font-semibold disabled:opacity-40 cursor-pointer"
                >
                  {editingBook ? "Save Changes" : "Create Journal"}
                </button>
              </div>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {currentBooks.length > 0 && renderShelf("Currently Writing", currentBooks)}
      {allBooks.length > 0 && renderShelf("All Journals", allBooks)}
    </div>
  );
}
