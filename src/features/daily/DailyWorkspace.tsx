import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  BookOpen,
  Users,
  Image as ImageIcon,
  Calendar,
  Settings,
  Library,
  Sparkles,
} from 'lucide-react';
import { DailyMode } from './types';
import {
  formatDayKey,
  parseDayKey,
  getRelativeDayKey,
  getDailyPage,
  subscribeDailyStore,
  getDailySettings,
} from './dailyStorage';
import {
  loadJournalBooks,
  saveJournalBook,
  deleteJournalBook,
  fetchJournalBooksFromDb,
  loadJournalEntries,
  fetchJournalEntriesFromDb,
  subscribeJournalStore,
  setActiveJournalOwner,
  type JournalBook,
  type JournalEntryRecord,
} from './journalDb';
import JournalBookshelf from './components/JournalBookshelf';
import JournalSpreadView from './components/JournalSpreadView';
import JournalPostcardsView from './components/JournalPostcardsView';
import TeamDailyView from './components/TeamDailyView';
import DailyAssetsGallery from './components/DailyAssetsGallery';
import DailySettingsModal from './components/DailySettingsModal';

interface DailyWorkspaceProps {
  onToast: (msg: string) => void;
  currentUserId?: string;
  currentUsername?: string;
  currentUserAvatar?: string;
  workspaceId?: string | null;
}

