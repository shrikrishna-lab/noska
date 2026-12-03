import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Users,
  Flame,
  Sparkles,
  AlertCircle,
  CheckCircle2,
  Plus,
  Search,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  Copy,
  Coffee,
  Zap,
  Sun,
  Target,
  Palette,
  Heart,
  Trash2,
  Edit3,
  X,
  Check,
  Calendar,
} from 'lucide-react';
import { getAuthUserId, supabase } from '../../../lib/supabase';
import { DailyPageRecord, TeamMemberCheckIn, DailyStreakRecord } from '../types';
import {
  getTeamCheckIns,
  getAllTeamCheckIns,
  submitTeamCheckIn,
  getStreak,
  parseDayKey,
  getRelativeDayKey,
  formatDayKey,
} from '../dailyStorage';

interface ExtendedCheckIn extends TeamMemberCheckIn {
  blockerResolved?: boolean;
  kudosCount?: number;
}

interface TeamDailyViewProps {
  currentDayKey: string;
  dailyPage: DailyPageRecord;
  onSelectDate: (dayKey: string) => void;
  onToast: (msg: string) => void;
  currentUserId?: string;
  currentUsername?: string;
  currentUserAvatar?: string;
  workspaceId?: string | null;
}

const TEAM_MOODS: Array<{ id: string; label: string; icon: React.ComponentType<{ size?: number; className?: string }> }> = [
  { id: 'Energized', label: 'Energized', icon: Zap },
  { id: 'Steady', label: 'Steady', icon: Sun },
  { id: 'Deep Flow', label: 'Deep Flow', icon: Target },
  { id: 'Needs Coffee', label: 'Needs Coffee', icon: Coffee },
  { id: 'Creative', label: 'Creative', icon: Palette },
  { id: 'Open to Sync', label: 'Open to Sync', icon: Users },
];

function stripLeadingEmoji(raw: string): string {
  return raw.replace(/^[\p{Emoji_Presentation}\p{Extended_Pictographic}\s]+/u, '').trim() || 'Steady';
}

