import { loadReminders, saveReminders, sendReminderEmail, type InboxReminder } from "./reminders";
import { sendAppNotification } from "./desktop/notify";

/**
 * Polls due Inbox reminders and fires:
 * 1. Native Desktop notification (Tauri) or Web Notification API
 * 2. Optional Email notification via `reminder-email` Edge Function
 * 3. In-app toast callback
 */
export function startReminderScheduler(onDue?: (reminder: InboxReminder) => void): () => void {
  if (typeof window === "undefined") return () => {};

  const emailInFlight = new Set<string>();

  const checkDueReminders = async () => {
    const now = Date.now();
    const list = loadReminders();
    let changed = false;

    const updated = list.map((rem) => {
      if (rem.dismissed || !rem.date) return rem;
      const dueMs = new Date(rem.date).getTime();
      if (isNaN(dueMs) || dueMs > now) return rem;

      if (rem.emailNotify && !rem.emailSentAt && !emailInFlight.has(rem.id)) {
        emailInFlight.add(rem.id);
        void sendReminderEmail(rem).finally(() => {
          emailInFlight.delete(rem.id);
        });
      }

      if (rem.notifiedAt) return rem;

      changed = true;
      const body = rem.pageTitle
        ? `Linked page: ${rem.pageTitle}`
        : `Scheduled for ${new Date(dueMs).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;

      void sendAppNotification(`Reminder: ${rem.text}`, body);
      onDue?.(rem);

      return { ...rem, notifiedAt: new Date(now).toISOString() };
    });

    if (changed) {
      saveReminders(updated);
    }
  };

  void checkDueReminders();
  const interval = window.setInterval(() => {
    void checkDueReminders();
  }, 15_000);

  return () => window.clearInterval(interval);
}
