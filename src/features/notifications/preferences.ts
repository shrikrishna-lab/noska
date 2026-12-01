import { notificationClient } from './api';
import type { NotificationPreferences, PageNotificationMode } from './types';

const PREFERENCE_COLUMNS =
  'user_id,timezone,enabled,in_app_enabled,desktop_enabled,desktop_preview,desktop_sound,desktop_when_focused,quiet_hours_enabled,category_settings,push_enabled,email_enabled,quiet_hours_start,quiet_hours_end';

export const PREFERENCES_TIMEOUT_MS = 5000;
const PREFS_CACHE_PREFIX = 'noska_notif_prefs_v1:';

export function defaultPreferences(userId: string): NotificationPreferences {
  return {
    user_id: userId,
    enabled: true,
    in_app_enabled: true,
    desktop_enabled: true,
    desktop_preview: true,
    desktop_sound: true,
    desktop_when_focused: false,
    push_enabled: false,
    email_enabled: false,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    quiet_hours_enabled: false,
    quiet_hours_start: '22:00',
    quiet_hours_end: '08:00',
    category_settings: {},
  };
}

export function readCachedPreferences(userId: string): NotificationPreferences | null {
  if (!userId || typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(`${PREFS_CACHE_PREFIX}${userId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<NotificationPreferences>;
    if (!parsed || typeof parsed !== 'object') return null;
    return { ...defaultPreferences(userId), ...parsed, user_id: userId };
  } catch {
    return null;
  }
}

export function writeCachedPreferences(userId: string, prefs: NotificationPreferences): void {
  if (!userId || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(`${PREFS_CACHE_PREFIX}${userId}`, JSON.stringify(prefs));
  } catch {
    // ignore storage quota errors
  }
}

export async function loadPreferences(
  userId: string,
  options?: { timeoutMs?: number },
): Promise<NotificationPreferences> {
  const timeoutMs = options?.timeoutMs ?? PREFERENCES_TIMEOUT_MS;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error('Loading notification preferences timed out. Please retry.'));
    }, timeoutMs);
  });

  try {
    const queryPromise = notificationClient
      .from('notification_preferences')
      .select(PREFERENCE_COLUMNS)
      .eq('user_id', userId)
      .maybeSingle();

    const { data, error } = await Promise.race([queryPromise, timeoutPromise]);
    if (error) throw error;
    const merged = { ...defaultPreferences(userId), ...data };
    writeCachedPreferences(userId, merged);
    return merged;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

export async function savePreferences(
  userId: string,
  patch: Partial<NotificationPreferences>,
): Promise<NotificationPreferences> {
  if (patch.timezone) new Intl.DateTimeFormat('en', { timeZone: patch.timezone }).format();
  const { data, error } = await notificationClient
    .from('notification_preferences')
    .upsert({ ...patch, user_id: userId }, { onConflict: 'user_id' })
    .select(PREFERENCE_COLUMNS)
    .single();
  if (error) throw error;
  writeCachedPreferences(userId, data);
  window.dispatchEvent(new CustomEvent('noska:notification-preferences-changed'));
  return data;
}

export async function loadPagePreference(userId: string, pageId: string): Promise<PageNotificationMode> {
  const { data, error } = await notificationClient
    .from('notification_page_preferences')
    .select('mode')
    .eq('user_id', userId)
    .eq('page_id', pageId)
    .maybeSingle();
  if (error) throw error;
  return data?.mode || 'all';
}

export async function savePagePreference(userId: string, pageId: string, mode: PageNotificationMode) {
  const { error } = await notificationClient
    .from('notification_page_preferences')
    .upsert({ user_id: userId, page_id: pageId, mode }, { onConflict: 'user_id,page_id' });
  if (error) throw error;
}
