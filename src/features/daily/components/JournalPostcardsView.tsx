import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, ChevronRight, MapPin, Pause, Play, Sparkles, X } from "lucide-react";
import type { JournalEntryRecord } from "../journalDb";

interface JournalPostcardsViewProps {
  entries: JournalEntryRecord[];
  onOpenEntry: (entryDate: string) => void;
}

export default function JournalPostcardsView({ entries, onOpenEntry }: JournalPostcardsViewProps) {
  const [slideshowIndex, setSlideshowIndex] = useState<number | null>(null);
  const [isPlaying, setIsPlaying] = useState(true);

  const memoryEntries = entries.filter(
    (e) => e.reflectionText.trim().length > 0 || e.photos.length > 0 || e.quoteText.trim().length > 0
  );

  useEffect(() => {
    if (slideshowIndex === null || !isPlaying || memoryEntries.length <= 1) return;
    const t = window.setInterval(() => {
      setSlideshowIndex((idx) => (idx === null ? null : (idx + 1) % memoryEntries.length));
    }, 3500);
    return () => window.clearInterval(t);
  }, [slideshowIndex, isPlaying, memoryEntries.length]);

  const activeSlide = slideshowIndex !== null ? memoryEntries[slideshowIndex] : null;

  return (
    <div className="w-full max-w-5xl mx-auto space-y-6 py-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-[var(--text)]">Memory Postcards</h2>
          <p className="text-xs text-[var(--muted)]">
            Every journal reflection and photo snapshot collected as dated postcards.
          </p>
        </div>

        {memoryEntries.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setSlideshowIndex(0);
              setIsPlaying(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--text)] text-[var(--bg)] px-4 py-2 text-xs font-semibold hover:opacity-90 transition cursor-pointer shadow-xs"
          >
            <Play size={13} />
            <span>Play Memories</span>
          </button>
        )}
      </div>

      {memoryEntries.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-10 text-center space-y-2">
          <Sparkles size={22} className="mx-auto text-[var(--muted)]" />
          <div className="text-sm font-medium text-[var(--text)]">No memory postcards yet</div>
          <p className="text-xs text-[var(--muted)] max-w-md mx-auto">
            Write a reflection or attach photos in the Open Spread view to create your first memory postcard.
          </p>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {memoryEntries.map((entry) => {
            const heroPhoto = entry.photos[0]?.url;
            const dateFormatted = new Date(`${entry.entryDate}T12:00:00`).toLocaleDateString("en-US", {
              weekday: "short",
              month: "short",
              day: "numeric",
              year: "numeric",
            });
            return (
              <motion.div
                key={entry.id}
                whileHover={{ y: -3 }}
                onClick={() => onOpenEntry(entry.entryDate)}
                className="rounded-2xl border border-[var(--border)] bg-[#fcfbf8] dark:bg-zinc-900 p-5 shadow-[0_12px_28px_-12px_rgba(0,0,0,0.16)] cursor-pointer grid grid-cols-[1fr_1.15fr] gap-4 relative overflow-hidden"
              >
                {/* Left: Photo / Polaroid */}
                <div className="flex flex-col justify-between gap-2">
                  {heroPhoto ? (
                    <div className="aspect-[4/3] rounded-xl overflow-hidden border border-black/10 dark:border-white/10 shadow-xs">
                      <img src={heroPhoto} alt={entry.title || "Memory"} className="w-full h-full object-cover" />
                    </div>
                  ) : (
                    <div className="aspect-[4/3] rounded-xl border border-dashed border-[var(--border)] bg-[var(--panel)] flex items-center justify-center text-xs text-[var(--muted)]">
                      {entry.mood}
                    </div>
                  )}

                  {entry.locationTag && (
                    <div className="flex items-center gap-1 text-[11px] text-[var(--muted)] truncate">
                      <MapPin size={11} className="shrink-0" />
                      <span className="truncate">{entry.locationTag}</span>
                    </div>
                  )}
                </div>

                {/* Right: Postcard Note & Stamp */}
                <div className="border-l border-dashed border-[var(--border)] pl-4 flex flex-col justify-between">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                        {dateFormatted}
                      </div>
                      <h3 className="text-sm font-semibold text-[var(--text)] mt-0.5 line-clamp-1">
                        {entry.title || "Daily Note"}
                      </h3>
                    </div>
                    <div className="size-9 rounded-lg border border-dashed border-[var(--border)] flex items-center justify-center text-[9px] font-bold uppercase text-[var(--muted)] shrink-0">
                      STAMP
                    </div>
                  </div>

                  <p className="font-serif italic text-xs leading-relaxed text-[var(--secondary)] line-clamp-4 my-2">
                    {entry.reflectionText || entry.quoteText}
                  </p>

                  {entry.palette.length > 0 && (
                    <div className="flex items-center gap-1">
                      {entry.palette.slice(0, 5).map((c, idx) => (
                        <span key={idx} className="size-2.5 rounded-full border border-black/10" style={{ backgroundColor: c }} />
                      ))}
                    </div>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Slideshow Modal */}
      <AnimatePresence>
        {activeSlide && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
            onClick={() => setSlideshowIndex(null)}
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl rounded-3xl bg-[#fcfbf8] dark:bg-zinc-900 border border-white/15 p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between">
                <div className="text-xs font-semibold text-[var(--muted)] tabular-nums">
                  {activeSlide.entryDate} · {(slideshowIndex ?? 0) + 1} / {memoryEntries.length}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setIsPlaying((p) => !p)}
                    className="p-2 rounded-full bg-[var(--panel)] hover:bg-[var(--hover)] text-[var(--text)] cursor-pointer"
                  >
                    {isPlaying ? <Pause size={14} /> : <Play size={14} />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSlideshowIndex(null)}
                    className="p-2 rounded-full bg-[var(--panel)] hover:bg-[var(--hover)] text-[var(--text)] cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                </div>
              </div>

              {activeSlide.photos[0]?.url && (
                <div className="aspect-[16/9] rounded-2xl overflow-hidden border border-black/10">
                  <img
                    src={activeSlide.photos[0].url}
                    alt={activeSlide.title || "Memory"}
                    className="w-full h-full object-cover"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <h3 className="text-lg font-semibold text-[var(--text)]">{activeSlide.title || "Daily Reflection"}</h3>
                <p className="font-serif text-sm leading-relaxed text-[var(--secondary)]">
                  {activeSlide.reflectionText || activeSlide.quoteText}
                </p>
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() =>
                    setSlideshowIndex((idx) =>
                      idx === null ? 0 : (idx - 1 + memoryEntries.length) % memoryEntries.length
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-xl border border-[var(--border)] px-3 py-1.5 text-xs font-medium text-[var(--text)] cursor-pointer"
                >
                  <ChevronLeft size={14} />
                  <span>Previous</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setSlideshowIndex((idx) => (idx === null ? 0 : (idx + 1) % memoryEntries.length))
                  }
                  className="inline-flex items-center gap-1 rounded-xl border border-[var(--border)] px-3 py-1.5 text-xs font-medium text-[var(--text)] cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight size={14} />
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