export default function DailyWorkspace({
  onToast,
  currentUserId = 'user_default',
  currentUsername = 'You',
  currentUserAvatar = '',
  workspaceId = null,
}: DailyWorkspaceProps) {
  const settings = getDailySettings();
  const [mode, setMode] = useState<DailyMode>(settings.defaultMode || 'personal');
  const [activeTab, setActiveTab] = useState<'spread' | 'shelf' | 'memories' | 'assets'>('spread');
  const [selectedDayKey, setSelectedDayKey] = useState<string>(formatDayKey());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [storeVersion, setStoreVersion] = useState(0);

  setActiveJournalOwner(currentUserId);
  const [books, setBooks] = useState<JournalBook[]>(() => loadJournalBooks(currentUserId));
  const [activeBookId, setActiveBookId] = useState<string>(() => loadJournalBooks(currentUserId)[0]?.id || 'book_daily');
  const [entries, setEntries] = useState<JournalEntryRecord[]>(() => loadJournalEntries(undefined, currentUserId));

  useEffect(() => {
    let cancelled = false;
    setActiveJournalOwner(currentUserId);
    setBooks(loadJournalBooks(currentUserId));
    setEntries(loadJournalEntries(undefined, currentUserId));
    const unsubDaily = subscribeDailyStore(() => setStoreVersion((v) => v + 1));
    const unsubJournal = subscribeJournalStore(() => {
      if (cancelled) return;
      setBooks(loadJournalBooks(currentUserId));
      setEntries(loadJournalEntries(undefined, currentUserId));
    });
    void fetchJournalBooksFromDb(currentUserId).then((b) => {
      if (cancelled) return;
      setBooks(b);
      if (b.length > 0 && !b.some((x) => x.id === activeBookId)) {
        setActiveBookId(b[0].id);
      }
    });
    void fetchJournalEntriesFromDb(undefined, currentUserId).then((e) => {
      if (!cancelled) setEntries(e);
    });
    return () => {
      cancelled = true;
      unsubDaily();
      unsubJournal();
    };
  }, [currentUserId]);

  const todayKey = formatDayKey();

  const activeBook = useMemo(
    () => books.find((b) => b.id === activeBookId) || books[0],
    [books, activeBookId]
  );

  const currentDailyPage = useMemo(() => {
    return getDailyPage(selectedDayKey, mode, currentUserId);
  }, [selectedDayKey, mode, currentUserId, storeVersion]);

  const activeSavedEntry = useMemo(
    () => entries.find((e) => e.bookId === activeBook.id && e.entryDate === selectedDayKey),
    [entries, activeBook.id, selectedDayKey]
  );

  const calendarRailDays = useMemo(() => {
    const list: { dayKey: string; dayNumber: number; monthName: string; isToday: boolean; isCurrent: boolean }[] = [];
    for (let i = 0; i <= 30; i++) {
      const dKey = getRelativeDayKey(todayKey, -i);
      const d = parseDayKey(dKey);
      list.push({
        dayKey: dKey,
        dayNumber: d.getDate(),
        monthName: d.toLocaleDateString('en-US', { month: 'short' }),
        isToday: dKey === todayKey,
        isCurrent: dKey === selectedDayKey,
      });
    }
    return list;
  }, [todayKey, selectedDayKey]);

  return (
    <div className="relative flex h-full w-full bg-[var(--bg)] text-[var(--text)] overflow-hidden">
      {/* Left Date Rail */}
      <aside className="w-18 sm:w-20 shrink-0 border-r border-[var(--border)] bg-[var(--surface)]/70 flex flex-col items-center py-4 px-2 select-none z-10">
        <button
          type="button"
          onClick={() => {
            setSelectedDayKey(todayKey);
            setActiveTab('spread');
          }}
          className={`w-full py-2 px-1 rounded-2xl transition-all cursor-pointer flex flex-col items-center justify-center border mb-3 ${
            selectedDayKey === todayKey
              ? 'bg-[var(--text)] text-[var(--bg)] border-transparent shadow-sm'
              : 'bg-[var(--panel)] border-[var(--border)] hover:bg-[var(--hover)]'
          }`}
          title="Jump to Today"
        >
          <span className="text-[9.5px] font-bold uppercase tracking-wider opacity-80">Today</span>
          <span className="text-base font-extrabold leading-tight my-0.5 tabular-nums">
            {parseDayKey(todayKey).getDate()}
          </span>
          <span className="text-[9.5px] font-medium opacity-75">
            {parseDayKey(todayKey).toLocaleDateString('en-US', { month: 'short' })}
          </span>
        </button>

        <div className="w-8 h-px bg-[var(--border)] mb-2.5" />

        <div className="flex-1 w-full overflow-y-auto overflow-x-hidden flex flex-col items-center space-y-1.5 py-1 scrollbar-none">
          {calendarRailDays.slice(1).map((d) => {
            const dateObj = parseDayKey(d.dayKey);
            const weekdayShort = dateObj.toLocaleDateString('en-US', { weekday: 'short' });
            const hasEntry = entries.some((e) => e.entryDate === d.dayKey && (e.reflectionText || e.photos.length > 0));
            return (
              <button
                key={d.dayKey}
                type="button"
                onClick={() => {
                  setSelectedDayKey(d.dayKey);
                  setActiveTab('spread');
                }}
                className={`w-full py-1.5 rounded-xl transition-all cursor-pointer flex flex-col items-center justify-center relative ${
                  d.isCurrent
                    ? 'bg-[var(--text)] text-[var(--bg)] font-bold shadow-xs'
                    : 'text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--hover)]'
                }`}
              >
                <span className="text-[9.5px] font-medium leading-none opacity-80">{weekdayShort}</span>
                <span className="text-sm font-bold leading-tight my-0.5 tabular-nums">{d.dayNumber}</span>
                {hasEntry && !d.isCurrent && (
                  <span className="size-1 rounded-full bg-emerald-500" />
                )}
              </button>
            );
          })}
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col h-full overflow-hidden">
        <header className="h-14 border-b border-[var(--border)] bg-[var(--surface)]/80 backdrop-blur-xl px-4 sm:px-6 flex items-center justify-between gap-3 shrink-0 select-none z-20">
          {/* Mode Switcher: Personal <-> Team */}
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--panel)] border border-[var(--border)]">
            <button
              type="button"
              onClick={() => setMode('personal')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                mode === 'personal'
                  ? 'bg-[var(--surface)] text-[var(--text)] shadow-2xs'
                  : 'text-[var(--muted)] hover:text-[var(--text)]'
              }`}
            >
              <BookOpen size={13} />
              <span>Personal</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('team')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                mode === 'team'
                  ? 'bg-[var(--surface)] text-[var(--text)] shadow-2xs'
                  : 'text-[var(--muted)] hover:text-[var(--text)]'
              }`}
            >
              <Users size={13} />
              <span>Team</span>
            </button>
          </div>

          {/* Center Tabs */}
          {mode === 'personal' && (
            <div className="flex items-center gap-1 overflow-x-auto">
              {([
                { id: 'spread' as const, label: 'Open Spread', icon: BookOpen },
                { id: 'shelf' as const, label: 'Bookshelf', icon: Library },
                { id: 'memories' as const, label: 'Postcards', icon: Sparkles },
                { id: 'assets' as const, label: 'Assets', icon: ImageIcon },
              ]).map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer shrink-0 ${
                      activeTab === t.id
                        ? 'bg-[var(--text)] text-[var(--bg)] shadow-2xs'
                        : 'text-[var(--secondary)] hover:bg-[var(--hover)] hover:text-[var(--text)]'
                    }`}
                  >
                    <Icon size={13} />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex items-center gap-2">
            <div className="hidden sm:flex items-center gap-1.5 text-xs text-[var(--secondary)] font-mono bg-[var(--panel)] px-2.5 py-1 rounded-xl border border-[var(--border)]">
              <Calendar size={12} />
              <span>{selectedDayKey}</span>
            </div>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="p-2 rounded-xl bg-[var(--panel)] hover:bg-[var(--hover)] border border-[var(--border)] text-[var(--secondary)] hover:text-[var(--text)] transition cursor-pointer"
              title="Journal Settings"
            >
              <Settings size={15} />
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <AnimatePresence mode="wait">
            {mode === 'team' ? (
              <motion.div
                key={`team-${selectedDayKey}`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className="w-full"
              >
                <TeamDailyView
                  currentDayKey={selectedDayKey}
                  dailyPage={currentDailyPage}
                  onSelectDate={(dKey) => setSelectedDayKey(dKey)}
                  onToast={onToast}
                  currentUserId={currentUserId}
                  currentUsername={currentUsername}
                  currentUserAvatar={currentUserAvatar}
                  workspaceId={workspaceId}
                />
              </motion.div>
            ) : activeTab === 'shelf' ? (
              <motion.div
                key="shelf-view"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="w-full"
              >
                <JournalBookshelf
                  books={books}
                  entries={entries}
                  activeBookId={activeBook.id}
                  onSelectBook={(book) => {
                    setActiveBookId(book.id);
                    setActiveTab('spread');
                  }}
                  onSaveBook={(book) => {
                    const next = saveJournalBook(book);
                    setBooks(next);
                    setActiveBookId(book.id);
                    onToast(`Saved "${book.title}"`);
                  }}
                  onDeleteBook={(id) => {
                    const next = deleteJournalBook(id);
                    setBooks(next);
                    if (activeBookId === id && next[0]) setActiveBookId(next[0].id);
                    onToast('Notebook removed');
                  }}
                />
              </motion.div>
            ) : activeTab === 'memories' ? (
              <motion.div
                key="memories-view"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="w-full"
              >
                <JournalPostcardsView
                  entries={entries.filter((e) => e.bookId === activeBook.id)}
                  onOpenEntry={(entryDate) => {
                    setSelectedDayKey(entryDate);
                    setActiveTab('spread');
                  }}
                />
              </motion.div>
            ) : activeTab === 'assets' ? (
              <motion.div
                key="assets-view"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="w-full"
              >
                <DailyAssetsGallery
                  onJumpToDate={(dKey) => {
                    setSelectedDayKey(dKey);
                    setActiveTab('spread');
                  }}
                  onToast={onToast}
                />
              </motion.div>
            ) : (
              <motion.div
                key={`spread-${activeBook.id}-${selectedDayKey}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="w-full"
              >
                <JournalSpreadView
                  book={activeBook}
                  currentDayKey={selectedDayKey}
                  dailyPage={currentDailyPage}
                  savedEntry={activeSavedEntry}
                  onSelectDate={(dKey) => setSelectedDayKey(dKey)}
                  onOpenMemories={() => setActiveTab('memories')}
                  onToast={onToast}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </main>
      </div>

      <DailySettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onToast={onToast}
        currentUserId={currentUserId}
      />
    </div>
  );
}
