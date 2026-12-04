/**
 * Shared Inbox reminder store with Supabase DB sync (`public.reminders`)
 * and email delivery (`reminder-email` Edge Function).
 */
import { getAuthUserId, isUuid, supabase } from "./supabase";

const fromReminders = () => supabase.from("reminders" as any) as any;

export const REMINDER_STORAGE_KEY = "noska_inbox_reminders";
export const REMINDERS_CHANGED_EVENT = "noska:reminders-changed";

export interface InboxReminder {
  id: string;
  text: string;
  /** Optional due date (ISO string or human-readable). */
  date?: string;
  priority?: "high" | "medium" | "low";
  dismissed?: boolean;
  pageId?: string;
  pageTitle?: string;
  createdAt?: string;
  /** Whether to also send an email notification when due / requested */
  emailNotify?: boolean;
  emailRecipient?: string;
  emailSentAt?: string;
  /** Timestamp when web/desktop notification already fired */
  notifiedAt?: string;
  /** Optional Supabase public.reminders UUID */
  dbId?: string;
}

export function loadReminders(): InboxReminder[] {
  try {
    const data = localStorage.getItem(REMINDER_STORAGE_KEY);
    const parsed = data ? JSON.parse(data) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

let reminderSyncGeneration = 0;
const pendingReminderInserts = new Map<string, Promise<string | null>>();

export function saveReminders(reminders: InboxReminder[]): void {
  reminderSyncGeneration++;
  try {
    localStorage.setItem(REMINDER_STORAGE_KEY, JSON.stringify(reminders));
  } catch { /* storage full/unavailable */ }
  notifyRemindersChanged();
}

function notifyRemindersChanged(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(REMINDERS_CHANGED_EVENT));
  }
}

/** Subscribe to external reminder changes (storage event + in-app event). */
export function subscribeReminders(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === REMINDER_STORAGE_KEY) callback();
  };
  window.addEventListener(REMINDERS_CHANGED_EVENT, callback);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(REMINDERS_CHANGED_EVENT, callback);
    window.removeEventListener("storage", onStorage);
  };
}

export async function syncReminderToDb(reminder: InboxReminder): Promise<string | null> {
  const userId = await getAuthUserId();
  if (!userId) return null;
  const remindAt = reminder.date ? new Date(reminder.date) : new Date(Date.now() + 3600_000);
  if (isNaN(remindAt.getTime())) return null;
  try {
    if (reminder.dbId) {
      if (reminder.dismissed) {
        let delQ = fromReminders().delete().eq("id", reminder.dbId);
        if (isUuid(userId)) delQ = delQ.eq("user_id", userId);
        await delQ;
        return null;
      }
      let updQ = fromReminders()
        .update({
          title: reminder.text.slice(0, 200),
          body: reminder.pageTitle ? `Page: ${reminder.pageTitle}` : "",
          remind_at: remindAt.toISOString(),
          page_id: reminder.pageId ?? null,
          priority: reminder.priority || "medium",
          email_notify: Boolean(reminder.emailNotify),
        })
        .eq("id", reminder.dbId);
      if (isUuid(userId)) updQ = updQ.eq("user_id", userId);
      await updQ;
      return reminder.dbId;
    } else if (!reminder.dismissed) {
      const existingPending = pendingReminderInserts.get(reminder.id);
      if (existingPending) return await existingPending;

      const insertPromise = (async (): Promise<string | null> => {
        const { data, error } = await fromReminders()
          .insert({
            ...(isUuid(userId) ? { user_id: userId } : {}),
            page_id: reminder.pageId ?? null,
            title: reminder.text.slice(0, 200),
            body: reminder.pageTitle ? `Page: ${reminder.pageTitle}` : "",
            remind_at: remindAt.toISOString(),
            priority: reminder.priority || "medium",
            email_notify: Boolean(reminder.emailNotify),
          })
          .select("id")
          .single();
        if (!error && data?.id) {
          const list = loadReminders().map((r) => (r.id === reminder.id ? { ...r, dbId: data.id } : r));
          saveReminders(list);
          return data.id;
        }
        return null;
      })();

      pendingReminderInserts.set(reminder.id, insertPromise);
      try {
        return await insertPromise;
      } finally {
        pendingReminderInserts.delete(reminder.id);
      }
    }
  } catch { /* ignore if offline or RLS */ }
  return null;
}

export async function deleteReminderFromDb(dbId?: string): Promise<void> {
  if (!dbId) return;
  const userId = await getAuthUserId();
  if (!userId) return;
  try {
    let delQ = fromReminders().delete().eq("id", dbId);
    if (isUuid(userId)) delQ = delQ.eq("user_id", userId);
    await delQ;
  } catch { /* ignore */ }
}

