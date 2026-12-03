import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Settings, Shield, Flame, BookOpen, Download, RotateCcw } from 'lucide-react';
import { DailyMode, DailySettings } from '../types';
import { getDailySettings, saveDailySettings } from '../dailyStorage';
import { loadJournalBooks, loadJournalEntries } from '../journalDb';

interface DailySettingsModalProps {
  open: boolean;
  onClose: () => void;
  onToast: (msg: string) => void;
  currentUserId?: string;
}

export default function DailySettingsModal({
  open,
  onClose,
  onToast,
  currentUserId,
}: DailySettingsModalProps) {
  const [settings, setSettings] = useState<DailySettings>(() => getDailySettings());

  useEffect(() => {
    if (open) setSettings(getDailySettings());
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const updateSetting = (patch: Partial<DailySettings>, toastMsg?: string) => {
    const updated = saveDailySettings(patch);
    setSettings(updated);
    if (toastMsg) onToast(toastMsg);
  };

  const handleExportAll = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      books: loadJournalBooks(currentUserId),
      entries: loadJournalEntries(undefined, currentUserId),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `noska-journal-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('Journal backup downloaded');
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
      >
        <motion.div
          initial={{ scale: 0.96, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.96, opacity: 0 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-lg p-6 rounded-2xl bg-[var(--surface)] border border-[var(--border)] shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto"
        >
          {/* Header */}
          <div className="flex items-center justify-between pb-3 border-b border-[var(--border)]">
            <div className="flex items-center gap-2.5">
              <div className="size-8 rounded-xl bg-[var(--panel)] border border-[var(--border)] text-[var(--text)] flex items-center justify-center">
                <Settings size={15} />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-[var(--text)]">Journal & Daily Settings</h3>
                <p className="text-xs text-[var(--muted)]">
                  Configure streak rules, entry locking, default mode, and backups.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close settings"
              className="p-1.5 rounded-xl hover:bg-[var(--hover)] text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>

          <div className="space-y-3.5 text-xs">
            {/* 1. Default Mode */}
            <div className="p-3.5 rounded-2xl bg-[var(--panel)] border border-[var(--border)] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <BookOpen size={14} className="text-[var(--accent)] shrink-0" />
                <div>
                  <div className="font-semibold text-[var(--text)]">Default Opening View</div>
                  <div className="text-[11px] text-[var(--muted)]">Choose whether Journal opens on Personal or Team.</div>
                </div>
              </div>
              <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface)] p-0.5 shrink-0">
                {(['personal', 'team'] as DailyMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => updateSetting({ defaultMode: m }, `Default view set to ${m}`)}
                    className={`px-2.5 py-1 rounded-lg capitalize font-medium cursor-pointer transition ${
                      settings.defaultMode === m
                        ? 'bg-[var(--text)] text-[var(--bg)]'
                        : 'text-[var(--muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            {/* 2. Grace Period / Lock Past Days */}
            <div className="p-3.5 rounded-2xl bg-[var(--panel)] border border-[var(--border)] space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-semibold text-[var(--text)]">
                  <Shield size={14} className="text-[var(--accent)]" />
                  <span>Lock Past Entries (Grace Period)</span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateSetting(
                      { gracePeriodEnabled: !settings.gracePeriodEnabled },
                      !settings.gracePeriodEnabled ? 'Grace period lock enabled' : 'Retroactive editing enabled'
                    )
                  }
                  className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors cursor-pointer ${
                    settings.gracePeriodEnabled ? 'bg-[var(--text)]' : 'bg-zinc-300 dark:bg-zinc-700'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-[var(--bg)] transition-transform ${
                      settings.gracePeriodEnabled ? 'translate-x-4.5' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
              <p className="text-[11px] text-[var(--muted)]">
                {settings.gracePeriodEnabled
                  ? `Past entries lock after ${settings.gracePeriodDays} day${settings.gracePeriodDays > 1 ? 's' : ''} to keep habit records honest.`
                  : 'Past entries can be edited retroactively at any time.'}
              </p>
              {settings.gracePeriodEnabled && (
                <div className="flex items-center gap-1.5 pt-1">
                  <span className="text-[11px] text-[var(--muted)] mr-1">Grace window:</span>
                  {[1, 2, 3].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => updateSetting({ gracePeriodDays: d }, `Grace window set to ${d}d`)}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium cursor-pointer ${
                        settings.gracePeriodDays === d
                          ? 'bg-[var(--text)] text-[var(--bg)] border-transparent'
                          : 'bg-[var(--surface)] text-[var(--secondary)] border-[var(--border)]'
                      }`}
                    >
                      {d} {d === 1 ? 'day' : 'days'}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* 3. Streak Qualifying Activity */}
            <div className="p-3.5 rounded-2xl bg-[var(--panel)] border border-[var(--border)] space-y-2.5">
              <div className="flex items-center gap-2 font-semibold text-[var(--text)]">
                <Flame size={14} className="text-amber-500" />
                <span>Streak Qualifying Activity</span>
              </div>
              <div className="space-y-1.5">
                {[
                  { id: 'flexible', label: 'Flexible: Writing a reflection OR completing a task (Recommended)' },
                  { id: 'reflection_only', label: 'Reflection only: Writing in the reflection area' },
                  { id: 'tasks_only', label: 'Action only: Completing at least 1 task' },
                ].map((opt) => {
                  const selected = settings.qualifyingActivity === opt.id;
                  return (
                    <button
                      type="button"
                      key={opt.id}
                      onClick={() => updateSetting({ qualifyingActivity: opt.id as DailySettings['qualifyingActivity'] }, 'Streak criteria updated')}
                      className={`w-full flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition cursor-pointer ${
                        selected
                          ? 'bg-[var(--surface)] border-[var(--text)] text-[var(--text)] font-semibold'
                          : 'border-[var(--border)] text-[var(--secondary)] hover:bg-[var(--hover)]'
                      }`}
                    >
                      <div className={`size-3.5 rounded-full border flex items-center justify-center shrink-0 ${
                        selected ? 'border-[var(--text)] bg-[var(--text)]' : 'border-[var(--muted)]'
                      }`}>
                        {selected && <div className="size-1.5 rounded-full bg-[var(--bg)]" />}
                      </div>
                      <span className="text-[11px] leading-tight">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4. Next-Morning Recap */}
            <div className="p-3.5 rounded-2xl bg-[var(--panel)] border border-[var(--border)] flex items-center justify-between gap-3">
              <div>
                <div className="font-semibold text-[var(--text)]">Next-Morning Recap Banner</div>
                <div className="text-[11px] text-[var(--muted)] mt-0.5">
                  Display a summary of yesterday's wins upon opening.
                </div>
              </div>
              <button
                type="button"
                onClick={() => updateSetting({ showNextMorningRecap: !settings.showNextMorningRecap })}
                className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors cursor-pointer shrink-0 ${
                  settings.showNextMorningRecap ? 'bg-[var(--text)]' : 'bg-zinc-300 dark:bg-zinc-700'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-[var(--bg)] transition-transform ${
                    settings.showNextMorningRecap ? 'translate-x-4.5' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-3 border-t border-[var(--border)] flex-wrap">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportAll}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--border)] bg-[var(--panel)] hover:bg-[var(--hover)] text-xs font-medium text-[var(--text)] cursor-pointer"
              >
                <Download size={12} />
                <span>Backup JSON</span>
              </button>
              {settings.dismissedRecapDates.length > 0 && (
                <button
                  type="button"
                  onClick={() => updateSetting({ dismissedRecapDates: [] }, 'Recap history reset')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--border)] bg-[var(--panel)] hover:bg-[var(--hover)] text-xs font-medium text-[var(--secondary)] cursor-pointer"
                >
                  <RotateCcw size={12} />
                  <span>Reset Recaps</span>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-[var(--text)] text-[var(--bg)] text-xs font-semibold hover:opacity-90 cursor-pointer"
            >
              Done
            </button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
