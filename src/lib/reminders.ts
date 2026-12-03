/**
 * Shared Inbox reminder store with Supabase DB sync (`public.reminders`)
 * and email delivery (`reminder-email` Edge Function).
 */
import { supabase } from "./supabase";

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

export function saveReminders(reminders: InboxReminder[]): void {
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

async function getAuthUser(): Promise<{ id: string; email?: string } | null> {
  try {
    const { data } = await supabase.auth.getUser();
    return data?.user ? { id: data.user.id, email: data.user.email ?? undefined } : null;
  } catch {
    return null;
  }
}

export async function syncReminderToDb(reminder: InboxReminder): Promise<string | null> {
  const user = await getAuthUser();
  if (!user) return null;
  const remindAt = reminder.date ? new Date(reminder.date) : new Date(Date.now() + 3600_000);
  if (isNaN(remindAt.getTime())) return null;
  try {
    if (reminder.dbId) {
      if (reminder.dismissed) {
        await fromReminders().delete().eq("id", reminder.dbId).eq("user_id", user.id);
        return null;
      }
      await fromReminders()
        .update({
          title: reminder.text.slice(0, 200),
          body: reminder.pageTitle ? `Page: ${reminder.pageTitle}` : "",
          remind_at: remindAt.toISOString(),
          page_id: reminder.pageId ?? null,
        })
        .eq("id", reminder.dbId)
        .eq("user_id", user.id);
      return reminder.dbId;
    } else if (!reminder.dismissed) {
      const { data, error } = await fromReminders()
        .insert({
          user_id: user.id,
          page_id: reminder.pageId ?? null,
          title: reminder.text.slice(0, 200),
          body: reminder.pageTitle ? `Page: ${reminder.pageTitle}` : "",
          remind_at: remindAt.toISOString(),
        })
        .select("id")
        .single();
      if (!error && data?.id) {
        const list = loadReminders().map((r) => (r.id === reminder.id ? { ...r, dbId: data.id } : r));
        saveReminders(list);
        return data.id;
      }
    }
  } catch { /* ignore if offline or RLS */ }
  return null;
}

export async function deleteReminderFromDb(dbId?: string): Promise<void> {
  if (!dbId) return;
  const user = await getAuthUser();
  if (!user) return;
  try {
    await fromReminders().delete().eq("id", dbId).eq("user_id", user.id);
  } catch { /* ignore */ }
}

export async function fetchRemindersFromDb(): Promise<InboxReminder[]> {
  const local = loadReminders();
  const user = await getAuthUser();
  if (!user) return local;
  try {
    const { data, error } = await fromReminders()
      .select("id,title,body,remind_at,status,page_id,created_at")
      .eq("user_id", user.id)
      .order("remind_at", { ascending: true });
    if (error || !Array.isArray(data)) return local;
    const byDbId = new Map(local.filter((r) => r.dbId).map((r) => [r.dbId!, r]));
    let changed = false;
    const next = [...local];
    for (const row of data) {
      if (!byDbId.has(row.id)) {
        changed = true;
        next.push({
          id: `rem_db_${row.id}`,
          dbId: row.id,
          text: row.title,
          date: row.remind_at,
          priority: "medium",
          dismissed: row.status === "cancelled" || row.status === "sent",
          pageId: row.page_id ?? undefined,
          createdAt: row.created_at,
          emailNotify: true,
        });
      }
    }
    if (changed) saveReminders(next);
    return next;
  } catch {
    return local;
  }
}

export async function sendReminderEmail(
  reminder: InboxReminder,
  recipientEmail?: string
): Promise<{ ok: boolean; error?: string; to?: string }> {
  try {
    const { data, error } = await supabase.functions.invoke("reminder-email", {
      body: {
        title: reminder.text,
        dueDate: reminder.date,
        priority: reminder.priority || "medium",
        recipientEmail: recipientEmail || reminder.emailRecipient,
        pageTitle: reminder.pageTitle,
      },
    });
    if (error) {
      return { ok: false, error: error.message || "Email request failed" };
    }
    if (data?.error) {
      return { ok: false, error: data.error };
    }
    const nowIso = new Date().toISOString();
    const list = loadReminders().map((r) =>
      r.id === reminder.id ? { ...r, emailSentAt: nowIso } : r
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