export async function fetchRemindersFromDb(): Promise<InboxReminder[]> {
  const userId = await getAuthUserId();
  if (!userId) return loadReminders();
  try {
    const genAtStart = reminderSyncGeneration;
    let q = fromReminders()
      .select("id,title,body,remind_at,status,page_id,created_at,email_notify,delivered_at");
    if (isUuid(userId)) q = q.eq("user_id", userId);
    const { data, error } = await q.order("remind_at", { ascending: true });
    const freshLocal = loadReminders();
    if (error || !Array.isArray(data)) return freshLocal;

    const dbById = new Map<string, any>();
    for (const row of data) dbById.set(row.id, row);

    let changed = false;
    const next: InboxReminder[] = [];
    const seenDbIds = new Set<string>();

    for (const item of freshLocal) {
      if (item.dbId) {
        const row = dbById.get(item.dbId);
        if (!row) {
          // Do not infer remote deletion if local mutations/inserts occurred while this query was in flight
          if (reminderSyncGeneration !== genAtStart) {
            next.push(item);
          } else {
            changed = true;
          }
          continue;
        }
        seenDbIds.add(row.id);
        const serverCancelled = row.status === "cancelled";
        const serverDismissed = serverCancelled || Boolean(item.dismissed);
        const serverEmailNotify = Boolean(row.email_notify);
        const serverPriority = (row.priority === "high" || row.priority === "low" || row.priority === "medium") ? row.priority : item.priority;
        const serverSentAt = row.delivered_at ?? (row.status === "sent" ? (item.emailSentAt ?? new Date().toISOString()) : undefined);
        if (
          item.text !== row.title ||
          item.date !== row.remind_at ||
          Boolean(item.dismissed) !== serverDismissed ||
          Boolean(item.emailNotify) !== serverEmailNotify ||
          item.priority !== serverPriority ||
          item.emailSentAt !== serverSentAt
        ) {
          changed = true;
        }
        next.push({
          ...item,
          text: row.title,
          date: row.remind_at,
          priority: serverPriority,
          dismissed: serverDismissed,
          emailNotify: serverEmailNotify,
          emailSentAt: serverSentAt,
        });
      } else {
        // Preserve local-only unsynced reminder
        next.push(item);
      }
    }

    for (const row of data) {
      if (!seenDbIds.has(row.id)) {
        changed = true;
        next.push({
          id: `rem_db_${row.id}`,
          dbId: row.id,
          text: row.title,
          date: row.remind_at,
          priority: (row.priority === "high" || row.priority === "low" || row.priority === "medium") ? row.priority : "medium",
          dismissed: row.status === "cancelled",
          pageId: row.page_id ?? undefined,
          createdAt: row.created_at,
          emailNotify: Boolean(row.email_notify),
          emailSentAt: row.delivered_at ?? (row.status === "sent" ? new Date().toISOString() : undefined),
        });
      }
    }

    if (changed) saveReminders(next);
    return next;
  } catch {
    return loadReminders();
  }
}

export async function sendReminderEmail(
  reminder: InboxReminder
): Promise<{ ok: boolean; error?: string; to?: string }> {
  if (reminder.dismissed) {
    return { ok: false, error: "Reminder is already completed or cancelled" };
  }
  if (!reminder.emailNotify) {
    return { ok: false, error: "Email notification is disabled for this reminder" };
  }
  try {
    let dbId = reminder.dbId;
    if (!dbId) {
      dbId = (await syncReminderToDb(reminder)) ?? undefined;
    }
    if (!dbId) {
      return { ok: false, error: "Could not sync reminder to server before sending email" };
    }

    const { data, error } = await supabase.functions.invoke("reminder-email", {
      body: { reminderId: dbId },
    });
    if (error) {
      return { ok: false, error: error.message || "Email request failed" };
    }
    if (data?.error) {
      return { ok: false, error: data.error };
    }
    const ackIso = data?.deliveredAt || new Date().toISOString();
    const list = loadReminders().map((r) =>
      r.id === reminder.id || r.dbId === dbId ? { ...r, dbId, emailSentAt: ackIso } : r
    );
    saveReminders(list);
    return { ok: true, to: data?.to };
  } catch (err: any) {
    return { ok: false, error: err?.message || "Failed to send reminder email" };
  }
}

export function addReminder(input: {
  text: string;
  date?: string;
  priority?: "high" | "medium" | "low";
  pageId?: string;
  pageTitle?: string;
  emailNotify?: boolean;
  emailRecipient?: string;
}): InboxReminder {
  const reminder: InboxReminder = {
    id: `rem_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    text: input.text.trim(),
    date: input.date || undefined,
    priority: input.priority || "medium",
    dismissed: false,
    pageId: input.pageId,
    pageTitle: input.pageTitle,
    createdAt: new Date().toISOString(),
    emailNotify: input.emailNotify ?? true,
    emailRecipient: input.emailRecipient,
  };
  const list = loadReminders();
  list.unshift(reminder);
  saveReminders(list);
  void syncReminderToDb(reminder);
  return reminder;
}
