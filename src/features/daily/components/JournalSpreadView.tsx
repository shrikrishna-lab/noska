import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  BookOpen,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudRain,
  Coffee,
  Copy,
  Download,
  Flame,
  Heart,
  Image as ImageIcon,
  MapPin,
  Plus,
  Quote,
  RefreshCw,
  Sparkles,
  Sun,
  Target,
  Trash2,
  Upload,
  Wind,
  X,
} from "lucide-react";
import type { DailyMood, DailyPageRecord, DailyStreakRecord, DailyTaskItem } from "../types";
import {
  addAssetItem,
  addDailyTask,
  carryForwardTask,
  deleteDailyTask,
  formatDayKey,
  getRandomDifferentPrompt,
  getRelativeDayKey,
  getStreak,
  getTasksForPage,
  parseDayKey,
  toggleDailyTask,
  updateDailyPage,
} from "../dailyStorage";
import { saveJournalEntry, type JournalBook, type JournalEntryRecord, type JournalPhoto } from "../journalDb";

interface JournalSpreadViewProps {
  book: JournalBook;
  currentDayKey: string;
  dailyPage: DailyPageRecord;
  savedEntry?: JournalEntryRecord;
  onSelectDate: (dayKey: string) => void;
  onOpenMemories: () => void;
  onToast: (msg: string) => void;
}

const MOOD_LIST: Array<{ id: DailyMood; label: string; icon: React.ComponentType<{ size?: number; className?: string }> }> = [
  { id: "sunny", label: "Bright", icon: Sun },
  { id: "calm", label: "Calm", icon: Coffee },
  { id: "focused", label: "Focused", icon: Target },
  { id: "creative", label: "Creative", icon: Sparkles },
  { id: "grateful", label: "Grateful", icon: Heart },
  { id: "cloudy", label: "Overcast", icon: Cloud },
  { id: "rainy", label: "Rainy", icon: CloudRain },
  { id: "windy", label: "Breezy", icon: Wind },
];

const PALETTE_PRESETS = [
  ["#d6cfc7", "#b8a99a", "#7f9183", "#3d5a80", "#4f5d2f"],
  ["#fde68a", "#fca5a5", "#93c5fd", "#86efac", "#c4b5fd"],
  ["#e2e8f0", "#94a3b8", "#475569", "#0f172a", "#10b981"],
];