export default function TeamDailyView({
  currentDayKey,
  dailyPage,
  onSelectDate,
  onToast,
  currentUserId = 'user_me',
  currentUsername = 'You',
  workspaceId = null,
}: TeamDailyViewProps) {
  const [checkIns, setCheckIns] = useState<ExtendedCheckIn[]>([]);
  const [allPastCheckIns, setAllPastCheckIns] = useState<ExtendedCheckIn[]>([]);
  const [streak, setStreak] = useState<DailyStreakRecord>(() => getStreak('team_default', 'team'));
  const [checkInModalOpen, setCheckInModalOpen] = useState(false);
  const [managerViewActive, setManagerViewActive] = useState(false);
  const [searchMember, setSearchMember] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'blockers' | 'mine'>('all');

  // Form state
  const [workingOn, setWorkingOn] = useState('');
  const [blockedOn, setBlockedOn] = useState('');
  const [memberMood, setMemberMood] = useState('Energized');

  const loadForDay = async () => {
    const localList = getTeamCheckIns(currentDayKey) as ExtendedCheckIn[];
    setCheckIns(localList);
    setAllPastCheckIns(getAllTeamCheckIns() as ExtendedCheckIn[]);
    setStreak(getStreak('team_default', 'team'));

    try {
      const authUserId = await getAuthUserId();
      if (authUserId) {
        let query = (supabase.from('team_daily_checkins' as any) as any)
          .select('*')
          .eq('entry_date', currentDayKey)
          .order('updated_at', { ascending: false });
        query = workspaceId ? query.eq('workspace_id', workspaceId) : query.is('workspace_id', null);
        const { data, error } = await query;
        if (!error && Array.isArray(data)) {
          const dbRows: ExtendedCheckIn[] = data.map((row: any) => ({
            id: row.id,
            dailyPageId: dailyPage.id,
            date: row.entry_date,
            userId: row.user_id,
            userName: row.user_name || 'Team Member',
            workingOn: row.working_on || '',
            blockedOn: row.blocked_on || '',
            blockerResolved: Boolean(row.blocker_resolved),
            mood: stripLeadingEmoji(row.mood || 'Steady'),
            kudosCount: row.kudos_count ?? 0,
            updatedAt: new Date(row.updated_at).getTime(),
          }));
          const byId = new Map<string, ExtendedCheckIn>();
          for (const c of localList) byId.set(c.id, c);
          for (const c of dbRows) byId.set(c.id, c);
          setCheckIns(Array.from(byId.values()));
        }
      }
    } catch { /* fallback to localStorage */ }
  };

  useEffect(() => {
    void loadForDay();
  }, [currentDayKey, currentUserId, workspaceId]);

  useEffect(() => {
    const myExisting = checkIns.find((c) => c.userId === currentUserId);
    if (myExisting) {
      setWorkingOn(myExisting.workingOn || '');
      setBlockedOn(myExisting.blockedOn || '');
      setMemberMood(stripLeadingEmoji(myExisting.mood || 'Energized'));
    } else {
      setWorkingOn('');
      setBlockedOn('');
      setMemberMood('Energized');
    }
  }, [checkIns, currentUserId]);

  const handleSaveCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    const saved = submitTeamCheckIn({
      dailyPageId: dailyPage.id,
      date: currentDayKey,
      userId: currentUserId,
      userName: currentUsername || 'You',
      workingOn: workingOn.trim(),
      blockedOn: blockedOn.trim(),
      mood: memberMood,
    }) as ExtendedCheckIn;

    try {
      const authUserId = await getAuthUserId();
      if (authUserId) {
        await (supabase.from('team_daily_checkins' as any) as any).upsert({
          id: saved.id,
          user_id: authUserId,
          workspace_id: workspaceId ?? null,
          entry_date: currentDayKey,
          user_name: currentUsername || 'You',
          working_on: workingOn.trim(),
          blocked_on: blockedOn.trim(),
          blocker_resolved: false,
          mood: memberMood,
          kudos_count: checkIns.find((c) => c.id === saved.id)?.kudosCount ?? saved.kudosCount ?? 0,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'id' });
      }
    } catch { /* ignore offline */ }

    await loadForDay();
    setCheckInModalOpen(false);
    onToast('Check-in shared with the team');
  };

  const handleToggleBlockerResolved = async (item: ExtendedCheckIn) => {
    if (item.userId !== currentUserId) {
      onToast('Only the check-in author can update blocker status');
      return;
    }
    const nextResolved = !item.blockerResolved;
    setCheckIns((prev) => prev.map((c) => (c.id === item.id ? { ...c, blockerResolved: nextResolved } : c)));
    try {
      await (supabase.from('team_daily_checkins' as any) as any)
        .update({ blocker_resolved: nextResolved, updated_at: new Date().toISOString() })
        .eq('id', item.id);
    } catch { /* ignore */ }
    onToast(nextResolved ? 'Blocker marked resolved' : 'Blocker reopened');
  };

  const handleKudos = async (item: ExtendedCheckIn) => {
    const nextKudos = (item.kudosCount ?? 0) + 1;
    setCheckIns((prev) => prev.map((c) => (c.id === item.id ? { ...c, kudosCount: nextKudos } : c)));
    try {
      const { data, error } = await (supabase.rpc as any)('give_team_kudos', { p_checkin_id: item.id });
      if (!error && typeof data === 'number') {
        setCheckIns((prev) => prev.map((c) => (c.id === item.id ? { ...c, kudosCount: data } : c)));
      }
    } catch { /* ignore */ }
  };

  const handleDeleteCheckIn = async (item: ExtendedCheckIn) => {
    setCheckIns((prev) => prev.filter((c) => c.id !== item.id));
    try {
      const raw = localStorage.getItem('noska_daily_team_checkins_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as TeamMemberCheckIn[];
        localStorage.setItem('noska_daily_team_checkins_v1', JSON.stringify(parsed.filter((c) => c.id !== item.id)));
      }
      await (supabase.from('team_daily_checkins' as any) as any).delete().eq('id', item.id);
    } catch { /* ignore */ }
    onToast('Check-in removed');
  };

  const myCheckIn = checkIns.find((c) => c.userId === currentUserId);

  const filteredCheckIns = useMemo(() => {
    const q = searchMember.trim().toLowerCase();
    return checkIns.filter((c) => {
      if (filterMode === 'blockers' && (!c.blockedOn?.trim() || c.blockerResolved)) return false;
      if (filterMode === 'mine' && c.userId !== currentUserId) return false;
      if (!q) return true;
      return (
        c.userName.toLowerCase().includes(q) ||
        c.workingOn.toLowerCase().includes(q) ||
        (c.blockedOn || '').toLowerCase().includes(q)
      );
    });
  }, [checkIns, filterMode, searchMember, currentUserId]);

  const memberActivityMap = useMemo(() => {
    const map = new Map<string, { lastSeenDate: string; count: number; blockers: string[] }>();
    const deduped = new Map<string, ExtendedCheckIn>();
    [...allPastCheckIns, ...checkIns].forEach((c) => {
      deduped.set(c.id, c);
    });
    deduped.forEach((c) => {
      const existing = map.get(c.userName) || { lastSeenDate: c.date, count: 0, blockers: [] };
      existing.count++;
      if (c.date > existing.lastSeenDate) existing.lastSeenDate = c.date;
      if (c.blockedOn && c.blockedOn.trim().length > 0 && !c.blockerResolved) {
        existing.blockers.push(c.blockedOn);
      }
      map.set(c.userName, existing);
    });
    return map;
  }, [allPastCheckIns, checkIns]);

  const parsedDate = parseDayKey(currentDayKey);
  const formattedDate = parsedDate.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
  const activeBlockersCount = checkIns.filter((c) => c.blockedOn?.trim() && !c.blockerResolved).length;

  return (
    <div className="w-full max-w-6xl mx-auto py-3 px-1 sm:px-4 space-y-5">
      {/* Header Card */}
      <div className="p-5 sm:p-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-xs flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="size-11 rounded-2xl bg-[var(--panel)] border border-[var(--border)] flex items-center justify-center text-[var(--text)] shrink-0">
            <Flame size={20} className="text-amber-500" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-semibold tracking-tight text-[var(--text)]">
                Team Daily Check-in Board
              </h2>
              <span className="px-2.5 py-0.5 rounded-full bg-[var(--panel)] border border-[var(--border)] text-xs font-semibold text-[var(--text)] tabular-nums">
                {streak.currentCount} Day Flow
              </span>
              {activeBlockersCount > 0 && (
                <span className="px-2.5 py-0.5 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-semibold tabular-nums">
                  {activeBlockersCount} Blocker{activeBlockersCount > 1 ? 's' : ''}
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--muted)] mt-0.5">
              {streak.currentCount > 0
                ? 'Consistent team updates synced across your workspace.'
                : 'Share what you are focused on and surface blockers early.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-0.5">
            <button
              type="button"
              onClick={() => onSelectDate(getRelativeDayKey(currentDayKey, -1))}
              className="p-1.5 rounded-lg text-[var(--secondary)] hover:text-[var(--text)] cursor-pointer"
              title="Previous day"
            >
              <ChevronLeft size={13} />
            </button>
            <button
              type="button"
              onClick={() => onSelectDate(formatDayKey())}
              className="px-2.5 py-1 rounded-lg text-xs font-medium text-[var(--text)] hover:bg-[var(--surface)] cursor-pointer flex items-center gap-1"
            >
              <Calendar size={12} />
              <span>Today</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectDate(getRelativeDayKey(currentDayKey, 1))}
              className="p-1.5 rounded-lg text-[var(--secondary)] hover:text-[var(--text)] cursor-pointer"
              title="Next day"
            >
              <ChevronRight size={13} />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setManagerViewActive((v) => !v)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer border ${
              managerViewActive
                ? 'bg-[var(--text)] text-[var(--bg)] border-transparent'
                : 'bg-[var(--panel)] hover:bg-[var(--hover)] text-[var(--text)] border-[var(--border)]'
            }`}
          >
            <TrendingUp size={13} />
            <span>{managerViewActive ? 'Hide Insights' : 'Lead Insights'}</span>
          </button>

          <button
            type="button"
            onClick={() => setCheckInModalOpen(true)}
            className="px-4 py-2 rounded-xl bg-[var(--text)] text-[var(--bg)] hover:opacity-90 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer shadow-xs"
          >
            <Plus size={14} />
            <span>{myCheckIn ? 'Update Check-in' : 'Post Check-in'}</span>
          </button>
        </div>
      </div>

      {/* Team Prompt Card */}
      <div className="p-4 rounded-2xl bg-[var(--surface)] border border-[var(--border)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="size-8 rounded-xl bg-[var(--panel)] border border-[var(--border)] text-[var(--accent)] flex items-center justify-center shrink-0">
            <Sparkles size={15} />
          </div>
          <div>
            <div className="text-[10.5px] font-semibold text-[var(--muted)] uppercase tracking-wider">
              {dailyPage.promptCategory || 'Team Momentum'}
            </div>
            <div className="text-xs sm:text-sm font-medium text-[var(--text)] mt-0.5">
              {dailyPage.promptText}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            navigator.clipboard.writeText(dailyPage.promptText);
            onToast('Prompt copied');
          }}
          className="p-1.5 rounded-lg hover:bg-[var(--hover)] text-[var(--muted)] hover:text-[var(--text)] transition cursor-pointer shrink-0"
          title="Copy prompt"
        >
          <Copy size={13} />
        </button>
      </div>

      {/* Lead Insights */}
      <AnimatePresence>
        {managerViewActive && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="p-5 rounded-2xl bg-[var(--surface)] border border-[var(--border)] space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--text)]">
                  <Users size={14} className="text-[var(--accent)]" />
                  <span>Lead Pulse & Unresolved Blockers</span>
                </div>
                <span className="text-[11px] text-[var(--muted)] tabular-nums">
                  {memberActivityMap.size} contributor{memberActivityMap.size === 1 ? '' : 's'}
                </span>
              </div>

              {memberActivityMap.size === 0 ? (
                <p className="text-xs text-[var(--muted)]">Post a check-in to start tracking team pulse and blockers.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {Array.from(memberActivityMap.entries()).map(([name, data]) => {
                    const daysDiff = Math.floor(
                      (parseDayKey(formatDayKey()).getTime() - parseDayKey(data.lastSeenDate).getTime()) / 86_400_000
                    );
                    const isQuiet = daysDiff >= 3;
                    return (
                      <div key={name} className="p-3 rounded-xl bg-[var(--panel)] border border-[var(--border)] text-xs space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-[var(--text)]">{name}</span>
                          <span className={`text-[10.5px] px-2 py-0.5 rounded-full font-medium ${
                            isQuiet
                              ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                              : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          }`}>
                            {isQuiet ? `Quiet ${daysDiff}d` : 'Active'}
                          </span>
                        </div>
                        {data.blockers.length > 0 ? (
                          <div className="text-[11px] text-rose-600 dark:text-rose-300 bg-rose-500/10 px-2.5 py-1.5 rounded-lg">
                            Blocker: {data.blockers[data.blockers.length - 1]}
                          </div>
                        ) : (
                          <div className="text-[11px] text-[var(--muted)]">No open blockers.</div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <h3 className="text-xs font-semibold text-[var(--muted)] uppercase tracking-wider mr-2">
            Check-ins for {formattedDate} ({filteredCheckIns.length})
          </h3>
          {(['all', 'blockers', 'mine'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilterMode(f)}
              className={`px-2.5 py-1 rounded-lg border text-xs font-medium capitalize transition cursor-pointer ${
                filterMode === f
                  ? 'border-[var(--text)] bg-[var(--text)] text-[var(--bg)]'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--secondary)] hover:text-[var(--text)]'
              }`}
            >
              {f === 'blockers' ? `Blockers (${activeBlockersCount})` : f === 'mine' ? 'Mine' : 'All'}
            </button>
          ))}
        </div>

        <div className="relative min-w-[200px]">
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
          <input
            type="text"
            value={searchMember}
            onChange={(e) => setSearchMember(e.target.value)}
            placeholder="Filter by member or topic..."
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] pl-8 pr-3 py-1.5 text-xs text-[var(--text)] outline-none"
          />
        </div>
      </div>

      {/* Check-in Cards or Empty State */}
      {filteredCheckIns.length === 0 ? (
        <div className="p-10 text-center rounded-2xl bg-[var(--surface)] border border-dashed border-[var(--border)] space-y-3">
          <div className="size-11 rounded-2xl bg-[var(--panel)] border border-[var(--border)] text-[var(--muted)] flex items-center justify-center mx-auto">
            <Coffee size={20} />
          </div>
          <div className="text-sm font-semibold text-[var(--text)]">
            No check-ins posted yet for {formattedDate}
          </div>
          <p className="text-xs text-[var(--muted)] max-w-sm mx-auto">
            Share what you are working on today or flag any blockers for your team.
          </p>
          <button
            type="button"
            onClick={() => setCheckInModalOpen(true)}
            className="px-4 py-2 rounded-xl bg-[var(--text)] text-[var(--bg)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:opacity-90"
          >
            <Plus size={14} />
            <span>Post First Check-in</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredCheckIns.map((item) => {
            const moodMeta = TEAM_MOODS.find((m) => m.id === stripLeadingEmoji(item.mood)) || TEAM_MOODS[1];
            const MoodIcon = moodMeta.icon;
            const initials = item.userName
              .split(' ')
              .map((n) => n[0])
              .join('')
              .slice(0, 2)
              .toUpperCase();
            const isOwn = item.userId === currentUserId;

            return (
              <motion.div
                key={item.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="p-5 rounded-2xl bg-[var(--surface)] border border-[var(--border)] shadow-xs flex flex-col justify-between gap-4 hover:border-[var(--muted)]/50 transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between pb-3 border-b border-[var(--border)]/60">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="size-8 rounded-full bg-[var(--panel)] border border-[var(--border)] flex items-center justify-center text-xs font-bold text-[var(--text)] shrink-0">
                        {initials || 'TM'}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[var(--text)] truncate">{item.userName}</div>
                        <div className="text-[10.5px] text-[var(--muted)] tabular-nums">
                          {new Date(item.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </div>
                    </div>

                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--panel)] border border-[var(--border)] text-[11px] font-medium text-[var(--secondary)] shrink-0">
                      <MoodIcon size={11} />
                      <span>{moodMeta.label}</span>
                    </span>
                  </div>

                  <div className="space-y-1">
                    <div className="text-[10.5px] font-semibold text-[var(--muted)] uppercase tracking-wider flex items-center gap-1.5">
                      <CheckCircle2 size={11} className="text-emerald-500" />
                      <span>Working on</span>
                    </div>
                    <p className="text-xs text-[var(--text)] leading-relaxed bg-[var(--panel)] p-2.5 rounded-xl border border-[var(--border)]/60">
                      {item.workingOn || 'No specific focus noted'}
                    </p>
                  </div>

                  {item.blockedOn && item.blockedOn.trim().length > 0 && (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <span className={`text-[10.5px] font-semibold uppercase tracking-wider flex items-center gap-1 ${
                          item.blockerResolved ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'
                        }`}>
                          <AlertCircle size={11} />
                          <span>{item.blockerResolved ? 'Resolved Blocker' : 'Blocked on'}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleToggleBlockerResolved(item)}
                          className="text-[10.5px] font-medium text-[var(--muted)] hover:text-[var(--text)] cursor-pointer flex items-center gap-1"
                        >
                          <Check size={10} />
                          <span>{item.blockerResolved ? 'Reopen' : 'Resolve'}</span>
                        </button>
                      </div>
                      <p className={`text-xs p-2.5 rounded-xl border leading-relaxed ${
                        item.blockerResolved
                          ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-700 dark:text-emerald-300 line-through opacity-75'
                          : 'bg-rose-500/10 border-rose-500/20 text-rose-700 dark:text-rose-300'
                      }`}>
                        {item.blockedOn}
                      </p>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-[var(--border)]/60">
                  <button
                    type="button"
                    onClick={() => void handleKudos(item)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--panel)] hover:bg-[var(--hover)] px-2.5 py-1 text-[11px] font-medium text-[var(--text)] cursor-pointer"
                  >
                    <Heart size={11} className={(item.kudosCount ?? 0) > 0 ? 'text-rose-500 fill-rose-500' : 'text-[var(--muted)]'} />
                    <span className="tabular-nums">{item.kudosCount ?? 0}</span>
                  </button>

                  {isOwn && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setCheckInModalOpen(true)}
                        className="p-1.5 rounded-lg text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                        title="Edit check-in"
                      >
                        <Edit3 size={12} />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteCheckIn(item)}
                        className="p-1.5 rounded-lg text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer"
                        title="Delete check-in"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Post / Edit Check-in Modal */}
      <AnimatePresence>
        {checkInModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
            onClick={() => setCheckInModalOpen(false)}
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg p-6 rounded-2xl bg-[var(--surface)] border border-[var(--border)] shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between pb-3 border-b border-[var(--border)]">
                <div className="flex items-center gap-2.5">
                  <Sparkles size={16} className="text-[var(--accent)]" />
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--text)]">Team Daily Check-in</h3>
                    <p className="text-xs text-[var(--muted)]">
                      Share your focus and any blockers for {formattedDate}.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setCheckInModalOpen(false)}
                  className="p-1 rounded-lg text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                >
                  <X size={15} />
                </button>
              </div>

              <form onSubmit={handleSaveCheckIn} className="space-y-3.5 text-xs">
                <div>
                  <label className="block font-semibold text-[var(--text)] mb-1">
                    What are you working on today?
                  </label>
                  <textarea
                    value={workingOn}
                    onChange={(e) => setWorkingOn(e.target.value)}
                    placeholder="Focusing on core architecture, client deliverables, review..."
                    rows={3}
                    autoFocus
                    className="w-full px-3 py-2 rounded-xl bg-[var(--panel)] border border-[var(--border)] text-xs text-[var(--text)] placeholder:text-[var(--muted)] outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-rose-500 mb-1 flex items-center gap-1">
                    <AlertCircle size={12} />
                    <span>Anything blocking you? (Optional)</span>
                  </label>
                  <input
                    type="text"
                    value={blockedOn}
                    onChange={(e) => setBlockedOn(e.target.value)}
                    placeholder="Waiting on API keys, PR review, or design clarification..."
                    className="w-full px-3 py-2 rounded-xl bg-[var(--panel)] border border-[var(--border)] text-xs text-[var(--text)] placeholder:text-[var(--muted)] outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[var(--text)] mb-1.5">
                    Today's Mood & Energy
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {TEAM_MOODS.map((m) => {
                      const Icon = m.icon;
                      const active = memberMood === m.id;
                      return (
                        <button
                          type="button"
                          key={m.id}
                          onClick={() => setMemberMood(m.id)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs cursor-pointer transition ${
                            active
                              ? 'bg-[var(--text)] text-[var(--bg)] border-transparent font-semibold'
                              : 'bg-[var(--panel)] text-[var(--secondary)] border-[var(--border)] hover:text-[var(--text)]'
                          }`}
                        >
                          <Icon size={12} />
                          <span>{m.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border)]">
                  <button
                    type="button"
                    onClick={() => setCheckInModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-[var(--muted)] hover:text-[var(--text)] transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-[var(--text)] text-[var(--bg)] font-semibold hover:opacity-90 transition cursor-pointer"
                  >
                    Save & Share Check-in
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
