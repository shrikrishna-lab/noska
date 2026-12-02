import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bell, Mail, Monitor, Moon, Smartphone, Check, RotateCw, Sparkles, Shield } from 'lucide-react';
import { useNotificationPlatform } from './Provider';
import { loadPreferences, readCachedPreferences, savePreferences } from './preferences';
import { deliveryCapabilities, enableWebPush, requestDesktopPermission, revokeWebPush } from './delivery';
import type { NotificationPreferences } from './types';
import { getDesktopPreferences, updateDesktopPreferences, type DesktopPreferences } from '../../lib/desktopNotificationLifecycle';
import { NotificationsSettingsSkeleton } from '../../components/ui/NoskaSkeletons';

function ToggleSwitch({
  checked,
  disabled,
  onChange,
  label,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-10 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
        checked
          ? 'bg-neutral-900 dark:bg-white'
          : 'bg-black/15 dark:bg-white/15'
      }`}
    >
      <motion.span
        layout
        transition={{ type: 'spring', stiffness: 520, damping: 34 }}
        className={`block h-5 w-5 rounded-full shadow-sm ${
          checked
            ? 'ml-auto bg-white dark:bg-neutral-900'
            : 'mr-auto bg-white dark:bg-neutral-200'
        }`}
      />
    </button>
  );
}

const ACTIVITY_META: Record<string, { label: string; hint: string }> = {
  mention: { label: 'Mentions', hint: 'When someone @mentions you in a page or comment' },
  reply: { label: 'Replies', hint: 'Responses to your comment threads' },
  comment: { label: 'Comments', hint: 'New comments on pages you own or follow' },
  invite: { label: 'Invites', hint: 'Workspace and page collaboration invitations' },
  assignment: { label: 'Assignments', hint: 'Tasks or items assigned to you' },
  reminder: { label: 'Reminders', hint: 'Scheduled due-date and reminder alerts' },
  system: { label: 'System', hint: 'Security, sync, and workspace status notices' },
};

const DESKTOP_LIFECYCLE_LABELS: Record<keyof DesktopPreferences, { label: string; hint: string }> = {
  closeToTray: { label: 'Keep running in tray when closed', hint: 'Receive real-time alerts even when the window is closed' },
  autostart: { label: 'Start at login', hint: 'Launch Noska automatically when you sign in to your computer' },
  launchMinimized: { label: 'Launch minimized', hint: 'Start quietly in the system tray' },
  notificationsPaused: { label: 'Pause notifications on this device', hint: 'Temporarily silence desktop alerts on this machine' },
};

export default function NotificationSettings() {
  const { userId, error: platformError } = useNotificationPlatform();
  const retryIdentity = () => {
    window.dispatchEvent(new Event('online'));
    setReload((value) => value + 1);
  };
  const identity = useRef(userId);
  identity.current = userId;
  const [preferences, setPreferences] = useState<NotificationPreferences | null>(null);
  const [desktop, setDesktop] = useState<DesktopPreferences | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    setError('');
    setSaved(false);
    if (userId) {
      const cached = readCachedPreferences(userId);
      setPreferences(cached);
      let settled = false;
      const timeoutId = window.setTimeout(() => {
        if (!active || settled) return;
        if (!cached) {
          setError('Notification preferences timed out while loading. Please retry.');
        }
      }, 5000);
      void loadPreferences(userId)
        .then((value) => {
          settled = true;
          window.clearTimeout(timeoutId);
          if (active) setPreferences(value);
        })
        .catch((err) => {
          settled = true;
          window.clearTimeout(timeoutId);
          if (active && !cached) {
            setError(err instanceof Error ? err.message : 'Could not load notification preferences.');
          }
        });
      return () => {
        active = false;
        window.clearTimeout(timeoutId);
      };
    } else {
      setPreferences(null);
    }
    void Promise.race([
      getDesktopPreferences(),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 3000)),
    ])
      .then((value) => {
        if (active) setDesktop(value);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [userId, reload]);

  const save = async (patch: Partial<NotificationPreferences>) => {
    if (!userId || busy || !preferences) return;
    const previous = preferences;
    setBusy(true);
    setError('');
    setSaved(false);
    setPreferences({ ...previous, ...patch });
    try {
      const result = await savePreferences(userId, patch);
      if (identity.current === userId) {
        setPreferences({ ...previous, ...result });
        setSaved(true);
      }
    } catch {
      if (identity.current === userId) {
        setPreferences(previous);
        setError('Preferences were not saved. Previous settings restored.');
      }
    } finally {
      if (identity.current === userId) setBusy(false);
    }
  };

  const capability = deliveryCapabilities();
  const gesture = async (channel: 'desktop' | 'push', enable: boolean) => {
    if (!userId || busy) return;
    setBusy(true);
    setError('');
    setSaved(false);
    try {
      if (channel === 'desktop' && enable && !(await requestDesktopPermission())) {
        throw new Error('Desktop notification permission was not granted.');
      }
      if (channel === 'push') {
        if (enable) await enableWebPush(userId, () => identity.current === userId);
        else await revokeWebPush(userId);
      }
      if (identity.current !== userId) return;
      const next = await savePreferences(
        userId,
        channel === 'desktop' ? { desktop_enabled: enable } : { push_enabled: enable },
      );
      if (identity.current === userId) {
        setPreferences(next);
        setSaved(true);
      }
    } catch (reason) {
      if (identity.current === userId) {
        setError(reason instanceof Error ? reason.message : 'Delivery setting could not be saved.');
      }
    } finally {
      if (identity.current === userId) setBusy(false);
    }
  };

  const renderToggleRow = (
    key: 'enabled' | 'in_app_enabled' | 'desktop_preview' | 'desktop_sound' | 'desktop_when_focused' | 'quiet_hours_enabled',
    label: string,
    hint?: string,
  ) => (
    <div className="flex items-center justify-between gap-4 py-2.5">
      <div className="min-w-0">
        <p className="text-[13px] font-medium text-[var(--text)]">{label}</p>
        {hint && <p className="text-[11px] text-[var(--muted)] mt-0.5">{hint}</p>}
      </div>
      <ToggleSwitch
        label={label}
        checked={preferences?.[key] ?? false}
        disabled={busy}
        onChange={(next) => void save({ [key]: next })}
      />
    </div>
  );

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: 'easeOut' }}
      className="max-w-2xl space-y-5 p-6 text-sm text-[var(--text)]"
    >
      <header className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">Notifications</h2>
          <p className="mt-1 text-xs text-[var(--muted)]">
            Real-time alerts across Inbox, native desktop toasts, and required email updates.
          </p>
        </div>
        <AnimatePresence mode="wait">
          {busy ? (
            <motion.span
              key="saving"
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.94 }}
              role="status"
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--muted)]"
            >
              <RotateCw size={11} className="animate-spin" />
              Saving…
            </motion.span>
          ) : saved ? (
            <motion.span
              key="saved"
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.94 }}
              role="status"
              className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400"
            >
              <Check size={11} />
              Saved
            </motion.span>
          ) : (
            <span key="idle" role="status" className="sr-only" />
          )}
        </AnimatePresence>
      </header>

      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            role="alert"
            className="flex items-center justify-between gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-600 dark:text-rose-400"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setReload((value) => value + 1)}
              className="shrink-0 rounded-lg bg-rose-500/15 px-2.5 py-1 font-semibold hover:bg-rose-500/25 transition-colors cursor-pointer"
            >
              Retry
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {!preferences ? (
        platformError || error ? (
          <div role="alert" className="rounded-2xl border border-[var(--border)] bg-[var(--surface)]/50 p-5 text-xs space-y-2">
            <p className="font-medium text-[var(--text)]">{platformError || error}</p>
            <button
              type="button"
              onClick={retryIdentity}
              className="rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 px-3 py-1.5 font-semibold cursor-pointer"
            >
              Retry connection
            </button>
          </div>
        ) : userId ? (
          <NotificationsSettingsSkeleton />
        ) : (
          <div role="status" className="rounded-2xl border border-[var(--border)] bg-[var(--surface)]/40 p-6 text-center text-xs text-[var(--muted)]">
            Sign in to manage notifications.
          </div>
        )
      ) : (
        <div className="space-y-4">
          {/* General Card */}
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.03 }}
            className="rounded-2xl border border-[var(--border)] bg-[var(--surface)]/50 px-4 py-2 divide-y divide-[var(--border)]"
          >
            <div className="flex items-center gap-2 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
              <Bell size={12} />
              <span>General</span>
            </div>
            {renderToggleRow('enabled', 'Enable notifications', 'Master switch for all notification channels')}
            {renderToggleRow('in_app_enabled', 'Show new events in Inbox', 'Stream live updates into your workspace Inbox')}
          </motion.div>

          {/* Activity Categories Card */}
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.06 }}
            className="rounded-2xl border border-[var(--border)] bg-[var(--surface)]/50 px-4 py-2 divide-y divide-[var(--border)]"
          >
            <div className="flex items-center gap-2 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
              <Sparkles size={12} />
              <span>Activity Channels</span>
            </div>
            {(['mention', 'reply', 'comment', 'invite', 'assignment', 'reminder', 'system'] as const).map((category) => {
              const meta = ACTIVITY_META[category];
              const checked = preferences.category_settings[category] !== false;
              return (
                <div key={category} className="flex items-center justify-between gap-4 py-2.5">
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium text-[var(--text)]">{meta.label}</p>
                    <p className="text-[11px] text-[var(--muted)] mt-0.5">{meta.hint}</p>
                  </div>
                  <ToggleSwitch
                    label={meta.label}
                    checked={checked}
                    disabled={busy}
                    onChange={(next) =>
                      void save({
                        category_settings: { ...preferences.category_settings, [category]: next },
                      })
                    }
                  />
                </div>
              );
            })}
          </motion.div>

          {/* Delivery Channels Card */}
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.09 }}
            className="rounded-2xl border border-[var(--border)] bg-[var(--surface)]/50 px-4 py-3 space-y-3"
          >
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
              <Monitor size={12} />
              <span>Delivery</span>
            </div>

            <div className="flex items-center justify-between gap-4 rounded-xl border border-[var(--border)] bg-[var(--panel)]/60 p-3">
              <div className="min-w-0">
                <p className="text-[13px] font-semibold">Desktop notifications</p>
                <p className="text-[11px] text-[var(--muted)] mt-0.5">
                  Works while Noska is running or in tray. Clicking a toast on Windows opens the destination.
                </p>
              </div>
              <button
                type="button"
                disabled={busy || !capability.find((c) => c.channel === 'desktop')?.available}
                onClick={() => void gesture('desktop', !preferences.desktop_enabled)}
                className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer disabled:opacity-40 ${
                  preferences.desktop_enabled
                    ? 'border border-[var(--border)] hover:bg-black/5 dark:hover:bg-white/5'
                    : 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900'
                }`}
              >
                {preferences.desktop_enabled ? 'Disable' : 'Enable'}
              </button>
            </div>

            <div className="divide-y divide-[var(--border)]">
              {renderToggleRow('desktop_preview', 'Show notification content in desktop previews')}
              {renderToggleRow('desktop_sound', 'Desktop notification sound')}
              {renderToggleRow('desktop_when_focused', 'Notify while Noska is focused')}
            </div>

            <div className="flex items-center justify-between gap-4 border-t border-[var(--border)] pt-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <Mail size={15} className="mt-0.5 shrink-0 text-[var(--muted)]" />
                <div>
                  <p className="text-[13px] font-medium">Email (required activity only)</p>
                  <p className="text-[11px] text-[var(--muted)] mt-0.5">
                    Notion-style: emails only for unread mentions, replies, comments, invites, and assignments.
                  </p>
                </div>
              </div>
              <ToggleSwitch
                label="Email (required activity only)"
                checked={preferences.email_enabled}
                disabled={busy}
                onChange={(next) => void save({ email_enabled: next })}
              />
            </div>

            <div className="flex items-center justify-between gap-4 border-t border-[var(--border)] pt-3">
              <div className="min-w-0">
                <p className="text-[13px] font-medium">Browser Web Push</p>
                <p className="text-[11px] text-[var(--muted)] mt-0.5">
                  Best-effort browser push when configured with a server VAPID key.
                </p>
              </div>
              <button
                type="button"
                disabled={busy || (!preferences.push_enabled && !capability.find((c) => c.channel === 'push')?.available)}
                onClick={() => void gesture('push', !preferences.push_enabled)}
                className="shrink-0 rounded-xl border border-[var(--border)] px-3 py-1.5 text-xs font-semibold disabled:opacity-40 cursor-pointer hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
              >
                {preferences.push_enabled ? 'Revoke' : 'Enable'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-4 border-t border-[var(--border)] pt-3 opacity-55">
              <div className="flex items-center gap-2.5">
                <Smartphone size={14} className="text-[var(--muted)]" />
                <span className="text-[12.5px]">Native mobile push</span>
              </div>
              <span className="rounded-full border border-[var(--border)] px-2 py-0.5 text-[10px] font-medium text-[var(--muted)]">
                Coming soon
              </span>
            </div>
          </motion.div>

          {/* Quiet Hours Card */}
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.12 }}
            className="rounded-2xl border border-[var(--border)] bg-[var(--surface)]/50 px-4 py-3 space-y-2"
          >
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
              <Moon size={12} />
              <span>Quiet Hours</span>
            </div>
            {renderToggleRow('quiet_hours_enabled', 'Pause delivery during quiet hours', 'Defer desktop, push, and email alerts overnight')}
            <AnimatePresence initial={false}>
              {preferences.quiet_hours_enabled && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.18 }}
                  className="overflow-hidden pt-2 space-y-3 border-t border-[var(--border)]"
                >
                  <label className="flex items-center justify-between gap-3 text-xs">
                    <span className="text-[var(--muted)] font-medium">Time zone</span>
                    <input
                      key={preferences.timezone}
                      defaultValue={preferences.timezone}
                      onBlur={(e) => {
                        if (e.target.value !== preferences.timezone) void save({ timezone: e.target.value });
                      }}
                      className="w-48 rounded-xl border border-[var(--border)] bg-transparent px-3 py-1.5 text-xs outline-none focus:border-neutral-400"
                    />
                  </label>
                  <div className="flex items-center gap-4 text-xs">
                    <label className="flex items-center gap-2">
                      <span className="text-[var(--muted)]">From</span>
                      <input
                        type="time"
                        value={preferences.quiet_hours_start?.slice(0, 5) || '22:00'}
                        onChange={(e) => void save({ quiet_hours_start: e.target.value })}
                        className="rounded-xl border border-[var(--border)] bg-transparent px-2.5 py-1 text-xs outline-none"
                      />
                    </label>
                    <label className="flex items-center gap-2">
                      <span className="text-[var(--muted)]">Until</span>
                      <input
                        type="time"
                        value={preferences.quiet_hours_end?.slice(0, 5) || '08:00'}
                        onChange={(e) => void save({ quiet_hours_end: e.target.value })}
                        className="rounded-xl border border-[var(--border)] bg-transparent px-2.5 py-1 text-xs outline-none"
                      />
                    </label>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </div>
      )}

      {desktop && (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="rounded-2xl border border-[var(--border)] bg-[var(--surface)]/50 px-4 py-2 divide-y divide-[var(--border)]"
        >
          <div className="flex items-center gap-2 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
            <Shield size={12} />
            <span>Desktop Lifecycle</span>
          </div>
          {(['closeToTray', 'autostart', 'launchMinimized', 'notificationsPaused'] as const).map((key) => {
            const meta = DESKTOP_LIFECYCLE_LABELS[key];
            return (
              <div key={key} className="flex items-center justify-between gap-4 py-2.5">
                <div className="min-w-0">
                  <p className="text-[13px] font-medium text-[var(--text)]">{meta.label}</p>
                  <p className="text-[11px] text-[var(--muted)] mt-0.5">{meta.hint}</p>
                </div>
                <ToggleSwitch
                  label={meta.label}
                  checked={desktop[key]}
                  disabled={busy}
                  onChange={(next) => {
                    setBusy(true);
                    setError('');
                    void updateDesktopPreferences({ [key]: next })
                      .then((value) => {
                        if (value) setDesktop(value);
                      })
                      .catch(() => setError('Desktop preference could not be saved.'))
                      .finally(() => setBusy(false));
                  }}
                />
              </div>
            );
          })}
        </motion.div>
      )}
    </motion.section>
  );
}