export default function JournalSpreadView({
  book,
  currentDayKey,
  dailyPage,
  savedEntry,
  onSelectDate,
  onOpenMemories,
  onToast,
}: JournalSpreadViewProps) {
  const entryId = `${book.id}_${currentDayKey}`;
  const [title, setTitle] = useState(savedEntry?.title || "");
  const [reflectionText, setReflectionText] = useState(
    savedEntry?.reflectionText ?? dailyPage.reflectionText ?? ""
  );
  const [locationTag, setLocationTag] = useState(
    savedEntry?.locationTag ?? dailyPage.locationTag ?? ""
  );
  const [mood, setMood] = useState<DailyMood>((savedEntry?.mood as DailyMood) || dailyPage.mood || "calm");
  const [quoteText, setQuoteText] = useState(
    savedEntry?.quoteText || "The details are not the details. They make the design."
  );
  const [quoteAuthor, setQuoteAuthor] = useState(savedEntry?.quoteAuthor || "Charles Eames");
  const [photos, setPhotos] = useState<JournalPhoto[]>(savedEntry?.photos || []);
  const [palette, setPalette] = useState<string[]>(
    savedEntry?.palette && savedEntry.palette.length > 0 ? savedEntry.palette : PALETTE_PRESETS[0]
  );

  const [tasks, setTasks] = useState<DailyTaskItem[]>([]);
  const [streak, setStreak] = useState<DailyStreakRecord>(() => getStreak(dailyPage.ownerId, "personal"));
  const [newTaskInput, setNewTaskInput] = useState("");
  const [showQuoteEditor, setShowQuoteEditor] = useState(false);
  const [flipDir, setFlipDir] = useState<1 | -1>(1);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Sync state when day or book changes
  useEffect(() => {
    setTitle(savedEntry?.title || "");
    setReflectionText(savedEntry?.reflectionText ?? dailyPage.reflectionText ?? "");
    setLocationTag(savedEntry?.locationTag ?? dailyPage.locationTag ?? "");
    setMood(((savedEntry?.mood as DailyMood) || dailyPage.mood || "calm"));
    setQuoteText(savedEntry?.quoteText || "The details are not the details. They make the design.");
    setQuoteAuthor(savedEntry?.quoteAuthor || "Charles Eames");
    setPhotos(savedEntry?.photos || []);
    setPalette(savedEntry?.palette && savedEntry.palette.length > 0 ? savedEntry.palette : PALETTE_PRESETS[0]);
    setTasks(getTasksForPage(dailyPage.id, currentDayKey));
    setStreak(getStreak(dailyPage.ownerId, "personal"));
  }, [currentDayKey, book.id, dailyPage.id]);

  // Debounced autosave to both dailyStorage & Supabase journal_entries
  useEffect(() => {
    const timer = window.setTimeout(() => {
      updateDailyPage(dailyPage.id, {
        reflectionText,
        locationTag,
        mood,
      });
      saveJournalEntry({
        id: entryId,
        bookId: book.id,
        entryDate: currentDayKey,
        title,
        reflectionText,
        mood,
        locationTag,
        quoteText,
        quoteAuthor,
        photos,
        palette,
        updatedAt: new Date().toISOString(),
      });
      setStreak(getStreak(dailyPage.ownerId, "personal"));
    }, 450);
    return () => window.clearTimeout(timer);
  }, [title, reflectionText, locationTag, mood, quoteText, quoteAuthor, photos, palette, entryId, book.id, currentDayKey, dailyPage.id, dailyPage.ownerId]);

  const dateObj = parseDayKey(currentDayKey);
  const weekdayLabel = dateObj.toLocaleDateString("en-US", { weekday: "long" });
  const monthDayLabel = dateObj.toLocaleDateString("en-US", { month: "long", day: "numeric" });

  // Calculate weeks remaining in current quarter
  const quarterEnd = new Date(dateObj.getFullYear(), Math.floor(dateObj.getMonth() / 3) * 3 + 3, 0);
  const weeksRemaining = Math.max(0, Math.ceil((quarterEnd.getTime() - dateObj.getTime()) / (7 * 86_400_000)));

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskInput.trim()) return;
    const created = addDailyTask(dailyPage.id, currentDayKey, newTaskInput);
    setTasks((prev) => [...prev, created]);
    setNewTaskInput("");
    setStreak(getStreak(dailyPage.ownerId, "personal"));
  };

  const handleToggleTask = (id: string) => {
    const existing = tasks.find((t) => t.id === id);
    if (!existing) return;
    const nextCompleted = !existing.completed;
    toggleDailyTask(id, nextCompleted);
    setTasks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, completed: nextCompleted, completedAt: nextCompleted ? Date.now() : null } : t))
    );
    setStreak(getStreak(dailyPage.ownerId, "personal"));
  };

  const handleDeleteTask = (id: string) => {
    deleteDailyTask(id);
    setTasks((prev) => prev.filter((t) => t.id !== id));
  };

  const handleCarryForward = (id: string) => {
    const tomorrowKey = getRelativeDayKey(currentDayKey, 1);
    const tomorrowPage = updateDailyPage(`dp_personal_${tomorrowKey}_${dailyPage.ownerId}`, {}) || dailyPage;
    carryForwardTask(id, tomorrowKey, tomorrowPage.id);
    setTasks(getTasksForPage(dailyPage.id, currentDayKey));
    onToast(`Carried task forward to ${tomorrowKey}`);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result as string;
      if (!dataUrl) return;
      const newPhoto: JournalPhoto = {
        id: `ph_${Date.now()}`,
        url: dataUrl,
        caption: file.name.replace(/\.[^.]+$/, ""),
      };
      setPhotos((prev) => [...prev, newPhoto]);
      addAssetItem({
        id: newPhoto.id,
        dailyPageId: dailyPage.id,
        date: currentDayKey,
        mode: "personal",
        type: "user-upload",
        url: dataUrl,
        caption: newPhoto.caption,
        uploadedBy: dailyPage.ownerId,
        mood,
        createdAt: Date.now(),
      });
      onToast("Photo added to spread");
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleExportMarkdown = () => {
    const md = [
      `# ${title || `${weekdayLabel}, ${monthDayLabel}`}`,
      `Book: ${book.title} | Mood: ${mood}${locationTag ? ` | Location: ${locationTag}` : ""}`,
      "",
      reflectionText,
      "",
      tasks.length > 0 ? "## Tasks\n" + tasks.map((t) => `- [${t.completed ? "x" : " "}] ${t.text}`).join("\n") : "",
      quoteText ? `\n> "${quoteText}" — ${quoteAuthor}` : "",
    ]
      .filter(Boolean)
      .join("\n");
    const blob = new Blob([md], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `journal-${currentDayKey}.md`;
    a.click();
    URL.revokeObjectURL(url);
    onToast("Exported entry as Markdown");
  };

  const goRelativeDay = (delta: -1 | 1) => {
    setFlipDir(delta);
    onSelectDate(getRelativeDayKey(currentDayKey, delta));
  };

  const wordCount = reflectionText.trim() ? reflectionText.trim().split(/\s+/).length : 0;

  return (
    <div className="w-full max-w-5xl mx-auto space-y-5 pb-14">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileUpload}
      />

      {/* Top Spread Navigation Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <div className="flex items-center gap-2.5">
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold text-white shadow-xs"
            style={{ backgroundColor: book.spineColor || "#18181b" }}
          >
            <BookOpen size={12} />
            <span>{book.title}</span>
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs font-medium text-[var(--text)] tabular-nums">
            <Flame size={12} className="text-amber-500" />
            <span>{streak.currentCount}d streak</span>
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => goRelativeDay(-1)}
            className="p-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--hover)] text-[var(--text)] cursor-pointer"
            title="Previous day"
          >
            <ChevronLeft size={14} />
          </button>
          <button
            type="button"
            onClick={() => onSelectDate(formatDayKey())}
            className="px-3 py-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--hover)] text-xs font-medium text-[var(--text)] cursor-pointer flex items-center gap-1.5"
          >
            <Calendar size={12} />
            <span>Today</span>
          </button>
          <button
            type="button"
            onClick={() => goRelativeDay(1)}
            className="p-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--hover)] text-[var(--text)] cursor-pointer"
            title="Next day"
          >
            <ChevronRight size={14} />
          </button>
        </div>
      </div>

      {/* Ring-Bound Two-Page Spread */}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={`${book.id}-${currentDayKey}`}
          initial={{ opacity: 0, x: flipDir * 18 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: flipDir * -18 }}
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          className="relative rounded-3xl border border-black/10 dark:border-white/10 bg-[#fcfbf8] dark:bg-[#17171b] shadow-[0_24px_60px_-20px_rgba(0,0,0,0.22)] grid grid-cols-1 lg:grid-cols-2 overflow-hidden"
        >
          {/* Center Ring-Binding Spine */}
          <div className="hidden lg:flex absolute inset-y-6 left-1/2 -translate-x-1/2 w-5 flex-col items-center justify-evenly z-20 pointer-events-none">
            {Array.from({ length: 7 }).map((_, idx) => (
              <div
                key={idx}
                className="w-5 h-2 rounded-full bg-gradient-to-b from-zinc-300 via-zinc-100 to-zinc-400 dark:from-zinc-600 dark:via-zinc-400 dark:to-zinc-700 shadow-xs"
              />
            ))}
          </div>

          {/* ═══ LEFT PAGE: Date, Tasks, Mood & Prompt ═══ */}
          <div className="p-6 sm:p-8 lg:pr-10 border-b lg:border-b-0 lg:border-r border-black/[0.06] dark:border-white/[0.06] space-y-6">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-widest text-[var(--muted)]">
                Current Timeline
              </div>
              <h1 className="text-3xl font-serif font-semibold tracking-tight text-neutral-900 dark:text-neutral-100 mt-1">
                {weekdayLabel},
                <br />
                {monthDayLabel}
              </h1>
              <p className="text-xs italic text-[var(--muted)] mt-1">
                Weeks remaining in quarter: {weeksRemaining}
              </p>
            </div>

            {/* Mood & Location Bar */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {MOOD_LIST.map((m) => {
                  const Icon = m.icon;
                  const active = mood === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMood(m.id)}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium border transition cursor-pointer ${
                        active
                          ? "bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 border-transparent shadow-2xs"
                          : "bg-white/70 dark:bg-white/5 text-[var(--secondary)] border-[var(--border)] hover:text-[var(--text)]"
                      }`}
                    >
                      <Icon size={11} />
                      <span>{m.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-white/60 dark:bg-white/[0.03] px-3 py-1.5">
                <MapPin size={12} className="text-[var(--muted)] shrink-0" />
                <input
                  type="text"
                  value={locationTag}
                  onChange={(e) => setLocationTag(e.target.value)}
                  placeholder="Add location or studio spot..."
                  className="w-full bg-transparent text-xs text-[var(--text)] outline-none placeholder:text-[var(--muted)]"
                />
              </div>
            </div>

            {/* Primary Focus / Daily Tasks */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                  Primary Focus & Tasks ({tasks.filter((t) => t.completed).length}/{tasks.length})
                </span>
              </div>

              <div className="space-y-1.5">
                {tasks.map((t) => (
                  <div
                    key={t.id}
                    className="group flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 hover:bg-black/[0.03] dark:hover:bg-white/[0.04] transition"
                  >
                    <button
                      type="button"
                      onClick={() => handleToggleTask(t.id)}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <span
                        className={`size-4 rounded border flex items-center justify-center shrink-0 transition ${
                          t.completed
                            ? "bg-neutral-900 dark:bg-white border-transparent text-white dark:text-neutral-900"
                            : "border-neutral-400 dark:border-neutral-600"
                        }`}
                      >
                        {t.completed && <Check size={10} strokeWidth={3} />}
                      </span>
                      <span
                        className={`text-xs truncate ${
                          t.completed ? "line-through text-[var(--muted)]" : "text-[var(--text)]"
                        }`}
                      >
                        {t.text}
                      </span>
                    </button>

                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition">
                      {!t.completed && (
                        <button
                          type="button"
                          onClick={() => handleCarryForward(t.id)}
                          className="p-1 text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                          title="Carry forward to tomorrow"
                        >
                          <ArrowRight size={11} />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteTask(t.id)}
                        className="p-1 text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer"
                        title="Delete task"
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <form onSubmit={handleAddTask} className="flex items-center gap-2 pt-1">
                <input
                  type="text"
                  value={newTaskInput}
                  onChange={(e) => setNewTaskInput(e.target.value)}
                  placeholder="+ Add focus task for today..."
                  className="flex-1 rounded-xl border border-dashed border-[var(--border)] bg-transparent px-3 py-1.5 text-xs text-[var(--text)] outline-none focus:border-[var(--text)]"
                />
                {newTaskInput.trim() && (
                  <button
                    type="submit"
                    className="rounded-xl bg-[var(--text)] text-[var(--bg)] px-3 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    Add
                  </button>
                )}
              </form>
            </div>

            {/* Daily Prompt Card */}
            <div className="rounded-2xl border border-[var(--border)] bg-white/70 dark:bg-white/[0.03] p-4 space-y-2">
              <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                <span>{dailyPage.promptCategory || "Daily Reflection Prompt"}</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => updateDailyPage(dailyPage.id, { promptLiked: !dailyPage.promptLiked })}
                    className={`p-1 cursor-pointer ${dailyPage.promptLiked ? "text-rose-500" : "text-[var(--muted)] hover:text-[var(--text)]"}`}
                    title="Like prompt"
                  >
                    <Heart size={12} className={dailyPage.promptLiked ? "fill-current" : ""} />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const nextPrompt = getRandomDifferentPrompt("personal", dailyPage.promptId);
                      updateDailyPage(dailyPage.id, {
                        promptId: nextPrompt.id,
                        promptText: nextPrompt.text,
                        promptCategory: nextPrompt.category,
                      });
                    }}
                    className="p-1 text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                    title="Shuffle prompt"
                  >
                    <RefreshCw size={12} />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(dailyPage.promptText);
                      onToast("Prompt copied");
                    }}
                    className="p-1 text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                    title="Copy prompt"
                  >
                    <Copy size={12} />
                  </button>
                </div>
              </div>
              <p className="font-serif italic text-xs leading-relaxed text-[var(--text)]">
                "{dailyPage.promptText}"
              </p>
            </div>
          </div>

          {/* ═══ RIGHT PAGE: Editorial Writing, Photos, Quote & Palette ═══ */}
          <div className="p-6 sm:p-8 lg:pl-10 space-y-5 flex flex-col justify-between">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-widest text-[var(--muted)]">
                  Observations & Reflection
                </span>
                <span className="text-[10.5px] text-[var(--muted)] tabular-nums">{wordCount} words · Autosaved</span>
              </div>

              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Entry headline (e.g. Atmospheric Texture)"
                className="w-full bg-transparent font-serif text-xl sm:text-2xl font-semibold text-neutral-900 dark:text-neutral-100 outline-none placeholder:text-neutral-400/70"
              />

              {/* Photo Collage + Quote Grid */}
              {(photos.length > 0 || showQuoteEditor) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {photos.map((ph) => (
                    <div
                      key={ph.id}
                      className="group relative rounded-xl bg-white dark:bg-zinc-900 p-2 pb-3 border border-black/10 dark:border-white/10 shadow-sm"
                    >
                      <button
                        type="button"
                        onClick={() => setPhotos((prev) => prev.filter((p) => p.id !== ph.id))}
                        className="absolute top-3 right-3 z-10 size-6 rounded-full bg-black/60 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition cursor-pointer"
                        title="Remove photo"
                      >
                        <X size={11} />
                      </button>
                      <div className="aspect-[4/3] rounded-lg overflow-hidden">
                        <img src={ph.url} alt={ph.caption || "Journal memory"} className="w-full h-full object-cover" />
                      </div>
                      {ph.caption && (
                        <div className="mt-1.5 text-[10.5px] font-serif italic text-[var(--muted)] truncate text-center">
                          {ph.caption}
                        </div>
                      )}
                    </div>
                  ))}

                  <div className="rounded-xl border border-[var(--border)] bg-white/80 dark:bg-white/[0.04] p-3.5 flex flex-col justify-between space-y-2">
                    <div className="flex items-center justify-between text-[9.5px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                      <span>In Design</span>
                      <Quote size={11} />
                    </div>
                    {showQuoteEditor ? (
                      <div className="space-y-1.5">
                        <textarea
                          rows={2}
                          value={quoteText}
                          onChange={(e) => setQuoteText(e.target.value)}
                          className="w-full rounded-lg border border-[var(--border)] bg-transparent p-1.5 text-xs font-serif italic text-[var(--text)] outline-none"
                        />
                        <input
                          type="text"
                          value={quoteAuthor}
                          onChange={(e) => setQuoteAuthor(e.target.value)}
                          placeholder="Author"
                          className="w-full rounded-lg border border-[var(--border)] bg-transparent px-2 py-1 text-[11px] text-[var(--muted)] outline-none"
                        />
                      </div>
                    ) : (
                      <>
                        <p className="font-serif italic text-xs leading-relaxed text-[var(--text)]">
                          "{quoteText}"
                        </p>
                        <div className="text-[10.5px] text-[var(--muted)]">— {quoteAuthor}</div>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* Reflection Textarea */}
              <textarea
                rows={7}
                value={reflectionText}
                onChange={(e) => setReflectionText(e.target.value)}
                placeholder="Write your thoughts, observations, and lessons from today..."
                className="w-full rounded-2xl border border-[var(--border)]/70 bg-white/60 dark:bg-white/[0.02] p-4 text-xs sm:text-sm leading-relaxed text-[var(--text)] outline-none focus:border-[var(--text)] resize-y placeholder:text-[var(--muted)]"
              />
            </div>

            {/* Color Palette Swatches */}
            <div className="flex items-center justify-between pt-2 border-t border-[var(--border)]/60">
              <div className="flex items-center gap-2">
                <span className="text-[10.5px] font-medium text-[var(--muted)]">Mood Palette:</span>
                <div className="flex items-center gap-1.5">
                  {palette.map((c, idx) => (
                    <span
                      key={idx}
                      className="size-3.5 rounded-full border border-black/10"
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  const currentIdx = PALETTE_PRESETS.findIndex((p) => p[0] === palette[0]);
                  setPalette(PALETTE_PRESETS[(currentIdx + 1) % PALETTE_PRESETS.length]);
                }}
                className="text-[11px] font-medium text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
              >
                Cycle palette
              </button>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>

      {/* Floating Bottom Action Pill (Image 8 Style) */}
      <div className="flex justify-center">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-xl px-3 py-1.5 shadow-lg">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--hover)] transition cursor-pointer"
          >
            <Upload size={13} />
            <span>Add Photo</span>
          </button>
          <button
            type="button"
            onClick={() => setShowQuoteEditor((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--hover)] transition cursor-pointer"
          >
            <Quote size={13} />
            <span>{showQuoteEditor ? "Done Quote" : "Edit Quote"}</span>
          </button>
          <button
            type="button"
            onClick={handleExportMarkdown}
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--hover)] transition cursor-pointer"
          >
            <Download size={13} />
            <span>Export</span>
          </button>
          <button
            type="button"
            onClick={onOpenMemories}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--text)] text-[var(--bg)] px-3.5 py-1.5 text-xs font-semibold hover:opacity-90 transition cursor-pointer"
          >
            <ImageIcon size={13} />
            <span>Memories</span>
          </button>
        </div>
      </div>
    </div>
  );
}
